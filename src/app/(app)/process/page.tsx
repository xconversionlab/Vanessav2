import type { Metadata } from "next";
import Link from "next/link";
import { getCompanies } from "@/actions/companies";
import { getContacts } from "@/actions/contacts";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { getWorkspaceEntitlements } from "@/lib/billing/entitlements";
import { hasFeature } from "@/lib/billing/plans";
import { ProcessorClient } from "@/components/process/processor-client";

export const metadata: Metadata = { title: "Process a Call — Vanessa" };

export default async function ProcessPage() {
  const [auth, companiesResult, contactsResult] = await Promise.all([
    requireAuthenticatedUser(),
    getCompanies({}),
    getContacts({}),
  ]);

  const entitlements = auth
    ? await getWorkspaceEntitlements(auth.supabase, auth.user.id, auth.user.email ?? "")
    : null;

  const companies = companiesResult.success
    ? companiesResult.data.map((c) => ({ id: c.id, name: c.name }))
    : [];
  const contacts = contactsResult.success
    ? contactsResult.data.map((c) => ({
        id: c.id,
        first_name: c.first_name,
        last_name: c.last_name,
        primary_company_id: c.primary_company_id,
      }))
    : [];

  const canCoaching = entitlements ? hasFeature(entitlements, "coaching_intelligence") : true;
  const canEmailAssist = entitlements ? hasFeature(entitlements, "ai_email_assist") : true;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 md:px-6">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-text-primary">Process a Call</h1>
          <p className="mt-1 text-sm text-text-secondary">
            Paste a QUO transcript and Vanessa will update the timeline and extract action items &amp;
            promises{canCoaching || canEmailAssist ? ", plus draft follow-ups and coach the call" : ""}.
          </p>
        </div>

        {entitlements && (
          <Link
            href="/settings/billing"
            className="rounded-xl border border-border bg-surface px-3.5 py-2 font-mono text-xs font-medium tabular-nums text-text-primary hover:border-accent-primary whitespace-nowrap shrink-0"
          >
            <strong className="text-accent-primary">{entitlements.aiActionsRemaining}</strong> /{" "}
            {entitlements.monthlyAiActions} AI actions left
          </Link>
        )}
      </div>

      {entitlements && entitlements.aiActionsRemaining === 0 && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/30 bg-danger/5 px-4 py-3 text-xs text-danger">
          <span>
            You have used all {entitlements.monthlyAiActions} monthly AI actions on the{" "}
            {entitlements.planName} plan.
          </span>
          <Link href="/settings/billing" className="font-semibold underline">
            View plan &amp; reset date
          </Link>
        </div>
      )}

      <ProcessorClient companies={companies} contacts={contacts} />
    </div>
  );
}
