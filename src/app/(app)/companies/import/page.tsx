import type { Metadata } from "next";
import { getPendingImports } from "@/actions/import";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { getWorkspaceEntitlements } from "@/lib/billing/entitlements";
import { hasFeature } from "@/lib/billing/plans";
import { ImportWizard } from "@/components/import/import-wizard";
import { ImportHistory } from "@/components/import/import-history";
import { LockedFeatureCard } from "@/components/billing/locked-feature-card";

export const metadata: Metadata = { title: "Import CRM Data — Vanessa" };

export default async function ImportPage() {
  const auth = await requireAuthenticatedUser();
  if (auth) {
    const entitlements = await getWorkspaceEntitlements(
      auth.supabase,
      auth.user.id,
      auth.user.email ?? ""
    );
    if (!hasFeature(entitlements, "bulk_csv_import")) {
      return (
        <LockedFeatureCard
          feature="bulk_csv_import"
          currentPlanName={entitlements.planName}
        />
      );
    }
  }

  const historyResult = await getPendingImports();
  const history = historyResult.success ? historyResult.data : [];

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-6">
      <h1 className="font-serif text-2xl font-semibold text-text-primary sm:text-3xl">
        Universal CSV Import
      </h1>
      <p className="mb-6 mt-1 text-sm text-text-secondary">
        Import Companies, Individual Customers, Contacts, Deals, or Products &amp; Services with column mapping, row validation, duplicate checks, and undo rollback.
      </p>

      <div className="mb-10 rounded-[8px] border border-border bg-surface p-6">
        <ImportWizard />
      </div>

      {history.length > 0 && (
        <div>
          <h2 className="mb-3 text-sm font-semibold text-text-primary">Import history</h2>
          <ImportHistory imports={history} />
        </div>
      )}
    </div>
  );
}
