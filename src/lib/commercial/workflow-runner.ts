import { createHash } from "node:crypto";
import { asDate, asNumber, asRow, asRows, commercialFrom, isMissingColumn, isUniqueViolation } from "@/lib/commercial/db";
import {
  matchWorkflow,
  type WorkflowActionKind,
  type WorkflowMatch,
  type WorkflowTrigger,
} from "@/lib/commercial/engine";
import { failedRunDecision, WORKFLOW_MAX_ATTEMPTS } from "@/lib/commercial/schedule";

export interface RunnableWorkflow {
  id: string;
  name: string;
  trigger_kind: WorkflowTrigger;
  action_kind: WorkflowActionKind;
  threshold_days: number;
  requires_approval: boolean;
  is_active: boolean;
}

export interface WorkflowExecution {
  created: number;
  skipped: number;
  pending: number;
  failed: number;
}

interface RunMeta {
  today: string;
  source: "manual" | "schedule";
  timeZone: string;
}

export async function executeWorkflow(
  supabase: unknown,
  userId: string,
  workflow: RunnableWorkflow,
  meta: RunMeta
): Promise<WorkflowExecution> {
  const result: WorkflowExecution = { created: 0, skipped: 0, pending: 0, failed: 0 };
  if (!workflow.is_active) return result;
  const matches = matchWorkflow(
    { id: workflow.id, name: workflow.name, trigger: workflow.trigger_kind, thresholdDays: workflow.threshold_days },
    await loadContext(supabase, userId, meta.today, workflow.trigger_kind)
  ).slice(0, 100);

  for (const match of matches) {
    const outcome = await applyMatch(supabase, userId, workflow, match, meta);
    result[outcome] += 1;
  }
  return result;
}

async function applyMatch(
  supabase: unknown,
  userId: string,
  workflow: RunnableWorkflow,
  match: WorkflowMatch,
  meta: RunMeta
): Promise<keyof WorkflowExecution> {
  const needsApproval = workflow.requires_approval;
  const existing = await findRun(supabase, userId, workflow.id, match.dedupeKey);
  if (existing) {
    if (failedRunDecision(existing.status, existing.attempts) !== "retry") return "skipped";
    return retryFailed(supabase, userId, workflow, match, meta, existing);
  }

  if (needsApproval || workflow.action_kind === "flag_review") {
    const inserted = await insertRun(supabase, userId, workflow.id, match, meta, {
      status: needsApproval ? "pending_approval" : "completed",
      summary: match.detail,
      attempts: 1,
    });
    if (inserted === "duplicate") return "skipped";
    if (inserted !== "ok") return "failed";
    return needsApproval ? "pending" : "created";
  }

  const reserved = await insertRun(supabase, userId, workflow.id, match, meta, {
    status: "failed",
    summary: match.detail,
    attempts: 1,
  });
  if (reserved === "duplicate") return "skipped";
  if (reserved !== "ok") return "failed";
  const actionItemId = await createWorkflowTask(supabase, userId, workflow.trigger_kind, match, meta.today, workflow.id);
  if (!actionItemId) return "failed";
  const promoted = await promoteRun(supabase, userId, workflow.id, match.dedupeKey, actionItemId);
  return promoted ? "created" : "failed";
}

async function retryFailed(
  supabase: unknown,
  userId: string,
  workflow: RunnableWorkflow,
  match: WorkflowMatch,
  meta: RunMeta,
  existing: ExistingRun
): Promise<keyof WorkflowExecution> {
  const attempts = existing.attempts + 1;
  if (workflow.action_kind === "flag_review" || workflow.requires_approval) {
    const status = workflow.requires_approval ? "pending_approval" : "completed";
    const updated = await updateRun(supabase, userId, existing.id, {
      status,
      attempt_count: attempts,
      error_message: null,
      summary: match.detail,
      source: meta.source,
      timezone: meta.timeZone,
      evaluated_on: meta.today,
      decided_at: status === "pending_approval" ? null : new Date().toISOString(),
    });
    if (!updated) return "failed";
    return status === "pending_approval" ? "pending" : "created";
  }
  const actionItemId = await createWorkflowTask(supabase, userId, workflow.trigger_kind, match, meta.today, workflow.id);
  if (!actionItemId) {
    await updateRun(supabase, userId, existing.id, {
      status: "failed",
      attempt_count: attempts,
      error_message: "Couldn't create the task.",
      source: meta.source,
      timezone: meta.timeZone,
      evaluated_on: meta.today,
    });
    return "failed";
  }
  const updated = await updateRun(supabase, userId, existing.id, {
    status: "completed",
    attempt_count: attempts,
    error_message: null,
    action_item_id: actionItemId,
    source: meta.source,
    timezone: meta.timeZone,
    evaluated_on: meta.today,
    decided_at: new Date().toISOString(),
  });
  return updated ? "created" : "failed";
}

interface ExistingRun {
  id: string;
  status: string;
  attempts: number;
}

