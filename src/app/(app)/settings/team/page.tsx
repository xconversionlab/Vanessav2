import type { Metadata } from "next";
import { getTeamRoster } from "@/actions/billing";
import { hasFeature } from "@/lib/billing/plans";
import { LockedFeatureCard } from "@/components/billing/locked-feature-card";
import { TeamManager } from "@/components/billing/team-manager";

export const metadata: Metadata = { title: "Team & Seats — Vanessa" };
export const dynamic = "force-dynamic";

export default async function TeamSettingsPage() {
  const result = await getTeamRoster();

  if (!result.success) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 md:px-6">
        <div className="rounded-[8px] border border-danger/30 bg-danger/5 p-6 text-sm text-danger">
          {result.error}
        </div>
      </div>
    );
  }

  const { entitlements, members } = result.data;
  if (!hasFeature(entitlements, "team_collaboration")) {
    return (
      <LockedFeatureCard
        feature="team_collaboration"
        currentPlanName={entitlements.planName}
      />
    );
  }

  return (
    <TeamManager
      workspaceName={entitlements.workspaceName}
      seatsUsed={entitlements.usage.seatsUsed}
      seatLimit={entitlements.seatLimit}
      initialMembers={members}
    />
  );
}
