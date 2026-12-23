"use server";

import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { asNumber, asRows, commercialFrom, isMissingRelation } from "@/lib/commercial/db";
import { ok, type ActionResult } from "@/lib/utils/errors";

export interface DealCommercialLink {
  id: string;
  label: string;
  href: string;
  meta: string;
}

export async function listDealCommercial(dealId: string): Promise<
  ActionResult<{ available: boolean; proposals: DealCommercialLink[]; rooms: DealCommercialLink[] }>
> {
  const auth = await requireAuthenticatedUser();
  if (!auth) return ok({ available: false, proposals: [], rooms: [] });
  const proposals = await commercialFrom(auth.supabase, "proposals")
    .select("id,number,title,status,total_cents,currency")
    .eq("user_id", auth.user.id)
    .eq("deal_id", dealId)
    .order("created_at", { ascending: false })
    .limit(20);
  if (proposals.error) {
    if (isMissingRelation(proposals.error)) return ok({ available: false, proposals: [], rooms: [] });
    return ok({ available: false, proposals: [], rooms: [] });
  }
  const rooms = await commercialFrom(auth.supabase, "deal_rooms")
    .select("id,title,status")
    .eq("user_id", auth.user.id)
    .eq("deal_id", dealId)
    .order("created_at", { ascending: false })
    .limit(20);
  return ok({
    available: true,
    proposals: asRows<Record<string, unknown>>(proposals.data).map((row) => ({
      id: String(row.id),
      label: `${String(row.number)} · ${String(row.title ?? "")}`,
      href: `/proposals/${String(row.id)}`,
      meta: `${String(row.status)} · ${(asNumber(row.total_cents) / 100).toFixed(2)} ${String(row.currency ?? "")}`,
    })),
    rooms: rooms.error
      ? []
      : asRows<Record<string, unknown>>(rooms.data).map((row) => ({
          id: String(row.id),
          label: String(row.title ?? "Deal room"),
          href: `/rooms/${String(row.id)}`,
          meta: String(row.status ?? "draft"),
        })),
  });
}
