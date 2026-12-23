"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createProposal } from "@/actions/proposals";
import { Input } from "@/components/ui/input";

interface LineDraft {
  description: string;
  quantity: string;
  unitPrice: string;
}

export function ProposalForm({
  dealId,
  defaultTitle,
  defaultCurrency,
}: {
  dealId?: string;
  defaultTitle?: string;
  defaultCurrency?: string;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(defaultTitle ?? "");
  const [currency, setCurrency] = useState(defaultCurrency ?? "USD");
  const [taxRate, setTaxRate] = useState("0");
  const [discountKind, setDiscountKind] = useState<"none" | "percent" | "amount">("none");
  const [discountValue, setDiscountValue] = useState("0");
  const [validUntil, setValidUntil] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<LineDraft[]>([{ description: "", quantity: "1", unitPrice: "0" }]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function updateLine(index: number, patch: Partial<LineDraft>) {
    setLines((current) => current.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  }

  return (
    <form
      className="space-y-4"
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setError(null);
        const result = await createProposal({
          title,
          dealId: dealId ?? "",
          currency,
          taxRate,
          discountKind,
          discountValue: discountKind === "none" ? "0" : discountValue,
          validUntil,
          notes,
          lines,
        });
        setPending(false);
        if (!result.success) {
          setError(result.error);
          return;
        }
        router.push(`/proposals/${result.data.id}`);
        router.refresh();
      }}
    >
      {dealId && <p className="text-sm text-text-secondary">This quotation will be saved on the deal you opened.</p>}
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Title</span>
        <Input value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={160} />
      </label>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Currency</span>
          <Input value={currency} onChange={(event) => setCurrency(event.target.value.toUpperCase())} maxLength={3} required />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Tax %</span>
          <Input value={taxRate} onChange={(event) => setTaxRate(event.target.value)} inputMode="decimal" required />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Valid until</span>
          <Input type="date" value={validUntil} onChange={(event) => setValidUntil(event.target.value)} />
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Discount</span>
          <select
            className="h-10 w-full rounded-[8px] border border-border bg-surface px-3 text-sm"
            value={discountKind}
            onChange={(event) => setDiscountKind(event.target.value as "none" | "percent" | "amount")}
          >
            <option value="none">None</option>
            <option value="percent">Percent</option>
            <option value="amount">Amount</option>
          </select>
        </label>
        {discountKind !== "none" && (
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{discountKind === "percent" ? "Percent off" : "Amount off"}</span>
            <Input value={discountValue} onChange={(event) => setDiscountValue(event.target.value)} inputMode="decimal" />
          </label>
        )}
      </div>
      <div className="space-y-3">
        {lines.map((line, index) => (
          <div key={index} className="grid gap-2 rounded-xl border border-border p-3 sm:grid-cols-[1fr_90px_120px_auto]">
            <Input
              aria-label={`Line ${index + 1} description`}
              placeholder="Description"
              value={line.description}
              onChange={(event) => updateLine(index, { description: event.target.value })}
            />
            <Input
              aria-label={`Line ${index + 1} quantity`}
              value={line.quantity}
              onChange={(event) => updateLine(index, { quantity: event.target.value })}
            />
            <Input
              aria-label={`Line ${index + 1} unit price`}
              value={line.unitPrice}
              onChange={(event) => updateLine(index, { unitPrice: event.target.value })}
            />
            <button
              type="button"
              className="text-sm text-text-secondary underline"
              onClick={() => setLines((current) => (current.length === 1 ? current : current.filter((_, i) => i !== index)))}
            >
              Remove
            </button>
          </div>
        ))}
        <button
          type="button"
          className="text-sm font-semibold text-accent-primary"
          onClick={() => setLines((current) => [...current, { description: "", quantity: "1", unitPrice: "0" }])}
        >
          Add line
        </button>
      </div>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Notes</span>
        <textarea
          className="min-h-24 w-full rounded-[8px] border border-border bg-surface px-3 py-2 text-sm"
          value={notes}
          maxLength={4000}
          onChange={(event) => setNotes(event.target.value)}
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className="rounded-xl bg-accent-primary px-4 py-2 text-sm font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary disabled:opacity-60"
      >
        {pending ? "Saving…" : "Save draft"}
      </button>
    </form>
  );
}
