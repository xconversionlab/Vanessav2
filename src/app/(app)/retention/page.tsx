import type { Metadata } from "next";
import Link from "next/link";
import { getRetention } from "@/actions/retention";
import { LockedFeatureCard } from "@/components/billing/locked-feature-card";
import { CommitmentForm } from "@/components/commercial/extra-forms";
import { CommitmentStatusSelect } from "@/components/commercial/record-actions";
import { pageFeature } from "@/lib/commercial/session";

export const metadata: Metadata = { title: "Renewals — Vanessa" };

export default async function RetentionPage({
  searchParams,
}: {
  searchParams: Promise<{ company?: string; deal?: string; title?: string }>;
}) {
  const gate = await pageFeature("retention_intelligence");
  if (!gate.allowed) return <LockedFeatureCard feature="retention_intelligence" currentPlanName={gate.planName} />;
  const result = await getRetention();
  const params = await searchParams;
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <h1 className="font-serif text-3xl font-semibold">Renewals and repeat sales</h1>
      <p className="mt-2 max-w-xl text-sm text-text-secondary">
        Dates you save, plus won customers with no open follow-on deal for 90 days. This is not a health score.
      </p>
      <p className="mt-2 text-sm">
        <Link href="/forecast" className="font-semibold text-accent-primary">Forecast</Link>
        <span className="text-text-secondary"> · </span>
        <Link href="/automations" className="font-semibold text-accent-primary">Renewal workflows</Link>
      </p>
      {!result.success && <p role="alert" className="mt-4 rounded-xl border border-danger/30 bg-danger/5 p-4 text-sm text-danger">{result.error}</p>}
      {result.success && (
        <>
          <section className="mt-8">
            <h2 className="font-serif text-xl">Quiet won customers</h2>
            {result.data.quiet.length === 0 ? (
              <p className="mt-2 text-sm text-text-secondary">No company in this sample has been quiet for 90 days without an open deal.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {result.data.quiet.map((row) => (
                  <li key={row.dealId} className="rounded-xl border border-border bg-surface p-4">
                    <p className="font-medium">{row.companyName}</p>
                    <p className="mt-1 text-sm text-text-secondary">
                      Last win “{row.title}” on {row.wonOn} · {row.daysSinceWon} days ago
                    </p>
                    <Link
                      href={`/retention?company=${row.companyId}&deal=${row.dealId}&title=${encodeURIComponent(`Reactivate ${row.companyName}`)}`}
                      className="mt-2 inline-block text-sm font-semibold text-accent-primary"
                    >
                      Start a reactivation
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="mt-8">
            <h2 className="font-serif text-xl">Saved dates</h2>
            {result.data.commitments.length === 0 && <p className="mt-2 text-sm text-text-secondary">No renewal dates saved.</p>}
            <ul className="mt-3 space-y-2">
              {result.data.commitments.map((row) => (
                <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-4">
                  <div>
                    <p className="font-medium">{row.title}</p>
                    <p className="text-sm text-text-secondary">{row.kind} · {row.renewal_date}{row.amount !== null ? ` · ${row.amount} ${row.currency}` : ""}</p>
                  </div>
                  <CommitmentStatusSelect id={row.id} status={row.status} />
                </li>
              ))}
            </ul>
          </section>
          <section className="mt-8 rounded-2xl border border-border bg-surface p-4">
            <h2 className="mb-3 font-serif text-xl">Add a date</h2>
            <CommitmentForm companyId={params.company} dealId={params.deal} defaultTitle={params.title} />
          </section>
        </>
      )}
    </div>
  );
}
