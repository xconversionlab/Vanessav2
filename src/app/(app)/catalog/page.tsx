import type { Metadata } from "next";
import Link from "next/link";
import { getCatalogItems } from "@/actions/catalog";
import { getBusinessProfile } from "@/actions/business-profile";
import { CatalogManager } from "@/components/sales-os/catalog-manager";
import { getWorkspaceEntitlements } from "@/lib/billing/entitlements";
import { hasFeature } from "@/lib/billing/plans";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";

export const metadata: Metadata = {
  title: "Products & Services Catalogue — Vanessa",
  description: "Manage products, services, subscriptions, and pricing in any currency.",
};

export default async function CatalogPage() {
  const auth = await requireAuthenticatedUser();
  const [catalogRes, profileRes, entitlements] = await Promise.all([
    getCatalogItems(),
    getBusinessProfile(),
    auth ? getWorkspaceEntitlements(auth.supabase, auth.user.id) : Promise.resolve(null),
  ]);
  if (!catalogRes.success) return <div role="alert" className="mx-auto max-w-6xl px-4 py-8 text-sm text-danger">Couldn’t load the catalogue. Refresh to try again.</div>;


  const canExport = entitlements ? hasFeature(entitlements, "csv_export") : false;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-6">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-text-secondary">
            Offerings &amp; Pricing
          </p>
          <h1 className="mt-1 font-serif text-2xl font-semibold text-text-primary sm:text-3xl">
            Products &amp; Services Catalogue
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            Define what you sell across currencies so deals and Opportunity Matchmaker stay grounded in real offerings.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Link
            href="/deals"
            className="rounded-lg border border-border bg-surface px-3 py-2 font-medium text-text-primary hover:border-accent-primary"
          >
            Open Deals →
          </Link>
          {canExport && (
            <a
              href="/api/export?entity=catalog_items"
              className="rounded-lg border border-border bg-surface px-3 py-2 font-medium text-text-primary hover:border-accent-primary"
            >
              Export CSV
            </a>
          )}
        </div>
      </div>

      <CatalogManager
        initialItems={catalogRes.success ? catalogRes.data : []}
        defaultCurrency={profileRes.success && profileRes.data ? profileRes.data.default_currency : "USD"}
      />
    </div>
  );
}