async function findRun(supabase: unknown, userId: string, workflowId: string, dedupeKey: string): Promise<ExistingRun | null> {
  const loaded = await commercialFrom(supabase, "workflow_runs")
    .select("id,status,attempt_count")
    .eq("workflow_id", workflowId)
    .eq("dedupe_key", dedupeKey)
    .eq("user_id", userId)
    .maybeSingle();
  if (loaded.error && isMissingColumn(loaded.error)) {
    const fallback = await commercialFrom(supabase, "workflow_runs")
      .select("id,status")
      .eq("workflow_id", workflowId)
      .eq("dedupe_key", dedupeKey)
      .eq("user_id", userId)
      .maybeSingle();
    const row = asRow<Record<string, unknown>>(fallback.data);
    if (!row) return null;
    return { id: String(row.id), status: String(row.status ?? ""), attempts: 1 };
  }
  const row = asRow<Record<string, unknown>>(loaded.data);
  if (!row) return null;
  return { id: String(row.id), status: String(row.status ?? ""), attempts: asNumber(row.attempt_count, 1) };
}

async function insertRun(
  supabase: unknown,
  userId: string,
  workflowId: string,
  match: WorkflowMatch,
  meta: RunMeta,
  input: { status: "pending_approval" | "completed" | "failed"; summary: string; attempts: number }
): Promise<"ok" | "duplicate" | "error"> {
  const base = {
    user_id: userId,
    workflow_id: workflowId,
    dedupe_key: match.dedupeKey,
    subject_type: match.subjectType,
    subject_id: match.subjectId,
    status: input.status,
    summary: input.summary,
    decided_at: input.status === "pending_approval" ? null : new Date().toISOString(),
  };
  const withLog = {
    ...base,
    attempt_count: input.attempts,
    error_message: input.status === "failed" ? "Couldn't create the task." : null,
    source: meta.source,
    timezone: meta.timeZone,
    evaluated_on: meta.today,
  };
  let inserted = await commercialFrom(supabase, "workflow_runs").insert(withLog).select("id").single();
  if (inserted.error && isMissingColumn(inserted.error)) {
    inserted = await commercialFrom(supabase, "workflow_runs").insert(base).select("id").single();
  }
  if (isUniqueViolation(inserted.error)) return "duplicate";
  if (inserted.error || !inserted.data?.id) return "error";
  return "ok";
}

async function promoteRun(
  supabase: unknown,
  userId: string,
  workflowId: string,
  dedupeKey: string,
  actionItemId: string
): Promise<boolean> {
  const patch = {
    status: "completed",
    action_item_id: actionItemId,
    error_message: null,
    decided_at: new Date().toISOString(),
  };
  let updated = await commercialFrom(supabase, "workflow_runs")
    .update(patch)
    .eq("workflow_id", workflowId)
    .eq("dedupe_key", dedupeKey)
    .eq("user_id", userId)
    .eq("status", "failed");
  if (updated.error && isMissingColumn(updated.error)) {
    updated = await commercialFrom(supabase, "workflow_runs")
      .update({ status: "completed", action_item_id: actionItemId, decided_at: patch.decided_at })
      .eq("workflow_id", workflowId)
      .eq("dedupe_key", dedupeKey)
      .eq("user_id", userId)
      .eq("status", "failed");
  }
  return !updated.error;
}

async function updateRun(supabase: unknown, userId: string, id: string, patch: Record<string, unknown>): Promise<boolean> {
  let updated = await commercialFrom(supabase, "workflow_runs").update(patch).eq("id", id).eq("user_id", userId);
  if (updated.error && isMissingColumn(updated.error)) {
    const legacy: Record<string, unknown> = {};
    if ("status" in patch) legacy.status = patch.status;
    if ("action_item_id" in patch) legacy.action_item_id = patch.action_item_id;
    if ("summary" in patch) legacy.summary = patch.summary;
    if ("decided_at" in patch) legacy.decided_at = patch.decided_at;
    updated = await commercialFrom(supabase, "workflow_runs").update(legacy).eq("id", id).eq("user_id", userId);
  }
  return !updated.error;
}

