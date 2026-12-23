import type { Metadata } from "next";
import Link from "next/link";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { LockedFeatureCard } from "@/components/billing/locked-feature-card";
import { ProposalForm } from "@/components/commercial/proposal-form";
import { commercialFrom, asRow } from "@/lib/commercial/db";
import { pageFeature } from "@/lib/commercial/session";

export const metadata: Metadata = { title: "New quotation — Vanessa" };

export default async function NewProposalPage({
  searchParams,
}: {
  searchParams: Promise<{ deal?: string }>;
}) {
  const gate = await pageFeature("commercial_proposals");
  if (!gate.allowed) return <LockedFeatureCard feature="commercial_proposals" currentPlanName={gate.planName} />;
  const { deal } = await searchParams;
  const dealId = deal && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(deal) ? deal : undefined;
  let title: string | undefined;
  let currency: string | undefined;
  if (dealId) {
    const auth = await requireAuthenticatedUser();
    if (auth) {
      const row = await commercialFrom(auth.supabase, "deals")
        .select("title,currency")
        .eq("id", dealId)
        .eq("user_id", auth.user.id)
        .maybeSingle();
      const data = asRow<Record<string, unknown>>(row.data);
      if (typeof data?.title === "string") title = data.title;
      if (typeof data?.currency === "string") currency = data.currency;
    }
  }
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Link href="/proposals" className="text-xs font-medium text-accent-primary hover:underline">← Quotations</Link>
      <h1 className="mt-2 font-serif text-3xl font-semibold">New quotation</h1>
      <p className="mt-2 mb-6 text-sm text-text-secondary">
        Prices use up to two decimal places and are stored in cents. Tax is calculated after the discount.
      </p>
      <ProposalForm dealId={dealId} defaultTitle={title} defaultCurrency={currency} />
    </div>
  );
}
