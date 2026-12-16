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
import { formatPriceMonthly } from "@/lib/billing/plans";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Vanessa — Universal AI Sales & Relationship Intelligence OS",
  description:
    "Industry-independent sales intelligence, customizable multi-currency pipelines, Customer 360, and proactive AI coaching for B2B, B2C, D2C, and hybrid teams.",
};

const primary =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-accent-primary px-6 py-3 text-sm font-semibold text-white hover:bg-accent-primary/90 transition";
const secondary =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-border bg-surface px-6 py-3 text-sm font-semibold text-text-primary hover:border-accent-primary transition";

const features = [
  {
    icon: Wand2,
    title: "Ask Vanessa & Revenue Radar",
    body: "Query your CRM in natural language with verified record citations separated cleanly from AI inferences.",
    tone: "bg-[#E9E2F7] text-[#5B2C96]",
  },
  {
    icon: Kanban,
    title: "Custom Multi-Currency Pipelines",
    body: "Drag-and-drop Kanban across B2B, B2C, D2C, renewals, and partnerships with strict per-currency totals.",
    tone: "bg-[#E3E8F7] text-[#3D518A]",
  },
  {
    icon: Radar,
    title: "Deal Autopsy & Rescue",
    body: "Spot cooling opportunities early and run AI autopsies on closed-lost deals to uncover actionable reopen plays.",
    tone: "bg-[#F6E2DA] text-[#88482E]",
  },
  {
    icon: CalendarCheck,
    title: "Promise & Meeting Execution",
    body: "Track meetings across timezones, fulfill client commitments, and sync tasks across every customer 360.",
    tone: "bg-[#DDEBE2] text-[#246344]",
  },
  {
    icon: MessageCircle,
    title: "Coaching & AI Sales Simulator",
    body: "Score calls across 9 dimensions and role-play buyer scenarios grounded in your own Business Profile.",
    tone: "bg-[#F8E8C9] text-[#86551B]",
  },
  {
    icon: Package,
    title: "Products & Opportunity Matchmaker",
    body: "Maintain your products, services, and retainers catalogue and let Vanessa match best-fit offers to customer needs.",
    tone: "bg-[#EFE4EC] text-[#7B4369]",
  },
] as const;

const stages = [
  { name: "Discovery", color: "bg-[#3174C6]", rows: ["Northwind Advisory · $18k", "Claire Dubois (B2C) · €2,400"] },
  { name: "Proposal", color: "bg-[#6B43DE]", rows: ["Meridian Health · £34k", "Harbor Studio · $12k"] },
  { name: "Closed Won", color: "bg-[#16805C]", rows: ["Verve Retail · ₹4.2L"] },
];

