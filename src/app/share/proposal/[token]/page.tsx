import type { Metadata } from "next";
import { getSharedProposal } from "@/actions/public-share";
import { ShareResponseForm } from "@/components/commercial/share-response";
import { formatCents } from "@/lib/commercial/display";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Quotation — Vanessa" };

export default async function SharedProposalPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const result = await getSharedProposal(token);
  if (!result.success) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16">
        <h1 className="font-serif text-3xl">Quotation</h1>
        <p role="alert" className="mt-4 text-sm text-text-secondary">{result.error}</p>
      </main>
    );
  }
  const quote = result.data;
  return (
    <main className="mx-auto max-w-xl px-4 py-10">
      <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">{quote.sellerName}</p>
      <h1 className="mt-2 font-serif text-3xl">{quote.title}</h1>
      <p className="mt-1 text-sm text-text-secondary">{quote.number} · {quote.status}{quote.validUntil ? ` · valid until ${quote.validUntil}` : ""}</p>
      <ul className="mt-6 divide-y divide-border rounded-2xl border border-border">
        {quote.lines.map((line, index) => (
          <li key={`${line.description}-${index}`} className="flex items-start justify-between gap-3 px-4 py-3 text-sm">
            <span>{line.description}<span className="block text-xs text-text-secondary">{line.quantity} × {formatCents(line.unitPriceCents, quote.currency)}</span></span>
            <span className="tabular-nums">{formatCents(line.lineCents, quote.currency)}</span>
          </li>
        ))}
      </ul>
      <dl className="mt-4 space-y-1 text-sm">
        <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatCents(quote.subtotalCents, quote.currency)}</dd></div>
        <div className="flex justify-between"><dt>Discount</dt><dd>{formatCents(quote.discountCents, quote.currency)}</dd></div>
        <div className="flex justify-between"><dt>Tax</dt><dd>{formatCents(quote.taxCents, quote.currency)}</dd></div>
        <div className="flex justify-between font-semibold"><dt>Total</dt><dd>{formatCents(quote.totalCents, quote.currency)}</dd></div>
      </dl>
      {quote.notes && <p className="mt-4 text-sm text-text-secondary">{quote.notes}</p>}
      <div className="mt-6">
        {quote.canRespond ? (
          <ShareResponseForm token={token} />
        ) : (
          <p className="text-sm text-text-secondary">{quote.responseNote ?? "This quotation is not open for a response."}</p>
        )}
      </div>
    </main>
  );
}
