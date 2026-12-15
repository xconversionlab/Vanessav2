import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDealDetail } from "@/actions/pipelines";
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
        </div>
      </div>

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
