"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { commercialFrom, asRow, asRows, isMissingColumn, isMissingRelation, isUniqueViolation } from "@/lib/commercial/db";
import {
  decimalToCents,
  lineCentsFromParts,
  nextQuoteNumber,
  totalsFromPrepared,
  utcToday,
  type QuoteLineComputed,
} from "@/lib/commercial/engine";
import { normalizeLine, normalizeProposal, type ProposalLineRecord, type ProposalRecord } from "@/lib/commercial/records";
import { proposalInputSchema } from "@/lib/commercial/schema";
import { blankToNull, migrationHint, requireCommercial } from "@/lib/commercial/session";
import { fail, ok, type ActionResult } from "@/lib/utils/errors";

function newToken(): string {
  return randomBytes(32).toString("hex");
}

function touch(dealId: string | null) {
  revalidatePath("/proposals");
  revalidatePath("/deals");
  if (dealId) revalidatePath(`/deals/${dealId}`);
}

export async function listProposals(): Promise<ActionResult<ProposalRecord[]>> {
  const gate = await requireCommercial("commercial_proposals");
  if (!gate.ok) return gate.error;
  const result = await commercialFrom(gate.supabase, "proposals")
    .select("*")
    .eq("user_id", gate.userId)
    .order("created_at", { ascending: false })
    .limit(200);
  if (result.error) {
    if (isMissingRelation(result.error)) return fail(migrationHint("quotations"), "DATABASE_ERROR");
    return fail("Couldn't load quotations.", "DATABASE_ERROR");
  }
  return ok(asRows<Record<string, unknown>>(result.data).map(normalizeProposal));
}

export async function getProposal(
  id: string
): Promise<ActionResult<{ proposal: ProposalRecord; lines: ProposalLineRecord[] }>> {
  const gate = await requireCommercial("commercial_proposals");
  if (!gate.ok) return gate.error;
  const proposal = await commercialFrom(gate.supabase, "proposals")
    .select("*")
    .eq("id", id)
    .eq("user_id", gate.userId)
    .maybeSingle();
  if (proposal.error) {
    if (isMissingRelation(proposal.error)) return fail(migrationHint("quotations"), "DATABASE_ERROR");
    return fail("Couldn't load that quotation.", "DATABASE_ERROR");
  }
  const row = asRow<Record<string, unknown>>(proposal.data);
  if (!row) return fail("Quotation not found.", "NOT_FOUND");
  const lines = await commercialFrom(gate.supabase, "proposal_lines")
    .select("*")
    .eq("proposal_id", id)
    .eq("user_id", gate.userId)
    .order("sort_order", { ascending: true });
  if (lines.error) return fail("Couldn't load quotation lines.", "DATABASE_ERROR");
  return ok({
    proposal: normalizeProposal(row),
    lines: asRows<Record<string, unknown>>(lines.data).map(normalizeLine),
  });
}

