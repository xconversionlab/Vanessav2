import type { Metadata } from "next";
import { getDeals, getPipelines } from "@/actions/pipelines";
import { getBusinessProfile } from "@/actions/business-profile";
import { getCatalogItems } from "@/actions/catalog";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { getWorkspaceEntitlements } from "@/lib/billing/entitlements";
import { hasFeature } from "@/lib/billing/plans";
import { DealsWorkspace } from "@/components/sales-os/deals-workspace";

export const metadata: Metadata = {
  title: "Deals & Pipelines — Vanessa",
  description: "Customizable multi-pipeline Kanban board and deal workspace.",
};

export default async function DealsPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string; companyId?: string; contactId?: string }>;
}) {
  const sp = await searchParams;
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8 text-sm text-text-secondary">
        Sign in to manage deals.
      </div>
    );
  }
  const { supabase, user } = auth;

  const [
    pipelinesRes,
    dealsRes,
    profileRes,
    catalogRes,
    entitlements,
    companiesRes,
    contactsRes,
  ] = await Promise.all([
    getPipelines(),
    getDeals(),
    getBusinessProfile(),
    getCatalogItems(),
    getWorkspaceEntitlements(supabase, user.id),
    supabase
      .from("companies")
      .select("id, name")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("name", { ascending: true })
      .limit(200),
    supabase
      .from("contacts")
      .select("id, first_name, last_name, customer_kind")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("first_name", { ascending: true })
      .limit(200),
  ]);
  if (!pipelinesRes.success || !dealsRes.success || !catalogRes.success || companiesRes.error || contactsRes.error) return <div role="alert" className="mx-auto max-w-6xl px-4 py-8 text-sm text-danger">Couldn’t load the deals workspace. Refresh to try again.</div>;


  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 md:px-6">
      <div>
        <h1 className="font-serif text-2xl font-semibold text-text-primary sm:text-3xl">
          Deals &amp; Opportunities
        </h1>
        <p className="mt-1 text-sm text-text-secondary">
          Track B2B and individual customer deals across customizable stages and currencies. Drag deals between stages to persist updates.
        </p>
      </div>

      <DealsWorkspace
        initialPipelines={pipelinesRes.success ? pipelinesRes.data : []}
        initialDeals={dealsRes.success ? dealsRes.data : []}
        companies={companiesRes.data ?? []}
        contacts={contactsRes.data ?? []}
        catalogItems={catalogRes.success ? catalogRes.data : []}
        defaultCurrency={(profileRes.success ? profileRes.data?.default_currency : undefined) ?? "USD"}
        canMultiPipeline={hasFeature(entitlements, "multi_pipeline")}
        canExportCsv={hasFeature(entitlements, "csv_export")}
        initialNewModal={sp.new === "1"}
        preselectedCompanyId={sp.companyId ?? ""}
        preselectedContactId={sp.contactId ?? ""}
      />
    </div>
  );
}
