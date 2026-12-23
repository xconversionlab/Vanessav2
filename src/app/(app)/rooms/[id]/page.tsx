import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getRoom } from "@/actions/deal-rooms";
import { listDealCommercial } from "@/actions/commercial-links";
import { LockedFeatureCard } from "@/components/billing/locked-feature-card";
import { RoomItemForm } from "@/components/commercial/extra-forms";
import { RoomStatusButtons, ClientLinkButton, RoomExpiryField } from "@/components/commercial/record-actions";
import { shareUrl } from "@/lib/commercial/display";
import { pageFeature } from "@/lib/commercial/session";

export const metadata: Metadata = { title: "Deal room — Vanessa" };

export default async function RoomDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const gate = await pageFeature("commercial_proposals");
  if (!gate.allowed) return <LockedFeatureCard feature="commercial_proposals" currentPlanName={gate.planName} />;
  const { id } = await params;
  const result = await getRoom(id);
  if (!result.success) {
    if (result.code === "NOT_FOUND") notFound();
    return <p role="alert" className="mx-auto max-w-3xl px-4 py-8 text-sm text-danger">{result.error}</p>;
  }
  const { room, items } = result.data;
  const linked = await listDealCommercial(room.deal_id);
  const proposals = linked.success ? linked.data.proposals.map((item) => ({ id: item.id, label: item.label })) : [];
  const share = shareUrl(`/share/room/${room.share_token}`);
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Link href="/rooms" className="text-xs font-medium text-accent-primary hover:underline">← Deal rooms</Link>
      <h1 className="mt-2 font-serif text-3xl font-semibold">{room.title}</h1>
      <p className="mt-1 text-sm text-text-secondary">{room.status}</p>
      <Link href={`/deals/${room.deal_id}`} className="mt-2 inline-block text-sm font-semibold text-accent-primary">Open deal</Link>
      {room.intro && <p className="mt-4 text-sm">{room.intro}</p>}
      <div className="mt-4"><RoomStatusButtons id={room.id} status={room.status} /></div>
      {room.status === "shared" && !room.share_revoked_at && (
        <div className="mt-4 rounded-xl border border-border bg-surface p-3">
          <p className="break-all font-mono text-xs">{share.href}</p>
          {!share.absolute && <p className="mt-2 text-xs text-text-secondary">Set VANESSA_APP_URL for an absolute link.</p>}
          <p className="mt-2 text-xs text-text-secondary">
            Draft quotations inside this room stay hidden. A blank expiry means the link does not expire on a date.
            {room.share_expires_on ? ` Current expiry: ${room.share_expires_on}.` : ""}
          </p>
          <RoomExpiryField id={room.id} expiresOn={room.share_expires_on} />
        </div>
      )}
      {room.status === "shared" && room.share_revoked_at && (
        <p className="mt-4 text-sm text-text-secondary">The client link is off.</p>
      )}
      {room.status === "shared" && <ClientLinkButton id={room.id} enabled={!room.share_revoked_at} kind="room" />}
      <ul className="mt-6 space-y-3">
        {items.length === 0 && <li className="text-sm text-text-secondary">Nothing has been added yet.</li>}
        {items.map((item) => (
          <li key={item.id} className="rounded-xl border border-border bg-surface p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">{item.kind}</p>
            <p className="mt-1 font-medium">{item.title}</p>
            {item.body && <p className="mt-1 text-sm text-text-secondary">{item.body}</p>}
          </li>
        ))}
      </ul>
      {room.status !== "closed" && (
        <div className="mt-8">
          <h2 className="mb-3 font-serif text-xl">Add something the client should see</h2>
          <RoomItemForm roomId={room.id} proposals={proposals} />
        </div>
      )}
    </div>
  );
}