export async function createProposal(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = proposalInputSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the quotation", "VALIDATION_ERROR");
  const gate = await requireCommercial("commercial_proposals");
  if (!gate.ok) return gate.error;

  const dealId = blankToNull(parsed.data.dealId);
  let companyId: string | null = null;
  let contactId: string | null = null;
  if (dealId) {
    const deal = await commercialFrom(gate.supabase, "deals")
      .select("id,company_id,contact_id")
      .eq("id", dealId)
      .eq("user_id", gate.userId)
      .maybeSingle();
    if (deal.error || !deal.data) return fail("That deal is not in your workspace.", "NOT_FOUND");
    companyId = typeof deal.data.company_id === "string" ? deal.data.company_id : null;
    contactId = typeof deal.data.contact_id === "string" ? deal.data.contact_id : null;
  }

  let prepared: QuoteLineComputed[];
  let totals;
  try {
    prepared = parsed.data.lines.map((line) => ({
      description: line.description.trim(),
      quantity: Number(line.quantity),
      unitPriceCents: decimalToCents(line.unitPrice),
      lineCents: lineCentsFromParts(line.quantity, line.unitPrice),
    }));
    const discountValue =
      parsed.data.discountKind === "amount" ? decimalToCents(parsed.data.discountValue) : Number(parsed.data.discountValue);
    totals = totalsFromPrepared(prepared, Number(parsed.data.taxRate), parsed.data.discountKind, discountValue);
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Check the quotation figures.", "VALIDATION_ERROR");
  }

  const year = Number(utcToday().slice(0, 4));
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const existing = await commercialFrom(gate.supabase, "proposals")
      .select("number")
      .eq("user_id", gate.userId)
      .like("number", `Q-${year}-%`)
      .limit(500);
    if (existing.error) {
      if (isMissingRelation(existing.error)) return fail(migrationHint("quotations"), "DATABASE_ERROR");
      return fail("Couldn't reserve a quotation number.", "DATABASE_ERROR");
    }
    const number = nextQuoteNumber(
      asRows<{ number: string }>(existing.data).map((row) => String(row.number)),
      year
    );
    const inserted = await commercialFrom(gate.supabase, "proposals")
      .insert({
        user_id: gate.userId,
        deal_id: dealId,
        company_id: companyId,
        contact_id: contactId,
        number,
        revision_number: 1,
        title: parsed.data.title,
        status: "draft",
        currency: parsed.data.currency,
        tax_rate: Number(parsed.data.taxRate),
        discount_kind: parsed.data.discountKind,
        discount_value: parsed.data.discountKind === "none" ? 0 : Number(parsed.data.discountValue),
        subtotal_cents: totals.subtotalCents,
        discount_cents: totals.discountCents,
        tax_cents: totals.taxCents,
        total_cents: totals.totalCents,
        valid_until: blankToNull(parsed.data.validUntil),
        notes: blankToNull(parsed.data.notes),
        share_token: newToken(),
      })
      .select("id")
      .single();
    if (inserted.error || !inserted.data?.id) {
      if (isUniqueViolation(inserted.error) && attempt < 2) continue;
      if (isMissingRelation(inserted.error)) return fail(migrationHint("quotations"), "DATABASE_ERROR");
      return fail("Couldn't save the quotation.", "DATABASE_ERROR");
    }
    const id = String(inserted.data.id);
    const lines = await commercialFrom(gate.supabase, "proposal_lines").insert(
      prepared.map((line, index) => ({
        user_id: gate.userId,
        proposal_id: id,
        sort_order: index + 1,
        description: line.description,
        quantity: line.quantity,
        unit_price_cents: line.unitPriceCents,
        line_cents: line.lineCents,
      }))
    );
    if (lines.error) {
      await commercialFrom(gate.supabase, "proposals").delete().eq("id", id).eq("user_id", gate.userId);
      return fail("Couldn't save the quotation lines.", "DATABASE_ERROR");
    }
    touch(dealId);
    return ok({ id });
  }
  return fail("Couldn't reserve a quotation number.", "DATABASE_ERROR");
}

