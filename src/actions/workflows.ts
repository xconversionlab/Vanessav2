"use server";

import { revalidatePath } from "next/cache";
import { asDate, asNumber, asRow, asRows, commercialFrom, isMissingRelation } from "@/lib/commercial/db";
import { type WorkflowActionKind, type WorkflowMatch, type WorkflowTrigger } from "@/lib/commercial/engine";
import { calendarDateInTimeZone } from "@/lib/commercial/schedule";
import { createWorkflowTask, executeWorkflow } from "@/lib/commercial/workflow-runner";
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
  attempt_count: number;
  source: "manual" | "schedule";
  error_message: string | null;
  evaluated_on: string | null;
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
      attempt_count: asNumber(row.attempt_count, 1),
      source: row.source === "schedule" ? "schedule" : "manual",
      error_message: typeof row.error_message === "string" ? row.error_message : null,
      evaluated_on: asDate(row.evaluated_on),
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

export async function runWorkflow(id: string): Promise<ActionResult<{ created: number; skipped: number; pending: number; failed: number }>> {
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
  const calendar = await workspaceCalendar(gate.supabase, gate.userId);
  const result = await executeWorkflow(gate.supabase, gate.userId, workflow, {
    today: calendar.date,
    source: "manual",
    timeZone: calendar.timeZone,
  });
  revalidatePath("/automations");
  revalidatePath("/activities");
  return ok(result);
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
    const calendar = await workspaceCalendar(gate.supabase, gate.userId);
    actionItemId = await createWorkflowTask(gate.supabase, gate.userId, workflow.trigger_kind, {
      subjectType: String(run.subject_type) as WorkflowMatch["subjectType"],
      subjectId: String(run.subject_id),
      dedupeKey: String(run.dedupe_key ?? ""),
      title: String(run.summary ?? "Review"),
      detail: String(run.summary ?? ""),
      dealId: run.subject_type === "deal" ? String(run.subject_id) : null,
      companyId: null,
    }, calendar.date, workflow.id);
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


async function workspaceCalendar(supabase: unknown, userId: string): Promise<{ date: string; timeZone: string }> {
  const profile = await commercialFrom(supabase, "business_profiles")
    .select("timezone")
    .eq("user_id", userId)
    .maybeSingle();
  const zone = asRow<Record<string, unknown>>(profile.data)?.timezone;
  const calendar = calendarDateInTimeZone(new Date(), typeof zone === "string" && zone.trim() ? zone : "UTC");
  return { date: calendar.date, timeZone: calendar.timeZone };
}
