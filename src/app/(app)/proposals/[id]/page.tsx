import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getProposal } from "@/actions/proposals";
import { LockedFeatureCard } from "@/components/billing/locked-feature-card";
import { ReviseProposalButton, SendProposalButton, ClientLinkButton } from "@/components/commercial/record-actions";
import { formatCents, shareUrl } from "@/lib/commercial/display";
import { pageFeature } from "@/lib/commercial/session";

export const metadata: Metadata = { title: "Quotation — Vanessa" };

export default async function ProposalDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const gate = await pageFeature("commercial_proposals");
  if (!gate.allowed) return <LockedFeatureCard feature="commercial_proposals" currentPlanName={gate.planName} />;
  const { id } = await params;
  const result = await getProposal(id);
  if (!result.success) {
    if (result.code === "NOT_FOUND") notFound();
    return <p role="alert" className="mx-auto max-w-3xl px-4 py-8 text-sm text-danger">{result.error}</p>;
  }
  const { proposal, lines } = result.data;
  const share = shareUrl(`/share/proposal/${proposal.share_token}`);
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Link href="/proposals" className="text-xs font-medium text-accent-primary hover:underline">← Quotations</Link>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-semibold">{proposal.title}</h1>
          <p className="mt-1 text-sm text-text-secondary">
            {proposal.number} · {proposal.status} · revision {proposal.revision_number}
            {proposal.valid_until ? ` · valid until ${proposal.valid_until}` : ""}
          </p>
        </div>
        <p className="font-mono text-xl tabular-nums">{formatCents(proposal.total_cents, proposal.currency)}</p>
      </div>
      {proposal.deal_id && (
        <Link href={`/deals/${proposal.deal_id}`} className="mt-3 inline-block text-sm font-semibold text-accent-primary">
          Open linked deal
        </Link>
      )}
      <div className="mt-6 overflow-x-auto rounded-2xl border border-border">
        <table className="w-full min-w-[32rem] text-left text-sm">
          <thead className="bg-background text-xs uppercase tracking-wider text-text-secondary">
            <tr>
              <th scope="col" className="px-3 py-2">Description</th>
              <th scope="col" className="px-3 py-2">Qty</th>
              <th scope="col" className="px-3 py-2">Unit</th>
              <th scope="col" className="px-3 py-2">Amount</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr key={line.id} className="border-t border-border">
                <td className="px-3 py-2">{line.description}</td>
                <td className="px-3 py-2 tabular-nums">{line.quantity}</td>
                <td className="px-3 py-2 tabular-nums">{formatCents(line.unit_price_cents, proposal.currency)}</td>
                <td className="px-3 py-2 tabular-nums">{formatCents(line.line_cents, proposal.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="mt-4 space-y-1 text-sm">
        <div className="flex justify-between"><dt>Subtotal</dt><dd className="tabular-nums">{formatCents(proposal.subtotal_cents, proposal.currency)}</dd></div>
        <div className="flex justify-between"><dt>Discount</dt><dd className="tabular-nums">{formatCents(proposal.discount_cents, proposal.currency)}</dd></div>
        <div className="flex justify-between"><dt>Tax ({proposal.tax_rate}%)</dt><dd className="tabular-nums">{formatCents(proposal.tax_cents, proposal.currency)}</dd></div>
      </dl>
      {proposal.notes && <p className="mt-4 text-sm text-text-secondary">{proposal.notes}</p>}
      {proposal.client_name && <p className="mt-2 text-sm">Client name on file: {proposal.client_name}</p>}
      <div className="mt-6 flex flex-wrap gap-2">
        {proposal.status === "draft" && <SendProposalButton id={proposal.id} />}
        <ReviseProposalButton id={proposal.id} />
        <a href={`/api/proposals/${proposal.id}/pdf`} className="rounded-xl border border-border bg-surface px-3 py-2 text-sm font-medium">
          Download PDF
        </a>
      </div>
      <div className="mt-6 rounded-2xl border border-border bg-surface p-4">
        <p className="text-sm font-medium">Client link</p>
        {proposal.share_revoked_at ? (
          <p className="mt-1 text-sm text-text-secondary">This link is off. The last URL does not open.</p>
        ) : (
          <>
            <p className="mt-1 break-all font-mono text-xs">{share.href}</p>
            {!share.absolute && (
              <p className="mt-2 text-xs text-text-secondary">Set VANESSA_APP_URL to show an absolute link. The path itself works on this site.</p>
            )}
          </>
        )}
        <p className="mt-2 text-xs text-text-secondary">
          Drafts and superseded revisions are not public. A sent quotation can be accepted only before the valid-until date, using the workspace timezone. Acceptance does not mark the deal won and does not take payment.
        </p>
        <ClientLinkButton id={proposal.id} enabled={!proposal.share_revoked_at} kind="proposal" />
        <p className="mt-4 text-sm">
          <Link href="/rooms" className="font-semibold text-accent-primary">Open deal rooms</Link>
          {proposal.deal_id ? " after the quotation is sent if the client should see more than this document." : ""}
        </p>
      </div>
    </div>
  );
}
