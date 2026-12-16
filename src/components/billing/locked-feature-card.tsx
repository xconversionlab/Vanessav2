import Link from "next/link";
import { ArrowRight, Check, Lock, Sparkles } from "lucide-react";
import {
  DEFAULT_PLANS,
  FEATURE_DEFINITIONS,
  formatPriceMonthly,
  type FeatureKey,
  type PlanId,
} from "@/lib/billing/plans";

interface LockedFeatureCardProps {
  feature: FeatureKey;
  currentPlanName?: string;
  requiredPlan?: PlanId;
  compact?: boolean;
}

export function LockedFeatureCard({
  feature,
  currentPlanName = "Free",
  requiredPlan,
  compact = false,
}: LockedFeatureCardProps) {
  const def = FEATURE_DEFINITIONS[feature];
  const minPlanId = requiredPlan ?? def.minimumPlan;
  const minPlan = DEFAULT_PLANS[minPlanId];

  if (compact) {
    return (
      <div className="rounded-2xl border border-border bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-semibold uppercase tracking-wider text-accent-primary">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{minPlan.name} Plan Feature</span>
          </div>
          <span className="font-mono font-semibold tabular-nums text-accent-primary">
            {formatPriceMonthly(minPlan.priceMonthlyCents)}/mo
          </span>
        </div>
        <h3 className="mt-2 font-serif text-xl font-semibold text-text-primary">{def.label}</h3>
        <p className="mt-1 text-sm text-text-secondary">{def.description}</p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Link
            href="/settings/billing"
            className="inline-flex items-center gap-1.5 rounded-xl bg-accent-primary px-4 py-2 text-xs font-semibold text-white hover:bg-accent-primary/90 whitespace-nowrap shrink-0"
          >
            View plan &amp; usage <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          <span className="text-xs text-text-secondary">Current plan: {currentPlanName}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 md:px-6">
      <div className="rounded-[24px] border border-border bg-surface p-7 shadow-sm sm:p-10">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="inline-flex items-center gap-2 font-semibold text-accent-primary">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            Available on {minPlan.name} ({formatPriceMonthly(minPlan.priceMonthlyCents)}/mo) &amp;
            above
          </span>
          <span className="font-medium text-text-secondary">
            Current plan: <strong className="text-text-primary">{currentPlanName}</strong>
          </span>
        </div>

        <h1 className="mt-5 font-serif text-3xl font-semibold tracking-tight text-text-primary sm:text-4xl">
          {def.label}
        </h1>
        <p className="mt-3 text-base leading-relaxed text-text-secondary">{def.description}</p>

        <div className="mt-6 rounded-2xl border border-border bg-background p-5">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-text-secondary">
            <Sparkles className="h-3.5 w-3.5 text-accent-primary" aria-hidden="true" />
            What you unlock with {minPlan.name}
          </p>
          <ul className="mt-3 space-y-2.5 text-sm text-text-primary">
            {def.benefits.map((benefit) => (
              <li key={benefit} className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#15572E]" aria-hidden="true" />
                <span>{benefit}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="mt-5 text-xs text-text-secondary">
          Paid checkout is deferred during the private testing period — review your current tier
          allowance or contact your workspace admin for complimentary access.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link
            href="/settings/billing"
            className="inline-flex items-center gap-2 rounded-xl bg-accent-primary px-6 py-3 text-sm font-semibold text-white transition hover:bg-accent-primary/90 whitespace-nowrap shrink-0"
          >
            Manage plan &amp; usage <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            href="/pricing"
            className="inline-flex items-center gap-2 rounded-xl border border-border bg-background px-5 py-3 text-sm font-semibold text-text-primary hover:border-accent-primary whitespace-nowrap shrink-0"
          >
            Compare all 4 plans
          </Link>
        </div>
      </div>
    </div>
  );
}
