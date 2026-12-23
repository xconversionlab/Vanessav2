import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getRevenueLeaks } from "@/actions/revenue-leaks";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";

export const metadata: Metadata = { title: "Revenue leaks — Vanessa" };

export default async function RevenuePage() {
  const auth = await requireAuthenticatedUser();
  if (!auth) redirect("/login");

  const result = await getRevenueLeaks();
  const data = result.success ? result.data : null;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-tight">Revenue leaks</h1>
          <p className="mt-2 max-w-xl text-sm text-text-secondary">
            The next actions come from overdue follow-ups, past close dates, open commitments, and stages that have not moved. No estimated recovery amount is shown.
          </p>
        </div>
        <Link href="/health" className="text-sm font-semibold text-accent-primary hover:underline">
          Data health →
        </Link>
      </div>

      {!result.success && (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/5 p-4 text-sm text-danger">
          {result.error}
        </p>
      )}

      {data && (
        <>
          <div className="mb-6 rounded-2xl border border-border bg-surface p-5">
            <p className="text-sm text-text-secondary">{data.summary}</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{data.totalLeaks} to review</p>
          </div>

          {data.forecast.length > 0 && (
            <section className="mb-6 rounded-2xl border border-border bg-surface p-5" aria-label="Weighted open pipeline">
              <h2 className="text-sm font-semibold">Weighted open pipeline</h2>
              <p className="mt-1 text-xs text-text-secondary">{data.forecastNote}</p>
              <div className="mt-3 flex flex-wrap gap-3">
                {data.forecast.map((bucket) => (
                  <div key={bucket.currency} className="rounded-xl border border-border bg-background px-4 py-2.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                      {bucket.currency} · {bucket.count} open
                    </p>
                    <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums">
                      {bucket.weightedTotal.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                    </p>
                    <p className="text-[11px] text-text-secondary">
                      Unweighted {bucket.openTotal.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          <div className="space-y-3">
            {data.actions.length === 0 ? (
              <p className="py-8 text-center text-sm text-text-secondary">Nothing in this sample needs a decision today.</p>
            ) : (
              data.actions.map((action) => (
                <Link
                  key={action.id}
                  href={action.href}
                  className="block rounded-xl border border-border bg-surface p-4 transition hover:border-accent-primary"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{action.title}</p>
                      <p className="mt-1 text-sm text-text-secondary">{action.reason}</p>
                    </div>
                    {action.daysOverdue !== undefined && action.daysOverdue > 0 && (
                      <span className="shrink-0 rounded-lg bg-[#FFF4E5] px-2 py-1 text-xs font-semibold text-[#7A4100]">
                        {action.daysOverdue}d
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-xs font-semibold text-accent-primary">Open record</p>
                </Link>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}
