/** Deterministic revenue ranking. No AI, no invented money. */

export const STALE_STAGE_DAYS = 14;

const RESCUE_STAGES = new Set(["engaged", "qualified", "proposal_sent", "negotiating"]);

export type LeakType = "overdue_followup" | "past_close" | "open_promise" | "stale_opportunity";

export interface NextBestAction {
  id: string;
  priority: number;
  type: LeakType;
  title: string;
  reason: string;
  href: string;
  daysOverdue?: number;
}

export interface FollowUpRow {
  id: string;
  title: string;
  dueDate: string | null;
  companyId: string | null;
  dealId: string | null;
}

export interface PromiseRow {
  id: string;
  text: string;
  dueDate: string | null;
  companyId: string | null;
  dealId: string | null;
}

export interface CompanyRow {
  id: string;
  name: string;
  stage: string;
  stageChangedAt: string | null;
}

export interface DealRow {
  id: string;
  title: string;
  amount: number;
  currency: string;
  probability: number;
  stageChangedAt: string | null;
  expectedCloseDate: string | null;
}

export interface CurrencyForecast {
  currency: string;
  count: number;
  openTotal: number;
  weightedTotal: number;
}

export interface DataHealthIssue {
  id: string;
  kind: "missing_channel" | "duplicate_company" | "duplicate_email";
  title: string;
  detail: string;
  href: string;
}

export function calendarDate(now: Date): string {
  return now.toISOString().slice(0, 10);
}

