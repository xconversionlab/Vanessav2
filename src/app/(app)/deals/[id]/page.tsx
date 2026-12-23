import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDealDetail } from "@/actions/pipelines";
import { listDealCommercial } from "@/actions/commercial-links";
import { DealDetailClient } from "@/components/sales-os/deal-detail-client";
import { formatMoney } from "@/lib/intl/format";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const res = await getDealDetail(id);
  return { title: res.success ? `${res.data.deal.title} — Deal — Vanessa` : "Deal — Vanessa" };
}

export default async function DealDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const res = await getDealDetail(id);

  if (!res.success) {
    if (res.code === "NOT_FOUND") notFound();
    return (
      <div className="mx-auto max-w-5xl px-4 py-8">
        <div className="rounded-xl border border-danger/30 bg-danger/5 p-6 text-sm text-danger">
          {res.error}
        </div>
      </div>
    );
  }

  const { deal, items, autopsy, stages, lostReasons, canAutopsy } = res.data;
  const commercial = await listDealCommercial(deal.id);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-6">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/deals" className="text-xs font-medium text-accent-primary hover:underline">
            ← All Deals &amp; Kanban
          </Link>
          <h1 className="mt-1 font-serif text-2xl font-semibold text-text-primary sm:text-3xl">
            {deal.title}
          </h1>
          <p className="mt-1 font-mono text-sm text-text-secondary tabular-nums">
            {formatMoney(deal.amount, deal.currency)} · {deal.probability}% probability ·{" "}
            {deal.stage?.name ?? "Stage"}
          </p>
          <div className="mt-3 flex flex-wrap gap-3 text-sm">
            <Link href={`/proposals/new?deal=${deal.id}`} className="font-semibold text-accent-primary hover:underline">
              New quotation
            </Link>
            <Link href={`/rooms/new?deal=${deal.id}`} className="font-semibold text-accent-primary hover:underline">
              New deal room
            </Link>
          </div>
        </div>
      </div>

      {commercial.success && commercial.data.available && (commercial.data.proposals.length > 0 || commercial.data.rooms.length > 0) && (
        <section className="mb-6 grid gap-3 sm:grid-cols-2" aria-label="Quotations and rooms for this deal">
          <div className="rounded-xl border border-border bg-surface p-4">
            <h2 className="text-sm font-semibold">Quotations</h2>
            <ul className="mt-2 space-y-1 text-sm">
              {commercial.data.proposals.length === 0 && <li className="text-text-secondary">None yet.</li>}
              {commercial.data.proposals.map((item) => (
                <li key={item.id}>
                  <Link href={item.href} className="text-accent-primary hover:underline">{item.label}</Link>
                  <span className="text-text-secondary"> · {item.meta}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border border-border bg-surface p-4">
            <h2 className="text-sm font-semibold">Deal rooms</h2>
            <ul className="mt-2 space-y-1 text-sm">
              {commercial.data.rooms.length === 0 && <li className="text-text-secondary">None yet.</li>}
              {commercial.data.rooms.map((item) => (
                <li key={item.id}>
                  <Link href={item.href} className="text-accent-primary hover:underline">{item.label}</Link>
                  <span className="text-text-secondary"> · {item.meta}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <DealDetailClient
        deal={deal}
        items={items}
        initialAutopsy={autopsy}
        stages={stages}
        lostReasons={lostReasons}
        canAutopsy={canAutopsy}
      />
    </div>
  );
}
