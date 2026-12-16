import type { Metadata } from "next";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { getSuperAdminDashboardData } from "@/actions/admin";
import { SuperAdminDashboard } from "@/components/admin/super-admin-dashboard";
import { PaginationBar } from "@/components/ui/pagination-bar";

export const metadata: Metadata = { title: "Founder Super Admin — Vanessa" };
export const dynamic = "force-dynamic";

export default async function SuperAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const search = typeof sp.q === "string" ? sp.q.slice(0, 120) : "";

  const result = await getSuperAdminDashboardData({ page, pageSize: 50, search });

  if (!result.success) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 md:px-6">
        <div className="rounded-[20px] border border-border bg-surface p-8 text-center">
          <ShieldAlert className="mx-auto h-8 w-8 text-[#DC4545]" aria-hidden="true" />
          <h1 className="mt-4 font-serif text-2xl font-semibold text-text-primary">
            Founder Access Required
          </h1>
          <p className="mt-2 text-sm text-text-secondary">{result.error}</p>
          <Link
            href="/dashboard"
            className="mt-6 inline-flex rounded-xl bg-accent-primary px-5 py-2.5 text-sm font-semibold text-white"
          >
            Return to Overview
          </Link>
        </div>
      </div>
    );
  }

  const buildPageHref = (targetPage: number) => {
    const params = new URLSearchParams();
    if (search) params.set("q", search);
    params.set("page", String(targetPage));
    return `/admin?${params.toString()}`;
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 md:px-6">
      <SuperAdminDashboard
        initialPlans={result.data.plans}
        initialWorkspaces={result.data.workspaces}
        initialAuditLogs={result.data.auditLogs}
        totalWorkspaces={result.data.totalWorkspaces}
      />
      <PaginationBar
        page={result.data.page}
        pageSize={result.data.pageSize}
        totalCount={result.data.totalWorkspaces}
        buildHref={buildPageHref}
      />
    </div>
  );
}
