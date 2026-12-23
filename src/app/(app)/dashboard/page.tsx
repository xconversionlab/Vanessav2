import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  BriefcaseBusiness,
  Building2,
  CalendarClock,
  CircleCheck,
  Clock,
  FileText,
  GraduationCap,
  Kanban,
  Mail,
  Phone,
  Radar,
  Search,
  Sparkles,
  Target,
  Upload,
  UserCheck,
  Wand2,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { getCommandCenterData, getPipelineSummary } from "@/actions/search";
import { getTodaysBrief } from "@/actions/daily-brief";
import { getDealRescue } from "@/actions/sales-signals";
import { getBusinessProfile } from "@/actions/business-profile";
import { getDeals } from "@/actions/pipelines";
import { getExecutionHubData } from "@/actions/activities";
import { isPrivateOwnerMode } from "@/lib/auth/mode";
import { getWorkspaceOwnerName, requireAuthenticatedUser } from "@/lib/auth/require-user";
import { getWorkspaceEntitlements } from "@/lib/billing/entitlements";
import { hasFeature } from "@/lib/billing/plans";
import { aggregateAmountsByCurrency, formatDateTimeRegional } from "@/lib/intl/format";
import { DailyBriefCard } from "@/components/dashboard/daily-brief-card";
import { FollowUpItem } from "@/components/dashboard/follow-up-item";
import { PipelineSummary } from "@/components/dashboard/pipeline-summary";
import { PromiseTracker } from "@/components/dashboard/promise-tracker";
import { LockedFeatureCard } from "@/components/billing/locked-feature-card";
import { LEAD_STAGE_LABELS } from "@/types/company";
import { BUSINESS_MODEL_LABELS, type BusinessModel } from "@/types/sales-os";
import { RESCUE_THRESHOLD_DAYS } from "@/lib/sales/signals";

export const metadata: Metadata = { title: "Command Center — Vanessa" };
const action =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2 text-sm font-medium hover:border-accent-primary hover:text-accent-primary";
const listLink = "block rounded-xl px-2 py-3 hover:bg-background";

