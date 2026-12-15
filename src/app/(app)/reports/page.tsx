import type { Metadata } from "next";
import { getMultiCurrencyReports } from "@/actions/intelligence";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { getWorkspaceEntitlements } from "@/lib/billing/entitlements";
import { hasFeature } from "@/lib/billing/plans";
import { ReportsDashboard } from "@/components/sales-os/reports-dashboard";

export const metadata: Metadata = {
  title: "Reports & Analytics — Vanessa",
  description: "Multi-currency revenue reporting, win/loss insights, and execution velocity.",
};

export default async function ReportsPage() {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8 text-sm text-text-secondary">
        Sign in to view reports.
      </div>
    );
  }
  const { supabase, user } = auth;

  const [reportsRes, entitlements, dealCurrenciesRes] = await Promise.all([
    getMultiCurrencyReports(),
    getWorkspaceEntitlements(supabase, user.id),
    supabase.from("deals").select("currency").eq("user_id", user.id).eq("is_active", true),
  ]);
  if (!reportsRes.success || dealCurrenciesRes.error) return <div role="alert" className="mx-auto max-w-6xl px-4 py-8 text-sm text-danger">Couldn’t load complete reports. Refresh to try again.</div>;


  const availableCurrencies = Array.from(
    new Set((dealCurrenciesRes.data ?? []).map((d) => d.currency.toUpperCase()))
  ).sort();

  const initialData = reportsRes.success
    ? reportsRes.data
    : {
        openByCurrency: [],
        wonByCurrency: [],
        lostByCurrency: [],
        stageBreakdown: [],
        lostReasons: [],
        activityTotals: {
          companiesCount: 0,
          individualCustomersCount: 0,
          contactsCount: 0,
          dealsCount: 0,
          winRatePercent: 0,
          meetingsCompleted: 0,
          emailsSent: 0,
          emailsReplied: 0,
          tasksCompleted: 0,
          promisesFulfilled: 0,
        },
      };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 md:px-6">
      <div>
        <h1 className="font-serif text-2xl font-semibold text-text-primary sm:text-3xl">
          Reports &amp; Analytics
        </h1>
        <p className="mt-1 text-sm text-text-secondary">
          Real-time revenue totals isolated cleanly by currency, plus pipeline conversion and promise execution.
        </p>
      </div>

      <ReportsDashboard
        initialData={initialData}
        availableCurrencies={availableCurrencies}
        canAdvancedAnalytics={hasFeature(entitlements, "advanced_analytics")}
        canExportCsv={hasFeature(entitlements, "csv_export")}
        planName={entitlements.planName}
      />
    </div>
  );
}
