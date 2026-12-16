import type { Metadata } from "next";
import Link from "next/link";
import { UserPlus, Users } from "lucide-react";
import { getContactsPaged } from "@/actions/contacts";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { getWorkspaceEntitlements } from "@/lib/billing/entitlements";
import { hasFeature } from "@/lib/billing/plans";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Individual Customers — Vanessa",
  description: "Manage B2C and D2C individual buyers directly without requiring a company record.",
};

export default async function IndividualCustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const { q, page: rawPage } = await searchParams;
  const page = Math.max(1, Number.parseInt(rawPage ?? "1", 10) || 1);
  const auth = await requireAuthenticatedUser();
  const [customersRes, entitlements] = await Promise.all([
    getContactsPaged({ customerKind: "individual_customer", search: q }, page, 40),
    auth ? getWorkspaceEntitlements(auth.supabase, auth.user.id) : Promise.resolve(null),
  ]);

  const canExport = entitlements ? hasFeature(entitlements, "csv_export") : false;
  const buildPageHref = (targetPage: number) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    sp.set("page", String(targetPage));
    return `/customers?${sp.toString()}`;
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-6">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
            B2C &amp; Direct Buyers
          </p>
          <h1 className="mt-1 font-serif text-2xl font-semibold text-text-primary sm:text-3xl">
            Individual Customers
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            Serve direct consumers, solo clients, and hybrid buyers independently — with full deals,
            meetings, and Customer 360 history.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canExport && (
            <a
              href="/api/export?entity=individual_customers"
              className="rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-text-primary hover:border-accent-primary"
            >
              Export CSV
            </a>
          )}
          <Link href="/customers/new">
            <Button>
              <UserPlus className="h-4 w-4" aria-hidden="true" /> New Customer
            </Button>
          </Link>
        </div>
      </div>

      <form method="GET" className="mb-5 flex max-w-md gap-2">
        <input
          name="q"
          defaultValue={q ?? ""}
          placeholder="Search individual customers by name, city, or email..."
          className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary"
        />
        <Button type="submit" variant="secondary">
          Filter
        </Button>
      </form>

      {!customersRes.success ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DC4545]/30 bg-[#FEECEC] p-5 text-sm text-[#DC4545]"
        >
          <span>{customersRes.error}</span>
          <Link href="/customers" className="font-semibold underline">
            Retry
          </Link>
        </div>
      ) : customersRes.data.items.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface p-10 text-center">
          <Users className="mx-auto h-8 w-8 text-text-secondary" aria-hidden="true" />
          <h2 className="mt-3 text-base font-semibold text-text-primary">
            {q ? "No customers match that search" : "No individual customers yet"}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-text-secondary">
            Add direct buyers, coaching clients, or consumers without needing to attach them to an
            organization.
          </p>
          {!q && (
            <div className="mt-4">
              <Link href="/customers/new">
                <Button>Add Individual Customer</Button>
              </Link>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border border-border bg-surface">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border text-xs uppercase tracking-wider text-text-secondary">
                <tr>
                  <th className="px-4 py-3 font-medium">Customer</th>
                  <th className="px-4 py-3 font-medium">Contact</th>
                  <th className="px-4 py-3 font-medium">Location</th>
                  <th className="px-4 py-3 font-medium">Currency</th>
                  <th className="px-4 py-3 text-right font-medium">Relationship</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {customersRes.data.items.map((c) => (
                  <tr key={c.id} className="hover:bg-background/60">
                    <td className="px-4 py-3 font-medium text-text-primary">
                      <Link
                        href={`/customers/${c.id}`}
                        className="hover:text-accent-primary hover:underline"
                      >
                        {[c.first_name, c.last_name].filter(Boolean).join(" ")}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-text-secondary">
                      {[c.email, c.phone].filter(Boolean).join(" · ") || "—"}
                    </td>
                    <td className="px-4 py-3 text-text-secondary">
                      {[c.city, c.country].filter(Boolean).join(", ") || "—"}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-text-secondary">
                      {c.preferred_currency || "USD"}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-text-primary">
                      {c.ai_relationship_score != null ? `${c.ai_relationship_score}/100` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar
            page={customersRes.data.page}
            pageSize={customersRes.data.pageSize}
            totalCount={customersRes.data.totalCount}
            buildHref={buildPageHref}
          />
        </>
      )}
    </div>
  );
}
