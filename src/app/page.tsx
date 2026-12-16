import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  BarChart3,
  Building2,
  CalendarCheck,
  Globe2,
  Kanban,
  Layers3,
  MessageCircle,
  Package,
  Radar,
  Search,
  Sparkles,
  Target,
  Users,
  Wand2,
} from "lucide-react";
import { isPrivateOwnerMode, isSignupEnabled } from "@/lib/auth/mode";
import { getSubscriptionPlans } from "@/lib/billing/entitlements";
import { formatPriceMonthly, isPaymentGatewayConfigured } from "@/lib/billing/plans";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Vanessa — Universal AI Sales & Relationship Intelligence OS",
  description:
    "Industry-independent sales intelligence, customizable multi-currency pipelines, Customer 360, and proactive AI coaching for B2B, B2C, D2C, and hybrid teams.",
};

const primary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-accent-primary px-6 py-3 text-sm font-semibold text-white transition hover:bg-accent-primary/90 whitespace-nowrap shrink-0";
const secondary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border bg-surface px-6 py-3 text-sm font-semibold text-text-primary transition hover:border-accent-primary whitespace-nowrap shrink-0";

const features = [
  {
    icon: Wand2,
    title: "Ask Vanessa & Revenue Radar",
    body: "Query your CRM in natural language with verified record citations separated cleanly from AI inferences.",
    tone: "bg-[#EFEAFF] text-[#6338E8]",
  },
  {
    icon: Kanban,
    title: "Custom Multi-Currency Pipelines",
    body: "Drag-and-drop Kanban across B2B, B2C, D2C, renewals, and partnerships with strict per-currency totals.",
    tone: "bg-[#E1ECFF] text-[#1B438F]",
  },
  {
    icon: Radar,
    title: "Deal Autopsy & Rescue",
    body: "Spot cooling opportunities early and run AI autopsies on closed-lost deals to uncover actionable reopen plays.",
    tone: "bg-[#FFF4E5] text-[#7A4100]",
  },
  {
    icon: CalendarCheck,
    title: "Promise & Meeting Execution",
    body: "Track meetings across timezones, fulfill client commitments, and sync tasks across every customer 360.",
    tone: "bg-[#DDF3E4] text-[#15572E]",
  },
  {
    icon: MessageCircle,
    title: "Coaching & AI Sales Simulator",
    body: "Score calls across 9 dimensions and role-play buyer scenarios grounded in your own Business Profile.",
    tone: "bg-[#EFEAFF] text-[#6338E8]",
  },
  {
    icon: Package,
    title: "Products & Opportunity Matchmaker",
    body: "Maintain your products, services, and retainers catalogue and let Vanessa match best-fit offers to customer needs.",
    tone: "bg-[#E1ECFF] text-[#1B438F]",
  },
] as const;

const stages = [
  { name: "Discovery", tone: "text-[#1B438F]", rows: ["Northwind Advisory · $18k", "Claire Dubois (B2C) · €2,400"] },
  { name: "Proposal", tone: "text-[#6338E8]", rows: ["Meridian Health · £34k", "Harbor Studio · $12k"] },
  { name: "Closed Won", tone: "text-[#15572E]", rows: ["Verve Retail · ₹4.2L"] },
];

