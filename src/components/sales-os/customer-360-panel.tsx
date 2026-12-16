"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  Sparkles,
  Briefcase,
  MessageSquare,
  CheckSquare,
  Calendar,
  Mail,
  ShieldCheck,
  Users,
  Lock,
} from "lucide-react";
import type { Customer360View } from "@/actions/customer-360";
import { runOpportunityMatchmaker } from "@/actions/intelligence";
import type { OpportunityMatchmakerResult } from "@/lib/ai/schemas/opportunity-matchmaker";
import { formatMoney, formatDateRegional, formatDateTimeRegional } from "@/lib/intl/format";
import { CUSTOMER_KIND_LABELS } from "@/types/contact";

type TabKey = "overview" | "deals" | "timeline" | "tasks_meetings" | "matchmaker";

export function Customer360Panel({ data }: { data: Customer360View }) {
  const [tab, setTab] = useState<TabKey>("overview");
  const [matchResult, setMatchResult] = useState<OpportunityMatchmakerResult | null>(null);
  const [matchError, setMatchError] = useState<string | null>(null);
  const [isMatching, startMatching] = useTransition();

  const targetId =
    data.entityType === "company" ? data.company?.id ?? "" : data.contact?.id ?? "";

  function handleRunMatchmaker() {
    if (!targetId) return;
    setMatchError(null);
    startMatching(async () => {
      const res = await runOpportunityMatchmaker({
        entityType: data.entityType,
        id: targetId,
      });
      if (!res.success) {
        setMatchError(res.error);
        return;
      }
      setMatchResult(res.data);
    });
  }

  const tabs: { key: TabKey; label: string }[] = [
    { key: "overview", label: "Overview" },
    { key: "deals", label: `Deals (${data.deals.length})` },
    { key: "timeline", label: `Interactions & Emails (${data.interactions.length + data.emails.length})` },
    { key: "tasks_meetings", label: `Tasks, Meetings & Promises (${data.tasks.length + data.meetings.length + data.promises.length})` },
    { key: "matchmaker", label: "Opportunity Matchmaker" },
  ];

  return (
    <div className="space-y-6">
      {/* Multi-Currency Financial Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-text-secondary">
            Open Pipeline
          </p>
          {data.openDealSubtotals.length === 0 ? (
            <p className="mt-2 font-mono text-lg font-semibold text-text-primary tabular-nums">—</p>
          ) : (
            <div className="mt-2 space-y-1">
              {data.openDealSubtotals.map((sub) => (
                <p key={sub.currency} className="font-mono text-lg font-semibold text-text-primary tabular-nums">
                  {sub.formattedTotal}{" "}
                  <span className="text-xs font-normal text-text-secondary">
                    ({sub.count} · weighted {sub.formattedWeightedTotal})
                  </span>
                </p>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-text-secondary">
            Closed Won
          </p>
          {data.wonDealSubtotals.length === 0 ? (
            <p className="mt-2 font-mono text-lg font-semibold text-text-primary tabular-nums">—</p>
          ) : (
            <div className="mt-2 space-y-1">
              {data.wonDealSubtotals.map((sub) => (
                <p key={sub.currency} className="font-mono text-lg font-semibold text-[#15572E] tabular-nums">
                  {sub.formattedTotal}{" "}
                  <span className="text-xs font-normal text-text-secondary">({sub.count})</span>
                </p>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-text-secondary">
            Open Commitments
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-text-primary tabular-nums">
            {data.promises.filter((p) => p.status === "outstanding").length}
          </p>
          <p className="mt-0.5 text-xs text-text-secondary">
            {data.tasks.filter((t) => t.status === "pending").length} open tasks ·{" "}
            {data.meetings.filter((m) => m.status === "scheduled").length} scheduled meetings
          </p>
        </div>

        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-text-secondary">
            Relationship Signals
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-text-primary tabular-nums">
            {(data.entityType === "company"
              ? data.company?.ai_relationship_score
              : data.contact?.ai_relationship_score) ?? "—"}
            {(data.entityType === "company"
              ? data.company?.ai_relationship_score
              : data.contact?.ai_relationship_score) != null && (
              <span className="text-xs font-normal text-text-secondary">/100</span>
            )}
          </p>
          <p className="mt-0.5 text-xs text-text-secondary">
            {data.interactions.length} interactions · {data.emails.length} emails logged
          </p>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-1 border-b border-border pb-2">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              tab === t.key
                ? "bg-accent-primary text-white"
                : "text-text-secondary hover:bg-surface hover:text-text-primary"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Active Deals */}
          <section className="rounded-xl border border-border bg-surface p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
                <Briefcase className="h-4 w-4 text-accent-primary" aria-hidden="true" />
                Deals &amp; Opportunities
              </h2>
              <Link
                href={
                  data.entityType === "company"
                    ? `/deals?new=1&companyId=${data.company?.id}`
                    : `/deals?new=1&contactId=${data.contact?.id}`
                }
                className="text-xs font-medium text-accent-primary hover:underline"
              >
                + Add Deal
              </Link>
            </div>
            {data.deals.length === 0 ? (
              <p className="text-xs text-text-secondary">
                No deals recorded yet. Create one or multiple simultaneous deals for this{" "}
                {data.entityType === "company" ? "company" : "customer"}.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {data.deals.slice(0, 6).map((d) => (
                  <Link
                    key={d.id}
                    href={`/deals/${d.id}`}
                    className="flex items-center justify-between py-2.5 hover:bg-background/60"
                  >
                    <div className="min-w-0 pr-3">
                      <p className="truncate text-sm font-medium text-text-primary">{d.title}</p>
                      <p className="text-xs text-text-secondary">
                        {[d.pipeline?.name, d.stage?.name, d.status.toUpperCase(), `${d.probability}%`]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-sm font-semibold text-text-primary tabular-nums">
                      {formatMoney(d.amount, d.currency)}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* Linked Contacts (Company) or Associated Company (Individual) */}
          <section className="rounded-xl border border-border bg-surface p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
                <Users className="h-4 w-4 text-accent-primary" aria-hidden="true" />
                {data.entityType === "company" ? "Stakeholders & Contacts" : "Profile & Context"}
              </h2>
              {data.entityType === "company" && data.company && (
                <Link
                  href={`/contacts/new?companyId=${data.company.id}`}
                  className="text-xs font-medium text-accent-primary hover:underline"
                >
                  + Add Contact
                </Link>
              )}
            </div>

            {data.entityType === "company" ? (
              data.linkedContacts.length === 0 ? (
                <p className="text-xs text-text-secondary">No linked contacts yet.</p>
              ) : (
                <div className="divide-y divide-border">
                  {data.linkedContacts.map((c) => (
                    <Link
                      key={c.id}
                      href={c.customer_kind === "contact" ? `/contacts/${c.id}` : `/customers/${c.id}`}
                      className="flex items-center justify-between py-2.5 hover:bg-background/60"
                    >
                      <div>
                        <p className="text-sm font-medium text-text-primary">
                          {[c.first_name, c.last_name].filter(Boolean).join(" ")}
                        </p>
                        <p className="text-xs text-text-secondary">
                          {[c.title || c.role, CUSTOMER_KIND_LABELS[c.customer_kind] ?? c.customer_kind, c.email]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                      <span className="text-xs text-accent-primary">Open →</span>
                    </Link>
                  ))}
                </div>
              )
            ) : (
              <dl className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="text-text-secondary">Kind</dt>
                  <dd className="mt-0.5 font-medium text-text-primary">
                    {CUSTOMER_KIND_LABELS[data.contact?.customer_kind ?? "individual_customer"] ??
                      "Individual Customer"}
                  </dd>
                </div>
                <div>
                  <dt className="text-text-secondary">Preferred Currency</dt>
                  <dd className="mt-0.5 font-mono font-medium text-text-primary">
                    {data.contact?.preferred_currency ?? "Workspace default"}
                  </dd>
                </div>
                <div>
                  <dt className="text-text-secondary">Location</dt>
                  <dd className="mt-0.5 font-medium text-text-primary">
                    {[data.contact?.city, data.contact?.state_region, data.contact?.country]
                      .filter(Boolean)
                      .join(", ") || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-text-secondary">Associated Company</dt>
                  <dd className="mt-0.5 font-medium text-text-primary">
                    {data.company ? (
                      <Link href={`/companies/${data.company.id}`} className="text-accent-primary hover:underline">
                        {data.company.name}
                      </Link>
                    ) : (
                      "Independent consumer (B2C)"
                    )}
                  </dd>
                </div>
                {data.contact?.notes && (
                  <div className="col-span-2">
                    <dt className="text-text-secondary">Notes</dt>
                    <dd className="mt-0.5 whitespace-pre-wrap text-text-primary">{data.contact.notes}</dd>
                  </div>
                )}
              </dl>
            )}
          </section>
        </div>
      )}

      {tab === "deals" && (
        <div className="rounded-xl border border-border bg-surface p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-text-primary">
              All Linked Deals ({data.deals.length})
            </h2>
            <Link
              href={
                data.entityType === "company"
                  ? `/deals?new=1&companyId=${data.company?.id}`
                  : `/deals?new=1&contactId=${data.contact?.id}`
              }
              className="rounded-lg bg-accent-primary px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-primary/90"
            >
              + New Deal
            </Link>
          </div>
          {data.deals.length === 0 ? (
            <p className="text-sm text-text-secondary">No deals yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border text-text-secondary">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Deal</th>
                    <th className="py-2 pr-3 font-medium">Pipeline / Stage</th>
                    <th className="py-2 pr-3 font-medium">Amount</th>
                    <th className="py-2 pr-3 font-medium">Prob.</th>
                    <th className="py-2 pr-3 font-medium">Expected Close</th>
                    <th className="py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.deals.map((d) => (
                    <tr key={d.id} className="hover:bg-background/50">
                      <td className="py-2.5 pr-3 font-medium text-text-primary">
                        <Link href={`/deals/${d.id}`} className="hover:text-accent-primary hover:underline">
                          {d.title}
                        </Link>
                      </td>
                      <td className="py-2.5 pr-3 text-text-secondary">
                        {[d.pipeline?.name, d.stage?.name].filter(Boolean).join(" · ")}
                      </td>
                      <td className="py-2.5 pr-3 font-mono font-semibold text-text-primary tabular-nums">
                        {formatMoney(d.amount, d.currency)}
                      </td>
                      <td className="py-2.5 pr-3 font-mono tabular-nums">{d.probability}%</td>
                      <td className="py-2.5 pr-3 font-mono tabular-nums text-text-secondary">
                        {d.expected_close_date ? formatDateRegional(d.expected_close_date) : "—"}
                      </td>
                      <td className="py-2.5 font-medium uppercase text-text-secondary">{d.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === "timeline" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-border bg-surface p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-text-primary">
              <MessageSquare className="h-4 w-4 text-accent-primary" aria-hidden="true" />
              Processed Conversations ({data.interactions.length})
            </h2>
            {data.interactions.length === 0 ? (
              <p className="text-xs text-text-secondary">
                No interactions processed yet. Use Process Intelligence to log calls, emails, or chats.
              </p>
            ) : (
              <div className="space-y-3">
                {data.interactions.map((i) => (
                  <div key={i.id} className="rounded-lg border border-border bg-background p-3 text-xs">
                    <div className="flex items-center justify-between text-text-secondary">
                      <span className="font-medium uppercase">{i.channel} · {i.direction}</span>
                      <span className="font-mono tabular-nums">{formatDateTimeRegional(i.occurred_at)}</span>
                    </div>
                    {i.ai_summary && <p className="mt-1.5 text-text-primary">{i.ai_summary}</p>}
                    {i.ai_sentiment && (
                      <p className="mt-1 text-[11px] text-text-secondary">Sentiment: {i.ai_sentiment}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-border bg-surface p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-text-primary">
              <Mail className="h-4 w-4 text-accent-primary" aria-hidden="true" />
              Email History ({data.emails.length})
            </h2>
            {data.emails.length === 0 ? (
              <p className="text-xs text-text-secondary">No emails sent or queued for this record yet.</p>
            ) : (
              <div className="divide-y divide-border">
                {data.emails.map((e) => (
                  <div key={e.id} className="py-2.5 text-xs">
                    <p className="font-medium text-text-primary">{e.subject || "(No subject)"}</p>
                    <p className="mt-0.5 text-text-secondary">
                      {e.status}
                      {e.sent_at ? ` · Sent ${formatDateRegional(e.sent_at)}` : ""}
                      {e.replied_at ? " · Replied" : e.opened_at ? " · Opened" : ""}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "tasks_meetings" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="rounded-xl border border-border bg-surface p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-text-primary">
              <Calendar className="h-4 w-4 text-accent-primary" aria-hidden="true" />
              Meetings ({data.meetings.length})
            </h2>
            {data.meetings.length === 0 ? (
              <p className="text-xs text-text-secondary">No meetings scheduled.</p>
            ) : (
              <div className="space-y-2.5">
                {data.meetings.map((m) => (
                  <div key={m.id} className="rounded-lg border border-border bg-background p-3 text-xs">
                    <p className="font-medium text-text-primary">{m.title}</p>
                    <p className="mt-0.5 font-mono text-text-secondary tabular-nums">
                      {formatDateTimeRegional(m.starts_at, m.timezone)} · {m.status}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-border bg-surface p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-text-primary">
              <CheckSquare className="h-4 w-4 text-accent-primary" aria-hidden="true" />
              Tasks &amp; Follow-ups ({data.tasks.length})
            </h2>
            {data.tasks.length === 0 ? (
              <p className="text-xs text-text-secondary">No tasks logged.</p>
            ) : (
              <div className="space-y-2.5">
                {data.tasks.map((t) => (
                  <div key={t.id} className="rounded-lg border border-border bg-background p-3 text-xs">
                    <p className="font-medium text-text-primary">{t.title}</p>
                    <p className="mt-0.5 text-text-secondary">
                      {t.status} · Priority P{t.priority}
                      {t.due_date ? ` · Due ${formatDateRegional(t.due_date)}` : ""}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-border bg-surface p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-text-primary">
              <ShieldCheck className="h-4 w-4 text-accent-primary" aria-hidden="true" />
              Promises ({data.promises.length})
            </h2>
            {data.promises.length === 0 ? (
              <p className="text-xs text-text-secondary">No tracked promises yet.</p>
            ) : (
              <div className="space-y-2.5">
                {data.promises.map((p) => (
                  <div key={p.id} className="rounded-lg border border-border bg-background p-3 text-xs">
                    <p className="font-medium text-text-primary">{p.text}</p>
                    <p className="mt-0.5 text-text-secondary">
                      {p.direction === "made" ? "We promised" : "They promised"} · {p.status}
                      {p.due_date ? ` · Due ${formatDateRegional(p.due_date)}` : ""}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "matchmaker" && (
        <div className="rounded-xl border border-border bg-surface p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-text-primary">
                <Sparkles className="h-4 w-4 text-accent-primary" aria-hidden="true" />
                Opportunity Matchmaker
              </h2>
              <p className="mt-1 text-xs text-text-secondary">
                Matches this customer&apos;s verified needs, context, and conversation history against your active Products &amp; Services Catalogue.
              </p>
            </div>
            {data.canUseMatchmaker ? (
              <button
                type="button"
                disabled={isMatching}
                onClick={handleRunMatchmaker}
                className="rounded-lg bg-accent-primary px-4 py-2 text-xs font-semibold text-white hover:bg-accent-primary/90 disabled:opacity-50"
              >
                {isMatching ? "Analyzing catalog fit..." : "Run Opportunity Matchmaker"}
              </button>
            ) : (
              <Link
                href="/settings/billing"
                className="inline-flex items-center gap-1.5 rounded-lg border border-accent-primary/40 bg-[#EFEAFF] px-3.5 py-2 text-xs font-semibold text-accent-primary"
              >
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Studio+ Feature — Upgrade
              </Link>
            )}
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
                {matchResult.matches.map((rec, idx) => (
                  <div key={idx} className="rounded-xl border border-border bg-background p-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-text-primary">{rec.item_name}</h3>
                      <span className="font-mono text-xs font-semibold text-accent-primary tabular-nums">
                        Fit {rec.fit_score}/100
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-text-secondary">{rec.rationale}</p>
                    <p className="mt-2 rounded-md bg-surface p-2 text-xs text-text-primary">
                      <strong>Pitch angle:</strong> {rec.suggested_pitch}
                    </p>
                    {rec.likely_objections.length > 0 && (
                      <p className="mt-2 text-xs text-text-secondary">
                        <strong>Watch out for:</strong> {rec.likely_objections.join(" · ")}
                      </p>
                    )}
                  </div>
                ))}
              </div>
              {matchResult.cross_sell_ideas.length > 0 && (
                <div className="rounded-lg border border-border bg-background p-4 text-xs">
                  <p className="font-semibold text-text-primary">Cross-sell &amp; expansion ideas:</p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-text-secondary">
                    {matchResult.cross_sell_ideas.map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