export default async function DashboardPage() {
  const [
    auth,
    dataResult,
    briefResult,
    pipelineResult,
    rescueResult,
    profileResult,
    openDealsResult,
    executionResult,
  ] = await Promise.all([
    requireAuthenticatedUser(),
    getCommandCenterData(),
    getTodaysBrief(),
    getPipelineSummary(),
    getDealRescue(),
    getBusinessProfile(),
    getDeals({ status: "open" }),
    getExecutionHubData(),
  ]);

  const entitlements = auth
    ? await getWorkspaceEntitlements(auth.supabase, auth.user.id, auth.user.email ?? "")
    : null;

  if (entitlements && !entitlements.onboardingCompleted && !isPrivateOwnerMode()) {
    redirect("/onboarding");
  }

  const fullName = auth ? getWorkspaceOwnerName(auth.user) : "";
  const firstName = fullName === "Sales professional" ? "" : fullName.split(/\s+/)[0];
  const d = dataResult.success ? dataResult.data : null;
  const pipeline = pipelineResult.success ? pipelineResult.data : null;
  const rescue = rescueResult.success ? rescueResult.data : null;
  const businessProfile = profileResult.success ? profileResult.data : null;
  const openDeals = openDealsResult.success ? openDealsResult.data : [];
  const dealCurrencyTotals = aggregateAmountsByCurrency(openDeals);
  const upcomingMeetings = (executionResult.success ? executionResult.data.meetings : [])
    .filter((m) => m.status === "scheduled")
    .slice(0, 4);

  const active = pipeline?.reduce((total, stage) => total + stage.count, 0);
  const followUps = d?.upcomingFollowUps.length;
  const promises = d?.outstandingPromises.length;

  const canDailyBrief = entitlements ? hasFeature(entitlements, "ai_daily_brief") : true;
  const canDealRescue = entitlements ? hasFeature(entitlements, "deal_rescue_signals") : true;
  const canCoaching = entitlements ? hasFeature(entitlements, "coaching_intelligence") : true;
  const canRelationships = entitlements ? hasFeature(entitlements, "relationship_memory") : true;
  const timezone = businessProfile?.timezone || "UTC";

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-9 lg:py-9">
      <section className="vanessa-atmosphere overflow-hidden rounded-[24px] border border-border p-5 sm:p-8 lg:p-9">
        <div className="grid items-center gap-6 lg:grid-cols-[1.08fr_.92fr]">
          <div>
            <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-accent-primary">
              <Sparkles size={15} />
              <span>
                {businessProfile?.business_name
                  ? `${businessProfile.business_name} · ${
                      BUSINESS_MODEL_LABELS[businessProfile.business_model as BusinessModel] ??
                      businessProfile.business_model.toUpperCase()
                    } · ${businessProfile.default_currency}`
                  : "Universal Sales & Relationship Intelligence OS"}
              </span>
            </div>
            <h1 className="font-serif text-4xl font-semibold tracking-tight sm:text-5xl">
              {firstName ? `Hey ${firstName}.` : "Command Center."}
            </h1>
            <p className="mt-3 max-w-lg text-sm leading-relaxed text-text-secondary sm:text-base">
              Manage B2B companies, B2C customers, multi-currency deals, scheduled meetings, and
              conversation intelligence from one connected workspace.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link
                href="/deals?new=1"
                className="inline-flex items-center gap-2 rounded-xl bg-accent-primary px-4 py-2 text-sm font-semibold text-white hover:bg-accent-primary/90"
              >
                <Kanban size={16} /> New deal
              </Link>
              <Link href="/process" className={action}>
                <Phone size={16} /> Process conversation
              </Link>
              <Link href="/companies/new" className={action}>
                <Building2 size={16} /> Add company
              </Link>
              <Link href="/customers/new" className={action}>
                <UserCheck size={16} /> Add customer (B2C)
              </Link>
              <Link href="/companies/import" className={action}>
                <Upload size={16} /> Import CSV
              </Link>
            </div>
          </div>
          <div className="rounded-[20px] border border-[#DDD4EE] bg-surface/95 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-text-primary">
                <Search size={18} className="text-accent-primary" /> Search &amp; Ask Vanessa
              </div>
              <Link
                href="/intelligence"
                className="inline-flex items-center gap-1 text-xs font-semibold text-accent-primary hover:underline"
              >
                <Wand2 size={13} /> Intelligence Hub
              </Link>
            </div>
            <p className="mt-2 text-sm text-text-secondary">
              Search saved records instantly or open the Intelligence Hub for AI answers with
              verified record citations.
            </p>
            <form action="/search" method="GET" className="mt-4 flex gap-2">
              <input
                name="q"
                required
                minLength={2}
                maxLength={200}
                aria-label="Search workspace records"
                placeholder="Search companies, customers, deals, products…"
                className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-2.5 text-sm focus:border-accent-primary"
              />
              <button
                type="submit"
                className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-accent-primary px-3.5 text-white"
                aria-label="Search"
              >
                <ArrowRight size={18} />
              </button>
            </form>
            <div className="mt-3 flex flex-wrap gap-3">
              <Link
                href="/deals"
                className="inline-flex items-center gap-1 text-xs font-medium text-accent-primary"
              >
                Deals &amp; Kanban <ArrowUpRight size={12} aria-hidden="true" />
              </Link>
              <Link
                href="/leads"
                className="inline-flex items-center gap-1 text-xs font-medium text-accent-primary"
              >
                Lead intelligence <ArrowUpRight size={12} aria-hidden="true" />
              </Link>
              <Link
                href="/settings/business"
                className="inline-flex items-center gap-1 text-xs font-medium text-accent-primary"
              >
                Business profile <ArrowUpRight size={12} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {!businessProfile && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent-primary/30 bg-[#EFEAFF] px-5 py-3.5 text-sm">
          <div className="flex items-center gap-2.5">
            <BriefcaseBusiness className="h-4 w-4 shrink-0 text-accent-primary" aria-hidden="true" />
            <p className="text-text-primary">
              <strong className="font-semibold">Complete your Business Profile:</strong> tell Vanessa
              what you sell, your ideal buyers, and operating currencies so every AI brief adapts to
              your business.
            </p>
          </div>
          <Link
            href="/settings/business"
            className="inline-flex items-center gap-1 font-semibold text-accent-primary hover:underline"
          >
            Configure Business Profile →
          </Link>
        </div>
      )}

      {entitlements && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-5 py-3 text-xs text-text-secondary">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <span>
              <strong className="font-semibold text-text-primary">{entitlements.planName} Plan</strong>
            </span>
            <span>
              Companies:{" "}
              <strong className="font-mono tabular-nums text-text-primary">
                {entitlements.usage.companiesCount}
                {entitlements.maxCompanies !== null ? `/${entitlements.maxCompanies}` : " (Unlimited)"}
              </strong>
            </span>
            <span>
              Contacts &amp; Customers:{" "}
              <strong className="font-mono tabular-nums text-text-primary">
                {entitlements.usage.contactsCount}
                {entitlements.maxContacts !== null ? `/${entitlements.maxContacts}` : " (Unlimited)"}
              </strong>
            </span>
            <span>
              AI actions:{" "}
              <strong className="font-mono tabular-nums text-text-primary">
                {entitlements.aiActionsRemaining}/{entitlements.monthlyAiActions} left
              </strong>
            </span>
          </div>
          <Link href="/settings/billing" className="font-semibold text-accent-primary hover:underline">
            Manage plan &amp; usage →
          </Link>
        </div>
      )}

      <div className="mt-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Metric
          label="Open deals"
          value={openDeals.length}
          href="/deals"
          icon={Kanban}
          tone="bg-[#EFEAFF] text-[#6338E8]"
        />
        <Metric
          label="Active companies"
          value={active}
          href="/companies"
          icon={Building2}
          tone="bg-[#E1ECFF] text-[#1B438F]"
        />
        <Metric
          label="Due follow-ups"
          value={followUps}
          href="/activities"
          icon={Clock}
          tone="bg-[#FFF4E5] text-[#7A4100]"
        />
        <Metric
          label="Open promises"
          value={promises}
          href="/activities?tab=promises"
          icon={CircleCheck}
          tone="bg-[#DDF3E4] text-[#15572E]"
        />
      </div>

      <div className="mt-3 flex flex-wrap gap-2 text-sm">
        <Link href="/revenue" className="rounded-xl border border-border bg-surface px-3 py-2 font-medium hover:border-accent-primary">
          Review revenue leaks
        </Link>
        <Link href="/health" className="rounded-xl border border-border bg-surface px-3 py-2 font-medium hover:border-accent-primary">
          Check data health
        </Link>
        <Link href="/proposals" className="rounded-xl border border-border bg-surface px-3 py-2 font-medium hover:border-accent-primary">
          Quotations
        </Link>
        <Link href="/forecast" className="rounded-xl border border-border bg-surface px-3 py-2 font-medium hover:border-accent-primary">
          Forecast
        </Link>
        <Link href="/retention" className="rounded-xl border border-border bg-surface px-3 py-2 font-medium hover:border-accent-primary">
          Renewals
        </Link>
      </div>

      {dealCurrencyTotals.length > 0 && (
        <section
          aria-label="Open pipeline value by currency"
          className="mt-5 rounded-2xl border border-border bg-surface p-4"
        >
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-text-secondary">
              Open Deal Pipeline by Currency
            </h2>
            <Link href="/reports" className="text-xs font-semibold text-accent-primary hover:underline">
              Full multi-currency analytics →
            </Link>
          </div>
          <div className="flex flex-wrap gap-3">
            {dealCurrencyTotals.map((bucket) => (
              <div
                key={bucket.currency}
                className="rounded-xl border border-border bg-background px-4 py-2.5"
              >
                <p className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                  {bucket.currency} · {bucket.count} open
                </p>
                <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-text-primary">
                  {bucket.formattedTotal}
                </p>
                <p className="text-[11px] font-mono tabular-nums text-text-secondary">
                  Weighted: {bucket.formattedWeightedTotal}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {!dataResult.success && (
        <p
          role="alert"
          className="mt-5 rounded-xl border border-danger/30 bg-danger/5 p-4 text-sm text-danger"
        >
          {dataResult.error}
        </p>
      )}
      <div className="mt-6 grid items-start gap-5 xl:grid-cols-[1.05fr_.95fr]">
        <div className="space-y-5">
          <Section
            title="Account Pipeline"
            icon={Target}
            subtitle="Active companies by recorded qualification stage."
            href="/leads"
          >
            {pipelineResult.success ? (
              <PipelineSummary stages={pipelineResult.data} />
            ) : (
              <p className="text-sm text-danger">{pipelineResult.error}</p>
            )}
          </Section>
          <Section
            title="Upcoming meetings"
            icon={CalendarClock}
            subtitle={`Scheduled sessions displayed in ${timezone}.`}
            href="/activities?tab=meetings"
          >
            {upcomingMeetings.length > 0 ? (
              <div className="divide-y divide-border">
                {upcomingMeetings.map((m) => (
                  <Link key={m.id} href="/activities?tab=meetings" className={listLink}>
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-medium text-text-primary">{m.title}</p>
                      <span className="shrink-0 font-mono text-xs text-text-secondary">
                        {formatDateTimeRegional(m.starts_at, timezone)}
                      </span>
                    </div>
                    {(m.company_name || m.contact_name || m.deal_title) && (
                      <p className="mt-1 text-xs text-text-secondary">
                        {[m.company_name, m.contact_name, m.deal_title].filter(Boolean).join(" · ")}
                      </p>
                    )}
                  </Link>
                ))}
              </div>
            ) : (
              <p className="py-3 text-sm text-text-secondary">
                No upcoming meetings scheduled.{" "}
                <Link href="/activities?tab=meetings" className="font-semibold text-accent-primary hover:underline">
                  Schedule a meeting
                </Link>
              </p>
            )}
          </Section>
          <Section
            title="Deal rescue"
            icon={Radar}
            subtitle={`Open stages unchanged for at least ${RESCUE_THRESHOLD_DAYS} days, based on saved stage-change dates.`}
            href="/leads"
          >
            {!canDealRescue ||
            (!rescueResult.success && rescueResult.code === "PLAN_UPGRADE_REQUIRED") ? (
              <LockedFeatureCard
                feature="deal_rescue_signals"
                currentPlanName={entitlements?.planName}
                compact
              />
            ) : !rescueResult.success ? (
              <p className="text-sm text-danger">{rescueResult.error}</p>
            ) : rescue?.length ? (
              <div className="divide-y divide-border">
                {rescue.map((r) => (
                  <Link
                    key={r.companyId}
                    href={`/companies/${r.companyId}`}
                    className={`${listLink} flex items-start justify-between gap-3`}
                  >
                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold">{r.name}</p>
                      <p className="mt-1 text-xs text-text-secondary">
                        {LEAD_STAGE_LABELS[r.stage as keyof typeof LEAD_STAGE_LABELS] ?? r.stage}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-lg bg-[#FFF4E5] px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-[#7A4100]">
                      {r.days} days
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="py-3 text-sm text-text-secondary">
                No aged opportunities with a recorded stage-change date meet this rule.
              </p>
            )}
          </Section>
          <Section title="Today's priorities" icon={Zap} subtitle="Follow-ups that need action.">
            {d?.todaysPriorities.length ? (
              <div className="divide-y divide-border">
                {d.todaysPriorities.map((p) => (
                  <Link
                    key={p.companyId}
                    href={`/companies/${p.companyId}`}
                    className={listLink}
                  >
                    <p className="text-sm font-medium">{p.companyName}</p>
                    <p className="mt-1 text-xs text-text-secondary">{p.reason}</p>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="py-3 text-sm text-text-secondary">
                {d ? "No due company priorities in this list." : "Priorities unavailable."}
              </p>
            )}
          </Section>
        </div>
        <div className="space-y-5">
          <Section
            title="Daily intelligence"
            icon={Sparkles}
            subtitle="Generate briefings from your workspace and Business Profile."
          >
            {!canDailyBrief ? (
              <LockedFeatureCard
                feature="ai_daily_brief"
                currentPlanName={entitlements?.planName}
                compact
              />
            ) : briefResult.success ? (
              <DailyBriefCard initialBrief={briefResult.data} />
            ) : (
              <p className="text-sm text-danger">{briefResult.error}</p>
            )}
          </Section>
          <section id="follow-ups" className="scroll-mt-5">
            <Section
              title="Follow-up queue"
              icon={Clock}
              subtitle="Up to 10 earliest outstanding items due today or earlier."
              href="/activities"
            >
              {d?.upcomingFollowUps.length ? (
                <div className="divide-y divide-border">
                  {d.upcomingFollowUps.map((f) => (
                    <FollowUpItem
                      key={f.id}
                      id={f.id}
                      title={f.title}
                      companyName={f.companyName}
                      dueDate={f.dueDate}
                    />
                  ))}
                </div>
              ) : (
                <p className="py-3 text-sm text-text-secondary">
                  {d ? "No follow-ups are due." : "Follow-ups unavailable."}
                </p>
              )}
            </Section>
          </section>
          <section id="promises" className="scroll-mt-5">
            <Section
              title="Promise tracker"
              icon={CircleCheck}
              subtitle="Up to 10 most recent outstanding commitments."
              href="/activities?tab=promises"
            >
              {d ? (
                <PromiseTracker promises={d.outstandingPromises} />
              ) : (
                <p className="text-sm text-text-secondary">Promises unavailable.</p>
              )}
            </Section>
          </section>
        </div>
      </div>

      <div className="mt-5 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        <Section
          title="Relationship memory"
          icon={Radar}
          subtitle="Company records unchanged for 90 days."
          href="/relationships"
        >
          {!canRelationships ? (
            <LockedFeatureCard
              feature="relationship_memory"
              currentPlanName={entitlements?.planName}
              compact
            />
          ) : d?.relationshipAlerts.length ? (
            d.relationshipAlerts.map((r) => (
              <Link
                key={r.companyId}
                href={`/relationships/${r.companyId}`}
                className={listLink}
              >
                <p className="text-sm font-medium">{r.companyName}</p>
                <p className="mt-1 text-xs text-text-secondary">
                  {r.daysSinceLastUpdate} days since record update
                </p>
              </Link>
            ))
          ) : (
            <p className="py-3 text-sm text-text-secondary">
              {d ? "No matching records." : "Relationship data unavailable."}
            </p>
          )}
        </Section>
        <Section title="Recent coaching" icon={GraduationCap} href="/coaching">
          {!canCoaching ? (
            <LockedFeatureCard
              feature="coaching_intelligence"
              currentPlanName={entitlements?.planName}
              compact
            />
          ) : d?.recentCoaching.length ? (
            d.recentCoaching.map((c) => (
              <Link
                key={c.interactionId}
                href={`/coaching/${c.interactionId}`}
                className={listLink}
              >
                <p className="text-sm font-medium">{c.companyName ?? "Unlinked interaction"}</p>
                <p className="mt-1 font-mono text-xs tabular-nums text-text-secondary">
                  {c.overallScore}/10 · {new Date(c.date).toLocaleDateString()}
                </p>
              </Link>
            ))
          ) : (
            <p className="py-3 text-sm text-text-secondary">
              {d ? "Process a conversation to build coaching history." : "Coaching unavailable."}
            </p>
          )}
        </Section>
        <Section title="Recent conversations" icon={FileText} href="/process">
          {d?.recentlyProcessedCalls.length ? (
            d.recentlyProcessedCalls.map((c) => (
              <div key={c.interactionId} className="px-2 py-3">
                <p className="text-sm font-medium">{c.companyName ?? "Unlinked conversation"}</p>
                <p className="mt-1 font-mono text-xs text-text-secondary">
                  {new Date(c.occurredAt).toLocaleDateString()}
                </p>
              </div>
            ))
          ) : (
            <p className="py-3 text-sm text-text-secondary">
              {d ? "No processed conversations yet." : "Conversation history unavailable."}
            </p>
          )}
        </Section>
      </div>
      <div className="mt-6 flex justify-end gap-2">
        <Link className={action} href="/intelligence">
          <Wand2 size={16} /> Intelligence Hub
        </Link>
        <Link className={action} href="/emails/compose">
          <Mail size={16} /> Compose email
        </Link>
      </div>
    </div>
  );
}

function Metric({
  label,
  value,
  href,
  icon: Icon,
  tone,
}: {
  label: string;
  value?: number;
  href: string;
  icon: LucideIcon;
  tone: string;
}) {
  return (
    <Link href={href} className="vanessa-panel vanessa-lift p-4">
      <div className="flex items-start justify-between gap-2">
        <div className={`rounded-xl p-2.5 ${tone}`}>
          <Icon size={19} />
        </div>
        <ArrowUpRight size={15} className="text-text-secondary" />
      </div>
      <p className="mt-3 text-3xl font-semibold tabular-nums">{value ?? "—"}</p>
      <p className="mt-1 text-xs font-medium text-text-secondary sm:text-sm">{label}</p>
    </Link>
  );
}

function Section({
  title,
  subtitle,
  icon: Icon,
  href,
  children,
}: {
  title: string;
  subtitle?: string;
  icon: LucideIcon;
  href?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="vanessa-panel p-4 sm:p-5">
      <div className="mb-4 flex items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Icon size={18} className="shrink-0 text-accent-primary" />
            {title}
          </h2>
          {subtitle && (
            <p className="mt-1 text-xs leading-relaxed text-text-secondary">{subtitle}</p>
          )}
        </div>
        {href && (
          <Link
            href={href}
            aria-label={`Open ${title}`}
            className="rounded-full border border-border p-2 text-text-secondary hover:text-accent-primary"
          >
            <ArrowUpRight size={15} />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}
