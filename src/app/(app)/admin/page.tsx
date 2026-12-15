import type { Metadata } from "next";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { getSuperAdminDashboardData } from "@/actions/admin";
import { SuperAdminDashboard } from "@/components/admin/super-admin-dashboard";

export const metadata: Metadata = { title: "Founder Super Admin — Vanessa" };
export const dynamic = "force-dynamic";

export default async function SuperAdminPage() {
  const result = await getSuperAdminDashboardData();

  if (!result.success) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 md:px-6">
        <div className="rounded-[24px] border border-border bg-surface p-8 text-center">
          <ShieldAlert className="mx-auto h-8 w-8 text-danger" aria-hidden="true" />
          <h1 className="mt-4 font-serif text-2xl font-semibold text-text-primary">
            Founder Access Required
          </h1>
          <p className="mt-2 text-sm text-text-secondary">{result.error}</p>
          <Link
            href="/dashboard"
            className="mt-6 inline-flex rounded-full bg-accent-primary px-5 py-2.5 text-sm font-semibold text-white"
          >
            Return to Overview
          </Link>
        </div>
      </div>
    );
  }

  return (
    <SuperAdminDashboard
      initialPlans={result.data.plans}
      initialWorkspaces={result.data.workspaces}
      initialAuditLogs={result.data.auditLogs}
    />
  );
}