export async function sendProposal(id: string): Promise<ActionResult<{ id: string }>> {
  const gate = await requireCommercial("commercial_proposals");
  if (!gate.ok) return gate.error;
  const current = await getOwned(gate.supabase, gate.userId, id);
  if (!current) return fail("Quotation not found.", "NOT_FOUND");
  if (current.status !== "draft") return fail("Only a draft can be marked sent.", "VALIDATION_ERROR");
  const updated = await commercialFrom(gate.supabase, "proposals")
    .update({ status: "sent", sent_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", gate.userId)
    .eq("status", "draft");
  if (updated.error) return fail("Couldn't mark the quotation sent.", "DATABASE_ERROR");
  touch(current.deal_id);
  return ok({ id });
}

export async function reviseProposal(id: string): Promise<ActionResult<{ id: string }>> {
  const gate = await requireCommercial("commercial_proposals");
  if (!gate.ok) return gate.error;
  const current = await getProposal(id);
  if (!current.success) return current;
  const parent = current.data.proposal;
  if (parent.status === "superseded") return fail("This revision was already replaced.", "VALIDATION_ERROR");
  const year = Number(utcToday().slice(0, 4));
  const existing = await commercialFrom(gate.supabase, "proposals")
    .select("number")
    .eq("user_id", gate.userId)
    .like("number", `Q-${year}-%`)
    .limit(500);
  if (existing.error) return fail("Couldn't reserve a quotation number.", "DATABASE_ERROR");
  const number = nextQuoteNumber(
    asRows<{ number: string }>(existing.data).map((row) => String(row.number)),
    year
  );
  const inserted = await commercialFrom(gate.supabase, "proposals")
    .insert({
      user_id: gate.userId,
      deal_id: parent.deal_id,
      company_id: parent.company_id,
      contact_id: parent.contact_id,
      number,
      revision_number: parent.revision_number + 1,
      revision_of: parent.id,
      title: parent.title,
      status: "draft",
      currency: parent.currency,
      tax_rate: parent.tax_rate,
      discount_kind: parent.discount_kind,
      discount_value: parent.discount_kind === "none" ? 0 : parent.discount_value,
      subtotal_cents: parent.subtotal_cents,
      discount_cents: parent.discount_cents,
      tax_cents: parent.tax_cents,
      total_cents: parent.total_cents,
      valid_until: parent.valid_until,
      notes: parent.notes,
      share_token: newToken(),
    })
    .select("id")
    .single();
  if (inserted.error || !inserted.data?.id) return fail("Couldn't create the revision.", "DATABASE_ERROR");
  const newId = String(inserted.data.id);
  if (current.data.lines.length > 0) {
    const lines = await commercialFrom(gate.supabase, "proposal_lines").insert(
      current.data.lines.map((line) => ({
        user_id: gate.userId,
        proposal_id: newId,
        sort_order: line.sort_order,
        description: line.description,
        quantity: line.quantity,
        unit_price_cents: line.unit_price_cents,
        line_cents: line.line_cents,
      }))
    );
    if (lines.error) {
      await commercialFrom(gate.supabase, "proposals").delete().eq("id", newId).eq("user_id", gate.userId);
      return fail("Couldn't copy the quotation lines.", "DATABASE_ERROR");
    }
  }
  if (parent.status === "draft" || parent.status === "sent") {
    await commercialFrom(gate.supabase, "proposals")
      .update({ status: "superseded" })
      .eq("id", parent.id)
      .eq("user_id", gate.userId)
      .in("status", ["draft", "sent"]);
  }
  touch(parent.deal_id);
  revalidatePath(`/proposals/${newId}`);
  return ok({ id: newId });
}

async function getOwned(
  supabase: unknown,
  userId: string,
  id: string
): Promise<ProposalRecord | null> {
  const proposal = await commercialFrom(supabase, "proposals")
    .select("*")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  const row = asRow<Record<string, unknown>>(proposal.data);
  return row ? normalizeProposal(row) : null;
}

export async function setProposalClientAccess(
  id: string,
  enabled: boolean
): Promise<ActionResult<{ mode: "disabled" | "enabled" | "rotated" }>> {
  const gate = await requireCommercial("commercial_proposals");
  if (!gate.ok) return gate.error;
  const current = await getOwned(gate.supabase, gate.userId, id);
  if (!current) return fail("Quotation not found.", "NOT_FOUND");
  const token = newToken();
  if (!enabled) {
    const revoked = await commercialFrom(gate.supabase, "proposals")
      .update({ share_revoked_at: new Date().toISOString() })
      .eq("id", id)
      .eq("user_id", gate.userId);
    if (revoked.error && isMissingColumn(revoked.error)) {
      const rotated = await commercialFrom(gate.supabase, "proposals")
        .update({ share_token: token })
        .eq("id", id)
        .eq("user_id", gate.userId);
      if (rotated.error) return fail("Couldn't invalidate the client link.", "DATABASE_ERROR");
      touch(current.deal_id);
      revalidatePath(`/proposals/${id}`);
      return ok({ mode: "rotated" });
    }
    if (revoked.error) return fail("Couldn't turn off the client link.", "DATABASE_ERROR");
    touch(current.deal_id);
    revalidatePath(`/proposals/${id}`);
    return ok({ mode: "disabled" });
  }
  const restored = await commercialFrom(gate.supabase, "proposals")
    .update({ share_token: token, share_revoked_at: null })
    .eq("id", id)
    .eq("user_id", gate.userId);
  if (restored.error && isMissingColumn(restored.error)) {
    const rotated = await commercialFrom(gate.supabase, "proposals")
      .update({ share_token: token })
      .eq("id", id)
      .eq("user_id", gate.userId);
    if (rotated.error) return fail("Couldn't issue a new client link.", "DATABASE_ERROR");
    touch(current.deal_id);
    revalidatePath(`/proposals/${id}`);
    return ok({ mode: "rotated" });
  }
  if (restored.error) return fail("Couldn't turn the client link back on.", "DATABASE_ERROR");
  touch(current.deal_id);
  revalidatePath(`/proposals/${id}`);
  return ok({ mode: "enabled" });
}
