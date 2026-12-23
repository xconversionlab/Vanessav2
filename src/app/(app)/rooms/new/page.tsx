import type { Metadata } from "next";
import Link from "next/link";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { LockedFeatureCard } from "@/components/billing/locked-feature-card";
import { RoomForm } from "@/components/commercial/extra-forms";
import { asRow, asRows, commercialFrom } from "@/lib/commercial/db";
import { pageFeature } from "@/lib/commercial/session";

export const metadata: Metadata = { title: "New deal room — Vanessa" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function NewRoomPage({ searchParams }: { searchParams: Promise<{ deal?: string }> }) {
  const gate = await pageFeature("commercial_proposals");
  if (!gate.allowed) return <LockedFeatureCard feature="commercial_proposals" currentPlanName={gate.planName} />;
  const { deal } = await searchParams;
  const dealId = deal && UUID.test(deal) ? deal : undefined;
  let title: string | undefined;
  let deals: { id: string; title: string }[] = [];
  const auth = await requireAuthenticatedUser();
  if (auth) {
    const list = await commercialFrom(auth.supabase, "deals")
      .select("id,title")
      .eq("user_id", auth.user.id)
      .eq("is_active", true)
      .limit(100);
    deals = asRows<Record<string, unknown>>(list.data)
      .filter((row) => typeof row.id === "string" && typeof row.title === "string")
      .map((row) => ({ id: String(row.id), title: String(row.title) }));
    if (dealId) {
      const row = await commercialFrom(auth.supabase, "deals")
        .select("title")
        .eq("id", dealId)
        .eq("user_id", auth.user.id)
        .maybeSingle();
      const data = asRow<Record<string, unknown>>(row.data);
      if (typeof data?.title === "string") title = `${data.title} room`;
    }
  }
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Link href="/rooms" className="text-xs font-medium text-accent-primary hover:underline">← Deal rooms</Link>
      <h1 className="mt-2 font-serif text-3xl font-semibold">New deal room</h1>
      <p className="mt-2 mb-6 text-sm text-text-secondary">
        The room stays a draft until you share it. Clients never see draft quotations placed inside it.
      </p>
      {!dealId && deals.length === 0 && (
        <p className="mb-4 text-sm">
          <Link href="/deals?new=1" className="font-semibold text-accent-primary">Create a deal</Link>
          <span className="text-text-secondary"> before opening a room.</span>
        </p>
      )}
      <RoomForm dealId={dealId} defaultTitle={title} deals={deals} />
    </div>
  );
}