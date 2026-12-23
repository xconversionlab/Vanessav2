import type { Metadata } from "next";
import Link from "next/link";
import { getRevenueLeaks } from "@/actions/revenue-leaks";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Revenue Leaks — Vanessa" };

export default async function RevenuePage() {
  const auth = await requireAuthenticatedUser();
  if (!auth) redirect("/login");

  const result = await getRevenueLeaks();
  const data = result.success ? result.data : null;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="mb-6">
        <h1 className="font-serif text-3xl font-semibold tracking-tight">Revenue Leak Detector</h1>
        <p className="mt-2 text-text-secondary">
          Prioritized actions based on real overdue follow-ups, stale opportunities, and open commitments. No fabricated revenue numbers.
        </p>
      </div>

      {!result.success && (
        <p className="rounded-xl border border-danger/30 bg-danger/5 p-4 text-sm text-danger">{result.error}</p>
      )}

      {data && (
        <>
          <div className="mb-6 rounded-2xl border border-border bg-surface p-5">
            <p className="text-sm text-text-secondary">{data.estimatedImpact}</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{data.totalLeaks} actionable items</p>
          </div>

          <div className="space-y-3">
            {data.actions.length === 0 ? (
              <p className="py-8 text-center text-text-secondary">All clear. No high-priority leaks detected right now.</p>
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
                      <span className="shrink-0 rounded-lg bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-800">
                        {action.daysOverdue}d
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-xs text-accent-primary">Open record →</p>
                </Link>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}