function ProductPreview() {
  return (
    <div className="relative rounded-[28px] border border-[#D8D0E6] bg-surface p-4 shadow-[0_30px_80px_rgba(64,42,100,0.13)] sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Kanban className="h-5 w-5 text-accent-primary" /> Multi-currency sales pipeline
        </div>
        <span className="rounded-xl bg-surface-elevated px-3 py-1 text-xs text-text-secondary">
          Sample workspace preview
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {stages.map((stage) => (
          <div key={stage.name} className="min-w-0 rounded-2xl bg-surface-elevated p-3">
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold">
              <span className={`h-2 w-2 rounded-full ${stage.color}`} />
              {stage.name}
            </div>
            {stage.rows.map((name) => (
              <div
                key={name}
                className="mb-2 rounded-xl border border-border bg-surface p-3 text-xs leading-relaxed last:mb-0"
              >
                {name}
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl bg-[#F1EAFB] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#5B2C96]">
            <Search size={15} /> Verified vs. Inferred
          </div>
          <p className="mt-2 text-sm">Every AI brief cites saved CRM records separately from suggestions.</p>
        </div>
        <div className="rounded-2xl bg-[#E8F2E9] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#246344]">
            <Globe2 size={15} /> Global by default
          </div>
          <p className="mt-2 text-sm">B2B, B2C, D2C, custom industries, and 25+ ISO currencies.</p>
        </div>
      </div>
    </div>
  );
}

export default async function Home() {
  if (isPrivateOwnerMode()) redirect("/dashboard");
  const signup = isSignupEnabled();
  const startHref = signup ? "/signup" : "/login";
  const plans = await getSubscriptionPlans();
  const activePlans = plans.filter((p) => p.isActive);

  return (
    <div className="vanessa-atmosphere min-h-screen">
      <header className="border-b border-border/80 bg-background/85 backdrop-blur">
        <nav
          className="mx-auto flex min-h-[76px] max-w-[1360px] items-center justify-between gap-4 px-5 sm:px-8 lg:px-14"
          aria-label="Product navigation"
        >
          <Link href="/" className="flex items-center gap-2 font-serif text-2xl font-bold">
            <Sparkles className="h-6 w-6 text-accent-primary" />
            <span>
              Vanessa<span className="text-accent-primary">.</span>
            </span>
          </Link>
          <div className="hidden items-center gap-7 text-sm font-medium text-text-secondary md:flex">
            <a href="#product" className="hover:text-accent-primary">
              Platform
            </a>
            <a href="#workflow" className="hover:text-accent-primary">
              Workflow
            </a>
            <Link href="/pricing" className="hover:text-accent-primary">
              Pricing
            </Link>
            <a href="#faq" className="hover:text-accent-primary">
              FAQ
            </a>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold text-text-primary transition hover:border-accent-primary"
            >
              Sign in
            </Link>
            {signup && (
              <Link
                href="/signup"
                className="rounded-full bg-accent-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-primary/90 sm:px-5"
              >
                Start Free
              </Link>
            )}
          </div>
        </nav>
      </header>

      <main className="mx-auto max-w-[1360px] px-5 sm:px-8 lg:px-14">
        <section className="grid items-center gap-10 py-16 sm:py-24 lg:grid-cols-[1.05fr_.95fr] lg:gap-14 lg:py-28">
          <div>
            <p className="mb-5 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.22em] text-accent-primary">
              <span className="h-2 w-2 rounded-full bg-accent-primary" /> Universal Sales OS
            </p>
            <h1 className="font-serif text-[clamp(3rem,6.2vw,5.8rem)] font-semibold leading-[0.99] tracking-[-0.045em]">
              Intelligence behind <span className="text-accent-primary">every sale.</span>
            </h1>
            <p className="mt-6 max-w-lg text-lg leading-relaxed text-text-secondary">
              Built for B2B, B2C, D2C, and hybrid teams worldwide. Adapt Vanessa to your exact
              products, services, currencies, and sales cycle — available to existing pilot users.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={startHref} className={primary}>
                {signup ? "Start Free" : "Sign in"}
                <ArrowRight size={17} />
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
              Free plan includes 50 companies, 100 contacts/customers, custom pipeline, product
              catalogue, tasks &amp; 15 monthly AI actions.
            </p>
          </div>
          <ProductPreview />
        </section>

        <section id="product" className="scroll-mt-8 pb-20">
          <div className="mb-8 max-w-2xl">
            <h2 className="font-serif text-4xl font-semibold tracking-tight sm:text-5xl">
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
              <article key={title} className="vanessa-panel vanessa-lift p-6 sm:p-7">
                <div className={`mb-5 inline-flex rounded-2xl p-3 ${tone}`}>
                  <Icon size={24} />
                </div>
                <h3 className="font-serif text-2xl font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-text-secondary">{body}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="workflow" className="scroll-mt-8 rounded-[30px] border border-border bg-surface p-7 sm:p-12">
          <div className="grid gap-8 lg:grid-cols-[.8fr_1.2fr] lg:items-center">
            <div>
              <h2 className="font-serif text-4xl font-semibold tracking-tight">
                One connected sales rhythm.
              </h2>
              <p className="mt-4 leading-relaxed text-text-secondary">
                Link companies, individual consumers, simultaneous deals, meetings, promises, and
                playbooks into one transparent Customer 360.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                { Icon: Building2, title: "Organize", text: "B2B companies, B2C buyers & catalogue." },
                { Icon: Layers3, title: "Understand", text: "Customer 360, memory & Deal Autopsy." },
                { Icon: Target, title: "Execute", text: "Kanban deals, meetings & follow-ups." },
              ].map(({ Icon, title, text }) => (
                <div key={title} className="rounded-2xl bg-background p-4">
                  <Icon size={22} className="text-accent-primary" />
                  <h3 className="mt-4 font-semibold">{title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-text-secondary">{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="pricing" className="scroll-mt-8 py-20">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent-primary">
                Plans for every stage
              </p>
              <h2 className="mt-2 font-serif text-4xl font-semibold tracking-tight">
                Individual sales intelligence — currently in private pilot.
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
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-serif text-2xl font-semibold">{plan.name}</h3>
                    {plan.id === "free" && (
                      <span className="rounded-xl bg-[#DDEBE2] px-2.5 py-0.5 text-xs font-semibold text-[#246344]">
                        Included
                      </span>
                    )}
                  </div>
                  <p className="mt-3 font-mono text-3xl font-semibold tabular-nums text-accent-primary">
                    {formatPriceMonthly(plan.priceMonthlyCents)}
                    <span className="font-sans text-sm font-medium text-text-secondary"> / month</span>
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-text-secondary">{plan.id === "team" || plan.id === "scale" ? "Planned individual premium capacity; collaboration and outbound delivery are not yet available." : plan.tagline}</p>
                  <ul className="mt-5 space-y-2 border-t border-border pt-4 text-xs text-text-secondary">
                    <li>1 individual workspace</li>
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
                      className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-accent-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-primary/90"
                    >
                      {signup ? "Start Free" : "Sign in"} <ArrowRight size={15} />
                    </Link>
                  ) : (
                    <Link
                      href="/pricing"
                      className="inline-flex w-full items-center justify-center rounded-full border border-border bg-background px-4 py-2.5 text-sm font-semibold text-text-primary transition hover:border-accent-primary"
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
          <div className="rounded-[28px] bg-[#291C43] p-8 text-[#FFF8F2] sm:p-12 lg:flex lg:items-center lg:justify-between lg:gap-8">
            <div className="max-w-xl">
              <BarChart3 className="mb-4 h-8 w-8 text-[#C9B1FF]" />
              <h2 className="font-serif text-4xl font-semibold">Access your Vanessa workspace.</h2>
              <p className="mt-4 text-sm leading-relaxed text-[#E3D8F3]">
                {signup
                  ? "Every new account automatically receives the Free plan with 50 companies, 100 contacts/customers, custom pipeline, product catalogue, tasks and 15 monthly AI actions — no credit card required."
                  : "New registration is temporarily paused. Existing users can sign in directly."}
              </p>
            </div>
            <div className="mt-6 flex flex-wrap gap-3 lg:mt-0">
              {signup && (
                <Link
                  href="/signup"
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#E6D8FF] px-6 py-3 text-sm font-semibold text-[#291C43]"
                >
                  Start Free <ArrowRight size={17} />
                </Link>
              )}
              <Link
                href="/login"
                className="inline-flex shrink-0 items-center justify-center rounded-full border border-[#E6D8FF]/40 px-6 py-3 text-sm font-semibold text-[#FFF8F2]"
              >
                Sign in
              </Link>
            </div>
          </div>
        </section>

        <section id="faq" className="scroll-mt-8 pb-20">
          <div className="grid gap-8 md:grid-cols-[.65fr_1.35fr]">
            <h2 className="font-serif text-4xl font-semibold">A few things to know.</h2>
            <div className="divide-y divide-border rounded-[24px] border border-border bg-surface px-6">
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
                  "Registration is currently paused. Existing users can sign in without payment details.",
                ],
                [
                  "How do paid plans work right now?",
                  "These are planned subscription tiers. Existing pilot accounts have assigned access to individual CRM and AI features. Paid checkout, shared team workspaces, and outbound email delivery are not available yet.",
                ],
                [
                  "Does Vanessa change CRM facts on its own?",
                  "No. Verified CRM facts and AI inferences are separated explicitly across briefs, call processing, and Ask Vanessa answers so you stay in control.",
                ],
              ].map(([q, a]) => (
                <details key={q} className="py-5">
                  <summary className="cursor-pointer font-semibold">{q}</summary>
                  <p className="mt-3 text-sm leading-relaxed text-text-secondary">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>
      <footer className="border-t border-border px-5 py-8 text-center text-sm text-text-secondary">
        <span className="inline-flex items-center gap-2">
          <Users size={14} className="text-accent-primary" /> Vanessa · Universal AI Sales &amp;
          Relationship Intelligence OS
        </span>
      </footer>
    </div>
  );
}
