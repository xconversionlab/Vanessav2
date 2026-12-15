import type { Metadata } from "next";
import { getCoachingHistory } from "@/actions/coaching";
import { CoachingHistory } from "@/components/coaching/coaching-history";
import { LockedFeatureCard } from "@/components/billing/locked-feature-card";

export const metadata: Metadata = { title: "Coaching history — Vanessa" };

export default async function CoachingHistoryPage() {
  const result = await getCoachingHistory({ page: 1, pageSize: 20 });

  if (!result.success) {
    if (result.code === "PLAN_UPGRADE_REQUIRED") {
      return <LockedFeatureCard feature="coaching_intelligence" />;
    }
    return (
      <div className="mx-auto max-w-5xl px-4 py-8 md:px-6">
        <h1 className="mb-6 text-xl font-bold text-text-primary">Coaching history</h1>
        <div className="rounded-[8px] border border-danger/30 bg-danger/5 p-6 text-sm text-danger">
          {result.error}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-6">
      <h1 className="mb-6 text-xl font-bold text-text-primary">Coaching history</h1>
      <CoachingHistory initialReports={result.data.reports} initialTotal={result.data.total} />
    </div>
  );
}