function ProductPreview() {
  return (
    <div className="relative rounded-[20px] border border-border bg-surface p-5 shadow-[0_18px_48px_rgba(32,32,44,0.08)] sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-text-primary">
          <Kanban className="h-4 w-4 text-accent-primary" aria-hidden="true" />
          <span>Multi-currency sales pipeline</span>
        </div>
        <span className="text-xs text-text-secondary">Interactive CRM preview</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {stages.map((stage) => (
          <div key={stage.name} className="min-w-0 rounded-xl bg-background p-3">
            <div className={`mb-2.5 text-xs font-semibold ${stage.tone}`}>{stage.name}</div>
            {stage.rows.map((name) => (
              <div
                key={name}
                className="mb-2 rounded-lg border border-border bg-surface p-3 text-xs leading-relaxed text-text-primary tabular-nums last:mb-0"
              >
                {name}
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-[#EFEAFF] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#6338E8]">
            <Search size={15} aria-hidden="true" /> Verified vs. Inferred
          </div>
          <p className="mt-1.5 text-sm text-text-primary">
            Every AI brief cites saved CRM records separately from suggestions.
          </p>
        </div>
        <div className="rounded-xl bg-[#DDF3E4] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#15572E]">
            <Globe2 size={15} aria-hidden="true" /> Global by default
          </div>
          <p className="mt-1.5 text-sm text-text-primary">
            B2B, B2C, D2C, custom industries, and 25+ ISO currencies.
          </p>
        </div>
      </div>
    </div>
  );
}

export default async function Home() {
  if (isPrivateOwnerMode()) redirect("/dashboard");
  const signup = isSignupEnabled();
  const gatewayConfigured = isPaymentGatewayConfigured();
  const startHref = signup ? "/signup" : "/login";
  const plans = await getSubscriptionPlans();
  const activePlans = plans.filter((p) => p.isActive);

  return (
    <div className="vanessa-atmosphere min-h-screen">
      <header className="border-b border-border bg-surface/90 backdrop-blur">
        <nav
          className="mx-auto flex min-h-[72px] max-w-[1360px] items-center justify-between gap-8 px-5 sm:px-8 lg:px-14"
          aria-label="Product navigation"
        >
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2 font-serif text-2xl font-bold tracking-tight whitespace-nowrap text-text-primary"
          >
            <Sparkles className="h-5 w-5 text-accent-primary" aria-hidden="true" />
            <span>
              Vanessa<span className="text-accent-primary">.</span>
            </span>
          </Link>

          <div className="hidden items-center gap-7 text-sm font-medium text-text-secondary md:flex">
            <a href="#product" className="whitespace-nowrap hover:text-accent-primary hover:underline">
              Platform
            </a>
            <a href="#workflow" className="whitespace-nowrap hover:text-accent-primary hover:underline">
              Workflow
            </a>
            <Link href="/pricing" className="whitespace-nowrap hover:text-accent-primary hover:underline">
              Pricing
            </Link>
            <a href="#faq" className="whitespace-nowrap hover:text-accent-primary hover:underline">
              FAQ
            </a>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <Link
              href="/login"
              className="whitespace-nowrap text-sm font-semibold text-text-primary hover:text-accent-primary"
            >
              Sign in
            </Link>
            <Link
              href={signup ? "/signup" : "/login"}
              className="whitespace-nowrap shrink-0 rounded-xl bg-accent-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-accent-primary/90"
            >
              {signup ? "Start Free" : "Open App"}
            </Link>
          </div>
        </nav>
      </header>

      <main className="mx-auto max-w-[1360px] px-5 sm:px-8 lg:px-14">
        <section className="grid items-center gap-10 py-14 sm:py-20 lg:grid-cols-[1.05fr_.95fr] lg:gap-14 lg:py-24">
          <div>
            <p className="mb-4 text-xs font-semibold tracking-wider text-accent-primary">
              Universal AI Sales &amp; Relationship Intelligence
            </p>
            <h1 className="text-balance font-serif text-[clamp(2.5rem,5vw,4.5rem)] font-semibold leading-[1.04] tracking-[-0.035em] text-text-primary">
              Intelligence behind <span className="text-accent-primary">every sale.</span>
            </h1>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-text-secondary sm:text-lg">
              Built for B2B, B2C, D2C, and hybrid teams worldwide. Adapt Vanessa to your exact
              products, services, currencies, and sales cycle.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href={startHref} className={primary}>
                {signup ? "Start Free" : "Sign in"}
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
              {signup && (
                <Link href="/signup" className={secondary}>
                  Create Account
                </Link>
              )}
              <Link href="/login" className={secondary}>
                Sign in
              </Link>
            </div>
            <p className="mt-4 text-xs font-medium text-text-secondary">
              Free plan includes 50 companies · 100 contacts/customers · custom pipeline · product
              catalogue · 15 monthly AI actions.
            </p>
          </div>
          <ProductPreview />
        </section>

        <section id="product" className="scroll-mt-8 pb-20">
          <div className="mb-8 max-w-2xl">
            <h2 className="text-balance font-serif text-3xl font-semibold tracking-tight sm:text-4xl">
              Every customer touchpoint. One connected brain.
            </h2>
            <p className="mt-3 text-base text-text-secondary">
              Whether you sell enterprise retainers, SaaS subscriptions, consulting, or direct
              consumer packages, Vanessa adapts to your Business Profile instead of forcing a rigid
              template.
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {features.map(({ icon: Icon, title, body, tone }) => (
              <article key={title} className="vanessa-panel vanessa-lift p-6">
                <div className={`mb-4 inline-flex rounded-xl p-2.5 ${tone}`}>
                  <Icon size={20} aria-hidden="true" />
                </div>
                <h3 className="font-serif text-xl font-semibold text-text-primary">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-text-secondary">{body}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="workflow" className="scroll-mt-8 rounded-[24px] border border-border bg-surface p-7 sm:p-10">
          <div className="grid gap-8 lg:grid-cols-[.8fr_1.2fr] lg:items-center">
            <div>
              <h2 className="font-serif text-3xl font-semibold tracking-tight text-text-primary">
                One connected sales rhythm.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-text-secondary sm:text-base">
                Link companies, individual consumers, simultaneous deals, meetings, promises, and
                playbooks into one transparent Customer 360.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                { Icon: Building2, title: "01. Organize", text: "B2B companies, B2C buyers & catalogue.", tone: "text-[#1B438F]" },
                { Icon: Layers3, title: "02. Understand", text: "Customer 360, memory & Deal Autopsy.", tone: "text-[#6338E8]" },
                { Icon: Target, title: "03. Execute", text: "Kanban deals, meetings & follow-ups.", tone: "text-[#15572E]" },
              ].map(({ Icon, title, text, tone }) => (
                <div key={title} className="rounded-xl border border-border bg-background p-4">
                  <Icon size={20} className={tone} aria-hidden="true" />
                  <h3 className="mt-3 font-semibold text-text-primary">{title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-text-secondary">{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="pricing" className="scroll-mt-8 py-20">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-accent-primary">
                Plans for every stage
              </p>
              <h2 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-text-primary sm:text-4xl">
                Transparent workspace tiers built to scale.
              </h2>
            </div>
            <Link href="/pricing" className="text-sm font-semibold text-accent-primary hover:underline">
              Compare all features →
            </Link>
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {activePlans.map((plan) => (
              <article
                key={plan.id}
                className="vanessa-panel flex flex-col justify-between p-6"
              >
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-serif text-2xl font-semibold text-text-primary">{plan.name}</h3>
                    {plan.id === "free" && (
                      <span className="text-xs font-semibold text-[#15572E]">Starter</span>
                    )}
                  </div>
                  <p className="mt-3 font-mono text-3xl font-semibold tabular-nums text-accent-primary">
                    {formatPriceMonthly(plan.priceMonthlyCents)}
                    <span className="font-sans text-sm font-medium text-text-secondary"> / month</span>
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-text-secondary">{plan.tagline}</p>
                  <ul className="mt-5 space-y-2 border-t border-border pt-4 text-xs text-text-secondary tabular-nums">
                    <li>{plan.seatLimit === 1 ? "1 user seat" : `${plan.seatLimit} team seats`}</li>
                    <li>
                      {plan.maxCompanies === null
                        ? "Unlimited companies"
                        : `${plan.maxCompanies.toLocaleString()} companies`}
                    </li>
                    <li>
                      {plan.maxContacts === null
                        ? "Unlimited contacts & B2C customers"
                        : `${plan.maxContacts.toLocaleString()} contacts & customers`}
                    </li>
                    <li>{plan.monthlyAiActions.toLocaleString()} AI actions / month</li>
                  </ul>
                </div>
                <div className="mt-6">
                  {plan.id === "free" ? (
                    <Link
                      href={startHref}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-accent-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-primary/90"
                    >
                      {signup ? "Start Free" : "Sign in"} <ArrowRight size={15} aria-hidden="true" />
                    </Link>
                  ) : (
                    <Link
                      href="/pricing"
                      className="inline-flex w-full items-center justify-center rounded-xl border border-border bg-background px-4 py-2.5 text-sm font-semibold text-text-primary transition hover:border-accent-primary"
                    >
                      View {plan.name} details
                    </Link>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>

        <section id="access" className="scroll-mt-8 pb-20">
          <div className="rounded-[24px] bg-[#20202C] p-8 text-white sm:p-12 lg:flex lg:items-center lg:justify-between lg:gap-8">
            <div className="max-w-xl">
              <BarChart3 className="mb-4 h-7 w-7 text-[#C4B4F5]" aria-hidden="true" />
              <h2 className="font-serif text-3xl font-semibold sm:text-4xl">
                Access your Vanessa workspace.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#D8D6E2]">
                {signup
                  ? "Every new account automatically receives the Free plan with 50 companies, 100 contacts/customers, custom pipeline, product catalogue, tasks and 15 monthly AI actions — no credit card required."
                  : "New registration is temporarily paused. Existing users can sign in directly."}
              </p>
            </div>
            <div className="mt-6 flex flex-wrap gap-3 lg:mt-0">
              {signup && (
                <Link
                  href="/signup"
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#EFEAFF] px-6 py-3 text-sm font-semibold text-[#20202C] hover:bg-white"
                >
                  Start Free <ArrowRight size={16} aria-hidden="true" />
                </Link>
              )}
              <Link
                href="/login"
                className="inline-flex shrink-0 items-center justify-center rounded-xl border border-white/30 px-6 py-3 text-sm font-semibold text-white hover:border-white"
              >
                Sign in
              </Link>
            </div>
          </div>
        </section>

        <section id="faq" className="scroll-mt-8 pb-20">
          <div className="grid gap-8 md:grid-cols-[.65fr_1.35fr]">
            <h2 className="font-serif text-3xl font-semibold text-text-primary">
              Frequently asked questions.
            </h2>
            <div className="divide-y divide-border rounded-[20px] border border-border bg-surface px-6">
              {[
                [
                  "Does Vanessa work for B2C, freelancers, and international teams?",
                  "Yes. Individual consumers can be tracked directly without belonging to a company, every workspace configures its own Business Profile, timezone, and operating currencies, and deal summaries separate currencies cleanly instead of mixing them.",
                ],
                [
                  "What is included on the Free plan?",
                  "Every newly created account starts on Free ($0/month) with 1 user seat, up to 50 companies, 100 contacts/customers, 1 customizable sales pipeline, deals Kanban, products & services catalogue, tasks, meetings, promise tracking, and 15 monthly AI actions.",
                ],
                [
                  "Do I need a credit card to create an account?",
                  signup
                    ? "No. Every new user receives the Free plan immediately upon creating an account with zero payment details required."
                    : "New registration is currently paused during private pilot. Existing users can sign in without payment details.",
                ],
                [
                  "How does paid billing work?",
                  gatewayConfigured
                    ? "Paid plans (Studio, Team, and Scale) can be managed from your Plan & Usage dashboard."
                    : "Vanessa is currently in a private testing period with paid checkout and Razorpay collection deferred. All four tiers remain active for entitlement enforcement and future commercialization, without simulated payments.",
                ],
                [
                  "Does Vanessa change CRM facts on its own?",
                  "No. Verified CRM facts and AI inferences are separated explicitly across briefs, call processing, and Ask Vanessa answers so you stay in control.",
                ],
              ].map(([q, a]) => (
                <details key={q} className="py-5">
                  <summary className="cursor-pointer font-semibold text-text-primary">{q}</summary>
                  <p className="mt-3 text-sm leading-relaxed text-text-secondary">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>
      <footer className="border-t border-border px-5 py-8 text-center text-sm text-text-secondary">
        <span className="inline-flex items-center gap-2">
          <Users size={14} className="text-accent-primary" aria-hidden="true" /> Vanessa · Universal AI Sales &amp;
          Relationship Intelligence OS
        </span>
      </footer>
    </div>
  );
}
