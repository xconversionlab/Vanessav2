"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { asDate, asNumber, asRow, asRows, blankToNull, commercialFrom } from "@/lib/commercial/db";
import { acceptanceDecision, utcToday } from "@/lib/commercial/engine";
import { shareResponseSchema, shareTokenSchema } from "@/lib/commercial/schema";
import { fail, ok, type ActionResult } from "@/lib/utils/errors";

export interface PublicLine {
  description: string;
  quantity: number;
  unitPriceCents: number;
  lineCents: number;
}

export interface PublicProposal {
  number: string;
  title: string;
  status: string;
  currency: string;
  taxRate: number;
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
  validUntil: string | null;
  notes: string | null;
  clientName: string | null;
  sellerName: string;
  lines: PublicLine[];
  canRespond: boolean;
}

export interface PublicRoomItem {
  kind: string;
  title: string;
  body: string | null;
  proposal: { number: string; title: string; status: string; totalCents: number; currency: string } | null;
}

export interface PublicRoom {
  title: string;
  intro: string | null;
  sellerName: string;
  items: PublicRoomItem[];
}

function adminOrNull() {
  try {
    return createAdminClient();
  } catch {
    return null;
  }
}

export async function getSharedProposal(token: string): Promise<ActionResult<PublicProposal>> {
  const parsed = shareTokenSchema.safeParse(token);
  if (!parsed.success) return fail("This link is not valid.", "NOT_FOUND");
  const admin = adminOrNull();
  if (!admin) return fail("Client links are not configured on this server.", "DATABASE_ERROR");
  const proposal = await commercialFrom(admin, "proposals")
    .select("*")
    .eq("share_token", parsed.data)
    .maybeSingle();
  const row = asRow<Record<string, unknown>>(proposal.data);
  if (proposal.error || !row || row.share_token !== parsed.data) return fail("This link is not valid.", "NOT_FOUND");
  const lines = await commercialFrom(admin, "proposal_lines")
    .select("description,quantity,unit_price_cents,line_cents,sort_order")
    .eq("proposal_id", row.id)
    .eq("user_id", row.user_id)
    .order("sort_order", { ascending: true });
  const seller = await sellerName(admin, String(row.user_id));
  const status = String(row.status ?? "draft");
  return ok({
    number: String(row.number ?? ""),
    title: String(row.title ?? ""),
    status,
    currency: String(row.currency ?? "USD"),
    taxRate: asNumber(row.tax_rate),
    subtotalCents: asNumber(row.subtotal_cents),
    discountCents: asNumber(row.discount_cents),
    taxCents: asNumber(row.tax_cents),
    totalCents: asNumber(row.total_cents),
    validUntil: asDate(row.valid_until),
    notes: typeof row.notes === "string" ? row.notes : null,
    clientName: typeof row.client_name === "string" ? row.client_name : null,
    sellerName: seller,
    lines: asRows<Record<string, unknown>>(lines.data).map((line) => ({
      description: String(line.description ?? ""),
      quantity: asNumber(line.quantity),
      unitPriceCents: asNumber(line.unit_price_cents),
      lineCents: asNumber(line.line_cents),
    })),
    canRespond: status === "sent" && (!asDate(row.valid_until) || (asDate(row.valid_until) ?? "") >= utcToday()),
  });
}