/** Whole days from an earlier calendar date (or ISO timestamp) to `today` (YYYY-MM-DD). */
export function daysSince(value: string | null, today: string): number | null {
  if (!value) return null;
  const start = Date.parse(`${value.slice(0, 10)}T00:00:00Z`);
  const end = Date.parse(`${today.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  return Math.floor((end - start) / 86_400_000);
}

function hrefFor(dealId: string | null, companyId: string | null, fallback: string): string {
  if (dealId) return `/deals/${dealId}`;
  if (companyId) return `/companies/${companyId}`;
  return fallback;
}

export function rankNextActions(
  input: {
    followUps: FollowUpRow[];
    promises: PromiseRow[];
    companies: CompanyRow[];
    deals: DealRow[];
  },
  today: string,
): NextBestAction[] {
  const actions: NextBestAction[] = [];

  for (const item of input.followUps) {
    const days = daysSince(item.dueDate, today);
    if (days === null || days < 1) continue;
    actions.push({
      id: `action-${item.id}`,
      priority: 1,
      type: "overdue_followup",
      title: item.title || "Overdue follow-up",
      reason: `This follow-up was due ${days} day${days === 1 ? "" : "s"} ago. Completing it is the fastest way to protect the opportunity.`,
      href: hrefFor(item.dealId, item.companyId, "/activities"),
      daysOverdue: days,
    });
  }

  for (const deal of input.deals) {
    const late = daysSince(deal.expectedCloseDate, today);
    if (late !== null && late >= 1) {
      actions.push({
        id: `close-${deal.id}`,
        priority: 1,
        type: "past_close",
        title: `${deal.title} is past its close date`,
        reason: `Expected close was ${late} day${late === 1 ? "" : "s"} ago and the deal is still open. Update the date, the stage, or the next step.`,
        href: `/deals/${deal.id}`,
        daysOverdue: late,
      });
    }
    const stale = daysSince(deal.stageChangedAt, today);
    if (stale !== null && stale >= STALE_STAGE_DAYS) {
      actions.push({
        id: `deal-stale-${deal.id}`,
        priority: 2,
        type: "stale_opportunity",
        title: `${deal.title} has not moved`,
        reason: `No stage change for ${stale} days. Silent deals are the usual place revenue leaks.`,
        href: `/deals/${deal.id}`,
        daysOverdue: stale,
      });
    }
  }

  for (const promise of input.promises) {
    const days = daysSince(promise.dueDate, today);
    if (days === null || days < 1) continue;
    const text = promise.text.trim();
    actions.push({
      id: `promise-${promise.id}`,
      priority: 2,
      type: "open_promise",
      title: "Commitment is past due",
      reason: text ? text.slice(0, 160) : "An outstanding commitment has passed its due date.",
      href: hrefFor(promise.dealId, promise.companyId, "/activities?tab=promises"),
      daysOverdue: days,
    });
  }

  for (const company of input.companies) {
    if (!RESCUE_STAGES.has(company.stage)) continue;
    const days = daysSince(company.stageChangedAt, today);
    if (days === null || days < STALE_STAGE_DAYS) continue;
    actions.push({
      id: `company-${company.id}`,
      priority: 3,
      type: "stale_opportunity",
      title: `${company.name} is stuck in ${company.stage.replaceAll("_", " ")}`,
      reason: `Stage has not changed for ${days} days.`,
      href: `/companies/${company.id}`,
      daysOverdue: days,
    });
  }

  actions.sort((a, b) => a.priority - b.priority || (b.daysOverdue ?? 0) - (a.daysOverdue ?? 0));
  return actions;
}

export function weightedOpenForecast(deals: Pick<DealRow, "amount" | "currency" | "probability">[]): CurrencyForecast[] {
  const buckets = new Map<string, CurrencyForecast>();
  for (const deal of deals) {
    const currency = (deal.currency || "USD").trim().toUpperCase() || "USD";
    const amount = Number.isFinite(deal.amount) ? Math.max(0, deal.amount) : 0;
    const probability = Number.isFinite(deal.probability) ? Math.min(100, Math.max(0, deal.probability)) : 0;
    const current = buckets.get(currency) ?? { currency, count: 0, openTotal: 0, weightedTotal: 0 };
    current.count += 1;
    current.openTotal += amount;
    current.weightedTotal += amount * (probability / 100);
    buckets.set(currency, current);
  }
  return [...buckets.values()].sort((a, b) => a.currency.localeCompare(b.currency));
}

export interface HealthCompany {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
}

export interface HealthContact {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
}

function blank(value: string | null | undefined): boolean {
  return !value || value.trim().length === 0;
}

export function findDataHealthIssues(companies: HealthCompany[], contacts: HealthContact[]): DataHealthIssue[] {
  const issues: DataHealthIssue[] = [];

  for (const company of companies) {
    if (blank(company.email) && blank(company.phone)) {
      issues.push({
        id: `company-channel-${company.id}`,
        kind: "missing_channel",
        title: company.name || "Company",
        detail: "No email and no phone. You cannot follow up from this record.",
        href: `/companies/${company.id}`,
      });
    }
  }

  const byName = new Map<string, HealthCompany[]>();
  for (const company of companies) {
    const key = company.name.trim().toLowerCase();
    if (!key) continue;
    const group = byName.get(key) ?? [];
    group.push(company);
    byName.set(key, group);
  }
  for (const group of byName.values()) {
    const first = group[0];
    if (!first || group.length < 2) continue;
    issues.push({
      id: `dup-company-${first.id}`,
      kind: "duplicate_company",
      title: first.name,
      detail: `${group.length} active companies share this name. Review them before merging — nothing is deleted automatically.`,
      href: `/companies/${first.id}`,
    });
  }

  for (const contact of contacts) {
    if (blank(contact.email) && blank(contact.phone)) {
      issues.push({
        id: `contact-channel-${contact.id}`,
        kind: "missing_channel",
        title: contact.name || "Contact",
        detail: "No email and no phone on this person.",
        href: `/contacts/${contact.id}`,
      });
    }
  }

  const byEmail = new Map<string, HealthContact[]>();
  for (const contact of contacts) {
    const email = contact.email?.trim().toLowerCase();
    if (!email) continue;
    const group = byEmail.get(email) ?? [];
    group.push(contact);
    byEmail.set(email, group);
  }
  for (const [email, group] of byEmail) {
    const first = group[0];
    if (!first || group.length < 2) continue;
    issues.push({
      id: `dup-email-${first.id}`,
      kind: "duplicate_email",
      title: email,
      detail: `${group.length} contacts use this email (${group.map((c) => c.name).join(", ")}). Review before any merge.`,
      href: `/contacts/${first.id}`,
    });
  }

  const rank = { duplicate_email: 0, duplicate_company: 1, missing_channel: 2 };
  issues.sort((a, b) => rank[a.kind] - rank[b.kind] || a.title.localeCompare(b.title));
  return issues;
}
