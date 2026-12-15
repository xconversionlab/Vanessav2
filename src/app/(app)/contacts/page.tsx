import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Download, Lock, Plus, Upload } from "lucide-react";
import { getContacts } from "@/actions/contacts";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { getWorkspaceEntitlements } from "@/lib/billing/entitlements";
import { hasFeature } from "@/lib/billing/plans";
import { ContactCard } from "@/components/contacts/contact-card";
import { ContactFilters } from "@/components/contacts/contact-filters";
import { Button } from "@/components/ui/button";
import type { ContactFilters as ContactFiltersType } from "@/types/contact";

export const metadata: Metadata = { title: "Contacts — Vanessa" };

async function ContactList({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; role?: string }>;
}) {
  const resolvedParams = await searchParams;
  const filters: ContactFiltersType = {
    search: resolvedParams.search,
    role: resolvedParams.role,
  };

  const result = await getContacts(filters);

  if (!result.success) {
    return (
      <div className="rounded-[8px] border border-danger/30 bg-danger/5 p-6 text-sm text-danger">
        {result.error}
      </div>
    );
  }

  if (result.data.length === 0) {
    const hasFilters = Boolean(resolvedParams.search || resolvedParams.role);
    return (
      <div className="flex flex-col items-center gap-3 rounded-[8px] border border-border bg-surface py-16 text-center">
        <p className="text-text-primary">
          {hasFilters ? "No contacts match those filters." : "No contacts yet."}
        </p>
        {!hasFilters && (
          <Link href="/contacts/new">
            <Button size="sm">Add your first contact</Button>
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {result.data.map((contact) => (
        <ContactCard key={contact.id} contact={contact} />
      ))}
    </div>
  );
}

export default async function ContactsPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; role?: string }>;
}) {
  const auth = await requireAuthenticatedUser();
  const entitlements = auth
    ? await getWorkspaceEntitlements(auth.supabase, auth.user.id, auth.user.email ?? "")
    : null;

  const canImport = entitlements ? hasFeature(entitlements, "bulk_csv_import") : true;
  const canExport = entitlements ? hasFeature(entitlements, "csv_export") : false;
  const atContactLimit =
    entitlements &&
    entitlements.maxContacts !== null &&
    entitlements.usage.contactsCount >= entitlements.maxContacts;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="font-serif text-2xl font-semibold text-text-primary">Contacts</h1>
          {entitlements && (
            <span className="font-mono text-xs text-text-secondary tabular-nums">
              {entitlements.usage.contactsCount}
              {entitlements.maxContacts !== null ? ` / ${entitlements.maxContacts}` : ""} active
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canExport ? (
            <a href="/api/export?entity=contacts">
              <Button size="sm" variant="secondary">
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export CSV
              </Button>
            </a>
          ) : (
            <Link href="/settings/billing">
              <Button size="sm" variant="secondary">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Export
              </Button>
            </Link>
          )}
          <Link href="/companies/import">
            <Button size="sm" variant="secondary">
              {canImport ? (
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Import
            </Button>
          </Link>
          <Link href="/contacts/new">
            <Button size="sm">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add contact
            </Button>
          </Link>
        </div>
      </div>

      {atContactLimit && entitlements && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/40 bg-[#F8E7D1]/50 px-4 py-3 text-xs text-text-primary">
          <span>
            You&apos;ve reached your {entitlements.planName} limit of{" "}
            <strong>{entitlements.maxContacts}</strong> active contacts.
          </span>
          <Link href="/settings/billing" className="font-semibold text-accent-primary hover:underline">
            View upgrade options →
          </Link>
        </div>
      )}

      <div className="mb-6">
        <Suspense>
          <ContactFilters />
        </Suspense>
      </div>

      <Suspense fallback={<ContactListSkeleton />}>
        <ContactList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function ContactListSkeleton() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="h-24 animate-pulse rounded-[8px] border border-border bg-surface" />
      ))}
    </div>
  );
}
