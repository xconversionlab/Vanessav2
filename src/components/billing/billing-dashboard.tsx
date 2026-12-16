import Link from "next/link";
import { Check, CreditCard, Lock, ShieldCheck, Sparkles } from "lucide-react";
import {
  ALL_FEATURE_KEYS,
  FEATURE_DEFINITIONS,
  formatPriceMonthly,
  isPilotPausedFeature,
  type SubscriptionPlanRecord,
  type WorkspaceEntitlements,
} from "@/lib/billing/plans";
import type { UsagePeriodRow } from "@/actions/billing";

interface BillingDashboardProps {
  entitlements: WorkspaceEntitlements;
  plans: SubscriptionPlanRecord[];
  usageHistory: UsagePeriodRow[];
  paymentGatewayConfigured: boolean;
}

function MeterCard({
  label,
  used,
  limit,
  sublabel,
}: {
  label: string;
  used: number;
  limit: number | null;
  sublabel?: string;
}) {
  const pct = limit === null || limit === 0 ? 0 : Math.min(100, Math.round((used / limit) * 100));
  const atLimit = limit !== null && used >= limit;

  return (
    <div className="rounded-2xl border border-border bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
          {label}
        </p>
        {atLimit && (
          <span className="rounded-full bg-[#F6E2DA] px-2 py-0.5 text-[11px] font-semibold text-[#88482E]">
            Limit reached
          </span>
        )}
      </div>
      <p className="mt-2 text-2xl font-bold text-text-primary">
        {used.toLocaleString()}
        <span className="text-sm font-medium text-text-secondary">
          {" "}
          / {limit === null ? "Unlimited" : limit.toLocaleString()}
        </span>
      </p>
      {limit !== null && (
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-background">
          <div
            className={`h-full rounded-full transition-all ${
              atLimit ? "bg-[#C2410C]" : "bg-accent-primary"
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      )}
      {sublabel && <p className="mt-2 text-xs text-text-secondary">{sublabel}</p>}
    </div>
  );
}

export function BillingDashboard({
  entitlements,
  plans,
  usageHistory,
  paymentGatewayConfigured,
}: BillingDashboardProps) {
  const resetDateLabel = new Date(entitlements.periodEnd).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 md:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent-primary">
            Subscription &amp; Entitlements
          </p>
          <h1 className="mt-1 font-serif text-3xl font-semibold text-text-primary">
            Plan &amp; Usage
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            Workspace: <strong className="text-text-primary">{entitlements.workspaceName}</strong>
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-surface px-5 py-3 text-right">
          <div className="flex flex-wrap items-center justify-end gap-2">
            <span className="font-serif text-xl font-semibold text-text-primary">
              {entitlements.planName} Plan
            </span>
            <span className="rounded-full bg-[#DDEBE2] px-2.5 py-0.5 text-xs font-semibold capitalize text-[#246344]">
              {entitlements.status}
            </span>
            {entitlements.isComplimentary && (
              <span className="rounded-full bg-[#EDE5FD] px-2.5 py-0.5 text-xs font-semibold text-accent-primary">
                Complimentary
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-text-secondary">
            {formatPriceMonthly(entitlements.priceMonthlyCents)}/month · AI quota resets{" "}
            {resetDateLabel}
          </p>
          {entitlements.complimentaryReason && (
            <p className="mt-1 text-xs text-accent-primary">
              Note: {entitlements.complimentaryReason}
            </p>
          )}
        </div>
      </div>

      {!paymentGatewayConfigured && (
        <div className="flex items-start gap-3 rounded-2xl border border-border bg-surface p-4 text-sm text-text-secondary">
          <CreditCard className="mt-0.5 h-5 w-5 shrink-0 text-accent-primary" aria-hidden="true" />
          <div>
            <p className="font-semibold text-text-primary">
              Paid self-serve checkout is inactive until a payment gateway is configured.
            </p>
            <p className="mt-0.5 text-xs">
              Vanessa never simulates payments. Workspace limits and monthly AI quotas below are
              actively enforced by the database and server.
            </p>
          </div>
        </div>
      )}

      <section aria-label="Workspace usage meters">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MeterCard
            label="Companies"
            used={entitlements.usage.companiesCount}
            limit={entitlements.maxCompanies}
            sublabel="Active CRM companies"
          />
          <MeterCard
            label="Contacts"
            used={entitlements.usage.contactsCount}
            limit={entitlements.maxContacts}
            sublabel="Active CRM contacts"
          />
          <MeterCard
            label="Team Seats"
            used={entitlements.usage.seatsUsed}
            limit={entitlements.seatLimit}
            sublabel="Active & invited members"
          />
          <MeterCard
            label="Monthly AI Actions"
            used={entitlements.aiActionsUsed}
            limit={entitlements.monthlyAiActions}
            sublabel={`${entitlements.aiActionsRemaining} remaining until ${resetDateLabel}`}
          />
        </div>
      </section>

      <section className="rounded-[24px] border border-border bg-surface p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-2xl font-semibold text-text-primary">
              Feature Entitlements
            </h2>
            <p className="text-xs text-text-secondary">
              Server-enforced feature availability for your current workspace.
            </p>
          </div>
          <Link
            href="/settings/team"
            className="text-xs font-semibold text-accent-primary hover:underline"
          >
            Manage team seats →
          </Link>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          {ALL_FEATURE_KEYS.map((key) => {
            const def = FEATURE_DEFINITIONS[key];
            const unlocked = entitlements.features[key] && !isPilotPausedFeature(key);
            return (
              <div
                key={key}
                className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 ${
                  unlocked
                    ? "border-border bg-background/50"
                    : "border-border/70 bg-background/20 opacity-85"
                }`}
              >
                <div>
                  <p className="text-sm font-semibold text-text-primary">{def.label}</p>
                  <p className="mt-0.5 text-xs text-text-secondary">{def.description}</p>
                </div>
                {unlocked ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#DDEBE2] px-2.5 py-0.5 text-[11px] font-semibold text-[#246344]">
                    <Check className="h-3 w-3" /> Included
                  </span>
                ) : (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface-elevated px-2.5 py-0.5 text-[11px] font-semibold text-text-secondary">
                    <Lock className="h-3 w-3" /> {isPilotPausedFeature(key) ? "Paused" : def.minimumPlan.toUpperCase()}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-2xl font-semibold text-text-primary">
              Available Subscription Tiers
            </h2>
            <p className="text-xs text-text-secondary">
              Planned CRM capacity and AI allowances. Paid checkout and shared seats are not available.
            </p>
          </div>
          <Link href="/pricing" className="text-xs font-semibold text-accent-primary hover:underline">
            Public pricing page →
          </Link>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {plans.map((plan) => {
            const isCurrent = plan.id === entitlements.planId;
            return (
              <article
                key={plan.id}
                className={`vanessa-panel flex flex-col justify-between p-5 ${
                  isCurrent ? "border-accent-primary ring-1 ring-accent-primary/30" : ""
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-serif text-2xl font-semibold text-text-primary">
                      {plan.name}
                    </h3>
                    {isCurrent && (
                      <span className="rounded-full bg-[#EDE5FD] px-2.5 py-0.5 text-[11px] font-semibold text-accent-primary">
                        Current
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-2xl font-bold text-accent-primary">
                    {formatPriceMonthly(plan.priceMonthlyCents)}
                    <span className="text-xs font-medium text-text-secondary"> / mo</span>
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-text-secondary">{plan.id === "team" || plan.id === "scale" ? "Planned premium individual capacity; shared workspaces and outbound sending are paused." : plan.tagline}</p>

                  <ul className="mt-4 space-y-1.5 border-t border-border pt-3 text-xs text-text-secondary">
                    <li>1 individual workspace</li>
                    <li>
                      {plan.maxCompanies === null
                        ? "Unlimited companies"
                        : `${plan.maxCompanies.toLocaleString()} companies`}
                    </li>
                    <li>
                      {plan.maxContacts === null
                        ? "Unlimited contacts"
                        : `${plan.maxContacts.toLocaleString()} contacts`}
                    </li>
                    <li>{plan.monthlyAiActions.toLocaleString()} AI actions / month</li>
                  </ul>
                </div>

                <div className="mt-5">
                  {isCurrent ? (
                    <div className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#EDE5FD] px-4 py-2 text-xs font-semibold text-accent-primary">
                      <Sparkles className="h-3.5 w-3.5" /> Active plan
                    </div>
                  ) : plan.priceMonthlyCents === 0 ? (
                    <div className="inline-flex w-full items-center justify-center rounded-full border border-border px-4 py-2 text-xs font-medium text-text-secondary">
                      Starter tier
                    </div>
                  ) : paymentGatewayConfigured ? (
                    <button
                      type="button"
                      disabled
                      className="inline-flex w-full cursor-not-allowed items-center justify-center rounded-full border border-accent-primary px-4 py-2 text-xs font-semibold text-accent-primary"
                    >
                      Upgrade via gateway
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="inline-flex w-full cursor-not-allowed items-center justify-center rounded-full border border-border bg-background px-4 py-2 text-xs font-semibold text-text-secondary"
                      title="Paid checkout inactive until payment gateway is configured"
                    >
                      Checkout inactive
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {usageHistory.length > 0 && (
        <section className="rounded-[24px] border border-border bg-surface p-6">
          <div className="mb-3 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-accent-primary" />
            <h2 className="font-serif text-xl font-semibold text-text-primary">
              Monthly AI Quota History
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border text-text-secondary">
                <tr>
                  <th className="py-2 pr-4 font-semibold">Period</th>
                  <th className="py-2 pr-4 font-semibold">Plan</th>
                  <th className="py-2 pr-4 font-semibold">Actions Used</th>
                  <th className="py-2 font-semibold">Allowance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {usageHistory.map((row) => (
                  <tr key={row.id}>
                    <td className="py-2.5 pr-4 text-text-primary">
                      {new Date(row.period_start).toLocaleDateString()} –{" "}
                      {new Date(row.period_end).toLocaleDateString()}
                    </td>
                    <td className="py-2.5 pr-4 capitalize text-text-secondary">{row.plan_id}</td>
                    <td className="py-2.5 pr-4 font-medium text-text-primary">
                      {row.actions_used.toLocaleString()}
                    </td>
                    <td className="py-2.5 text-text-secondary">
                      {row.allowance.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
