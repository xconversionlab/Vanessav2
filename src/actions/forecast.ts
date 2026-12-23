"use server";

import { revalidatePath } from "next/cache";
import { asDate, asNumber, asRows, commercialFrom, isMissingRelation } from "@/lib/commercial/db";
import { decimalToCents, projectAgainstTarget, type ForecastDeal, type ForecastProjection } from "@/lib/commercial/engine";
import { targetSchema } from "@/lib/commercial/schema";
import { migrationHint, requireCommercial } from "@/lib/commercial/session";
import { fail, ok, type ActionResult } from "@/lib/utils/errors";

export interface TargetRecord {
  id: string;
  label: string;
  currency: string;
  period_start: string;
  period_end: string;
  target_cents: number;
}

export interface TargetProjection extends TargetRecord {
  projection: ForecastProjection;
}

export async function getForecast(): Promise<ActionResult<TargetProjection[]>> {
  const gate = await requireCommercial("revenue_forecasting");
  if (!gate.ok) return gate.error;
  const targets = await commercialFrom(gate.supabase, "sales_targets")
    .select("*")
    .eq("user_id", gate.userId)
    .order("period_start", { ascending: false })
    .limit(20);
  if (targets.error) {
    if (isMissingRelation(targets.error)) return fail(migrationHint("forecasting"), "DATABASE_ERROR");
    return fail("Couldn't load sales targets.", "DATABASE_ERROR");
  }
  const deals = await loadForecastDeals(gate.supabase, gate.userId);
  if (!deals.success) return deals;
  const rows = asRows<Record<string, unknown>>(targets.data).map((row) => {
    const target: TargetRecord = {
      id: String(row.id),
      label: String(row.label ?? ""),
      currency: String(row.currency ?? "USD"),
      period_start: asDate(row.period_start) ?? "",
      period_end: asDate(row.period_end) ?? "",
      target_cents: asNumber(row.target_cents),
    };
    return {
      ...target,
      projection: projectAgainstTarget(deals.data, {
        currency: target.currency,
        periodStart: target.period_start,
        periodEnd: target.period_end,
        targetCents: target.target_cents,
      }),
    };
  });
  return ok(rows);
}

export async function saveTarget(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = targetSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the target", "VALIDATION_ERROR");
  const gate = await requireCommercial("revenue_forecasting");
  if (!gate.ok) return gate.error;
  let targetCents = 0;
  try {
    targetCents = decimalToCents(parsed.data.targetAmount);
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Check the target amount.", "VALIDATION_ERROR");
  }
  const inserted = await commercialFrom(gate.supabase, "sales_targets")
    .insert({
      user_id: gate.userId,
      label: parsed.data.label,
      currency: parsed.data.currency,
      period_start: parsed.data.periodStart,
      period_end: parsed.data.periodEnd,
      target_cents: targetCents,
    })
    .select("id")
    .single();
  if (inserted.error || !inserted.data?.id) {
    if (isMissingRelation(inserted.error)) return fail(migrationHint("forecasting"), "DATABASE_ERROR");
    return fail("Couldn't save the target.", "DATABASE_ERROR");
  }
  revalidatePath("/forecast");
  return ok({ id: String(inserted.data.id) });
}

export async function deleteTarget(id: string): Promise<ActionResult<{ id: string }>> {
  const gate = await requireCommercial("revenue_forecasting");
  if (!gate.ok) return gate.error;
  const deleted = await commercialFrom(gate.supabase, "sales_targets").delete().eq("id", id).eq("user_id", gate.userId);
  if (deleted.error) return fail("Couldn't delete the target.", "DATABASE_ERROR");
  revalidatePath("/forecast");
  return ok({ id });
}

async function loadForecastDeals(supabase: unknown, userId: string): Promise<ActionResult<ForecastDeal[]>> {
  const result = await commercialFrom(supabase, "deals")
    .select("id,amount,currency,probability,status,expected_close_date,won_at,is_active")
    .eq("user_id", userId)
    .eq("is_active", true)
    .limit(500);
  if (result.error) return fail("Couldn't read deals for the forecast.", "DATABASE_ERROR");
  const deals: ForecastDeal[] = asRows<Record<string, unknown>>(result.data)
    .filter((row) => row.status === "open" || row.status === "won" || row.status === "lost")
    .map((row) => ({
      id: String(row.id),
      amount: asNumber(row.amount),
      currency: String(row.currency ?? "USD"),
      probability: asNumber(row.probability),
      status: row.status as ForecastDeal["status"],
      expectedClose: asDate(row.expected_close_date),
      wonOn: asDate(row.won_at),
    }));
  return ok(deals);
}
