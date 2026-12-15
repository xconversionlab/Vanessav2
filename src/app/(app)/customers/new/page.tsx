import type { Metadata } from "next";
import Link from "next/link";
import { getBusinessProfile } from "@/actions/business-profile";
import { IndividualCustomerForm } from "@/components/sales-os/customer-form";

export const metadata: Metadata = {
  title: "New Individual Customer — Vanessa",
  description: "Add a direct B2C or D2C customer without requiring a company record.",
};

export default async function NewIndividualCustomerPage() {
  const profileRes = await getBusinessProfile();
  const defaultCurrency =
    profileRes.success && profileRes.data ? profileRes.data.default_currency : "USD";

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-6">
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <Link href="/customers" className="text-xs font-medium text-accent-primary hover:underline">
            ← Back to Individual Customers
          </Link>
          <h1 className="mt-2 font-serif text-2xl font-semibold text-text-primary">
            New Individual Customer
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            Track a consumer, solo buyer, or direct client with multi-deal history and preferences.
          </p>
        </div>
      </div>

      <IndividualCustomerForm defaultCurrency={defaultCurrency} />
    </div>
  );
}
