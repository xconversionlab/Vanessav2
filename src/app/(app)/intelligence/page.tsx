import type { Metadata } from "next";
import { getRevenueRadarAndPulse } from "@/actions/intelligence";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { getWorkspaceEntitlements } from "@/lib/billing/entitlements";
import { hasFeature } from "@/lib/billing/plans";
import { IntelligenceHub } from "@/components/sales-os/intelligence-hub";

export const metadata: Metadata = {
  title: "AI Intelligence Hub — Vanessa",
  description:
    "Ask Vanessa, Revenue Radar, Relationship Pulse, Deal Autopsies, Opportunity Matchmaker, and Sales Simulator.",
};

export default async function IntelligencePage() {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8 text-sm text-text-secondary">
        Sign in to open the AI Intelligence Hub.
      </div>
    );
  }
  const { supabase, user } = auth;

  const [radarRes, entitlements, companiesRes, contactsRes] = await Promise.all([
    getRevenueRadarAndPulse(),
    getWorkspaceEntitlements(supabase, user.id),
    supabase
      .from("companies")
      .select("id, name")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("name", { ascending: true })
      .limit(100),
    supabase
      .from("contacts")
      .select("id, first_name, last_name")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("first_name", { ascending: true })
      .limit(100),
  ]);

  const radarData = radarRes.success
    ? radarRes.data
    : { radarSignals: [], pulseItems: [], recentAutopsies: [], locked: true };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 md:px-6">
      <div>
        <h1 className="font-serif text-2xl font-semibold text-text-primary sm:text-3xl">
          Vanessa AI Intelligence Suite
        </h1>
        <p className="mt-1 text-sm text-text-secondary">
          Proactive revenue signals, relationship health pulse, lost-deal forensics, catalog matchmaking, and interactive roleplay coaching.
        </p>
      </div>

      <IntelligenceHub
        radarSignals={radarData.radarSignals}
        pulseItems={radarData.pulseItems}
        recentAutopsies={radarData.recentAutopsies}
        companies={companiesRes.data ?? []}
        customers={(contactsRes.data ?? []).map((c) => ({
          id: c.id,
          label: [c.first_name, c.last_name].filter(Boolean).join(" "),
        }))}
        entitlements={{
          askVanessa: hasFeature(entitlements, "ask_vanessa_ai"),
          revenueRadar: hasFeature(entitlements, "ai_revenue_radar"),
          matchmaker: hasFeature(entitlements, "ai_matchmaker"),
          simulator: hasFeature(entitlements, "ai_sales_simulator"),
          dealAutopsy: hasFeature(entitlements, "ai_deal_autopsy"),
          planName: entitlements.planName,
        }}
      />
    </div>
  );
}
