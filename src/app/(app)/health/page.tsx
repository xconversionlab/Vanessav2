import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getDataHealth } from "@/actions/data-health";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";

export const metadata: Metadata = { title: "Data health — Vanessa" };

const KIND_LABEL = {
  missing_channel: "No way to reach them",
  duplicate_company: "Possible duplicate company",
  duplicate_email: "Shared email",
} as const;

export default async function DataHealthPage() {
  const auth = await requireAuthenticatedUser();
  if (!auth) redirect("/login");

  const result = await getDataHealth();
  const data = result.success ? result.data : null;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="mb-6">
        <h1 className="font-serif text-3xl font-semibold tracking-tight">Data health</h1>
        <p className="mt-2 max-w-xl text-sm text-text-secondary">
          Missing contact channels and possible duplicates in your active records. This page only lists them. It does not merge or delete anything.
        </p>
      </div>

      {!result.success && (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/5 p-4 text-sm text-danger">
          {result.error}
        </p>
      )}

      {data && (
        <>
          <p className="mb-4 text-xs text-text-secondary">
            Scanned {data.companiesScanned} companies and {data.contactsScanned} contacts.
            {data.capped ? " The scan stopped at the safety limit, so older records may be missing from this list." : ""}
          </p>
          {data.issues.length === 0 ? (
            <p className="rounded-2xl border border-border bg-surface px-5 py-8 text-center text-sm text-text-secondary">
              No missing channels or name/email duplicates in the scanned records.
            </p>
          ) : (
            <ul className="space-y-3">
              {data.issues.map((issue) => (
                <li key={issue.id}>
                  <Link href={issue.href} className="block rounded-xl border border-border bg-surface p-4 hover:border-accent-primary">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                      {KIND_LABEL[issue.kind]}
                    </p>
                    <p className="mt-1 font-medium">{issue.title}</p>
                    <p className="mt-1 text-sm text-text-secondary">{issue.detail}</p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
