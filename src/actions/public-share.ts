"use server";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { asDate, asNumber, asRow, asRows, blankToNull, commercialFrom } from "@/lib/commercial/db";
import { acceptanceDecision } from "@/lib/commercial/engine";
import { calendarDateInTimeZone } from "@/lib/commercial/schedule";
import { consumeRateLimit, proposalShareDecision, roomShareDecision, SHARE_MAX_ATTEMPTS, SHARE_WINDOW_MS } from "@/lib/commercial/share-guard";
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
  responseNote: string | null;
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
  expiresOn: string | null;
}

const attemptBuckets = new Map<string, number[]>();

function adminOrNull() {
  try {
    return createAdminClient();
  } catch {
    return null;
  }
}

function tokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

async function allowPublicAttempt(token: string): Promise<string | null> {
  const now = Date.now();
  const key = tokenHash(token);
  const decision = consumeRateLimit(attemptBuckets.get(key) ?? [], now);
  if (attemptBuckets.size > 2000) {
    const oldest = attemptBuckets.keys().next().value;
    if (oldest) attemptBuckets.delete(oldest);
  }
  attemptBuckets.set(key, decision.stamps);
  if (!decision.allowed) {
    return `Too many attempts. Try this link again in ${decision.retryAfterSec} seconds.`;
  }
  try {
    const admin = adminOrNull();
    if (!admin) return null;
    const since = new Date(now - SHARE_WINDOW_MS).toISOString();
    const attempts = admin as unknown as {
      from: (table: string) => {
        select: (columns: string, options: { count: "exact"; head: true }) => {
          eq: (column: string, value: string) => {
            gte: (column: string, value: string) => Promise<{ count: number | null }>;
          };
        };
        insert: (row: { token_hash: string; ip_hash: string }) => Promise<unknown>;
        delete: () => {
          eq: (column: string, value: string) => {
            lt: (column: string, value: string) => Promise<unknown>;
          };
        };
      };
    };
    const existing = await attempts
      .from("public_share_attempts")
      .select("id", { count: "exact", head: true })
      .eq("token_hash", key)
      .gte("created_at", since);
    const count = typeof existing.count === "number" ? existing.count : 0;
    if (count >= SHARE_MAX_ATTEMPTS) {
      return "Too many attempts. Try this link again in a few minutes.";
    }
    let ip = "unknown";
    try {
      const requestHeaders = await headers();
      ip = requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() || requestHeaders.get("x-real-ip") || "unknown";
    } catch {
      ip = "unknown";
    }
    const ipHash = createHash("sha256").update(`${ip}|${key}`).digest("hex");
    await attempts.from("public_share_attempts").insert({ token_hash: key, ip_hash: ipHash });
    await attempts
      .from("public_share_attempts")
      .delete()
      .eq("token_hash", key)
      .lt("created_at", new Date(now - 24 * 60 * 60 * 1000).toISOString());
  } catch {
    // The table may not be migrated, and tests have no request scope.
    // The in-memory bucket still limits this server process.
  }
  return null;
}

export async function getSharedProposal(token: string): Promise<ActionResult<PublicProposal>> {
  const parsed = shareTokenSchema.safeParse(token);
  if (!parsed.success) return fail("This link is not valid.", "NOT_FOUND");
  const limited = await allowPublicAttempt(parsed.data);
  if (limited) return fail(limited, "VALIDATION_ERROR");
  const admin = adminOrNull();
  if (!admin) return fail("Client links are not configured on this server.", "DATABASE_ERROR");
  const proposal = await commercialFrom(admin, "proposals")
    .select("*")
    .eq("share_token", parsed.data)
    .maybeSingle();
  const row = asRow<Record<string, unknown>>(proposal.data);
  if (proposal.error || !row || row.share_token !== parsed.data) return fail("This link is not valid.", "NOT_FOUND");
  const seller = await sellerContext(admin, String(row.user_id));
  const decision = proposalShareDecision({
    status: String(row.status ?? "draft"),
    validUntil: asDate(row.valid_until),
    revokedAt: typeof row.share_revoked_at === "string" ? row.share_revoked_at : null,
    today: seller.today,
  });
  if (!decision.visible) return fail("This link is not valid.", "NOT_FOUND");
  const lines = await commercialFrom(admin, "proposal_lines")
    .select("description,quantity,unit_price_cents,line_cents,sort_order")
    .eq("proposal_id", row.id)
    .eq("user_id", row.user_id)
    .order("sort_order", { ascending: true });
  return ok({
    number: String(row.number ?? ""),
    title: String(row.title ?? ""),
    status: String(row.status ?? "draft"),
    currency: String(row.currency ?? "USD"),
    taxRate: asNumber(row.tax_rate),
    subtotalCents: asNumber(row.subtotal_cents),
    discountCents: asNumber(row.discount_cents),
    taxCents: asNumber(row.tax_cents),
    totalCents: asNumber(row.total_cents),
    validUntil: asDate(row.valid_until),
    notes: typeof row.notes === "string" ? row.notes : null,
    clientName: typeof row.client_name === "string" ? row.client_name : null,
    sellerName: seller.name,
    lines: asRows<Record<string, unknown>>(lines.data).map((line) => ({
      description: String(line.description ?? ""),
      quantity: asNumber(line.quantity),
      unitPriceCents: asNumber(line.unit_price_cents),
      lineCents: asNumber(line.line_cents),
    })),
    canRespond: decision.canRespond,
    responseNote: decision.note,
  });
}

