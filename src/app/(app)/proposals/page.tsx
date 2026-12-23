import type { Metadata } from "next";
import Link from "next/link";
import { listProposals } from "@/actions/proposals";
import { LockedFeatureCard } from "@/components/billing/locked-feature-card";
import { formatCents } from "@/lib/commercial/display";
import { pageFeature } from "@/lib/commercial/session";

export const metadata: Metadata = { title: "Quotations — Vanessa" };

export default async function ProposalsPage() {
  const gate = await pageFeature("commercial_proposals");
  if (!gate.allowed) return <LockedFeatureCard feature="commercial_proposals" currentPlanName={gate.planName} />;
  const result = await listProposals();
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-tight">Quotations</h1>
          <p className="mt-2 max-w-xl text-sm text-text-secondary">
            Totals come from the lines you save. A client acceptance updates the next step on the linked deal. It does not mark the deal won.
          </p>
        </div>
        <Link href="/proposals/new" className="rounded-xl bg-accent-primary px-4 py-2 text-sm font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary">
          New quotation
        </Link>
      </div>
      {!result.success && (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/5 p-4 text-sm text-danger">{result.error}</p>
      )}
      {result.success && result.data.length === 0 && (
        <p className="py-8 text-sm text-text-secondary">
          No quotations yet. Open a deal and add one from there, or start a quotation that is not tied to a deal.
        </p>
      )}
      <div className="space-y-3">
        {result.success &&
          result.data.map((proposal) => (
            <Link key={proposal.id} href={`/proposals/${proposal.id}`} className="block rounded-xl border border-border bg-surface p-4 hover:border-accent-primary">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-medium">{proposal.number} · {proposal.title}</p>
                  <p className="mt-1 text-sm text-text-secondary">
                    {proposal.status} · rev {proposal.revision_number}
                    {proposal.deal_id ? " · linked to a deal" : ""}
                  </p>
                </div>
                <p className="font-mono text-sm tabular-nums">{formatCents(proposal.total_cents, proposal.currency)}</p>
              </div>
            </Link>
          ))}
      </div>
    </div>
  );
}
