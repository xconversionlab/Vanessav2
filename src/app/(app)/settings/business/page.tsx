import type { Metadata } from "next";
import Link from "next/link";
import { getBusinessProfile } from "@/actions/business-profile";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { getWorkspaceEntitlements } from "@/lib/billing/entitlements";
import { BusinessProfileForm } from "@/components/sales-os/business-profile-form";

export const metadata: Metadata = {
  title: "Business Profile & Localization — Vanessa",
  description: "Configure your business model, industry, offerings summary, currencies, and regional preferences.",
};

export default async function BusinessSettingsPage() {
  const auth = await requireAuthenticatedUser();
  const [profileRes, entitlements] = await Promise.all([
    getBusinessProfile(),
    auth ? getWorkspaceEntitlements(auth.supabase, auth.user.id) : Promise.resolve(null),
  ]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-6">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-text-secondary">
            Workspace Configuration
          </p>
          <h1 className="mt-1 font-serif text-2xl font-semibold text-text-primary sm:text-3xl">
            Business Profile &amp; Localization
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            Adapt Vanessa to your business model, value propositions, currencies, and timezone.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <Link
            href="/catalog"
            className="rounded-lg border border-border bg-surface px-3 py-2 font-medium text-text-primary hover:border-accent-primary"
          >
            Products &amp; Services →
          </Link>
          <Link
            href="/settings/billing"
            className="rounded-lg border border-border bg-surface px-3 py-2 font-medium text-text-primary hover:border-accent-primary"
          >
            Plan &amp; Usage
          </Link>
        </div>
      </div>

      <BusinessProfileForm
        initialProfile={profileRes.success ? profileRes.data : null}
        workspaceName={entitlements?.workspaceName ?? "My Business"}
      />
    </div>
  );
}
