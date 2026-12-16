"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Kanban,
  List as ListIcon,
  Plus,
  Download,
  Lock,
  Settings2,
  X,
  ArrowRight,
} from "lucide-react";
import {
  createDeal,
  createPipeline,
  moveDealStage,
} from "@/actions/pipelines";
import type {
  CatalogItem,
  DealWithRelations,
  PipelineWithStages,
} from "@/types/sales-os";
import {
  SUPPORTED_CURRENCIES,
  aggregateAmountsByCurrency,
  formatDateRegional,
  formatMoney,
} from "@/lib/intl/format";
import { LockedFeatureCard } from "@/components/billing/locked-feature-card";

interface CompanyOption {
  id: string;
  name: string;
}

interface ContactOption {
  id: string;
  first_name: string;
  last_name: string | null;
  customer_kind: string;
}

interface DealsWorkspaceProps {
  initialPipelines: PipelineWithStages[];
  initialDeals: DealWithRelations[];
  companies: CompanyOption[];
  contacts: ContactOption[];
  catalogItems: CatalogItem[];
  defaultCurrency: string;
  canMultiPipeline: boolean;
  canExportCsv: boolean;
  initialNewModal?: boolean;
  preselectedCompanyId?: string;
  preselectedContactId?: string;
}

export function DealsWorkspace({
  initialPipelines,
  initialDeals,
  companies,
  contacts,
  catalogItems,
  defaultCurrency,
  canMultiPipeline,
  canExportCsv,
  initialNewModal = false,
  preselectedCompanyId = "",
  preselectedContactId = "",
}: DealsWorkspaceProps) {
  const router = useRouter();
  const [pipelines, setPipelines] = useState<PipelineWithStages[]>(initialPipelines);
  const [deals, setDeals] = useState<DealWithRelations[]>(initialDeals);
  const [activePipelineId, setActivePipelineId] = useState<string>(
    initialPipelines[0]?.id ?? ""
  );
  const [viewMode, setViewMode] = useState<"kanban" | "list">("kanban");
  const [currencyFilter, setCurrencyFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "won" | "lost">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [dragDealId, setDragDealId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // New Deal modal state
  const [showNewDeal, setShowNewDeal] = useState(initialNewModal);
  const [dealTitle, setDealTitle] = useState("");
  const [dealAmount, setDealAmount] = useState("0");
  const [dealCurrency, setDealCurrency] = useState(defaultCurrency || "USD");
  const [dealStageId, setDealStageId] = useState(
    initialPipelines[0]?.stages[0]?.id ?? ""
  );
  const [dealCompanyId, setDealCompanyId] = useState(preselectedCompanyId);
  const [dealContactId, setDealContactId] = useState(preselectedContactId);
  const [dealCloseDate, setDealCloseDate] = useState("");
  const [dealNextStep, setDealNextStep] = useState("");
  const [dealObjective, setDealObjective] = useState("");
  const [selectedCatalogId, setSelectedCatalogId] = useState("");
  const [selectedCatalogQty, setSelectedCatalogQty] = useState("1");

  // Lost reason prompt when moving to a lost stage
  const [lostPrompt, setLostPrompt] = useState<{
    dealId: string;
    stageId: string;
  } | null>(null);
  const [lostReason, setLostReason] = useState("");
  const [lostNotes, setLostNotes] = useState("");

  // New pipeline modal state
  const [showNewPipeline, setShowNewPipeline] = useState(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [newPipelineName, setNewPipelineName] = useState("");
  const [newPipelineObjective, setNewPipelineObjective] = useState("");
  const [newPipelineCurrency, setNewPipelineCurrency] = useState(defaultCurrency || "USD");

  const activePipeline = useMemo(
    () => pipelines.find((p) => p.id === activePipelineId) ?? pipelines[0] ?? null,
    [pipelines, activePipelineId]
  );

  const pipelineDeals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return deals.filter((d) => {
      if (activePipeline && d.pipeline_id !== activePipeline.id) return false;
      if (statusFilter !== "all" && d.status !== statusFilter) return false;
      if (currencyFilter !== "ALL" && d.currency.toUpperCase() !== currencyFilter) return false;
      if (q) {
        const hay = `${d.title} ${d.company?.name ?? ""} ${d.contact?.first_name ?? ""} ${d.contact?.last_name ?? ""} ${d.next_step ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [deals, activePipeline, statusFilter, currencyFilter, searchQuery]);

  const availableCurrencies = useMemo(() => {
    const set = new Set<string>();
    for (const d of deals) {
      if (!activePipeline || d.pipeline_id === activePipeline.id) {
        set.add(d.currency.toUpperCase());
      }
    }
    return Array.from(set).sort();
  }, [deals, activePipeline]);

  const openSubtotals = useMemo(
    () => aggregateAmountsByCurrency(pipelineDeals.filter((d) => d.status === "open")),
    [pipelineDeals]
  );

  function executeMove(dealId: string, targetStageId: string, reason?: string, notes?: string) {
    setErrorMsg(null);
    const targetStage = activePipeline?.stages.find((s) => s.id === targetStageId);
    if (!targetStage) return;

    startTransition(async () => {
      const res = await moveDealStage({
        dealId,
        stageId: targetStageId,
        lostReason: reason || null,
        lostNotes: notes || null,
      });
      if (!res.success) {
        setErrorMsg(res.error);
        return;
      }
      setDeals((prev) =>
        prev.map((d) =>
          d.id === dealId
            ? {
                ...d,
                stage_id: res.data.stage_id,
                probability: res.data.probability,
                status: res.data.status,
                lost_reason: res.data.lost_reason,
                stage: targetStage,
              }
            : d
        )
      );
      setLostPrompt(null);
      setLostReason("");
      setLostNotes("");
      router.refresh();
    });
  }

  function handleStageChangeRequest(dealId: string, targetStageId: string) {
    const deal = deals.find((d) => d.id === dealId);
    const targetStage = activePipeline?.stages.find((s) => s.id === targetStageId);
    if (!deal || !targetStage || deal.stage_id === targetStageId) return;

    if (targetStage.is_lost) {
      setLostReason(activePipeline?.lost_reasons?.[0] ?? "");
      setLostPrompt({ dealId, stageId: targetStageId });
      return;
    }
    executeMove(dealId, targetStageId);
  }

  function handleCreateDeal(e: React.FormEvent) {
    e.preventDefault();
    if (!activePipeline) return;
    setErrorMsg(null);

    const chosenStageId = dealStageId || activePipeline.stages[0]?.id;
    const catItem = catalogItems.find((c) => c.id === selectedCatalogId);
    const qty = Number(selectedCatalogQty) || 1;
    const parsedAmount = Number(dealAmount) || 0;

    startTransition(async () => {
      const res = await createDeal({
        pipeline_id: activePipeline.id,
        stage_id: chosenStageId,
        company_id: dealCompanyId || null,
        contact_id: dealContactId || null,
        title: dealTitle,
        amount: parsedAmount,
        currency: dealCurrency,
        expected_close_date: dealCloseDate || null,
        next_step: dealNextStep || null,
        sales_objective: dealObjective || null,
        catalog_items: catItem
          ? [
              {
                catalog_item_id: catItem.id,
                item_name: catItem.name,
                quantity: qty,
                unit_price: catItem.unit_price,
                currency: catItem.currency,
              },
            ]
          : undefined,
      });

      if (!res.success) {
        setErrorMsg(res.error);
        return;
      }

      const stage = activePipeline.stages.find((s) => s.id === res.data.stage_id) ?? null;
      const comp = companies.find((c) => c.id === res.data.company_id);
      const cont = contacts.find((c) => c.id === res.data.contact_id);

      setDeals((prev) => [
        {
          ...res.data,
          company: comp ? { id: comp.id, name: comp.name, industry_label: null } : null,
          contact: cont
            ? {
                id: cont.id,
                first_name: cont.first_name,
                last_name: cont.last_name,
                email: null,
                customer_kind: cont.customer_kind,
              }
            : null,
          stage,
          pipeline: {
            id: activePipeline.id,
            name: activePipeline.name,
            default_currency: activePipeline.default_currency,
          },
        },
        ...prev,
      ]);
      setShowNewDeal(false);
      setDealTitle("");
      setDealAmount("0");
      setDealNextStep("");
      setDealObjective("");
      setSelectedCatalogId("");
      router.refresh();
    });
  }

  function handleCreatePipeline(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    startTransition(async () => {
      const res = await createPipeline({
        name: newPipelineName,
        sales_objective: newPipelineObjective || null,
        default_currency: newPipelineCurrency,
      });
      if (!res.success) {
        if (res.code === "PLAN_UPGRADE_REQUIRED" || res.code === "PLAN_LIMIT_EXCEEDED") {
          setShowNewPipeline(false);
          setShowUpgradeModal(true);
          return;
        }
        setErrorMsg(res.error);
        return;
      }
      setPipelines((prev) => [...prev, res.data]);
      setActivePipelineId(res.data.id);
      setShowNewPipeline(false);
      setNewPipelineName("");
      setNewPipelineObjective("");
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      {/* Top Pipeline Bar & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {pipelines.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setActivePipelineId(p.id);
                setDealStageId(p.stages[0]?.id ?? "");
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                activePipeline?.id === p.id
                  ? "bg-accent-primary text-white"
                  : "border border-border bg-surface text-text-secondary hover:text-text-primary"
              }`}
            >
              {p.name}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              if (!canMultiPipeline && pipelines.length >= 1) {
                setShowUpgradeModal(true);
              } else {
                setShowNewPipeline(true);
              }
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-dashed border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-text-secondary hover:border-accent-primary hover:text-text-primary"
          >
            {!canMultiPipeline && pipelines.length >= 1 ? (
              <Lock className="h-3 w-3 text-accent-primary" aria-hidden="true" />
            ) : (
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            New Pipeline
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/pipelines"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-text-primary hover:border-accent-primary"
          >
            <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
            Customize Stages
          </Link>
          {canExportCsv ? (
            <a
              href="/api/export?entity=deals"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-text-primary hover:border-accent-primary"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export CSV
            </a>
          ) : (
            <Link
              href="/settings/billing"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-text-secondary hover:border-accent-primary"
            >
              <Lock className="h-3.5 w-3.5 text-accent-primary" aria-hidden="true" />
              Export CSV (Studio+)
            </Link>
          )}
          <button
            type="button"
            onClick={() => {
              if (activePipeline && !dealStageId) {
                setDealStageId(activePipeline.stages[0]?.id ?? "");
              }
              setShowNewDeal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-accent-primary/90"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            New Deal
          </button>
        </div>
      </div>

      {/* Per-Currency Subtotals + Currency Filter Tabs + Search + View Switcher */}
      <div className="rounded-xl border border-border bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
              Open Pipeline Totals (Strict Per-Currency)
            </p>
            {openSubtotals.length === 0 ? (
              <p className="mt-1 text-sm text-text-secondary">No open deals in this view.</p>
            ) : (
              <div className="mt-1.5 flex flex-wrap gap-x-6 gap-y-1">
                {openSubtotals.map((sub) => (
                  <div key={sub.currency} className="flex items-baseline gap-2">
                    <span className="font-mono text-lg font-semibold text-text-primary tabular-nums">
                      {sub.formattedTotal}
                    </span>
                    <span className="text-xs text-text-secondary tabular-nums">
                      {sub.count} {sub.count === 1 ? "deal" : "deals"} · weighted{" "}
                      {sub.formattedWeightedTotal}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter deals, company, customer..."
              className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-text-primary focus:border-accent-primary focus:outline-none"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              aria-label="Filter deal status"
              className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-text-primary"
            >
              <option value="all">All statuses</option>
              <option value="open">Open only</option>
              <option value="won">Won only</option>
              <option value="lost">Lost only</option>
            </select>
            <div className="inline-flex rounded-lg border border-border bg-background p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("kanban")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                  viewMode === "kanban" ? "bg-surface text-text-primary shadow-xs" : "text-text-secondary"
                }`}
              >
                <Kanban className="h-3.5 w-3.5" aria-hidden="true" />
                Kanban
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                  viewMode === "list" ? "bg-surface text-text-primary shadow-xs" : "text-text-secondary"
                }`}
              >
                <ListIcon className="h-3.5 w-3.5" aria-hidden="true" />
                List
              </button>
            </div>
          </div>
        </div>

        {availableCurrencies.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-border pt-3">
            <span className="mr-1 text-[11px] font-medium text-text-secondary">Currency:</span>
            {["ALL", ...availableCurrencies].map((cur) => (
              <button
                key={cur}
                type="button"
                onClick={() => setCurrencyFilter(cur)}
                className={`rounded-md px-2 py-0.5 font-mono text-xs transition ${
                  currencyFilter === cur
                    ? "bg-accent-primary text-white"
                    : "bg-background text-text-secondary hover:text-text-primary"
                }`}
              >
                {cur}
              </button>
            ))}
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-3 text-xs text-danger">
          {errorMsg}
        </div>
      )}

      {/* Kanban View */}
      {viewMode === "kanban" && activePipeline && (
        <div className="flex gap-3 overflow-x-auto pb-4">
          {activePipeline.stages.map((stage) => {
            const stageDeals = pipelineDeals.filter((d) => d.stage_id === stage.id);
            const stageSubs = aggregateAmountsByCurrency(stageDeals);

            return (
              <div
                key={stage.id}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const droppedId = e.dataTransfer.getData("text/plain") || dragDealId;
                  if (droppedId) handleStageChangeRequest(droppedId, stage.id);
                  setDragDealId(null);
                }}
                className="flex w-72 shrink-0 flex-col rounded-xl border border-border bg-surface"
              >
                <div className="border-b border-border p-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="truncate text-xs font-semibold text-text-primary">
                      {stage.name}
                    </h3>
                    <span className="font-mono text-[11px] text-text-secondary tabular-nums">
                      {stageDeals.length} · {stage.default_probability}%
                    </span>
                  </div>
                  {stageSubs.length > 0 && (
                    <p className="mt-1 truncate font-mono text-[11px] font-medium text-text-secondary tabular-nums">
                      {stageSubs.map((s) => s.formattedTotal).join(" + ")}
                    </p>
                  )}
                </div>

                <div className="flex-1 space-y-2.5 p-2.5">
                  {stageDeals.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-border p-4 text-center text-[11px] text-text-secondary">
                      Drag deals here
                    </div>
                  ) : (
                    stageDeals.map((deal) => {
                      const partyName =
                        deal.company?.name ||
                        (deal.contact
                          ? [deal.contact.first_name, deal.contact.last_name].filter(Boolean).join(" ")
                          : "Unassigned customer");
                      return (
                        <div
                          key={deal.id}
                          draggable
                          onDragStart={(e) => {
                            setDragDealId(deal.id);
                            e.dataTransfer.setData("text/plain", deal.id);
                          }}
                          className="cursor-grab rounded-lg border border-border bg-background p-3 transition hover:border-accent-primary/60 active:cursor-grabbing"
                        >
                          <Link
                            href={`/deals/${deal.id}`}
                            className="block text-sm font-medium text-text-primary hover:text-accent-primary hover:underline"
                          >
                            {deal.title}
                          </Link>
                          <p className="mt-0.5 truncate text-xs text-text-secondary">{partyName}</p>
                          <div className="mt-2 flex items-center justify-between text-xs">
                            <span className="font-mono font-semibold text-text-primary tabular-nums">
                              {formatMoney(deal.amount, deal.currency)}
                            </span>
                            <span className="font-mono text-[11px] text-text-secondary tabular-nums">
                              {deal.probability}%
                            </span>
                          </div>
                          {deal.expected_close_date && (
                            <p className="mt-1 font-mono text-[11px] text-text-secondary tabular-nums">
                              Close: {formatDateRegional(deal.expected_close_date)}
                            </p>
                          )}
                          {/* Keyboard / mobile accessible stage mover */}
                          <div className="mt-2 border-t border-border/70 pt-2">
                            <select
                              aria-label={`Move ${deal.title} to stage`}
                              value={deal.stage_id}
                              disabled={isPending}
                              onChange={(e) => handleStageChangeRequest(deal.id, e.target.value)}
                              className="w-full rounded border border-border bg-surface px-2 py-1 text-[11px] text-text-secondary"
                            >
                              {activePipeline.stages.map((st) => (
                                <option key={st.id} value={st.id}>
                                  Move → {st.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* List View */}
      {viewMode === "list" && (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border text-text-secondary">
              <tr>
                <th className="px-4 py-3 font-medium">Deal</th>
                <th className="px-4 py-3 font-medium">Account / Customer</th>
                <th className="px-4 py-3 font-medium">Stage</th>
                <th className="px-4 py-3 font-medium">Value</th>
                <th className="px-4 py-3 font-medium">Prob.</th>
                <th className="px-4 py-3 font-medium">Close Date</th>
                <th className="px-4 py-3 font-medium">Next Step</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {pipelineDeals.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-text-secondary">
                    No deals match the current filters.
                  </td>
                </tr>
              ) : (
                pipelineDeals.map((d) => (
                  <tr key={d.id} className="hover:bg-background/50">
                    <td className="px-4 py-3 font-medium text-text-primary">
                      <Link href={`/deals/${d.id}`} className="hover:text-accent-primary hover:underline">
                        {d.title}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-text-secondary">
                      {d.company ? (
                        <Link href={`/companies/${d.company.id}`} className="hover:underline">
                          {d.company.name}
                        </Link>
                      ) : d.contact ? (
                        <Link href={`/customers/${d.contact.id}`} className="hover:underline">
                          {[d.contact.first_name, d.contact.last_name].filter(Boolean).join(" ")}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {activePipeline ? (
                        <select
                          aria-label={`Stage for ${d.title}`}
                          value={d.stage_id}
                          onChange={(e) => handleStageChangeRequest(d.id, e.target.value)}
                          className="rounded border border-border bg-background px-2 py-1 text-xs text-text-primary"
                        >
                          {activePipeline.stages.map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        d.stage?.name ?? "—"
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-text-primary tabular-nums">
                      {formatMoney(d.amount, d.currency)}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums">{d.probability}%</td>
                    <td className="px-4 py-3 font-mono text-text-secondary tabular-nums">
                      {d.expected_close_date ? formatDateRegional(d.expected_close_date) : "—"}
                    </td>
                    <td className="max-w-xs truncate px-4 py-3 text-text-secondary">
                      {d.next_step || "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* New Deal Modal */}
      {showNewDeal && activePipeline && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-border bg-surface p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-xl font-semibold text-text-primary">
                Create Deal in {activePipeline.name}
              </h2>
              <button type="button" onClick={() => setShowNewDeal(false)} aria-label="Close">
                <X className="h-4 w-4 text-text-secondary" />
              </button>
            </div>
            <form onSubmit={handleCreateDeal} className="mt-4 space-y-3 text-sm">
              <div>
                <label className="mb-1 block text-xs font-medium text-text-secondary">
                  Deal Title *
                </label>
                <input
                  required
                  value={dealTitle}
                  onChange={(e) => setDealTitle(e.target.value)}
                  placeholder="e.g., Annual Advisory Retainer or Kitchen Remodel Package"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-text-secondary">Amount</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={dealAmount}
                    onChange={(e) => setDealAmount(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-sm text-text-primary"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-text-secondary">Currency</label>
                  <select
                    value={dealCurrency}
                    onChange={(e) => setDealCurrency(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-sm text-text-primary"
                  >
                    {SUPPORTED_CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-text-secondary">Stage</label>
                  <select
                    value={dealStageId || activePipeline.stages[0]?.id}
                    onChange={(e) => setDealStageId(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
                  >
                    {activePipeline.stages.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.default_probability}%)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-text-secondary">
                    Company (B2B, optional)
                  </label>
                  <select
                    value={dealCompanyId}
                    onChange={(e) => setDealCompanyId(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
                  >
                    <option value="">None (or B2C individual)</option>
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-text-secondary">
                    Contact / Individual Customer
                  </label>
                  <select
                    value={dealContactId}
                    onChange={(e) => setDealContactId(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
                  >
                    <option value="">None selected</option>
                    {contacts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {[c.first_name, c.last_name].filter(Boolean).join(" ")}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {catalogItems.length > 0 && (
                <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-text-secondary">
                      Attach Product / Service (optional)
                    </label>
                    <select
                      value={selectedCatalogId}
                      onChange={(e) => {
                        setSelectedCatalogId(e.target.value);
                        const item = catalogItems.find((i) => i.id === e.target.value);
                        if (item && Number(dealAmount) === 0) {
                          setDealAmount(String(item.unit_price * (Number(selectedCatalogQty) || 1)));
                          setDealCurrency(item.currency);
                        }
                      }}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
                    >
                      <option value="">No catalog item</option>
                      {catalogItems.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name} ({formatMoney(i.unit_price, i.currency)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-text-secondary">Qty</label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={selectedCatalogQty}
                      onChange={(e) => setSelectedCatalogQty(e.target.value)}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-sm text-text-primary"
                    />
                  </div>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-text-secondary">
                    Expected Close Date
                  </label>
                  <input
                    type="date"
                    value={dealCloseDate}
                    onChange={(e) => setDealCloseDate(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-sm text-text-primary"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-text-secondary">Next Step</label>
                  <input
                    value={dealNextStep}
                    onChange={(e) => setDealNextStep(e.target.value)}
                    placeholder="e.g., Send proposal by Thursday"
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-text-secondary">
                  Sales Objective
                </label>
                <input
                  value={dealObjective}
                  onChange={(e) => setDealObjective(e.target.value)}
                  placeholder="What success looks like on this deal"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewDeal(false)}
                  className="rounded-lg border border-border px-4 py-2 text-xs font-medium text-text-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="rounded-lg bg-accent-primary px-4 py-2 text-xs font-semibold text-white hover:bg-accent-primary/90 disabled:opacity-50"
                >
                  {isPending ? "Creating..." : "Create Deal"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lost Reason Modal */}
      {lostPrompt && activePipeline && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-xl">
            <h2 className="font-serif text-lg font-semibold text-text-primary">
              Record Lost-Deal Reason
            </h2>
            <p className="mt-1 text-xs text-text-secondary">
              Capturing the reason powers Deal Autopsy and multi-currency win/loss reports.
            </p>
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-text-secondary">Reason</label>
                <select
                  value={lostReason}
                  onChange={(e) => setLostReason(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
                >
                  {activePipeline.lost_reasons.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-text-secondary">
                  Context Notes (optional)
                </label>
                <textarea
                  rows={3}
                  value={lostNotes}
                  onChange={(e) => setLostNotes(e.target.value)}
                  placeholder="What happened during final review?"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setLostPrompt(null)}
                  className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium text-text-secondary"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() =>
                    executeMove(lostPrompt.dealId, lostPrompt.stageId, lostReason, lostNotes)
                  }
                  className="rounded-lg bg-accent-primary px-4 py-2 text-xs font-semibold text-white"
                >
                  Confirm Closed Lost
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* New Pipeline Modal */}
      {showNewPipeline && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-lg font-semibold text-text-primary">
                Create Sales Pipeline
              </h2>
              <button type="button" onClick={() => setShowNewPipeline(false)} aria-label="Close">
                <X className="h-4 w-4 text-text-secondary" />
              </button>
            </div>
            <form onSubmit={handleCreatePipeline} className="mt-4 space-y-3 text-sm">
              <div>
                <label className="mb-1 block text-xs font-medium text-text-secondary">
                  Pipeline Name *
                </label>
                <input
                  required
                  value={newPipelineName}
                  onChange={(e) => setNewPipelineName(e.target.value)}
                  placeholder="e.g., Enterprise Expansion, D2C Wholesale, Renewals"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-text-secondary">
                  Default Currency
                </label>
                <select
                  value={newPipelineCurrency}
                  onChange={(e) => setNewPipelineCurrency(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-sm text-text-primary"
                >
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-text-secondary">
                  Sales Objective
                </label>
                <input
                  value={newPipelineObjective}
                  onChange={(e) => setNewPipelineObjective(e.target.value)}
                  placeholder="Target motion or customer segment"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewPipeline(false)}
                  className="rounded-lg border border-border px-3.5 py-2 text-xs font-medium text-text-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex items-center gap-1 rounded-lg bg-accent-primary px-4 py-2 text-xs font-semibold text-white"
                >
                  Create Pipeline <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Upgrade Modal for Multi-Pipeline on Free */}
      {showUpgradeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="relative w-full max-w-lg rounded-2xl bg-surface p-2 shadow-xl">
            <button
              type="button"
              onClick={() => setShowUpgradeModal(false)}
              aria-label="Close"
              className="absolute right-4 top-4 z-10 rounded-lg p-1.5 text-text-secondary hover:bg-background"
            >
              <X className="h-4 w-4" />
            </button>
            <LockedFeatureCard feature="multi_pipeline" compact />
          </div>
        </div>
      )}
    </div>
  );
}
