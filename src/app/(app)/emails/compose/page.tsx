import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { getWorkspaceEntitlements } from "@/lib/billing/entitlements";
import { hasFeature } from "@/lib/billing/plans";
import { getEmailTemplates } from "@/actions/email";
import { EmailComposer } from "@/components/email/email-composer";
import { ComposeTargetPicker } from "@/components/email/compose-target-picker";

export const metadata: Metadata = { title: "Compose email — Vanessa" };

export default async function ComposeEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ companyId?: string; contactId?: string }>;
}) {
  const { companyId, contactId } = await searchParams;
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return null;
  }
  const { supabase, user } = auth;

  if (!companyId) {
    const [companiesRes, contactsRes] = await Promise.all([
      supabase
        .from("companies")
        .select("id, name")
        .eq("is_active", true)
        .order("name", { ascending: true })
        .limit(200),
      supabase
        .from("contacts")
        .select("id, first_name, last_name, email, primary_company_id")
        .eq("is_active", true)
        .order("first_name", { ascending: true })
        .limit(500),
    ]);

    if (companiesRes.error || contactsRes.error) {
      return (
        <div role="alert" className="mx-auto max-w-2xl px-4 py-8 text-sm text-danger">
          Couldn&apos;t load recipients. Refresh to try again.
        </div>
      );
    }

    return (
      <div className="mx-auto max-w-2xl px-4 py-8 md:px-6">
        <h1 className="mb-1 text-xl font-bold text-text-primary">Compose email</h1>
        <p className="mb-6 text-sm text-text-secondary">
          Choose who you&apos;re writing to.
        </p>
        <ComposeTargetPicker
          companies={companiesRes.data ?? []}
          contacts={contactsRes.data ?? []}
        />
      </div>
    );
  }

  const { data: company } = await supabase
    .from("companies")
    .select("id, name")
    .eq("id", companyId)
    .maybeSingle();
  if (!company) notFound();

  let contact = null;
  if (contactId) {
    const { data: contactRow } = await supabase
      .from("contacts")
      .select("id, first_name, last_name, email")
      .eq("id", contactId)
      .maybeSingle();
    contact = contactRow;
  }

  const [templatesResult, entitlements] = await Promise.all([
    getEmailTemplates(),
    getWorkspaceEntitlements(supabase, user.id, user.email ?? ""),
  ]);
  const templates = templatesResult.success ? templatesResult.data : [];

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-6">
      <h1 className="mb-1 text-xl font-bold text-text-primary">Compose email</h1>
      <p className="mb-6 text-sm text-text-secondary">
        {company.name}
        {contact ? ` · ${contact.first_name} ${contact.last_name ?? ""}` : ""}
      </p>
      <EmailComposer
        companyId={company.id}
        contactId={contact?.id ?? null}
        contactEmail={contact?.email ?? null}
        contactName={contact ? `${contact.first_name} ${contact.last_name ?? ""}`.trim() : null}
        templates={templates}
        canAiEmailAssist={hasFeature(entitlements, "ai_email_assist")}
        canEmailAutomation={hasFeature(entitlements, "email_automation")}
        planName={entitlements.planName}
      />
    </div>
  );
}