export async function respondToSharedProposal(
  input: unknown
): Promise<ActionResult<{ status: "accepted" | "declined"; already?: boolean }>> {
  const parsed = shareResponseSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "This link is not valid.", "VALIDATION_ERROR");
  const limited = await allowPublicAttempt(parsed.data.token);
  if (limited) return fail(limited, "VALIDATION_ERROR");
  const admin = adminOrNull();
  if (!admin) return fail("Client links are not configured on this server.", "DATABASE_ERROR");
  const proposal = await commercialFrom(admin, "proposals")
    .select("*")
    .eq("share_token", parsed.data.token)
    .maybeSingle();
  const row = asRow<Record<string, unknown>>(proposal.data);
  if (proposal.error || !row || row.share_token !== parsed.data.token) {
    return fail("This link is not valid.", "NOT_FOUND");
  }
  if (typeof row.share_revoked_at === "string" && row.share_revoked_at) {
    return fail("This link is not valid.", "NOT_FOUND");
  }
  const seller = await sellerContext(admin, String(row.user_id));
  const status = String(row.status ?? "");
  if (status === "accepted" && parsed.data.decision === "accept") return ok({ status: "accepted", already: true });
  if (status === "declined" && parsed.data.decision === "decline") return ok({ status: "declined", already: true });
  const decision = acceptanceDecision({
    status: status === "sent" ? "sent" : "draft",
    validUntil: asDate(row.valid_until),
    today: seller.today,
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
  // Match the exact token and validity state again at write time so a
  // concurrently revoked/reissued link cannot record a stale response.
  let responseUpdate = commercialFrom(admin, "proposals")
    .update(patch)
    .eq("id", row.id)
    .eq("user_id", row.user_id)
    .eq("share_token", parsed.data.token)
    .is("share_revoked_at", null)
    .eq("status", "sent");
  responseUpdate = row.valid_until == null
    ? responseUpdate.is("valid_until", null)
    : responseUpdate.eq("valid_until", row.valid_until);
  const updated = await responseUpdate.select("id").maybeSingle();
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
  const limited = await allowPublicAttempt(parsed.data);
  if (limited) return fail(limited, "VALIDATION_ERROR");
  const admin = adminOrNull();
  if (!admin) return fail("Client links are not configured on this server.", "DATABASE_ERROR");
  const room = await commercialFrom(admin, "deal_rooms")
    .select("*")
    .eq("share_token", parsed.data)
    .maybeSingle();
  const row = asRow<Record<string, unknown>>(room.data);
  if (room.error || !row || row.share_token !== parsed.data) {
    return fail("This room is not available.", "NOT_FOUND");
  }
  const seller = await sellerContext(admin, String(row.user_id));
  const access = roomShareDecision({
    status: String(row.status ?? ""),
    revokedAt: typeof row.share_revoked_at === "string" ? row.share_revoked_at : null,
    expiresOn: asDate(row.share_expires_on),
    today: seller.today,
  });
  if (!access.visible) return fail("This room is not available.", "NOT_FOUND");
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
        .select("*")
        .eq("id", item.proposal_id)
        .eq("user_id", row.user_id)
        .maybeSingle();
      const quote = asRow<Record<string, unknown>>(linked.data);
      const quoteAccess = quote
        ? proposalShareDecision({
            status: String(quote.status ?? ""),
            validUntil: null,
            revokedAt: typeof quote.share_revoked_at === "string" ? quote.share_revoked_at : null,
            today: seller.today,
          })
        : null;
      if (quote && quoteAccess?.visible) {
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
    sellerName: seller.name,
    items: publicItems,
    expiresOn: asDate(row.share_expires_on),
  });
}

async function sellerContext(
  admin: unknown,
  userId: string
): Promise<{ name: string; today: string; timeZone: string }> {
  const profile = await commercialFrom(admin, "business_profiles")
    .select("business_name,timezone,default_country")
    .eq("user_id", userId)
    .maybeSingle();
  const row = asRow<Record<string, unknown>>(profile.data);
  const zone = typeof row?.timezone === "string" && row.timezone.trim() ? row.timezone.trim() : "UTC";
  const calendar = calendarDateInTimeZone(new Date(), zone);
  const name = typeof row?.business_name === "string" && row.business_name.trim() ? row.business_name.trim() : "Quotation";
  return { name, today: calendar.date, timeZone: calendar.timeZone };
}
