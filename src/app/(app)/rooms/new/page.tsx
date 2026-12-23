import type { Metadata } from "next";
import Link from "next/link";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { LockedFeatureCard } from "@/components/billing/locked-feature-card";
import { RoomForm } from "@/components/commercial/extra-forms";
import { asRow, commercialFrom } from "@/lib/commercial/db";
import { pageFeature } from "@/lib/commercial/session";

export const metadata: Metadata = { title: "New deal room — Vanessa" };

export default async function NewRoomPage({ searchParams }: { searchParams: Promise<{ deal?: string }> }) {
  const gate = await pageFeature("commercial_proposals");
  if (!gate.allowed) return <LockedFeatureCard feature="commercial_proposals" currentPlanName={gate.planName} />;
  const { deal } = await searchParams;
  let title: string | undefined;
  if (deal) {
    const auth = await requireAuthenticatedUser();
    if (auth) {
      const row = await commercialFrom(auth.supabase, "deals").select("title").eq("id", deal).eq("user_id", auth.user.id).maybeSingle();
      const data = asRow<Record<string, unknown>>(row.data);
      if (typeof data?.title === "string") title = `${data.title} room`;
    }
  }
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Link href="/rooms" className="text-xs font-medium text-accent-primary hover:underline">← Deal rooms</Link>
      <h1 className="mt-2 mb-6 font-serif text-3xl font-semibold">New deal room</h1>
      <RoomForm dealId={deal} defaultTitle={title} />
    </div>
  );
}
