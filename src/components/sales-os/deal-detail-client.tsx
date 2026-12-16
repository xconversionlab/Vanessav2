"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FileSearch,
  Lock,
  Sparkles,
  Check,
  Archive,
  Save,
} from "lucide-react";
import {
  archiveDeal,
  moveDealStage,
  updateDeal,
} from "@/actions/pipelines";
import { runDealAutopsy } from "@/actions/intelligence";
import type {
  DealAutopsy,
  DealItem,
  DealWithRelations,
  PipelineStage,
} from "@/types/sales-os";
import {
  SUPPORTED_CURRENCIES,
  formatDateRegional,
  formatMoney,
} from "@/lib/intl/format";

interface DealDetailClientProps {
  deal: DealWithRelations;
  items: DealItem[];
  initialAutopsy: DealAutopsy | null;
  stages: PipelineStage[];
  lostReasons: string[];
  canAutopsy: boolean;
}

export function DealDetailClient({
  deal: initialDeal,
  items,
  initialAutopsy,
  stages,
  lostReasons,
  canAutopsy,
}: DealDetailClientProps) {
  const router = useRouter();
  const [deal, setDeal] = useState(initialDeal);
  const [autopsy, setAutopsy] = useState<DealAutopsy | null>(initialAutopsy);
  const [title, setTitle] = useState(initialDeal.title);
  const [amount, setAmount] = useState(String(initialDeal.amount));
  const [currency, setCurrency] = useState(initialDeal.currency);
  const [probability, setProbability] = useState(String(initialDeal.probability));
  const [expectedClose, setExpectedClose] = useState(initialDeal.expected_close_date ?? "");
  const [nextStep, setNextStep] = useState(initialDeal.next_step ?? "");
  const [qualificationNotes, setQualificationNotes] = useState(
    initialDeal.qualification_notes ?? ""
  );
  const [salesObjective, setSalesObjective] = useState(initialDeal.sales_objective ?? "");
  const [lostReason, setLostReason] = useState(initialDeal.lost_reason ?? lostReasons[0] ?? "");
  const [lostNotes, setLostNotes] = useState(initialDeal.lost_notes ?? "");

  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSaveDetails(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setNotice(null);
    startTransition(async () => {
      const res = await updateDeal(deal.id, {
        title,
        amount: Number(amount) || 0,
        currency,
        probability: Number(probability) || 0,
        expected_close_date: expectedClose || null,
        next_step: nextStep || null,
        qualification_notes: qualificationNotes || null,
        sales_objective: salesObjective || null,
      });
      if (!res.success) {
        setErrorMsg(res.error);
        return;
      }
      setDeal((prev) => ({ ...prev, ...res.data }));
      setNotice("Deal updated.");
      router.refresh();
    });
  }

  function handleStageClick(stage: PipelineStage) {
    if (stage.id === deal.stage_id) return;
    setErrorMsg(null);
    setNotice(null);
    startTransition(async () => {
      const res = await moveDealStage({
        dealId: deal.id,
        stageId: stage.id,
        lostReason: stage.is_lost ? lostReason || null : null,
        lostNotes: stage.is_lost ? lostNotes || null : null,
      });
      if (!res.success) {
        setErrorMsg(res.error);
        return;
      }
      setDeal((prev) => ({
        ...prev,
        ...res.data,
        stage,
      }));
      setProbability(String(res.data.probability));
      setNotice(`Moved to ${stage.name}.`);
      router.refresh();
    });
  }

  function handleRunAutopsy() {
    setErrorMsg(null);
    setNotice(null);
    startTransition(async () => {
      const res = await runDealAutopsy(deal.id);
      if (!res.success) {
        setErrorMsg(res.error);
        return;
      }
      setAutopsy(res.data);
      setNotice("Deal Autopsy saved.");
    });
  }

  function handleArchive() {
    startTransition(async () => {
      const res = await archiveDeal(deal.id);
      if (!res.success) {
        setErrorMsg(res.error);
        return;
      }
      router.push("/deals");
    });
  }

  const contributing = Array.isArray(autopsy?.contributing_factors)
    ? (autopsy!.contributing_factors as string[])
    : [];
  const missed = Array.isArray(autopsy?.missed_signals)
    ? (autopsy!.missed_signals as string[])
    : [];

  return (
    <div className="space-y-6">
      {/* Stage Bar */}
      <div className="rounded-xl border border-border bg-surface p-4">
        <div className="mb-2 flex items-center justify-between text-xs text-text-secondary">
          <span>
            Pipeline: <strong className="text-text-primary">{deal.pipeline?.name ?? "Default"}</strong>
          </span>
          <span className="font-mono uppercase">Status: {deal.status}</span>
        </div>
        <div className="grid gap-1.5 sm:grid-cols-4 lg:grid-cols-7">
          {stages.map((s) => {
            const isCurrent = s.id === deal.stage_id;
            return (
              <button
                key={s.id}
                type="button"
                disabled={isPending}
                onClick={() => handleStageClick(s)}
                className={`rounded-lg border px-2.5 py-2 text-left text-xs transition ${
                  isCurrent
                    ? "border-accent-primary bg-accent-primary text-white"
                    : "border-border bg-background text-text-primary hover:border-accent-primary/60"
                }`}
              >
                <div className="truncate font-semibold">{s.name}</div>
                <div className={`font-mono text-[10px] ${isCurrent ? "text-white/80" : "text-text-secondary"}`}>
                  {s.default_probability}%
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-3 text-xs text-danger">
          {errorMsg}
        </div>
      )}
      {notice && (
        <div className="flex items-center gap-2 rounded-lg border border-[#15572E]/25 bg-[#DDF3E4] px-4 py-3 text-xs font-medium text-[#15572E]">
          <Check className="h-4 w-4" aria-hidden="true" />
          {notice}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        {/* Left: Editable Deal Form + Line Items */}
        <div className="space-y-6">
          <form
            onSubmit={handleSaveDetails}
            className="space-y-4 rounded-xl border border-border bg-surface p-6"
          >
            <h2 className="font-serif text-lg font-semibold text-text-primary">
              Commercial &amp; Qualification Details
            </h2>
            <div>
              <label className="mb-1 block text-xs font-medium text-text-secondary">Title</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-text-secondary">Amount</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-sm text-text-primary"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-text-secondary">Currency</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-sm text-text-primary"
                >
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-text-secondary">Prob %</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={probability}
                  onChange={(e) => setProbability(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-sm text-text-primary"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-text-secondary">
                  Expected Close Date
                </label>
                <input
                  type="date"
                  value={expectedClose}
                  onChange={(e) => setExpectedClose(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-sm text-text-primary"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-text-secondary">Next Step</label>
                <input
                  value={nextStep}
                  onChange={(e) => setNextStep(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-text-secondary">
                Sales Objective
              </label>
              <input
                value={salesObjective}
                onChange={(e) => setSalesObjective(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-text-secondary">
                Qualification &amp; Stage Notes
              </label>
              <textarea
                rows={4}
                value={qualificationNotes}
                onChange={(e) => setQualificationNotes(e.target.value)}
                placeholder="Decision criteria, timeline, budget fit, stakeholders..."
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
              />
            </div>

            {deal.status === "lost" && (
              <div className="grid gap-3 rounded-lg border border-border bg-background p-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-text-secondary">
                    Lost Reason
                  </label>
                  <select
                    value={lostReason}
                    onChange={(e) => setLostReason(e.target.value)}
                    className="w-full rounded-lg border border-border bg-surface px-3 py-1.5 text-xs text-text-primary"
                  >
                    {lostReasons.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-text-secondary">
                    Lost Context
                  </label>
                  <input
                    value={lostNotes}
                    onChange={(e) => setLostNotes(e.target.value)}
                    className="w-full rounded-lg border border-border bg-surface px-3 py-1.5 text-xs text-text-primary"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={handleArchive}
                disabled={isPending}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-medium text-text-secondary hover:border-danger hover:text-danger"
              >
                <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                Archive Deal
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent-primary px-4 py-2 text-xs font-semibold text-white hover:bg-accent-primary/90 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                {isPending ? "Saving..." : "Save Deal Changes"}
              </button>
            </div>
          </form>

          {/* Line items */}
          <div className="rounded-xl border border-border bg-surface p-6">
            <h2 className="text-sm font-semibold text-text-primary">
              Products &amp; Services ({items.length})
            </h2>
            {items.length === 0 ? (
              <p className="mt-2 text-xs text-text-secondary">
                No catalogue line items attached to this deal.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-border">
                {items.map((item) => (
                  <div key={item.id} className="flex items-center justify-between py-2 text-xs">
                    <div>
                      <p className="font-medium text-text-primary">{item.item_name}</p>
                      <p className="font-mono text-text-secondary tabular-nums">
                        Qty {item.quantity} × {formatMoney(item.unit_price, item.currency)}
                      </p>
                    </div>
                    <span className="font-mono font-semibold text-text-primary tabular-nums">
                      {formatMoney(item.quantity * item.unit_price, item.currency)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Linked Parties + AI Deal Autopsy */}
        <div className="space-y-6">
          <div className="rounded-xl border border-border bg-surface p-5">
            <h2 className="text-sm font-semibold text-text-primary">Linked Customer Records</h2>
            <dl className="mt-3 space-y-2.5 text-xs">
              <div>
                <dt className="text-text-secondary">Company</dt>
                <dd className="mt-0.5 font-medium text-text-primary">
                  {deal.company ? (
                    <Link href={`/companies/${deal.company.id}`} className="text-accent-primary hover:underline">
                      {deal.company.name} →
                    </Link>
                  ) : (
                    "None (B2C / standalone)"
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-text-secondary">Contact / Individual Customer</dt>
                <dd className="mt-0.5 font-medium text-text-primary">
                  {deal.contact ? (
                    <Link
                      href={
                        deal.contact.customer_kind === "contact"
                          ? `/contacts/${deal.contact.id}`
                          : `/customers/${deal.contact.id}`
                      }
                      className="text-accent-primary hover:underline"
                    >
                      {[deal.contact.first_name, deal.contact.last_name].filter(Boolean).join(" ")} →
                    </Link>
                  ) : (
                    "None linked"
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-text-secondary">Created</dt>
                <dd className="mt-0.5 font-mono text-text-primary tabular-nums">
                  {formatDateRegional(deal.created_at)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-xl border border-border bg-surface p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-text-primary">
                <FileSearch className="h-4 w-4 text-accent-primary" aria-hidden="true" />
                AI Deal Autopsy
              </h2>
              {canAutopsy ? (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={handleRunAutopsy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-accent-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-accent-primary/90 disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  {autopsy ? "Re-run Autopsy" : "Run Deal Autopsy"}
                </button>
              ) : (
                <Link
                  href="/settings/billing"
                  className="inline-flex items-center gap-1 rounded-lg border border-accent-primary/40 bg-[#EFEAFF] px-3 py-1.5 text-xs font-semibold text-accent-primary whitespace-nowrap"
                >
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  Studio+
                </Link>
              )}
            </div>
            <p className="mt-1 text-xs text-text-secondary">
              Forensic diagnosis of stalled, won, or lost deals grounded in conversation history, promises, and qualification notes.
            </p>

            {autopsy ? (
              <div className="mt-4 space-y-3 text-xs">
                <div className="rounded-lg border border-border bg-background p-3">
                  <p className="font-semibold text-text-primary">Primary Root Cause</p>
                  <p className="mt-1 text-text-secondary">{autopsy.primary_cause}</p>
                </div>
                <p className="leading-relaxed text-text-primary">{autopsy.summary}</p>
                {contributing.length > 0 && (
                  <div>
                    <p className="font-semibold text-text-primary">Contributing Factors</p>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-text-secondary">
                      {contributing.map((c, idx) => (
                        <li key={idx}>{c}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {missed.length > 0 && (
                  <div>
                    <p className="font-semibold text-text-primary">Missed Signals</p>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-text-secondary">
                      {missed.map((m, idx) => (
                        <li key={idx}>{m}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {autopsy.reopen_strategy && (
                  <div className="rounded-lg border border-accent-primary/25 bg-[#EFEAFF]/55 p-3">
                    <p className="font-semibold text-accent-primary">Next / Re-open Play</p>
                    <p className="mt-1 text-text-primary">{autopsy.reopen_strategy}</p>
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-4 text-xs text-text-secondary">
                No autopsy generated for this deal yet.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