export async function respondToSharedProposal(
  input: unknown
): Promise<ActionResult<{ status: "accepted" | "declined"; already?: boolean }>> {
  const parsed = shareResponseSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "This link is not valid.", "VALIDATION_ERROR");
  const admin = adminOrNull();
  if (!admin) return fail("Client links are not configured on this server.", "DATABASE_ERROR");
  const proposal = await commercialFrom(admin, "proposals")
    .select("id,user_id,deal_id,number,status,valid_until,share_token")
    .eq("share_token", parsed.data.token)
    .maybeSingle();
  const row = asRow<Record<string, unknown>>(proposal.data);
  if (proposal.error || !row || row.share_token !== parsed.data.token) {
    return fail("This link is not valid.", "NOT_FOUND");
  }
  const status = String(row.status ?? "");
  if (status === "accepted" && parsed.data.decision === "accept") return ok({ status: "accepted", already: true });
  if (status === "declined" && parsed.data.decision === "decline") return ok({ status: "declined", already: true });
  const decision = acceptanceDecision({
    status: status === "sent" ? "sent" : "draft",
    validUntil: asDate(row.valid_until),
    today: utcToday(),
    decision: parsed.data.decision,
  });
  if (status !== "sent") return fail("Only a sent quotation can be accepted or declined.", "VALIDATION_ERROR");
  if (!decision.ok) return fail(decision.reason, "VALIDATION_ERROR");

  const now = new Date().toISOString();
  const clientName = blankToNull(parsed.data.clientName);
  const patch =
    parsed.data.decision === "accept"
      ? { status: "accepted", accepted_at: now, client_name: clientName }
      : { status: "declined", declined_at: now, client_name: clientName };
  const updated = await commercialFrom(admin, "proposals")
    .update(patch)
    .eq("id", row.id)
    .eq("user_id", row.user_id)
    .eq("status", "sent")
    .select("id")
    .maybeSingle();
  if (updated.error || !updated.data) {
    return fail("This quotation could not be updated. It may already have been answered.", "DATABASE_ERROR");
  }

  if (typeof row.deal_id === "string") {
    const who = clientName ? ` by ${clientName}` : "";
    const nextStep =
      parsed.data.decision === "accept"
        ? `Quotation ${String(row.number)} was accepted${who}. Confirm the order before marking the deal won.`
        : `Quotation ${String(row.number)} was declined${who}.`;
    await commercialFrom(admin, "deals")
      .update({ next_step: nextStep })
      .eq("id", row.deal_id)
      .eq("user_id", row.user_id);
  }
  return ok({ status: parsed.data.decision === "accept" ? "accepted" : "declined" });
}

export async function getSharedRoom(token: string): Promise<ActionResult<PublicRoom>> {
  const parsed = shareTokenSchema.safeParse(token);
  if (!parsed.success) return fail("This link is not valid.", "NOT_FOUND");
  const admin = adminOrNull();
  if (!admin) return fail("Client links are not configured on this server.", "DATABASE_ERROR");
  const room = await commercialFrom(admin, "deal_rooms")
    .select("id,user_id,title,intro,status,share_token")
    .eq("share_token", parsed.data)
    .maybeSingle();
  const row = asRow<Record<string, unknown>>(room.data);
  if (room.error || !row || row.share_token !== parsed.data || row.status !== "shared") {
    return fail("This room is not available.", "NOT_FOUND");
  }
  const items = await commercialFrom(admin, "deal_room_items")
    .select("kind,title,body,proposal_id,sort_order")
    .eq("room_id", row.id)
    .eq("user_id", row.user_id)
    .order("sort_order", { ascending: true });
  const publicItems: PublicRoomItem[] = [];
  for (const item of asRows<Record<string, unknown>>(items.data)) {
    let proposal: PublicRoomItem["proposal"] = null;
    if (item.kind === "proposal" && typeof item.proposal_id === "string") {
      const linked = await commercialFrom(admin, "proposals")
        .select("number,title,status,total_cents,currency")
        .eq("id", item.proposal_id)
        .eq("user_id", row.user_id)
        .maybeSingle();
      const quote = asRow<Record<string, unknown>>(linked.data);
      if (quote && quote.status !== "draft" && quote.status !== "superseded") {
        proposal = {
          number: String(quote.number ?? ""),
          title: String(quote.title ?? ""),
          status: String(quote.status ?? ""),
          totalCents: asNumber(quote.total_cents),
          currency: String(quote.currency ?? "USD"),
        };
      }
    }
    publicItems.push({
      kind: String(item.kind ?? "note"),
      title: String(item.title ?? ""),
      body: typeof item.body === "string" ? item.body : null,
      proposal,
    });
  }
  return ok({
    title: String(row.title ?? "Deal room"),
    intro: typeof row.intro === "string" ? row.intro : null,
    sellerName: await sellerName(admin, String(row.user_id)),
    items: publicItems,
  });
}

async function sellerName(admin: unknown, userId: string): Promise<string> {
  const profile = await commercialFrom(admin, "business_profiles")
    .select("business_name")
    .eq("user_id", userId)
    .maybeSingle();
  const name = asRow<Record<string, unknown>>(profile.data)?.business_name;
  return typeof name === "string" && name.trim() ? name.trim() : "Quotation";
}
