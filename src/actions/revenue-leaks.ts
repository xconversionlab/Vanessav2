"use server";

import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { fail, ok, type ActionResult } from "@/lib/utils/errors";
import { RESCUE_THRESHOLD_DAYS } from "@/lib/sales/signals";
import {
  calendarDate,
  rankNextActions,
  weightedOpenForecast,
  type CurrencyForecast,
  type NextBestAction,
} from "@/lib/revenue/priorities";

export type { NextBestAction };

export interface RevenueLeakSummary {
  totalLeaks: number;
  summary: string;
  actions: NextBestAction[];
  forecast: CurrencyForecast[];
  forecastNote: string;
}

const SAMPLE = 80;

/** Saved records only. Overdue means the due date is before today in UTC. */
export async function getRevenueLeaks(): Promise<ActionResult<RevenueLeakSummary>> {
  const auth = await requireAuthenticatedUser();
  if (!auth) return fail("Workspace session unavailable", "UNAUTHORIZED");
  const { supabase, user } = auth;
  const now = new Date();
  const today = calendarDate(now);
  const cutoff = new Date(now.getTime() - RESCUE_THRESHOLD_DAYS * 86_400_000).toISOString();

  const [followUps, promises, companies, staleDeals, lateDeals, openDeals] = await Promise.all([
    supabase
      .from("action_items")
      .select("id,title,due_date,company_id,deal_id")
      .eq("user_id", user.id)
      .in("status", ["pending", "overdue"])
      .not("due_date", "is", null)
      .lt("due_date", today)
      .order("due_date", { ascending: true })
      .limit(SAMPLE),
    supabase
      .from("promises")
      .select("id,text,due_date,company_id,deal_id")
      .eq("user_id", user.id)
      .eq("status", "outstanding")
      .not("due_date", "is", null)
      .lt("due_date", today)
      .order("due_date", { ascending: true })
      .limit(SAMPLE),
    supabase
      .from("companies")
      .select("id,name,lead_stage,stage_changed_at")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .in("lead_stage", ["engaged", "qualified", "proposal_sent", "negotiating"])
      .lte("stage_changed_at", cutoff)
      .order("stage_changed_at", { ascending: true })
      .limit(SAMPLE),
    supabase
      .from("deals")
      .select("id,title,amount,currency,probability,stage_changed_at,expected_close_date")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .eq("status", "open")
      .lte("stage_changed_at", cutoff)
      .order("stage_changed_at", { ascending: true })
      .limit(SAMPLE),
    supabase
      .from("deals")
      .select("id,title,amount,currency,probability,stage_changed_at,expected_close_date")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .eq("status", "open")
      .not("expected_close_date", "is", null)
      .lt("expected_close_date", today)
      .order("expected_close_date", { ascending: true })
      .limit(SAMPLE),
    supabase
      .from("deals")
      .select("amount,currency,probability")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .eq("status", "open")
      .limit(200),
  ]);

  const failed = [followUps, promises, companies, staleDeals, lateDeals, openDeals].find((r) => r.error);
  if (failed?.error) return fail("Revenue signals are temporarily unavailable", "DATABASE_ERROR");

  const dealMap = new Map<string, {
    id: string;
    title: string;
    amount: number;
    currency: string;
    probability: number;
    stageChangedAt: string | null;
    expectedCloseDate: string | null;
  }>();
  for (const row of [...(staleDeals.data ?? []), ...(lateDeals.data ?? [])]) {
    dealMap.set(row.id, {
      id: row.id,
      title: row.title,
      amount: Number(row.amount) || 0,
      currency: row.currency,
      probability: Number(row.probability) || 0,
      stageChangedAt: row.stage_changed_at,
      expectedCloseDate: row.expected_close_date,
    });
  }

  const actions = rankNextActions(
    {
      followUps: (followUps.data ?? []).map((row) => ({
        id: row.id,
        title: row.title,
        dueDate: row.due_date,
        companyId: row.company_id,
        dealId: row.deal_id,
      })),
      promises: (promises.data ?? []).map((row) => ({
        id: row.id,
        text: row.text,
        dueDate: row.due_date,
        companyId: row.company_id,
        dealId: row.deal_id,
      })),
      companies: (companies.data ?? []).map((row) => ({
        id: row.id,
        name: row.name,
        stage: row.lead_stage,
        stageChangedAt: row.stage_changed_at,
      })),
      deals: [...dealMap.values()],
    },
    today,
  );

  const forecast = weightedOpenForecast(
    (openDeals.data ?? []).map((row) => ({
      amount: Number(row.amount) || 0,
      currency: row.currency,
      probability: Number(row.probability) || 0,
    })),
  );

  return ok({
    totalLeaks: actions.length,
    summary:
      actions.length === 0
        ? "No overdue follow-ups, past-due commitments, or stale open stages in the current sample."
        : `${actions.length} saved records need a decision. Each reason comes from a date already stored on the record.`,
    actions: actions.slice(0, 20),
    forecast,
    forecastNote:
      forecast.length === 0
        ? "No open deals to weight."
        : "Weighted total is open amount × the probability saved on each deal. Currencies are not converted.",
  });
}
