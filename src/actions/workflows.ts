"use server";

import { revalidatePath } from "next/cache";
import { asDate, asNumber, asRow, asRows, commercialFrom, isMissingRelation, isUniqueViolation } from "@/lib/commercial/db";
import { matchWorkflow, utcToday, type WorkflowActionKind, type WorkflowMatch, type WorkflowTrigger } from "@/lib/commercial/engine";
import { workflowSchema } from "@/lib/commercial/schema";
import { migrationHint, requireCommercial } from "@/lib/commercial/session";
import { fail, ok, type ActionResult } from "@/lib/utils/errors";

export interface WorkflowRecord {
  id: string;
  name: string;
  trigger_kind: WorkflowTrigger;
  action_kind: WorkflowActionKind;
  threshold_days: number;
  requires_approval: boolean;
  is_active: boolean;
}

export interface WorkflowRunRecord {
  id: string;
  workflow_id: string;
  status: "pending_approval" | "completed" | "skipped" | "failed";
  summary: string;
  subject_type: string;
  subject_id: string;
  action_item_id: string | null;
  created_at: string;
}

function asTrigger(value: unknown): WorkflowTrigger {
  if (
    value === "deal_stage_unchanged" ||
    value === "followup_overdue" ||
    value === "proposal_accepted" ||
    value === "renewal_due"
  ) {
    return value;
  }
  return "deal_stage_unchanged";
}

function normalizeWorkflow(row: Record<string, unknown>): WorkflowRecord {
  return {
    id: String(row.id),
    name: String(row.name ?? ""),
    trigger_kind: asTrigger(row.trigger_kind),
    action_kind: row.action_kind === "flag_review" ? "flag_review" : "create_task",
    threshold_days: asNumber(row.threshold_days, 14),
    requires_approval: row.requires_approval !== false,
    is_active: row.is_active !== false,
  };
}

