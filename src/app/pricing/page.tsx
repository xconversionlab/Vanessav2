import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, CreditCard, Sparkles } from "lucide-react";
import { isSignupEnabled } from "@/lib/auth/mode";
import { getSubscriptionPlans } from "@/lib/billing/entitlements";
import { ALL_FEATURE_KEYS, FEATURE_DEFINITIONS, formatPriceMonthly, isPaymentGatewayConfigured } from "@/lib/billing/plans";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Pricing & Plans — Vanessa" };

export default async function PricingPage() {
  const signup = isSignupEnabled();
  const plans = (await getSubscriptionPlans()).filter((p) => p.isActive);
  const gatewayConfigured = isPaymentGatewayConfigured();

  return (
    <main className="vanessa-atmosphere min-h-screen px-5 py-10 sm:px-8">
      <div className="mx-auto max-w-7xl">
        <nav className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2 font-serif text-2xl font-bold">
            <Sparkles className="h-6 w-6 text-accent-primary" />
            Vanessa.
          </Link>
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-sm font-medium text-text-secondary hover:text-accent-primary"
            >
              <ArrowLeft size={16} /> Product home
            </Link>
            <Link
              href="/login"
              className="rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold text-text-primary hover:border-accent-primary"
            >
              Sign in
            </Link>
            {signup && (
              <Link
                href="/signup"
                className="rounded-full bg-accent-primary px-4 py-2 text-sm font-semibold text-white hover:bg-accent-primary/90"
              >
                Start Free
              </Link>
            )}
          </div>
        </nav>

        <section className="pb-20 pt-14 sm:pt-20">
          <p className="mb-4 text-xs font-semibold uppercase tracking-[0.2em] text-accent-primary">
            Freemium SaaS plans
          </p>
          <h1 className="font-serif text-4xl font-semibold tracking-tight sm:text-6xl">
            Designed for the way you sell.
          </h1>
          <p className="mt-5 max-w-2xl leading-relaxed text-text-secondary">
            Every new account starts automatically on the Free plan — no credit card required.
            Start with companies, individual B2C customers, your product catalogue, and a custom
            sales pipeline, then scale into full AI revenue intelligence and team governance.
          </p>

          {!gatewayConfigured && (
            <div className="mt-6 flex items-start gap-3 rounded-2xl border border-border bg-surface p-4 text-sm text-text-secondary">
              <CreditCard className="mt-0.5 h-5 w-5 shrink-0 text-accent-primary" />
              <p>
                <strong className="font-semibold text-text-primary">
                  Paid checkout is currently inactive:
                </strong>{" "}
                Self-serve payment processing will activate once our payment gateway is configured.
                You can start immediately on the Free plan today without payment details.
              </p>
            </div>
          )}

          <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {plans.map((plan) => {
              const includedFeatures = ALL_FEATURE_KEYS.filter((k) => plan.features[k]);
              const isFree = plan.id === "free";
              return (
                <article
                  key={plan.id}
                  className={`vanessa-panel flex flex-col justify-between p-6 ${
                    plan.id === "studio" ? "border-accent-primary/40 ring-1 ring-accent-primary/20" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-serif text-3xl font-semibold">{plan.name}</h2>
                    {isFree && (
                      <span className="rounded-xl bg-[#DDEBE2] px-2.5 py-0.5 text-xs font-semibold text-[#246344]">
                        Always Free
                      </span>
                    )}
                  </div>
                  <p className="mt-4 font-mono text-3xl font-semibold tabular-nums text-accent-primary">
                    {formatPriceMonthly(plan.priceMonthlyCents)}
                    <span className="font-sans text-sm font-medium text-text-secondary"> / month</span>
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-text-secondary">{plan.tagline}</p>

                  <div className="mt-5 space-y-2 border-y border-border py-4 text-xs font-medium text-text-primary">
                    <p>{plan.seatLimit} user seat{plan.seatLimit === 1 ? "" : "s"}</p>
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
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#246344]" />
                      <span>
                        1 custom sales pipeline, Deals Kanban, Product Catalogue, Tasks &amp; Meetings
                      </span>
                    </li>
                    {includedFeatures.map((key) => (
                      <li key={key} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-primary" />
                        <span>{FEATURE_DEFINITIONS[key].label}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-6 pt-2">
                    {isFree ? (
                      <Link
                        href={signup ? "/signup" : "/login"}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-accent-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-accent-primary/90"
                      >
                        {signup ? "Start Free" : "Sign in"} <ArrowRight size={15} />
                      </Link>
                    ) : gatewayConfigured ? (
                      <Link
                        href="/settings/billing"
                        className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-accent-primary bg-surface px-5 py-2.5 text-sm font-semibold text-accent-primary hover:bg-[#EDE5FD]"
                      >
                        Manage in workspace <ArrowRight size={15} />
                      </Link>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="inline-flex w-full cursor-not-allowed items-center justify-center rounded-full border border-border bg-background px-4 py-2.5 text-xs font-semibold text-text-secondary"
                        title="Paid checkout is inactive until a payment gateway is configured"
                      >
                        Checkout inactive — gateway pending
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
                className="inline-flex items-center gap-2 rounded-full bg-accent-primary px-6 py-3 font-semibold text-white"
              >
                Create Account (Start Free) <ArrowRight size={17} />
              </Link>
            )}
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-6 py-3 font-semibold text-text-primary hover:border-accent-primary"
            >
              Sign in to existing workspace
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
