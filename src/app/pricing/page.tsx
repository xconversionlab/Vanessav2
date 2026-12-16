import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, CreditCard, Sparkles } from "lucide-react";
import { isSignupEnabled } from "@/lib/auth/mode";
import { getSubscriptionPlans } from "@/lib/billing/entitlements";
import {
  ALL_FEATURE_KEYS,
  FEATURE_DEFINITIONS,
  formatPriceMonthly,
  isPaymentGatewayConfigured,
  isPilotPausedFeature,
} from "@/lib/billing/plans";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Pricing & Plans — Vanessa" };

export default async function PricingPage() {
  const signup = isSignupEnabled();
  const plans = (await getSubscriptionPlans()).filter((p) => p.isActive);
  const gatewayConfigured = isPaymentGatewayConfigured();

  return (
    <main className="vanessa-atmosphere min-h-screen px-5 py-10 sm:px-8">
      <div className="mx-auto max-w-7xl">
        <nav
          className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4"
          aria-label="Pricing navigation"
        >
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2 font-serif text-2xl font-bold tracking-tight whitespace-nowrap text-text-primary"
          >
            <Sparkles className="h-5 w-5 text-accent-primary" aria-hidden="true" />
            <span>Vanessa.</span>
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-text-secondary hover:text-accent-primary whitespace-nowrap shrink-0"
            >
              <ArrowLeft size={16} aria-hidden="true" /> Product home
            </Link>
            <Link
              href="/login"
              className="rounded-xl border border-border bg-surface px-4 py-2 text-sm font-semibold text-text-primary hover:border-accent-primary whitespace-nowrap shrink-0"
            >
              Sign in
            </Link>
            {signup && (
              <Link
                href="/signup"
                className="rounded-xl bg-accent-primary px-4 py-2 text-sm font-semibold text-white hover:bg-accent-primary/90 whitespace-nowrap shrink-0"
              >
                Start Free
              </Link>
            )}
          </div>
        </nav>

        <section className="pb-20 pt-12 sm:pt-16">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-accent-primary">
            Subscription Tiers
          </p>
          <h1 className="text-balance font-serif text-4xl font-semibold tracking-tight text-text-primary sm:text-5xl">
            Designed for the way you sell.
          </h1>
          <p className="mt-4 max-w-2xl leading-relaxed text-text-secondary">
            Start with essential B2B and B2C CRM execution on the Free plan, then unlock deeper AI
            intelligence, coaching, analytics, and multi-seat collaboration as your team grows.
          </p>

          {!gatewayConfigured && (
            <div className="mt-6 flex items-start gap-3 rounded-xl border border-[#F59E42]/40 bg-[#FFF4E5] p-4 text-sm text-[#7A4100]">
              <CreditCard className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <p>
                <strong className="font-semibold">Private testing period:</strong> Paid checkout and
                payment collection are deferred with no payment credentials required. All four tiers
                remain active for workspace entitlement testing and future commercialization.
              </p>
            </div>
          )}

          <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {plans.map((plan) => {
              const includedFeatures = ALL_FEATURE_KEYS.filter(
                (k) => plan.features[k] && !isPilotPausedFeature(k)
              );
              const isFree = plan.id === "free";
              return (
                <article
                  key={plan.id}
                  className={`vanessa-panel flex flex-col justify-between p-6 ${
                    plan.id === "studio" ? "border-accent-primary/50 ring-1 ring-accent-primary/20" : ""
                  }`}
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <h2 className="font-serif text-2xl font-semibold text-text-primary">
                        {plan.name}
                      </h2>
                      {isFree && (
                        <span className="text-xs font-semibold text-[#15572E]">Starter · Free</span>
                      )}
                    </div>
                    <p className="mt-3 font-mono text-3xl font-semibold tabular-nums text-accent-primary">
                      {formatPriceMonthly(plan.priceMonthlyCents)}
                      <span className="font-sans text-sm font-medium text-text-secondary">
                        {" "}
                        / month
                      </span>
                    </p>
                    <p className="mt-3 text-sm leading-relaxed text-text-secondary">
                      {plan.tagline}
                    </p>

                    <div className="mt-5 space-y-2 border-y border-border py-4 text-xs font-medium text-text-primary tabular-nums">
                      <p>
                        {plan.seatLimit === 1 ? "1 user seat" : `${plan.seatLimit} team seats`}
                      </p>
                      <p>
                        {plan.maxCompanies === null
                          ? "Unlimited companies"
                          : `Up to ${plan.maxCompanies.toLocaleString()} companies`}
                      </p>
                      <p>
                        {plan.maxContacts === null
                          ? "Unlimited contacts & B2C customers"
                          : `Up to ${plan.maxContacts.toLocaleString()} contacts & customers`}
                      </p>
                      <p>{plan.monthlyAiActions.toLocaleString()} AI actions / month</p>
                    </div>

                    <ul className="mt-4 flex-1 space-y-2 text-xs text-text-secondary">
                      <li className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#15572E]" aria-hidden="true" />
                        <span>
                          1 custom sales pipeline, Deals Kanban, Product Catalogue, Tasks &amp; Meetings
                        </span>
                      </li>
                      {includedFeatures.map((key) => (
                        <li key={key} className="flex items-start gap-2">
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-primary" aria-hidden="true" />
                          <span>{FEATURE_DEFINITIONS[key].label}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-6 pt-2">
                    {isFree ? (
                      <Link
                        href={signup ? "/signup" : "/login"}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-accent-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-accent-primary/90"
                      >
                        {signup ? "Start Free" : "Sign in"} <ArrowRight size={15} aria-hidden="true" />
                      </Link>
                    ) : gatewayConfigured ? (
                      <Link
                        href="/settings/billing"
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-accent-primary bg-surface px-5 py-2.5 text-sm font-semibold text-accent-primary hover:bg-[#EFEAFF]"
                      >
                        Manage in workspace <ArrowRight size={15} aria-hidden="true" />
                      </Link>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="inline-flex w-full cursor-not-allowed items-center justify-center rounded-xl border border-border bg-background px-4 py-2.5 text-xs font-semibold text-text-secondary"
                        title="Paid checkout is deferred during the private testing period"
                      >
                        Private testing · No billing
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          <div className="mt-10 flex flex-wrap items-center gap-4">
            {signup && (
              <Link
                href="/signup"
                className="inline-flex items-center gap-2 rounded-xl bg-accent-primary px-6 py-3 font-semibold text-white"
              >
                Create Account (Start Free) <ArrowRight size={17} aria-hidden="true" />
              </Link>
            )}
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-6 py-3 font-semibold text-text-primary hover:border-accent-primary"
            >
              Sign in to existing workspace
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
