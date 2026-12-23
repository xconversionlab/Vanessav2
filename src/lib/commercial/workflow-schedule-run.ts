import { asDate, asRow, asRows, commercialFrom, isMissingRelation, isUniqueViolation } from "@/lib/commercial/db";
import { calendarDateInTimeZone, SCHEDULED_WORKSPACE_CAP } from "@/lib/commercial/schedule";
import { getWorkspaceEntitlements } from "@/lib/billing/entitlements";
import { hasFeature } from "@/lib/billing/plans";
import { executeWorkflow, type RunnableWorkflow } from "@/lib/commercial/workflow-runner";
import type { WorkflowActionKind, WorkflowTrigger } from "@/lib/commercial/engine";

export interface ScheduleSummary {
  considered: number;
  evaluated: number;
  skippedAlreadyRan: number;
  skippedPlan: number;
  skippedInactive: number;
  truncated: boolean;
  created: number;
  pending: number;
  failed: number;
  errors: number;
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

function asWorkflow(row: Record<string, unknown>): RunnableWorkflow & { userId: string } {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    name: String(row.name ?? ""),
    trigger_kind: asTrigger(row.trigger_kind),
    action_kind: row.action_kind === "flag_review" ? "flag_review" : "create_task",
    threshold_days: Number(row.threshold_days ?? 14),
    requires_approval: row.requires_approval !== false,
    is_active: row.is_active !== false,
  };
}

/**
 * Daily evaluation. Idempotent per workspace local date via workflow_schedule_ticks.
 * Task creation stays idempotent via workflow_runs (workflow_id, dedupe_key) even if the tick table is missing.
 * Does not send email or take payment.
 */
export async function executeScheduledWorkflows(supabase: unknown, now = new Date()): Promise<ScheduleSummary> {
  const summary: ScheduleSummary = {
    considered: 0,
    evaluated: 0,
    skippedAlreadyRan: 0,
    skippedPlan: 0,
    skippedInactive: 0,
    truncated: false,
    created: 0,
    pending: 0,
    failed: 0,
    errors: 0,
  };
  const loaded = await commercialFrom(supabase, "workflows")
    .select("id,user_id,name,trigger_kind,action_kind,threshold_days,requires_approval,is_active")
    .eq("is_active", true)
    .limit(500);
  if (loaded.error) {
    if (isMissingRelation(loaded.error)) return summary;
    summary.errors += 1;
    return summary;
  }
  const workflows = asRows<Record<string, unknown>>(loaded.data).map(asWorkflow).filter((row) => row.is_active);
  const byUser = new Map<string, Array<RunnableWorkflow & { userId: string }>>();
  for (const workflow of workflows) {
    const list = byUser.get(workflow.userId) ?? [];
    list.push(workflow);
    byUser.set(workflow.userId, list);
  }
  const userIds = Array.from(byUser.keys()).sort();
  summary.considered = userIds.length;
  if (userIds.length > SCHEDULED_WORKSPACE_CAP) summary.truncated = true;

  for (const userId of userIds.slice(0, SCHEDULED_WORKSPACE_CAP)) {
    try {
      const entitlements = await getWorkspaceEntitlements(
        supabase as Parameters<typeof getWorkspaceEntitlements>[0],
        userId
      );
      if (!hasFeature(entitlements, "workflow_automation")) {
        summary.skippedPlan += 1;
        continue;
      }
      const profile = await commercialFrom(supabase, "business_profiles")
        .select("timezone")
        .eq("user_id", userId)
        .maybeSingle();
      const zone = asRow<Record<string, unknown>>(profile.data)?.timezone;
      const calendar = calendarDateInTimeZone(now, typeof zone === "string" && zone.trim() ? zone : "UTC");
      if (await tickExists(supabase, userId, calendar.date)) {
        summary.skippedAlreadyRan += 1;
        continue;
      }
      const mine = byUser.get(userId) ?? [];
      for (const workflow of mine) {
        const run = await executeWorkflow(supabase, userId, workflow, {
          today: calendar.date,
          source: "schedule",
          timeZone: calendar.timeZone,
        });
        summary.created += run.created;
        summary.pending += run.pending;
        summary.failed += run.failed;
      }
      await recordTick(supabase, userId, calendar.date, calendar.timeZone);
      summary.evaluated += 1;
    } catch {
      summary.errors += 1;
    }
  }
  return summary;
}

async function tickExists(supabase: unknown, userId: string, localDate: string): Promise<boolean> {
  const existing = await commercialFrom(supabase, "workflow_schedule_ticks")
    .select("local_date")
    .eq("user_id", userId)
    .eq("local_date", localDate)
    .maybeSingle();
  if (existing.error) return false;
  return asDate(asRow<Record<string, unknown>>(existing.data)?.local_date) === localDate;
}

async function recordTick(supabase: unknown, userId: string, localDate: string, timeZone: string): Promise<void> {
  const inserted = await commercialFrom(supabase, "workflow_schedule_ticks").insert({
    user_id: userId,
    local_date: localDate,
    time_zone: timeZone,
  });
  if (inserted.error && !isUniqueViolation(inserted.error) && !isMissingRelation(inserted.error)) {
    throw new Error("tick");
  }
}

export type { WorkflowActionKind };
