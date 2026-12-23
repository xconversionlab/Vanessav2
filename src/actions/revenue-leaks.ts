"use server";

import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { fail, ok, type ActionResult } from "@/lib/utils/errors";
import { RESCUE_THRESHOLD_DAYS } from "@/lib/sales/signals";

export interface NextBestAction {
  id: string;
  priority: number; // 1 = highest
  type: "overdue_followup" | "stale_opportunity" | "open_promise" | "meeting_prep" | "data_health";
  title: string;
  reason: string;
  entityType: "company" | "contact" | "deal" | "meeting" | "action_item" | "promise";
  entityId: string;
  href: string;
  daysOverdue?: number;
}

export interface RevenueLeakSummary {
  totalLeaks: number;
  estimatedImpact: string; // honest description, no fabricated numbers
  actions: NextBestAction[];
  dataHealthIssues: number;
}

/** Deterministic, no-AI Revenue Leak Detector + Next Best Action Engine.
 * Prioritizes real overdue work, stale stages, and open commitments.
 * Never invents revenue figures.
 */
export async function getRevenueLeaks(): Promise<ActionResult<RevenueLeakSummary>> {
  const auth = await requireAuthenticatedUser();
  if (!auth) return fail("Workspace session unavailable", "UNAUTHORIZED");
  const { supabase, user } = auth;
  const now = new Date();
  const cutoff = new Date(now.getTime() - RESCUE_THRESHOLD_DAYS * 86_400_000).toISOString();

  const actions: NextBestAction[] = [];

  // 1. Overdue action items / follow-ups
  const { data: overdueItems } = await supabase
    .from("action_items")
    .select("id,title,due_date,company_id,contact_id,deal_id,status")
    .eq("user_id", user.id)
    .in("status", ["pending", "overdue"])
    .lt("due_date", now.toISOString())
    .order("due_date", { ascending: true })
    .limit(15);

  for (const item of overdueItems ?? []) {
    const days = item.due_date
      ? Math.max(0, Math.floor((now.getTime() - new Date(item.due_date).getTime()) / 86_400_000))
      : 0;
    actions.push({
      id: `action-${item.id}`,
      priority: 1,
      type: "overdue_followup",
      title: item.title || "Overdue follow-up",
      reason: `Follow-up is ${days} day${days === 1 ? "" : "s"} overdue. Completing it protects pipeline momentum.`,
      entityType: item.deal_id ? "deal" : item.company_id ? "company" : "action_item",
      entityId: item.deal_id || item.company_id || item.id,
      href: item.deal_id ? `/deals/${item.deal_id}` : item.company_id ? `/companies/${item.company_id}` : "/activities",
      daysOverdue: days,
    });
  }

  // 2. Stale opportunities (companies in advanced stages with old stage_changed_at)
  const { data: staleCompanies } = await supabase
    .from("companies")
    .select("id,name,lead_stage,stage_changed_at")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .in("lead_stage", ["engaged", "qualified", "proposal_sent", "negotiating"])
    .lte("stage_changed_at", cutoff)
    .order("stage_changed_at", { ascending: true })
    .limit(10);

  for (const c of staleCompanies ?? []) {
    const days = c.stage_changed_at
      ? Math.floor((now.getTime() - new Date(c.stage_changed_at).getTime()) / 86_400_000)
      : RESCUE_THRESHOLD_DAYS;
    actions.push({
      id: `stale-${c.id}`,
      priority: 2,
      type: "stale_opportunity",
      title: `${c.name} stuck in ${c.lead_stage}`,
      reason: `No stage movement for ${days} days. Risk of silent loss.`,
      entityType: "company",
      entityId: c.id,
      href: `/companies/${c.id}`,
      daysOverdue: days,
    });
  }

  // 3. Open promises past due
  const { data: openPromises } = await supabase
    .from("promises")
    .select("id,text,due_date,status,company_id")
    .eq("user_id", user.id)
    .eq("status", "open")
    .lt("due_date", now.toISOString())
    .order("due_date", { ascending: true })
    .limit(8);

  for (const p of openPromises ?? []) {
    actions.push({
      id: `promise-${p.id}`,
      priority: 2,
      type: "open_promise",
      title: "Open commitment overdue",
      reason: p.text?.slice(0, 120) || "A commitment you or the customer made is past due.",
      entityType: "promise",
      entityId: p.id,
      href: p.company_id ? `/companies/${p.company_id}` : "/activities?tab=promises",
    });
  }

  // Sort by priority then days
  actions.sort((a, b) => a.priority - b.priority || (b.daysOverdue ?? 0) - (a.daysOverdue ?? 0));

  const summary: RevenueLeakSummary = {
    totalLeaks: actions.length,
    estimatedImpact: actions.length === 0
      ? "No detectable revenue leaks based on overdue follow-ups, stale stages, or open promises."
      : `${actions.length} high-priority items that can be addressed to protect and accelerate revenue.`,
    actions: actions.slice(0, 12),
    dataHealthIssues: 0, // placeholder; extend later
  };

  return ok(summary);
}
