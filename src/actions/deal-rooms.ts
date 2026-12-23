"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { asDate, asNumber, asRow, asRows, commercialFrom, isMissingColumn, isMissingRelation } from "@/lib/commercial/db";
import { roomInputSchema, roomItemSchema } from "@/lib/commercial/schema";
import { blankToNull, migrationHint, requireCommercial } from "@/lib/commercial/session";
import { fail, ok, type ActionResult } from "@/lib/utils/errors";

export interface DealRoomRecord {
  id: string;
  deal_id: string;
  title: string;
  status: "draft" | "shared" | "closed";
  share_token: string;
  share_revoked_at: string | null;
  share_expires_on: string | null;
  intro: string | null;
  created_at: string;
}

export interface DealRoomItemRecord {
  id: string;
  room_id: string;
  proposal_id: string | null;
  kind: "proposal" | "note" | "milestone" | "decision" | "document";
  title: string;
  body: string | null;
  sort_order: number;
}

function roomStatus(value: unknown): DealRoomRecord["status"] {
  return value === "shared" || value === "closed" ? value : "draft";
}

function itemKind(value: unknown): DealRoomItemRecord["kind"] {
  if (value === "proposal" || value === "note" || value === "milestone" || value === "decision" || value === "document") {
    return value;
  }
  return "note";
}

function normalizeRoom(row: Record<string, unknown>): DealRoomRecord {
  return {
    id: String(row.id),
    deal_id: String(row.deal_id),
    title: String(row.title ?? ""),
    status: roomStatus(row.status),
    share_token: String(row.share_token ?? ""),
    share_revoked_at: typeof row.share_revoked_at === "string" ? row.share_revoked_at : null,
    share_expires_on: asDate(row.share_expires_on),
    intro: typeof row.intro === "string" ? row.intro : null,
    created_at: String(row.created_at ?? ""),
  };
}

function normalizeItem(row: Record<string, unknown>): DealRoomItemRecord {
  return {
    id: String(row.id),
    room_id: String(row.room_id),
    proposal_id: typeof row.proposal_id === "string" ? row.proposal_id : null,
    kind: itemKind(row.kind),
    title: String(row.title ?? ""),
    body: typeof row.body === "string" ? row.body : null,
    sort_order: asNumber(row.sort_order),
  };
}

