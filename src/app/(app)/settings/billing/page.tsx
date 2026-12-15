import type { Metadata } from "next";
import { getBillingOverview } from "@/actions/billing";
import { BillingDashboard } from "@/components/billing/billing-dashboard";

export const metadata: Metadata = { title: "Plan & Usage — Vanessa" };
export const dynamic = "force-dynamic";

export default async function BillingPage() {
  const result = await getBillingOverview();

  if (!result.success) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 md:px-6">
        <div className="rounded-[8px] border border-danger/30 bg-danger/5 p-6 text-sm text-danger">
          {result.error}
        </div>
      </div>
    );
  }

  return (
    <BillingDashboard
      entitlements={result.data.entitlements}
      plans={result.data.plans}
      usageHistory={result.data.usageHistory}
      paymentGatewayConfigured={result.data.paymentGatewayConfigured}
    />
  );
}
