import type { Metadata } from "next";
import Link from "next/link";
import { getForecast } from "@/actions/forecast";
import { LockedFeatureCard } from "@/components/billing/locked-feature-card";
import { TargetForm } from "@/components/commercial/extra-forms";
import { DeleteTargetButton } from "@/components/commercial/record-actions";
import { formatCents } from "@/lib/commercial/display";
import { pageFeature } from "@/lib/commercial/session";

export const metadata: Metadata = { title: "Forecast — Vanessa" };

export default async function ForecastPage() {
  const gate = await pageFeature("revenue_forecasting");
  if (!gate.allowed) return <LockedFeatureCard feature="revenue_forecasting" currentPlanName={gate.planName} />;
  const result = await getForecast();
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <h1 className="font-serif text-3xl font-semibold">Forecast against target</h1>
      <p className="mt-2 max-w-2xl text-sm text-text-secondary">
        Best case is the unweighted open amount. Expected uses the probability saved on each deal. Conservative counts that expected value only when probability is 60% or higher. Won deals in the period count in full. Other currencies and missing close dates are left out. This is not a prediction and it does not convert currencies.
      </p>
      <p className="mt-2 text-sm">
        <Link href="/deals" className="font-semibold text-accent-primary">Review deals</Link>
        <span className="text-text-secondary"> · </span>
        <Link href="/retention" className="font-semibold text-accent-primary">Renewals</Link>
      </p>
      {!result.success && <p role="alert" className="mt-4 rounded-xl border border-danger/30 bg-danger/5 p-4 text-sm text-danger">{result.error}</p>}
      {result.success && result.data.length === 0 && <p className="mt-6 text-sm text-text-secondary">No targets yet.</p>}
      <div className="mt-6 space-y-4">
        {result.success && result.data.map((target) => (
          <section key={target.id} className="rounded-2xl border border-border bg-surface p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-medium">{target.label}</h2>
                <p className="text-sm text-text-secondary">{target.period_start} to {target.period_end} · {target.currency}</p>
              </div>
              <DeleteTargetButton id={target.id} />
            </div>
            <dl className="mt-4 grid gap-3 sm:grid-cols-2">
              <Stat label="Target" value={formatCents(target.target_cents, target.currency)} />
              <Stat label="Won in period" value={formatCents(target.projection.wonCents, target.currency)} />
              <Stat label="Best case, including won" value={formatCents(target.projection.bestTotalCents, target.currency)} />
              <Stat label="Expected, including won" value={formatCents(target.projection.expectedTotalCents, target.currency)} />
              <Stat label="Conservative, including won" value={formatCents(target.projection.conservativeTotalCents, target.currency)} />
              <Stat label="Gap to expected" value={formatCents(target.projection.gapCents, target.currency)} />
            </dl>
            <p className="mt-3 text-xs text-text-secondary">
              {target.projection.openCounted} open deals in range · {target.projection.wonCounted} won · {target.projection.excludedMissingDate} missing a date · {target.projection.excludedOtherCurrency} in another currency
            </p>
          </section>
        ))}
      </div>
      <section className="mt-8 rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-3 font-serif text-xl">New target</h2>
        <TargetForm />
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-background px-3 py-2">
      <dt className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">{label}</dt>
      <dd className="mt-1 font-mono text-sm tabular-nums">{value}</dd>
    </div>
  );
}
