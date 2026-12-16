import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { getWorkspaceGovernanceData } from "@/actions/billing";
import { LockedFeatureCard } from "@/components/billing/locked-feature-card";

export const metadata: Metadata = { title: "Workspace Governance — Vanessa" };
export const dynamic = "force-dynamic";

export default async function WorkspaceAdminSettingsPage() {
  const result = await getWorkspaceGovernanceData();

  if (!result.success) {
    if (result.code === "PLAN_UPGRADE_REQUIRED") {
      return <LockedFeatureCard feature="admin_controls" requiredPlan="scale" />;
    }
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 md:px-6">
        <div className="rounded-[8px] border border-danger/30 bg-danger/5 p-6 text-sm text-danger">
          {result.error}
        </div>
      </div>
    );
  }

  const { entitlements, auditLogs, members } = result.data;

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent-primary">
            Scale Governance
          </p>
          <h1 className="mt-1 font-serif text-3xl font-semibold text-text-primary">
            Organization Admin Controls
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            Security audit trail and seat governance for{" "}
            <strong className="text-text-primary">{entitlements.workspaceName}</strong>.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#DDF3E4] px-3 py-1.5 text-xs font-semibold text-[#15572E]">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" /> Scale Governance Active
        </span>
      </div>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-surface p-4">
          <p className="text-xs text-text-secondary">Active &amp; Invited Seats</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-text-primary">
            {members.filter((m) => m.status !== "revoked").length} / {entitlements.seatLimit}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-4">
          <p className="text-xs text-text-secondary">Monthly AI Capacity</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-text-primary">
            {entitlements.monthlyAiActions.toLocaleString()}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-4">
          <p className="text-xs text-text-secondary">Audit Events Recorded</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-text-primary">{auditLogs.length}</p>
        </div>
      </section>

      <section className="rounded-[20px] border border-border bg-surface p-6">
        <h2 className="mb-4 font-serif text-xl font-semibold text-text-primary">
          Workspace Audit Trail
        </h2>
        {auditLogs.length === 0 ? (
          <p className="text-sm text-text-secondary">No workspace audit events recorded yet.</p>
        ) : (
          <div className="divide-y divide-border text-sm">
            {auditLogs.map((log) => (
              <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="font-medium text-text-primary">{log.summary}</p>
                  <p className="text-xs text-text-secondary">{log.event_type}</p>
                </div>
                <span className="text-xs text-text-secondary">
                  {new Date(log.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
