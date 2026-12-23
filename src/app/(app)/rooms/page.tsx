import type { Metadata } from "next";
import Link from "next/link";
import { listRooms } from "@/actions/deal-rooms";
import { LockedFeatureCard } from "@/components/billing/locked-feature-card";
import { pageFeature } from "@/lib/commercial/session";

export const metadata: Metadata = { title: "Deal rooms — Vanessa" };

export default async function RoomsPage() {
  const gate = await pageFeature("commercial_proposals");
  if (!gate.allowed) return <LockedFeatureCard feature="commercial_proposals" currentPlanName={gate.planName} />;
  const result = await listRooms();
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-semibold">Deal rooms</h1>
          <p className="mt-2 max-w-xl text-sm text-text-secondary">
            A room shows only the notes, milestones, and quotations you add for one deal. Clients see it after you share it.
          </p>
        </div>
        <Link href="/rooms/new" className="rounded-xl bg-accent-primary px-4 py-2 text-sm font-semibold text-white">New room</Link>
      </div>
      {!result.success && <p role="alert" className="rounded-xl border border-danger/30 bg-danger/5 p-4 text-sm text-danger">{result.error}</p>}
      {result.success && result.data.length === 0 && (
        <p className="py-8 text-sm text-text-secondary">
          No deal rooms yet. Create one from a deal so the client link is tied to a real opportunity.
        </p>
      )}
      <div className="space-y-3">
        {result.success && result.data.map((room) => (
          <Link key={room.id} href={`/rooms/${room.id}`} className="block rounded-xl border border-border bg-surface p-4 hover:border-accent-primary">
            <p className="font-medium">{room.title}</p>
            <p className="mt-1 text-sm text-text-secondary">{room.status}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
