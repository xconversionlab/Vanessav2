"use server";

import { revalidatePath } from "next/cache";
import { asDate, asNumber, asRow, asRows, commercialFrom, isMissingRelation } from "@/lib/commercial/db";
import { initialCommitmentStatus, quietCustomers, utcToday, type QuietCustomer } from "@/lib/commercial/engine";
import { commitmentSchema, commitmentStatusSchema } from "@/lib/commercial/schema";
import { blankToNull, migrationHint, requireCommercial } from "@/lib/commercial/session";
import { fail, ok, type ActionResult } from "@/lib/utils/errors";

export interface CommitmentRecord {
  id: string;
  company_id: string | null;
  deal_id: string | null;
  title: string;
  kind: "renewal" | "reactivation" | "repeat";
  status: "upcoming" | "due" | "won_again" | "lost" | "dismissed";
  renewal_date: string;
  amount: number | null;
  currency: string;
  notes: string | null;
}

function normalizeCommitment(row: Record<string, unknown>): CommitmentRecord {
  const kind = row.kind === "reactivation" || row.kind === "repeat" ? row.kind : "renewal";
  const status =
    row.status === "due" || row.status === "won_again" || row.status === "lost" || row.status === "dismissed"
      ? row.status
      : "upcoming";
  return {
    id: String(row.id),
    company_id: typeof row.company_id === "string" ? row.company_id : null,
    deal_id: typeof row.deal_id === "string" ? row.deal_id : null,
    title: String(row.title ?? ""),
    kind,
    status,
    renewal_date: asDate(row.renewal_date) ?? utcToday(),
    amount: row.amount === null || row.amount === undefined || row.amount === "" ? null : asNumber(row.amount),
    currency: String(row.currency ?? "USD"),
    notes: typeof row.notes === "string" ? row.notes : null,
  };
}

export async function getRetention(): Promise<
  ActionResult<{ commitments: CommitmentRecord[]; quiet: QuietCustomer[]; today: string }>
> {
  const gate = await requireCommercial("retention_intelligence");
  if (!gate.ok) return gate.error;
  const today = utcToday();
  const saved = await commercialFrom(gate.supabase, "customer_commitments")
    .select("*")
    .eq("user_id", gate.userId)
    .order("renewal_date", { ascending: true })
    .limit(200);
  if (saved.error) {
    if (isMissingRelation(saved.error)) return fail(migrationHint("renewals"), "DATABASE_ERROR");
    return fail("Couldn't load renewals.", "DATABASE_ERROR");
  }
  const deals = await commercialFrom(gate.supabase, "deals")
    .select("id,title,company_id,status,won_at,is_active")
    .eq("user_id", gate.userId)
    .eq("is_active", true)
    .limit(400);
  if (deals.error) return fail("Couldn't read deals for repeat-sales signals.", "DATABASE_ERROR");
  const rows = asRows<Record<string, unknown>>(deals.data);
  const companyIds = Array.from(
    new Set(rows.map((row) => (typeof row.company_id === "string" ? row.company_id : "")).filter(Boolean))
  );
  const names = new Map<string, string>();
  if (companyIds.length > 0) {
    const companies = await commercialFrom(gate.supabase, "companies")
      .select("id,name")
      .eq("user_id", gate.userId)
      .in("id", companyIds);
    for (const company of asRows<Record<string, unknown>>(companies.data)) {
      if (typeof company.id === "string") names.set(company.id, String(company.name ?? "Company"));
    }
  }
  const openCompanyIds = new Set(
    rows
      .filter((row) => row.status === "open" && typeof row.company_id === "string")
      .map((row) => String(row.company_id))
  );
  const quiet = quietCustomers({
    today,
    openCompanyIds,
    won: rows
      .filter((row) => row.status === "won")
      .map((row) => ({
        companyId: typeof row.company_id === "string" ? row.company_id : null,
        companyName: typeof row.company_id === "string" ? names.get(row.company_id) ?? "Company" : "No company",
        wonOn: asDate(row.won_at) ?? "",
        dealId: String(row.id),
        title: String(row.title ?? "Won deal"),
      })),
  });
  return ok({
    commitments: asRows<Record<string, unknown>>(saved.data).map(normalizeCommitment),
    quiet,
    today,
  });
}

export async function saveCommitment(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = commitmentSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the renewal", "VALIDATION_ERROR");
  const gate = await requireCommercial("retention_intelligence");
  if (!gate.ok) return gate.error;
  const companyId = blankToNull(parsed.data.companyId);
  const dealId = blankToNull(parsed.data.dealId);
  if (companyId) {
    const company = await commercialFrom(gate.supabase, "companies")
      .select("id")
      .eq("id", companyId)
      .eq("user_id", gate.userId)
      .maybeSingle();
    if (company.error || !company.data) return fail("That company is not in your workspace.", "NOT_FOUND");
  }
  if (dealId) {
    const deal = await commercialFrom(gate.supabase, "deals")
      .select("id")
      .eq("id", dealId)
      .eq("user_id", gate.userId)
      .maybeSingle();
    if (deal.error || !deal.data) return fail("That deal is not in your workspace.", "NOT_FOUND");
  }
  const amount = blankToNull(parsed.data.amount);
  const inserted = await commercialFrom(gate.supabase, "customer_commitments")
    .insert({
      user_id: gate.userId,
      company_id: companyId,
      deal_id: dealId,
      title: parsed.data.title,
      kind: parsed.data.kind,
      status: initialCommitmentStatus(parsed.data.renewalDate, utcToday()),
      renewal_date: parsed.data.renewalDate,
      amount: amount === null ? null : Number(amount),
      currency: parsed.data.currency,
      notes: blankToNull(parsed.data.notes),
    })
    .select("id")
    .single();
  if (inserted.error || !inserted.data?.id) {
    if (isMissingRelation(inserted.error)) return fail(migrationHint("renewals"), "DATABASE_ERROR");
    return fail("Couldn't save the renewal.", "DATABASE_ERROR");
  }
  revalidatePath("/retention");
  return ok({ id: String(inserted.data.id) });
}

export async function updateCommitmentStatus(id: string, status: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = commitmentStatusSchema.safeParse(status);
  if (!parsed.success) return fail("Choose a valid status.", "VALIDATION_ERROR");
  const gate = await requireCommercial("retention_intelligence");
  if (!gate.ok) return gate.error;
  const current = await commercialFrom(gate.supabase, "customer_commitments")
    .select("id")
    .eq("id", id)
    .eq("user_id", gate.userId)
    .maybeSingle();
  if (current.error || !asRow(current.data)) return fail("Renewal not found.", "NOT_FOUND");
  const updated = await commercialFrom(gate.supabase, "customer_commitments")
    .update({ status: parsed.data })
    .eq("id", id)
    .eq("user_id", gate.userId);
  if (updated.error) return fail("Couldn't update the renewal.", "DATABASE_ERROR");
  revalidatePath("/retention");
  return ok({ id });
}
