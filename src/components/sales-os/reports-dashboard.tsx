"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Download, Lock, BarChart3 } from "lucide-react";
import {
  getMultiCurrencyReports,
  type MultiCurrencyReportsData,
} from "@/actions/intelligence";
import { LockedFeatureCard } from "@/components/billing/locked-feature-card";

interface ReportsDashboardProps {
  initialData: MultiCurrencyReportsData;
  availableCurrencies: string[];
  canAdvancedAnalytics: boolean;
  canExportCsv: boolean;
  planName: string;
}

export function ReportsDashboard({
  initialData,
  availableCurrencies,
  canAdvancedAnalytics,
  canExportCsv,
  planName,
}: ReportsDashboardProps) {
  const [data, setData] = useState(initialData);
  const [currency, setCurrency] = useState("ALL");
  const [isPending, startTransition] = useTransition();

  function handleCurrencyChange(nextCurrency: string) {
    setCurrency(nextCurrency);
    startTransition(async () => {
      const res = await getMultiCurrencyReports(nextCurrency);
      if (res.success) setData(res.data);
    });
  }

  return (
    <div className="space-y-6">
      {/* Currency Filter & Export Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-medium text-text-secondary">Currency scope:</span>
          {["ALL", ...availableCurrencies].map((c) => (
            <button
              key={c}
              type="button"
              disabled={isPending}
              onClick={() => handleCurrencyChange(c)}
              className={`rounded-md px-2.5 py-1 font-mono text-xs transition ${
                currency === c
                  ? "bg-accent-primary text-white"
                  : "bg-background text-text-secondary hover:text-text-primary"
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          {canExportCsv ? (
            <>
              <a
                href="/api/export?entity=deals"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-text-primary hover:border-accent-primary"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export Deals CSV
              </a>
              <a
                href="/api/export?entity=companies"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-text-primary hover:border-accent-primary"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export Companies
              </a>
            </>
          ) : (
            <Link
              href="/settings/billing"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-text-secondary hover:border-accent-primary"
            >
              <Lock className="h-3.5 w-3.5 text-accent-primary" aria-hidden="true" />
              CSV Export (Studio+)
            </Link>
          )}
        </div>
      </div>

      {/* Per-Currency Revenue KPI Row */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-text-secondary">
            Open Pipeline (Per-Currency)
          </p>
          {data.openByCurrency.length === 0 ? (
            <p className="mt-2 font-mono text-xl font-semibold text-text-primary tabular-nums">—</p>
          ) : (
            <div className="mt-2 space-y-1.5">
              {data.openByCurrency.map((b) => (
                <div key={b.currency}>
                  <p className="font-mono text-xl font-semibold text-text-primary tabular-nums">
                    {b.formattedTotal}
                  </p>
                  <p className="text-xs text-text-secondary tabular-nums">
                    {b.count} deals · Weighted {b.formattedWeightedTotal}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-text-secondary">
            Closed Won Revenue
          </p>
          {data.wonByCurrency.length === 0 ? (
            <p className="mt-2 font-mono text-xl font-semibold text-text-primary tabular-nums">—</p>
          ) : (
            <div className="mt-2 space-y-1.5">
              {data.wonByCurrency.map((b) => (
                <div key={b.currency}>
                  <p className="font-mono text-xl font-semibold text-[#15572E] tabular-nums">
                    {b.formattedTotal}
                  </p>
                  <p className="text-xs text-text-secondary">{b.count} won deals</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-text-secondary">
            Win Rate &amp; Execution
          </p>
          <p className="mt-2 font-mono text-3xl font-semibold text-text-primary tabular-nums">
            {data.activityTotals.winRatePercent}%
          </p>
          <p className="mt-1 text-xs text-text-secondary">
            {data.activityTotals.dealsCount} total deals · {data.activityTotals.companiesCount} companies ·{" "}
            {data.activityTotals.individualCustomersCount} individual customers
          </p>
        </div>
      </div>

      {/* Stage Breakdown (Strict Per-Currency Subtotals) */}
      <div className="rounded-xl border border-border bg-surface p-5">
        <h2 className="mb-3 flex items-center gap-2 font-serif text-lg font-semibold text-text-primary">
          <BarChart3 className="h-4 w-4 text-accent-primary" aria-hidden="true" />
          Pipeline Stage Distribution
        </h2>
        {data.stageBreakdown.length === 0 ? (
          <p className="text-xs text-text-secondary">No deals recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border text-text-secondary">
                <tr>
                  <th className="py-2 pr-4 font-medium">Stage</th>
                  <th className="py-2 pr-4 font-medium">Deals</th>
                  <th className="py-2 font-medium">Totals by Currency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.stageBreakdown.map((row) => (
                  <tr key={row.stageName}>
                    <td className="py-2.5 pr-4 font-medium text-text-primary">{row.stageName}</td>
                    <td className="py-2.5 pr-4 font-mono tabular-nums">{row.dealCount}</td>
                    <td className="py-2.5 font-mono text-text-primary tabular-nums">
                      {row.subtotals.map((s) => `${s.formattedTotal} (${s.count})`).join(" · ") || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Team+ Deep Analytics */}
      {canAdvancedAnalytics ? (
        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-border bg-surface p-5">
            <h2 className="font-serif text-lg font-semibold text-text-primary">
              Closed-Lost Reasons
            </h2>
            {data.lostReasons.length === 0 ? (
              <p className="mt-2 text-xs text-text-secondary">No closed-lost deals recorded.</p>
            ) : (
              <div className="mt-3 divide-y divide-border text-xs">
                {data.lostReasons.map((r) => (
                  <div key={r.reason} className="flex items-center justify-between py-2">
                    <span className="text-text-primary">{r.reason}</span>
                    <span className="font-mono font-semibold text-text-secondary tabular-nums">
                      {r.count}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-border bg-surface p-5">
            <h2 className="font-serif text-lg font-semibold text-text-primary">
              Activity &amp; Commitment Velocity
            </h2>
            <dl className="mt-3 grid grid-cols-2 gap-4 text-xs">
              <div>
                <dt className="text-text-secondary">Meetings Completed</dt>
                <dd className="mt-0.5 font-mono text-lg font-semibold text-text-primary tabular-nums">
                  {data.activityTotals.meetingsCompleted}
                </dd>
              </div>
              <div>
                <dt className="text-text-secondary">Tasks Completed</dt>
                <dd className="mt-0.5 font-mono text-lg font-semibold text-text-primary tabular-nums">
                  {data.activityTotals.tasksCompleted}
                </dd>
              </div>
              <div>
                <dt className="text-text-secondary">Promises Fulfilled</dt>
                <dd className="mt-0.5 font-mono text-lg font-semibold text-[#15572E] tabular-nums">
                  {data.activityTotals.promisesFulfilled}
                </dd>
              </div>
              <div>
                <dt className="text-text-secondary">Emails Sent / Replied</dt>
                <dd className="mt-0.5 font-mono text-lg font-semibold text-text-primary tabular-nums">
                  {data.activityTotals.emailsSent} / {data.activityTotals.emailsReplied}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      ) : (
        <LockedFeatureCard
          feature="advanced_analytics"
          currentPlanName={planName}
          compact
        />
      )}
    </div>
  );
}