export async function listWorkflows(): Promise<ActionResult<{ workflows: WorkflowRecord[]; runs: WorkflowRunRecord[] }>> {
  const gate = await requireCommercial("workflow_automation");
  if (!gate.ok) return gate.error;
  const workflows = await commercialFrom(gate.supabase, "workflows")
    .select("*")
    .eq("user_id", gate.userId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (workflows.error) {
    if (isMissingRelation(workflows.error)) return fail(migrationHint("workflows"), "DATABASE_ERROR");
    return fail("Couldn't load workflows.", "DATABASE_ERROR");
  }
  const runs = await commercialFrom(gate.supabase, "workflow_runs")
    .select("*")
    .eq("user_id", gate.userId)
    .order("created_at", { ascending: false })
    .limit(80);
  if (runs.error && !isMissingRelation(runs.error)) return fail("Couldn't load workflow history.", "DATABASE_ERROR");
  return ok({
    workflows: asRows<Record<string, unknown>>(workflows.data).map(normalizeWorkflow),
    runs: asRows<Record<string, unknown>>(runs.data).map((row) => ({
      id: String(row.id),
      workflow_id: String(row.workflow_id),
      status:
        row.status === "completed" || row.status === "skipped" || row.status === "failed" ? row.status : "pending_approval",
      summary: String(row.summary ?? ""),
      subject_type: String(row.subject_type ?? ""),
      subject_id: String(row.subject_id ?? ""),
      action_item_id: typeof row.action_item_id === "string" ? row.action_item_id : null,
      created_at: String(row.created_at ?? ""),
    })),
  });
}

export async function saveWorkflow(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = workflowSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the workflow", "VALIDATION_ERROR");
  const gate = await requireCommercial("workflow_automation");
  if (!gate.ok) return gate.error;
  const inserted = await commercialFrom(gate.supabase, "workflows")
    .insert({
      user_id: gate.userId,
      name: parsed.data.name,
      trigger_kind: parsed.data.trigger,
      action_kind: parsed.data.action,
      threshold_days: parsed.data.thresholdDays,
      requires_approval: parsed.data.requiresApproval,
      is_active: true,
    })
    .select("id")
    .single();
  if (inserted.error || !inserted.data?.id) {
    if (isMissingRelation(inserted.error)) return fail(migrationHint("workflows"), "DATABASE_ERROR");
    return fail("Couldn't save the workflow.", "DATABASE_ERROR");
  }
  revalidatePath("/automations");
  return ok({ id: String(inserted.data.id) });
}

export async function setWorkflowActive(id: string, isActive: boolean): Promise<ActionResult<{ id: string }>> {
  const gate = await requireCommercial("workflow_automation");
  if (!gate.ok) return gate.error;
  const updated = await commercialFrom(gate.supabase, "workflows")
    .update({ is_active: isActive })
    .eq("id", id)
    .eq("user_id", gate.userId);
  if (updated.error) return fail("Couldn't update the workflow.", "DATABASE_ERROR");
  revalidatePath("/automations");
  return ok({ id });
}

export async function runWorkflow(id: string): Promise<ActionResult<{ created: number; skipped: number; pending: number }>> {
  const gate = await requireCommercial("workflow_automation");
  if (!gate.ok) return gate.error;
  const loaded = await commercialFrom(gate.supabase, "workflows")
    .select("*")
    .eq("id", id)
    .eq("user_id", gate.userId)
    .maybeSingle();
  const row = asRow<Record<string, unknown>>(loaded.data);
  if (loaded.error || !row) return fail("Workflow not found.", "NOT_FOUND");
  const workflow = normalizeWorkflow(row);
  if (!workflow.is_active) return fail("This workflow is paused.", "VALIDATION_ERROR");
  const today = utcToday();
  const matches = matchWorkflow(
    { id: workflow.id, name: workflow.name, trigger: workflow.trigger_kind, thresholdDays: workflow.threshold_days },
    await loadContext(gate.supabase, gate.userId, today, workflow.trigger_kind)
  ).slice(0, 100);

  let created = 0;
  let skipped = 0;
  let pending = 0;
  for (const match of matches) {
    const needsApproval = workflow.requires_approval;
    if (needsApproval || workflow.action_kind === "flag_review") {
      const inserted = await insertRun(
        gate.supabase,
        gate.userId,
        workflow.id,
        match,
        needsApproval ? "pending_approval" : "completed",
        match.detail
      );
      if (inserted === "duplicate") skipped += 1;
      else if (inserted === "ok" && needsApproval) pending += 1;
      else if (inserted === "ok") created += 1;
      continue;
    }
    const reserved = await insertRun(gate.supabase, gate.userId, workflow.id, match, "completed", match.detail);
    if (reserved === "duplicate") {
      skipped += 1;
      continue;
    }
    if (reserved !== "ok") continue;
    const actionItemId = await createTask(gate.supabase, gate.userId, workflow.trigger_kind, match, today);
    if (!actionItemId) {
      await commercialFrom(gate.supabase, "workflow_runs")
        .delete()
        .eq("workflow_id", workflow.id)
        .eq("dedupe_key", match.dedupeKey)
        .eq("user_id", gate.userId);
      continue;
    }
    await commercialFrom(gate.supabase, "workflow_runs")
      .update({ action_item_id: actionItemId })
      .eq("workflow_id", workflow.id)
      .eq("dedupe_key", match.dedupeKey)
      .eq("user_id", gate.userId);
    created += 1;
  }
  revalidatePath("/automations");
  revalidatePath("/activities");
  return ok({ created, skipped, pending });
}

export async function approveWorkflowRun(id: string): Promise<ActionResult<{ id: string }>> {
  const gate = await requireCommercial("workflow_automation");
  if (!gate.ok) return gate.error;
  const runResult = await commercialFrom(gate.supabase, "workflow_runs")
    .select("*")
    .eq("id", id)
    .eq("user_id", gate.userId)
    .maybeSingle();
  const run = asRow<Record<string, unknown>>(runResult.data);
  if (!run || run.status !== "pending_approval") return fail("That run is not waiting for approval.", "VALIDATION_ERROR");
  const workflowResult = await commercialFrom(gate.supabase, "workflows")
    .select("*")
    .eq("id", String(run.workflow_id))
    .eq("user_id", gate.userId)
    .maybeSingle();
  const workflowRow = asRow<Record<string, unknown>>(workflowResult.data);
  if (!workflowRow) return fail("Workflow not found.", "NOT_FOUND");
  const workflow = normalizeWorkflow(workflowRow);
  let actionItemId: string | null = null;
  if (workflow.action_kind === "create_task") {
    actionItemId = await createTask(gate.supabase, gate.userId, workflow.trigger_kind, {
      subjectType: String(run.subject_type) as WorkflowMatch["subjectType"],
      subjectId: String(run.subject_id),
      dedupeKey: String(run.dedupe_key ?? ""),
      title: String(run.summary ?? "Review"),
      detail: String(run.summary ?? ""),
      dealId: run.subject_type === "deal" ? String(run.subject_id) : null,
      companyId: null,
    }, utcToday());
    if (!actionItemId) return fail("Couldn't create the task.", "DATABASE_ERROR");
  }
  const updated = await commercialFrom(gate.supabase, "workflow_runs")
    .update({
      status: "completed",
      decided_at: new Date().toISOString(),
      action_item_id: actionItemId,
    })
    .eq("id", id)
    .eq("user_id", gate.userId)
    .eq("status", "pending_approval");
  if (updated.error) return fail("Couldn't approve the run.", "DATABASE_ERROR");
  revalidatePath("/automations");
  revalidatePath("/activities");
  return ok({ id });
}

export async function dismissWorkflowRun(id: string): Promise<ActionResult<{ id: string }>> {
  const gate = await requireCommercial("workflow_automation");
  if (!gate.ok) return gate.error;
  const updated = await commercialFrom(gate.supabase, "workflow_runs")
    .update({ status: "skipped", decided_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", gate.userId)
    .eq("status", "pending_approval");
  if (updated.error) return fail("Couldn't dismiss the run.", "DATABASE_ERROR");
  revalidatePath("/automations");
  return ok({ id });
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

async function createTask(
  supabase: unknown,
  userId: string,
  trigger: WorkflowTrigger,
  match: WorkflowMatch,
  today: string
): Promise<string | null> {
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
      user_id: userId,
      title: match.title.slice(0, 180),
      description: match.detail.slice(0, 1000),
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
  return inserted.data?.id ? String(inserted.data.id) : null;
}

async function insertRun(
  supabase: unknown,
  userId: string,
  workflowId: string,
  match: WorkflowMatch,
  status: "pending_approval" | "completed" | "skipped" | "failed",
  summary: string,
  actionItemId: string | null = null
): Promise<"ok" | "duplicate" | "error"> {
  const inserted = await commercialFrom(supabase, "workflow_runs")
    .insert({
      user_id: userId,
      workflow_id: workflowId,
      dedupe_key: match.dedupeKey,
      subject_type: match.subjectType,
      subject_id: match.subjectId,
      status,
      summary,
      action_item_id: actionItemId,
      decided_at: status === "pending_approval" ? null : new Date().toISOString(),
    })
    .select("id")
    .single();
  if (isUniqueViolation(inserted.error)) return "duplicate";
  if (inserted.error || !inserted.data?.id) return "error";
  return "ok";
}
