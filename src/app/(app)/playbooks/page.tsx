import type { Metadata } from "next";
import { getPlaybooks } from "@/actions/intelligence";
import { getCatalogItems } from "@/actions/catalog";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { getWorkspaceEntitlements } from "@/lib/billing/entitlements";
import { hasFeature } from "@/lib/billing/plans";
import { PlaybooksManager } from "@/components/sales-os/playbooks-manager";
import { LockedFeatureCard } from "@/components/billing/locked-feature-card";

export const metadata: Metadata = {
  title: "Sales Playbooks — Vanessa",
  description: "Dynamic sales playbooks, discovery scripts, and objection guides.",
};

export default async function PlaybooksPage() {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8 text-sm text-text-secondary">
        Sign in to manage sales playbooks.
      </div>
    );
  }
  const { supabase, user } = auth;
  const entitlements = await getWorkspaceEntitlements(supabase, user.id);

  if (!hasFeature(entitlements, "sales_playbooks")) {
    return (
      <LockedFeatureCard
        feature="sales_playbooks"
        currentPlanName={entitlements.planName}
      />
    );
  }

  const [playbooksRes, catalogRes] = await Promise.all([
    getPlaybooks(),
    getCatalogItems(),
  ]);

  if (!playbooksRes.success || !catalogRes.success) {
    return (
      <div role="alert" className="mx-auto max-w-6xl px-4 py-8 text-sm text-danger">
        Couldn&apos;t load sales playbooks right now. Refresh to try again.
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 md:px-6">
      <div>
        <h1 className="font-serif text-2xl font-semibold text-text-primary sm:text-3xl">
          Sales Playbooks
        </h1>
        <p className="mt-1 text-sm text-text-secondary">
          Opening scripts, discovery questions, qualification checklists, and objection responses built around your Business Profile.
        </p>
      </div>

      <PlaybooksManager
        initialPlaybooks={playbooksRes.data}
        catalogItems={catalogRes.data}
      />
    </div>
  );
}
