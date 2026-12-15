import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FileText, Lock, Plus } from "lucide-react";
import { searchEmails, getEmailAnalytics } from "@/actions/email";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { getWorkspaceEntitlements } from "@/lib/billing/entitlements";
import { hasFeature } from "@/lib/billing/plans";
import { EmailAnalyticsDashboard } from "@/components/email/email-analytics";
import { EmailList } from "@/components/email/email-list";
import { ProcessQueueButton } from "@/components/email/process-queue-button";
import { LockedFeatureCard } from "@/components/billing/locked-feature-card";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Emails — Vanessa" };

async function EmailsContent({ planName }: { planName: string }) {
  const [emailsResult, analyticsResult] = await Promise.all([
    searchEmails({}),
    getEmailAnalytics(),
  ]);

  return (
    <div className="flex flex-col gap-8">
      {analyticsResult.success ? (
        <EmailAnalyticsDashboard analytics={analyticsResult.data} />
      ) : analyticsResult.code === "PLAN_UPGRADE_REQUIRED" ? (
        <LockedFeatureCard
          feature="advanced_analytics"
          currentPlanName={planName}
          compact
        />
      ) : null}

      {emailsResult.success ? (
        <EmailList emails={emailsResult.data} />
      ) : (
        <p className="text-sm text-danger">{emailsResult.error}</p>
      )}
    </div>
  );
}

export default async function EmailsPage() {
  const auth = await requireAuthenticatedUser();
  const entitlements = auth
    ? await getWorkspaceEntitlements(auth.supabase, auth.user.id, auth.user.email ?? "")
    : null;

  const canAutomation = entitlements
    ? hasFeature(entitlements, "email_automation")
    : true;
  const planName = entitlements?.planName ?? "Free";

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-text-primary">Emails</h1>
        <div className="flex flex-wrap items-center gap-2">
          {canAutomation ? (
            <ProcessQueueButton />
          ) : (
            <Link
              href="/settings/billing"
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary hover:border-accent-primary"
            >
              <Lock className="h-3.5 w-3.5" /> Queue automation on Team
            </Link>
          )}
          <Link href="/emails/templates">
            <Button size="sm" variant="secondary">
              <FileText className="h-4 w-4" aria-hidden="true" />
              Templates
            </Button>
          </Link>
          <Link href="/emails/compose">
            <Button size="sm">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Compose
            </Button>
          </Link>
        </div>
      </div>

      <Suspense fallback={<div className="py-16 text-center text-text-secondary">Loading…</div>}>
        <EmailsContent planName={planName} />
      </Suspense>
    </div>
  );
}