export async function listRooms(): Promise<ActionResult<DealRoomRecord[]>> {
  const gate = await requireCommercial("commercial_proposals");
  if (!gate.ok) return gate.error;
  const result = await commercialFrom(gate.supabase, "deal_rooms")
    .select("*")
    .eq("user_id", gate.userId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (result.error) {
    if (isMissingRelation(result.error)) return fail(migrationHint("deal rooms"), "DATABASE_ERROR");
    return fail("Couldn't load deal rooms.", "DATABASE_ERROR");
  }
  return ok(asRows<Record<string, unknown>>(result.data).map(normalizeRoom));
}

export async function getRoom(
  id: string
): Promise<ActionResult<{ room: DealRoomRecord; items: DealRoomItemRecord[] }>> {
  const gate = await requireCommercial("commercial_proposals");
  if (!gate.ok) return gate.error;
  const room = await commercialFrom(gate.supabase, "deal_rooms")
    .select("*")
    .eq("id", id)
    .eq("user_id", gate.userId)
    .maybeSingle();
  if (room.error) {
    if (isMissingRelation(room.error)) return fail(migrationHint("deal rooms"), "DATABASE_ERROR");
    return fail("Couldn't load that deal room.", "DATABASE_ERROR");
  }
  const row = asRow<Record<string, unknown>>(room.data);
  if (!row) return fail("Deal room not found.", "NOT_FOUND");
  const items = await commercialFrom(gate.supabase, "deal_room_items")
    .select("*")
    .eq("room_id", id)
    .eq("user_id", gate.userId)
    .order("sort_order", { ascending: true });
  if (items.error) return fail("Couldn't load the room contents.", "DATABASE_ERROR");
  return ok({
    room: normalizeRoom(row),
    items: asRows<Record<string, unknown>>(items.data).map(normalizeItem),
  });
}

export async function createRoom(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = roomInputSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the room", "VALIDATION_ERROR");
  const gate = await requireCommercial("commercial_proposals");
  if (!gate.ok) return gate.error;
  const deal = await commercialFrom(gate.supabase, "deals")
    .select("id")
    .eq("id", parsed.data.dealId)
    .eq("user_id", gate.userId)
    .maybeSingle();
  if (deal.error || !deal.data) return fail("That deal is not in your workspace.", "NOT_FOUND");
  const inserted = await commercialFrom(gate.supabase, "deal_rooms")
    .insert({
      user_id: gate.userId,
      deal_id: parsed.data.dealId,
      title: parsed.data.title,
      intro: blankToNull(parsed.data.intro),
      status: "draft",
      share_token: randomBytes(32).toString("hex"),
    })
    .select("id")
    .single();
  if (inserted.error || !inserted.data?.id) {
    if (isMissingRelation(inserted.error)) return fail(migrationHint("deal rooms"), "DATABASE_ERROR");
    return fail("Couldn't create the deal room.", "DATABASE_ERROR");
  }
  revalidatePath("/rooms");
  revalidatePath(`/deals/${parsed.data.dealId}`);
  return ok({ id: String(inserted.data.id) });
}

export async function addRoomItem(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = roomItemSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the room item", "VALIDATION_ERROR");
  const gate = await requireCommercial("commercial_proposals");
  if (!gate.ok) return gate.error;
  const room = await commercialFrom(gate.supabase, "deal_rooms")
    .select("id,deal_id,status")
    .eq("id", parsed.data.roomId)
    .eq("user_id", gate.userId)
    .maybeSingle();
  if (room.error || !room.data) return fail("Deal room not found.", "NOT_FOUND");
  if (room.data.status === "closed") return fail("This room is closed.", "VALIDATION_ERROR");
  const proposalId = blankToNull(parsed.data.proposalId);
  if (parsed.data.kind === "proposal") {
    const proposal = await commercialFrom(gate.supabase, "proposals")
      .select("id,deal_id")
      .eq("id", proposalId)
      .eq("user_id", gate.userId)
      .maybeSingle();
    if (proposal.error || !proposal.data) return fail("That quotation is not in your workspace.", "NOT_FOUND");
    if (proposal.data.deal_id !== room.data.deal_id) {
      return fail("That quotation belongs to a different deal.", "VALIDATION_ERROR");
    }
  }
  const count = await commercialFrom(gate.supabase, "deal_room_items")
    .select("id")
    .eq("room_id", parsed.data.roomId)
    .eq("user_id", gate.userId);
  const sort = asRows(count.data).length + 1;
  const inserted = await commercialFrom(gate.supabase, "deal_room_items")
    .insert({
      user_id: gate.userId,
      room_id: parsed.data.roomId,
      proposal_id: parsed.data.kind === "proposal" ? proposalId : null,
      kind: parsed.data.kind,
      title: parsed.data.title,
      body: blankToNull(parsed.data.body),
      sort_order: sort,
    })
    .select("id")
    .single();
  if (inserted.error || !inserted.data?.id) return fail("Couldn't add that to the room.", "DATABASE_ERROR");
  revalidatePath(`/rooms/${parsed.data.roomId}`);
  return ok({ id: String(inserted.data.id) });
}

export async function setRoomStatus(
  id: string,
  status: "shared" | "closed"
): Promise<ActionResult<{ id: string }>> {
  const gate = await requireCommercial("commercial_proposals");
  if (!gate.ok) return gate.error;
  const room = await commercialFrom(gate.supabase, "deal_rooms")
    .select("id,status")
    .eq("id", id)
    .eq("user_id", gate.userId)
    .maybeSingle();
  if (room.error || !room.data) return fail("Deal room not found.", "NOT_FOUND");
  if (status === "shared" && room.data.status === "closed") {
    return fail("Reopen is not available. Create a new room for this deal.", "VALIDATION_ERROR");
  }
  const updated = await commercialFrom(gate.supabase, "deal_rooms")
    .update({ status })
    .eq("id", id)
    .eq("user_id", gate.userId);
  if (updated.error) return fail("Couldn't update the room.", "DATABASE_ERROR");
  revalidatePath(`/rooms/${id}`);
  revalidatePath("/rooms");
  return ok({ id });
}

export async function setRoomClientAccess(
  id: string,
  enabled: boolean
): Promise<ActionResult<{ mode: "disabled" | "enabled" | "rotated" }>> {
  const gate = await requireCommercial("commercial_proposals");
  if (!gate.ok) return gate.error;
  const room = await commercialFrom(gate.supabase, "deal_rooms")
    .select("id")
    .eq("id", id)
    .eq("user_id", gate.userId)
    .maybeSingle();
  if (room.error || !room.data) return fail("Deal room not found.", "NOT_FOUND");
  const token = randomBytes(32).toString("hex");
  if (!enabled) {
    const revoked = await commercialFrom(gate.supabase, "deal_rooms")
      .update({ share_revoked_at: new Date().toISOString() })
      .eq("id", id)
      .eq("user_id", gate.userId);
    if (revoked.error && isMissingColumn(revoked.error)) {
      const rotated = await commercialFrom(gate.supabase, "deal_rooms")
        .update({ share_token: token })
        .eq("id", id)
        .eq("user_id", gate.userId);
      if (rotated.error) return fail("Couldn't invalidate the room link.", "DATABASE_ERROR");
      revalidatePath(`/rooms/${id}`);
      return ok({ mode: "rotated" });
    }
    if (revoked.error) return fail("Couldn't turn off the room link.", "DATABASE_ERROR");
    revalidatePath(`/rooms/${id}`);
    return ok({ mode: "disabled" });
  }
  const restored = await commercialFrom(gate.supabase, "deal_rooms")
    .update({ share_token: token, share_revoked_at: null })
    .eq("id", id)
    .eq("user_id", gate.userId);
  if (restored.error && isMissingColumn(restored.error)) {
    const rotated = await commercialFrom(gate.supabase, "deal_rooms")
      .update({ share_token: token })
      .eq("id", id)
      .eq("user_id", gate.userId);
    if (rotated.error) return fail("Couldn't issue a new room link.", "DATABASE_ERROR");
    revalidatePath(`/rooms/${id}`);
    return ok({ mode: "rotated" });
  }
  if (restored.error) return fail("Couldn't turn the room link back on.", "DATABASE_ERROR");
  revalidatePath(`/rooms/${id}`);
  return ok({ mode: "enabled" });
}

export async function setRoomShareExpiry(id: string, expiresOn: string): Promise<ActionResult<{ id: string }>> {
  const gate = await requireCommercial("commercial_proposals");
  if (!gate.ok) return gate.error;
  const trimmed = expiresOn.trim();
  if (trimmed && !/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return fail("Use a real expiry date or leave it blank.", "VALIDATION_ERROR");
  }
  const updated = await commercialFrom(gate.supabase, "deal_rooms")
    .update({ share_expires_on: trimmed || null })
    .eq("id", id)
    .eq("user_id", gate.userId);
  if (updated.error && isMissingColumn(updated.error)) {
    return fail(migrationHint("deal room link expiry"), "DATABASE_ERROR");
  }
  if (updated.error) return fail("Couldn't save the room link expiry.", "DATABASE_ERROR");
  revalidatePath(`/rooms/${id}`);
  return ok({ id });
}
