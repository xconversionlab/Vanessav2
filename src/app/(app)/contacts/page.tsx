import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Download, Lock, Plus, Upload } from "lucide-react";
import { getContactsPaged } from "@/actions/contacts";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { getWorkspaceEntitlements } from "@/lib/billing/entitlements";
import { hasFeature } from "@/lib/billing/plans";
import { ContactCard } from "@/components/contacts/contact-card";
import { ContactFilters } from "@/components/contacts/contact-filters";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { Button } from "@/components/ui/button";
import type { ContactFilters as ContactFiltersType } from "@/types/contact";

export const metadata: Metadata = { title: "Contacts — Vanessa" };

async function ContactList({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; role?: string; page?: string }>;
}) {
  const resolvedParams = await searchParams;
  const page = Math.max(1, Number.parseInt(resolvedParams.page ?? "1", 10) || 1);
  const filters: ContactFiltersType = {
    search: resolvedParams.search,
    role: resolvedParams.role,
  };

  const result = await getContactsPaged(filters, page, 36);

  if (!result.success) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DC4545]/30 bg-[#FEECEC] p-5 text-sm text-[#DC4545]"
      >
        <span>{result.error}</span>
        <Link href="/contacts" className="font-semibold underline">
          Retry
        </Link>
      </div>
    );
  }

  const buildPageHref = (targetPage: number) => {
    const sp = new URLSearchParams();
    if (resolvedParams.search) sp.set("search", resolvedParams.search);
    if (resolvedParams.role) sp.set("role", resolvedParams.role);
    sp.set("page", String(targetPage));
    return `/contacts?${sp.toString()}`;
  };

  if (result.data.items.length === 0) {
    const hasFilters = Boolean(resolvedParams.search || resolvedParams.role);
    return (
      <>
        <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-surface py-16 text-center">
          <p className="text-text-primary">
            {hasFilters ? "No contacts match those filters." : "No contacts yet."}
          </p>
          {!hasFilters && (
            <Link href="/contacts/new">
              <Button size="sm">Add your first contact</Button>
            </Link>
          )}
        </div>
        <PaginationBar
          page={result.data.page}
          pageSize={result.data.pageSize}
          totalCount={result.data.totalCount}
          buildHref={buildPageHref}
        />
      </>
    );
  }

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {result.data.items.map((contact) => (
          <ContactCard key={contact.id} contact={contact} />
        ))}
      </div>
      <PaginationBar
        page={result.data.page}
        pageSize={result.data.pageSize}
        totalCount={result.data.totalCount}
        buildHref={buildPageHref}
      />
    </>
  );
}

export default async function ContactsPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; role?: string; page?: string }>;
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
        <div className="flex items-baseline gap-3">
          <h1 className="font-serif text-2xl font-semibold text-text-primary sm:text-3xl">
            Contacts
          </h1>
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
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F59E42]/40 bg-[#FFF4E5] px-4 py-3 text-xs text-[#7A4100]">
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
        <div key={i} className="h-24 rounded-xl border border-border bg-surface" />
      ))}
    </div>
  );
}