export async function createWorkflowTask(
  supabase: unknown,
  userId: string,
  trigger: WorkflowTrigger,
  match: WorkflowMatch,
  today: string,
  workflowId: string
): Promise<string | null> {
  const id = workflowTaskId(userId, workflowId, match.dedupeKey);
  let dealId = match.dealId;
  let companyId = match.companyId;
  if (match.subjectType === "deal") {
    const deal = await commercialFrom(supabase, "deals")
      .select("company_id")
      .eq("id", match.subjectId)
      .eq("user_id", userId)
      .maybeSingle();
    if (typeof deal.data?.company_id === "string") companyId = deal.data.company_id;
    dealId = match.subjectId;
  }
  if (match.subjectType === "proposal") {
    const proposal = await commercialFrom(supabase, "proposals")
      .select("deal_id,company_id")
      .eq("id", match.subjectId)
      .eq("user_id", userId)
      .maybeSingle();
    if (proposal.data) {
      dealId = typeof proposal.data.deal_id === "string" ? proposal.data.deal_id : dealId;
      companyId = typeof proposal.data.company_id === "string" ? proposal.data.company_id : companyId;
    }
  }
  if (match.subjectType === "commitment") {
    const commitment = await commercialFrom(supabase, "customer_commitments")
      .select("deal_id,company_id")
      .eq("id", match.subjectId)
      .eq("user_id", userId)
      .maybeSingle();
    if (commitment.data) {
      dealId = typeof commitment.data.deal_id === "string" ? commitment.data.deal_id : dealId;
      companyId = typeof commitment.data.company_id === "string" ? commitment.data.company_id : companyId;
    }
  }
  const inserted = await commercialFrom(supabase, "action_items")
    .insert({
      id,
      user_id: userId,
      title: match.title.slice(0, 180),
      description: `Workflow: ${match.detail}`.slice(0, 1000),
      due_date: today,
      status: "pending",
      priority: 2,
      action_type: trigger === "proposal_accepted" ? "other" : "follow_up_call",
      source: "manual",
      deal_id: dealId,
      company_id: companyId,
    })
    .select("id")
    .single();
  if (inserted.data?.id) return String(inserted.data.id);
  // Another worker (or a previous attempt that crashed before recording the
  // run) may have already committed this task. Never create a second one.
  if (isUniqueViolation(inserted.error)) {
    const existing = await commercialFrom(supabase, "action_items")
      .select("id")
      .eq("id", id)
      .eq("user_id", userId)
      .maybeSingle();
    if (!existing.error && existing.data?.id === id) return id;
  }
  return null;
}

/** Stable UUID for exactly one task per user/workflow/dedupe key. */
export function workflowTaskId(userId: string, workflowId: string, dedupeKey: string): string {
  const hex = createHash("sha256")
    .update(JSON.stringify(["vanessa-workflow-task-v1", userId, workflowId, dedupeKey]))
    .digest("hex");
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-8${hex.slice(13,16)}-a${hex.slice(17,20)}-${hex.slice(20,32)}`;
}

async function loadContext(supabase: unknown, userId: string, today: string, trigger: WorkflowTrigger) {
  const empty = { today, deals: [], followups: [], proposals: [], commitments: [] };
  if (trigger === "deal_stage_unchanged") {
    const deals = await commercialFrom(supabase, "deals")
      .select("id,title,status,stage_changed_at,company_id")
      .eq("user_id", userId)
      .eq("status", "open")
      .eq("is_active", true)
      .limit(300);
    return {
      ...empty,
      deals: asRows<Record<string, unknown>>(deals.data).map((row) => ({
        id: String(row.id),
        title: String(row.title ?? "Deal"),
        status: "open",
        stageChangedOn: asDate(row.stage_changed_at),
        companyId: typeof row.company_id === "string" ? row.company_id : null,
      })),
    };
  }
  if (trigger === "followup_overdue") {
    const items = await commercialFrom(supabase, "action_items")
      .select("id,title,due_date,status,deal_id,company_id")
      .eq("user_id", userId)
      .in("status", ["pending", "overdue"])
      .limit(300);
    return {
      ...empty,
      followups: asRows<Record<string, unknown>>(items.data).map((row) => ({
        id: String(row.id),
        title: String(row.title ?? "Follow-up"),
        dueDate: asDate(row.due_date),
        status: String(row.status ?? "pending"),
        dealId: typeof row.deal_id === "string" ? row.deal_id : null,
        companyId: typeof row.company_id === "string" ? row.company_id : null,
      })),
    };
  }
  if (trigger === "proposal_accepted") {
    const proposals = await commercialFrom(supabase, "proposals")
      .select("id,number,title,status,deal_id,company_id")
      .eq("user_id", userId)
      .eq("status", "accepted")
      .limit(200);
    return {
      ...empty,
      proposals: asRows<Record<string, unknown>>(proposals.data).map((row) => ({
        id: String(row.id),
        number: String(row.number ?? ""),
        title: String(row.title ?? ""),
        status: "accepted",
        dealId: typeof row.deal_id === "string" ? row.deal_id : null,
        companyId: typeof row.company_id === "string" ? row.company_id : null,
      })),
    };
  }
  const commitments = await commercialFrom(supabase, "customer_commitments")
    .select("id,title,renewal_date,status,deal_id,company_id")
    .eq("user_id", userId)
    .in("status", ["upcoming", "due"])
    .limit(200);
  return {
    ...empty,
    commitments: asRows<Record<string, unknown>>(commitments.data).map((row) => ({
      id: String(row.id),
      title: String(row.title ?? "Renewal"),
      renewalDate: asDate(row.renewal_date) ?? today,
      status: String(row.status ?? "upcoming"),
      dealId: typeof row.deal_id === "string" ? row.deal_id : null,
      companyId: typeof row.company_id === "string" ? row.company_id : null,
    })),
  };
}

export { WORKFLOW_MAX_ATTEMPTS };
