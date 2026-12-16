"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  Sparkles,
  Radar,
  HeartPulse,
  FileSearch,
  Target,
  MessageSquare,
  Send,
  Lock,
} from "lucide-react";
import {
  askVanessa,
  runOpportunityMatchmaker,
  runSalesSimulatorTurn,
  type RelationshipPulseItem,
  type RevenueRadarSignal,
} from "@/actions/intelligence";
import type { DealAutopsy } from "@/types/sales-os";
import type { AskVanessaResult } from "@/lib/ai/schemas/ask-vanessa";
import type { OpportunityMatchmakerResult } from "@/lib/ai/schemas/opportunity-matchmaker";
import type { SalesSimulatorTurnResult } from "@/lib/ai/schemas/sales-simulator";
import { formatDateRegional } from "@/lib/intl/format";
import { LockedFeatureCard } from "@/components/billing/locked-feature-card";

type IntelTab = "radar" | "pulse" | "autopsies" | "matchmaker" | "simulator";

interface IntelligenceHubProps {
  radarSignals: RevenueRadarSignal[];
  pulseItems: RelationshipPulseItem[];
  recentAutopsies: DealAutopsy[];
  companies: { id: string; name: string }[];
  customers: { id: string; label: string }[];
  entitlements: {
    askVanessa: boolean;
    revenueRadar: boolean;
    matchmaker: boolean;
    simulator: boolean;
    dealAutopsy: boolean;
    planName: string;
  };
}

