import type { Metadata } from "next";
import { getSharedRoom } from "@/actions/public-share";
import { formatCents } from "@/lib/commercial/display";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Deal room — Vanessa" };

export default async function SharedRoomPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const result = await getSharedRoom(token);
  if (!result.success) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16">
        <h1 className="font-serif text-3xl">Deal room</h1>
        <p className="mt-4 text-sm text-text-secondary">{result.error}</p>
      </main>
    );
  }
  const room = result.data;
  return (
    <main className="mx-auto max-w-xl px-4 py-10">
      <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">{room.sellerName}</p>
      <h1 className="mt-2 font-serif text-3xl">{room.title}</h1>
      {room.intro && <p className="mt-3 text-sm">{room.intro}</p>}
      {room.expiresOn && <p className="mt-2 text-xs text-text-secondary">Available through {room.expiresOn}.</p>}
      <ul className="mt-6 space-y-3">
        {room.items.map((item, index) => (
          <li key={`${item.title}-${index}`} className="rounded-xl border border-border bg-surface p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">{item.kind}</p>
            <p className="mt-1 font-medium">{item.title}</p>
            {item.body && <p className="mt-1 text-sm text-text-secondary">{item.body}</p>}
            {item.proposal && (
              <p className="mt-2 text-sm">
                {item.proposal.number} · {item.proposal.status} · {formatCents(item.proposal.totalCents, item.proposal.currency)}
              </p>
            )}
            {item.kind === "proposal" && !item.proposal && (
              <p className="mt-2 text-sm text-text-secondary">The quotation is not visible on this link yet.</p>
            )}
          </li>
        ))}
      </ul>
    </main>
  );
}