export function IntelligenceHub({
  radarSignals,
  pulseItems,
  recentAutopsies,
  companies,
  customers,
  entitlements,
}: IntelligenceHubProps) {
  const [tab, setTab] = useState<IntelTab>("radar");
  const [question, setQuestion] = useState("");
  const [askResult, setAskResult] = useState<AskVanessaResult | null>(null);
  const [askError, setAskError] = useState<string | null>(null);
  const [isAsking, startAsking] = useTransition();

  // Matchmaker state
  const [matchEntityType, setMatchEntityType] = useState<"company" | "contact">(
    companies.length > 0 ? "company" : "contact"
  );
  const [matchTargetId, setMatchTargetId] = useState(
    companies[0]?.id ?? customers[0]?.id ?? ""
  );
  const [matchResult, setMatchResult] = useState<OpportunityMatchmakerResult | null>(null);
  const [matchError, setMatchError] = useState<string | null>(null);
  const [isMatching, startMatching] = useTransition();

  // Sales Simulator state
  const [simScenario, setSimScenario] = useState("Discovery & value qualification call");
  const [simPersona, setSimPersona] = useState(
    "Budget-conscious buyer comparing two alternatives"
  );
  const [simHistory, setSimHistory] = useState<
    { role: "seller" | "buyer"; message: string; feedback?: SalesSimulatorTurnResult }[]
  >([]);
  const [simInput, setSimInput] = useState("");
  const [simError, setSimError] = useState<string | null>(null);
  const [isSimulating, startSimulating] = useTransition();

  function handleAsk(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    setAskError(null);
    startAsking(async () => {
      const res = await askVanessa(question);
      if (!res.success) {
        setAskError(res.error);
        return;
      }
      setAskResult(res.data);
    });
  }

  function handleRunMatchmaker() {
    if (!matchTargetId) return;
    setMatchError(null);
    startMatching(async () => {
      const res = await runOpportunityMatchmaker({
        entityType: matchEntityType,
        id: matchTargetId,
      });
      if (!res.success) {
        setMatchError(res.error);
        return;
      }
      setMatchResult(res.data);
    });
  }

  function handleSimulatorSend(e: React.FormEvent) {
    e.preventDefault();
    const msg = simInput.trim();
    if (!msg) return;
    setSimError(null);
    const prevHistory = simHistory.map((h) => ({ role: h.role, message: h.message }));
    startSimulating(async () => {
      const res = await runSalesSimulatorTurn({
        scenario: simScenario,
        buyerPersona: simPersona,
        history: prevHistory,
        sellerMessage: msg,
      });
      if (!res.success) {
        setSimError(res.error);
        return;
      }
      setSimHistory((prev) => [
        ...prev,
        { role: "seller", message: msg },
        { role: "buyer", message: res.data.buyer_reply, feedback: res.data },
      ]);
      setSimInput("");
    });
  }

  const tabs: { key: IntelTab; label: string; icon: typeof Radar }[] = [
    { key: "radar", label: `Revenue Radar (${radarSignals.length})`, icon: Radar },
    { key: "pulse", label: `Relationship Pulse (${pulseItems.length})`, icon: HeartPulse },
    { key: "autopsies", label: `Deal Autopsies (${recentAutopsies.length})`, icon: FileSearch },
    { key: "matchmaker", label: "Opportunity Matchmaker", icon: Target },
    { key: "simulator", label: "Sales Simulator", icon: MessageSquare },
  ];

  return (
    <div className="space-y-8">
      {/* Ask Vanessa Hybrid Bar */}
      <section className="rounded-2xl border border-border bg-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 font-serif text-xl font-semibold text-text-primary">
              <Sparkles className="h-4 w-4 text-accent-primary" aria-hidden="true" />
              Ask Vanessa
            </h2>
            <p className="mt-0.5 text-xs text-text-secondary">
              Ask natural-language questions across your pipeline, commitments, accounts, and interactions. Separates verified CRM records from AI inferences.
            </p>
          </div>
          {!entitlements.askVanessa && (
            <Link
              href="/settings/billing"
              className="inline-flex items-center gap-1 rounded-lg bg-[#EFEAFF] px-3 py-1.5 text-xs font-semibold text-accent-primary whitespace-nowrap"
            >
              <Lock className="h-3 w-3" aria-hidden="true" />
              Studio+ Feature
            </Link>
          )}
        </div>

        {entitlements.askVanessa ? (
          <>
            <form onSubmit={handleAsk} className="mt-4 flex flex-col gap-2 sm:flex-row">
              <input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="e.g., Which deals are stalled, what promises are overdue, or who fits our retainer offer?"
                className="flex-1 rounded-xl border border-border bg-background px-4 py-2.5 text-sm text-text-primary focus:border-accent-primary focus:outline-none"
              />
              <button
                type="submit"
                disabled={isAsking}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent-primary px-5 py-2.5 text-xs font-semibold text-white hover:bg-accent-primary/90 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                {isAsking ? "Searching CRM..." : "Ask Vanessa"}
              </button>
            </form>

            {askError && (
              <div className="mt-3 rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-xs text-danger">
                {askError}
              </div>
            )}

            {askResult && (
              <div className="mt-5 space-y-4 rounded-xl border border-border bg-background p-5 text-sm">
                <p className="leading-relaxed text-text-primary">{askResult.answer}</p>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="rounded-lg border border-border bg-surface p-3.5 text-xs">
                    <p className="font-semibold text-[#15572E]">Verified CRM Facts</p>
                    {askResult.verified_facts.length === 0 ? (
                      <p className="mt-1 text-text-secondary">No specific facts cited.</p>
                    ) : (
                      <ul className="mt-1.5 list-disc space-y-1 pl-4 text-text-primary">
                        {askResult.verified_facts.map((f, i) => (
                          <li key={i}>{f}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="rounded-lg border border-border bg-surface p-3.5 text-xs">
                    <p className="font-semibold text-accent-primary">AI Inferences &amp; Patterns</p>
                    {askResult.ai_inferences.length === 0 ? (
                      <p className="mt-1 text-text-secondary">No extra inferences needed.</p>
                    ) : (
                      <ul className="mt-1.5 list-disc space-y-1 pl-4 text-text-secondary">
                        {askResult.ai_inferences.map((inf, i) => (
                          <li key={i}>{inf}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                {askResult.citations.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-medium text-text-secondary">Cited records:</span>
                    {askResult.citations.map((c, idx) => (
                      <Link
                        key={idx}
                        href={c.href || "/search"}
                        className="rounded-md border border-border bg-surface px-2.5 py-1 font-medium text-accent-primary hover:border-accent-primary"
                      >
                        {c.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
          <div className="mt-4">
            <LockedFeatureCard
              feature="ask_vanessa_ai"
              currentPlanName={entitlements.planName}
              compact
            />
          </div>
        )}
      </section>

      {/* Suite Sub-Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-border pb-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                tab === t.key
                  ? "bg-accent-primary text-white"
                  : "text-text-secondary hover:bg-surface hover:text-text-primary"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* 1. Revenue Radar */}
      {tab === "radar" && (
        !entitlements.revenueRadar ? (
          <LockedFeatureCard
            feature="ai_revenue_radar"
            currentPlanName={entitlements.planName}
            compact
          />
        ) : radarSignals.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface p-6 text-sm text-text-secondary">
            No missed revenue signals, stalled deals, or overdue promises detected right now.
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {radarSignals.map((sig, idx) => (
              <Link
                key={idx}
                href={sig.href}
                className="rounded-xl border border-border bg-surface p-4 transition hover:border-accent-primary"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] uppercase tracking-wider">
                  <span className="font-semibold text-accent-primary">
                    {sig.kind.replace(/_/g, " ")}
                  </span>
                  <span className={sig.severity === "high" ? "font-semibold text-danger" : "text-text-secondary"}>
                    {sig.severity} priority
                  </span>
                </div>
                <p className="mt-1.5 text-sm font-semibold text-text-primary">{sig.title}</p>
                <p className="mt-0.5 text-xs text-text-secondary">{sig.subtitle}</p>
                <p className="mt-2 text-xs text-text-primary">
                  <strong>Next:</strong> {sig.recommendedAction}
                </p>
              </Link>
            ))}
          </div>
        )
      )}

      {/* 2. Relationship Pulse */}
      {tab === "pulse" && (
        !entitlements.revenueRadar ? (
          <LockedFeatureCard
            feature="ai_revenue_radar"
            currentPlanName={entitlements.planName}
            compact
          />
        ) : pulseItems.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface p-6 text-sm text-text-secondary">
            Add companies or individual customers to track relationship momentum here.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border bg-surface">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border text-text-secondary">
                <tr>
                  <th className="px-4 py-3 font-medium">Customer / Company</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Momentum</th>
                  <th className="px-4 py-3 font-medium">Health Score</th>
                  <th className="px-4 py-3 font-medium">Open Promises</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {pulseItems.map((item) => (
                  <tr key={`${item.entityType}-${item.id}`} className="hover:bg-background/50">
                    <td className="px-4 py-3">
                      <Link href={item.href} className="font-medium text-text-primary hover:text-accent-primary hover:underline">
                        {item.name}
                      </Link>
                      <p className="text-[11px] text-text-secondary">{item.subtitle}</p>
                    </td>
                    <td className="px-4 py-3 capitalize text-text-secondary">{item.entityType}</td>
                    <td className="px-4 py-3 font-medium capitalize text-text-primary">{item.momentum}</td>
                    <td className="px-4 py-3 font-mono tabular-nums">
                      {item.relationshipScore != null ? `${item.relationshipScore}/100` : "—"}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums">{item.openPromises}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {/* 3. Deal Autopsies */}
      {tab === "autopsies" && (
        !entitlements.dealAutopsy ? (
          <LockedFeatureCard
            feature="ai_deal_autopsy"
            currentPlanName={entitlements.planName}
            compact
          />
        ) : recentAutopsies.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface p-6 text-sm text-text-secondary">
            No Deal Autopsies recorded yet. Open any deal under <Link href="/deals" className="text-accent-primary hover:underline">Deals</Link> and click &quot;Run Deal Autopsy&quot;.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {recentAutopsies.map((a) => (
              <div key={a.id} className="rounded-xl border border-border bg-surface p-5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-accent-primary">{a.primary_cause}</span>
                  <span className="font-mono text-text-secondary tabular-nums">
                    {formatDateRegional(a.created_at)}
                  </span>
                </div>
                <p className="mt-2 text-sm text-text-primary">{a.summary}</p>
                {a.reopen_strategy && (
                  <p className="mt-2 rounded bg-background p-2.5 text-text-secondary">
                    <strong className="text-text-primary">Re-open angle:</strong> {a.reopen_strategy}
                  </p>
                )}
                <Link
                  href={`/deals/${a.deal_id}`}
                  className="mt-3 inline-block font-medium text-accent-primary hover:underline"
                >
                  Open Deal →
                </Link>
              </div>
            ))}
          </div>
        )
      )}

      {/* 4. Opportunity Matchmaker */}
      {tab === "matchmaker" && (
        !entitlements.matchmaker ? (
          <LockedFeatureCard
            feature="ai_matchmaker"
            currentPlanName={entitlements.planName}
            compact
          />
        ) : (
          <div className="rounded-xl border border-border bg-surface p-6">
            <h3 className="font-serif text-lg font-semibold text-text-primary">
              Opportunity Matchmaker
            </h3>
            <p className="mt-1 text-xs text-text-secondary">
              Recommend specific offerings from your active Products &amp; Services Catalogue for any company or individual customer.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <select
                value={matchEntityType}
                onChange={(e) => {
                  const nextType = e.target.value as "company" | "contact";
                  setMatchEntityType(nextType);
                  setMatchTargetId(
                    nextType === "company" ? companies[0]?.id ?? "" : customers[0]?.id ?? ""
                  );
                }}
                className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-text-primary"
              >
                <option value="company">B2B Company</option>
                <option value="contact">Individual Customer / Contact</option>
              </select>
              <select
                value={matchTargetId}
                onChange={(e) => setMatchTargetId(e.target.value)}
                className="min-w-[240px] rounded-lg border border-border bg-background px-3 py-2 text-xs text-text-primary"
              >
                {matchEntityType === "company"
                  ? companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))
                  : customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
              </select>
              <button
                type="button"
                disabled={isMatching || !matchTargetId}
                onClick={handleRunMatchmaker}
                className="rounded-lg bg-accent-primary px-4 py-2 text-xs font-semibold text-white hover:bg-accent-primary/90 disabled:opacity-50"
              >
                {isMatching ? "Analyzing fit..." : "Generate Recommendations"}
              </button>
            </div>

            {matchError && (
              <div className="mt-4 rounded-lg border border-danger/30 bg-danger/5 px-4 py-3 text-xs text-danger">
                {matchError}
              </div>
            )}

            {matchResult && (
              <div className="mt-5 space-y-4">
                <p className="rounded-lg border border-border bg-background p-4 text-sm text-text-primary">
                  {matchResult.buyer_need_summary}
                </p>
                <div className="grid gap-3 md:grid-cols-2">
                  {matchResult.matches.map((rec, i) => (
                    <div key={i} className="rounded-xl border border-border bg-background p-4 text-xs">
                      <div className="flex items-center justify-between">
                        <strong className="text-sm text-text-primary">{rec.item_name}</strong>
                        <span className="font-mono font-semibold text-accent-primary">
                          Fit {rec.fit_score}/100
                        </span>
                      </div>
                      <p className="mt-1 text-text-secondary">{rec.rationale}</p>
                      <p className="mt-2 rounded bg-surface p-2 text-text-primary">
                        <strong>Pitch:</strong> {rec.suggested_pitch}
                      </p>
                      {rec.likely_objections.length > 0 && (
                        <p className="mt-2 text-text-secondary">
                          <strong>Objections:</strong> {rec.likely_objections.join(" · ")}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )
      )}

      {/* 5. Interactive AI Sales Simulator */}
      {tab === "simulator" && (
        !entitlements.simulator ? (
          <LockedFeatureCard
            feature="ai_sales_simulator"
            currentPlanName={entitlements.planName}
            compact
          />
        ) : (
          <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
            <div className="space-y-3 rounded-xl border border-border bg-surface p-5 text-xs">
              <h3 className="font-serif text-lg font-semibold text-text-primary">
                Roleplay Setup
              </h3>
              <div>
                <label className="mb-1 block font-medium text-text-secondary">Scenario</label>
                <textarea
                  rows={3}
                  value={simScenario}
                  onChange={(e) => setSimScenario(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-text-primary"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-text-secondary">Buyer Persona</label>
                <textarea
                  rows={3}
                  value={simPersona}
                  onChange={(e) => setSimPersona(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-text-primary"
                />
              </div>
              <button
                type="button"
                onClick={() => setSimHistory([])}
                className="rounded-lg border border-border bg-background px-3 py-1.5 font-medium text-text-secondary hover:text-text-primary"
              >
                Reset Conversation
              </button>
            </div>

            <div className="flex flex-col rounded-xl border border-border bg-surface p-5">
              <div className="flex-1 space-y-3 overflow-y-auto">
                {simHistory.length === 0 ? (
                  <p className="text-xs text-text-secondary">
                    Send your opening line below. Vanessa simulates a realistic buyer tailored to your Business Profile and scores your delivery and objection handling.
                  </p>
                ) : (
                  simHistory.map((turn, idx) => (
                    <div
                      key={idx}
                      className={`rounded-xl border p-3.5 text-xs ${
                        turn.role === "seller"
                          ? "ml-8 border-accent-primary/30 bg-[#EFEAFF]/45"
                          : "mr-8 border-border bg-background"
                      }`}
                    >
                      <p className="font-semibold uppercase text-text-secondary">
                        {turn.role === "seller" ? "You (Seller)" : "Simulated Buyer"}
                      </p>
                      <p className="mt-1 text-sm text-text-primary">{turn.message}</p>
                      {turn.feedback && (
                        <div className="mt-3 rounded-lg border border-border bg-surface p-2.5 text-[11px]">
                          <p className="font-semibold text-accent-primary">
                            Coach Feedback · Mood: {turn.feedback.buyer_mood.replace(/_/g, " ")} (
                            {turn.feedback.score_delta >= 0 ? `+${turn.feedback.score_delta}` : turn.feedback.score_delta})
                          </p>
                          <p className="mt-0.5 text-text-primary">{turn.feedback.coach_feedback}</p>
                          {turn.feedback.tactical_tip && (
                            <p className="mt-1 text-text-secondary">
                              <strong>Try next:</strong> {turn.feedback.tactical_tip}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              {simError && (
                <div className="mt-3 rounded-lg border border-danger/30 bg-danger/5 px-3 py-2 text-xs text-danger">
                  {simError}
                </div>
              )}

              <form onSubmit={handleSimulatorSend} className="mt-4 flex gap-2">
                <input
                  value={simInput}
                  onChange={(e) => setSimInput(e.target.value)}
                  placeholder="Type your response to the buyer..."
                  className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-xs text-text-primary"
                />
                <button
                  type="submit"
                  disabled={isSimulating}
                  className="rounded-lg bg-accent-primary px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  {isSimulating ? "Replying..." : "Send"}
                </button>
              </form>
            </div>
          </div>
        )
      )}
    </div>
  );
}
