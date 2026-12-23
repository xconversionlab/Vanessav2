/** Deterministic commercial math. Amounts are integer cents. No guessed dates or currency conversion. */

export const CONSERVATIVE_PROBABILITY = 60;
export const QUIET_CUSTOMER_DAYS = 90;

export type DiscountKind = "none" | "percent" | "amount";
export type ProposalStatus = "draft" | "sent" | "accepted" | "declined" | "superseded" | "expired";
export type WorkflowTrigger = "deal_stage_unchanged" | "followup_overdue" | "proposal_accepted" | "renewal_due";
export type WorkflowActionKind = "create_task" | "flag_review";

export interface QuoteLineInput {
  description: string;
  quantity: number;
  unitPriceCents: number;
}

export interface QuoteLineComputed extends QuoteLineInput {
  lineCents: number;
}

export interface QuoteTotals {
  lines: QuoteLineComputed[];
  subtotalCents: number;
  discountCents: number;
  taxableCents: number;
  taxCents: number;
  totalCents: number;
}

export function utcToday(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function daysBetween(earlier: string, later: string): number {
  const a = Date.parse(`${earlier}T00:00:00Z`);
  const b = Date.parse(`${later}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((b - a) / 86_400_000);
}

export function addCalendarDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Parse a non-negative decimal string into integer cents. Rejects more than 2 decimal places. */
export function decimalToCents(input: string): number {
  const trimmed = input.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    throw new Error("Use a non-negative amount with up to 2 decimal places");
  }
  const [whole, frac = ""] = trimmed.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

/** Quantity as thousandths so line math stays in integers. */
export function quantityThousandths(input: string): number {
  const trimmed = input.trim();
  if (!/^\d+(\.\d{1,3})?$/.test(trimmed)) {
    throw new Error("Quantity must be greater than zero, with up to 3 decimal places");
  }
  const [whole, frac = ""] = trimmed.split(".");
  const scaled = Number(whole) * 1000 + Number(frac.padEnd(3, "0"));
  if (scaled <= 0) throw new Error("Quantity must be greater than zero");
  return scaled;
}

export function lineCentsFromParts(quantity: string, unitPrice: string): number {
  const q = quantityThousandths(quantity);
  const cents = decimalToCents(unitPrice);
  return Math.round((q * cents) / 1000);
}

export function formatQuoteNumber(year: number, sequence: number): string {
  return `Q-${year}-${String(sequence).padStart(4, "0")}`;
}

export function nextQuoteNumber(existing: readonly string[], year: number): string {
  const prefix = `Q-${year}-`;
  let max = 0;
  for (const number of existing) {
    if (!number.startsWith(prefix)) continue;
    const seq = Number(number.slice(prefix.length));
    if (Number.isInteger(seq) && seq > max) max = seq;
  }
  return formatQuoteNumber(year, max + 1);
}

export function computeQuote(input: {
  lines: QuoteLineInput[];
  taxRate: number;
  discountKind: DiscountKind;
  /** Percent 0–100, or a discount already expressed in cents. */
  discountValue: number;
}): QuoteTotals {
  if (input.lines.length === 0) throw new Error("Add at least one line");
  if (!Number.isFinite(input.taxRate) || input.taxRate < 0 || input.taxRate > 100) {
    throw new Error("Tax rate must be between 0 and 100");
  }
  const lines = input.lines.map((line) => {
    const description = line.description.trim();
    if (!description) throw new Error("Each line needs a description");
    if (!Number.isFinite(line.quantity) || line.quantity <= 0) {
      throw new Error("Quantity must be greater than zero");
    }
    if (!Number.isInteger(line.unitPriceCents) || line.unitPriceCents < 0) {
      throw new Error("Unit price must be a whole number of cents");
    }
    return {
      description,
      quantity: line.quantity,
      unitPriceCents: line.unitPriceCents,
      lineCents: Math.round(line.quantity * line.unitPriceCents),
    };
  });
  const subtotalCents = lines.reduce((sum, line) => sum + line.lineCents, 0);
  let discountCents = 0;
  if (input.discountKind === "percent") {
    if (input.discountValue < 0 || input.discountValue > 100) {
      throw new Error("Discount percent must be between 0 and 100");
    }
    discountCents = Math.round((subtotalCents * input.discountValue) / 100);
  } else if (input.discountKind === "amount") {
    if (!Number.isFinite(input.discountValue) || input.discountValue < 0 || !Number.isInteger(input.discountValue)) {
      throw new Error("Discount amount must be a whole number of cents");
    }
    discountCents = Math.min(subtotalCents, input.discountValue);
  }
  const taxableCents = subtotalCents - discountCents;
  const taxCents = Math.round((taxableCents * input.taxRate) / 100);
  return {
    lines,
    subtotalCents,
    discountCents,
    taxableCents,
    taxCents,
    totalCents: taxableCents + taxCents,
  };
}

/** Apply tax and discount to line totals that were already rounded to cents. */
export function totalsFromPrepared(
  lines: QuoteLineComputed[],
  taxRate: number,
  discountKind: DiscountKind,
  discountValue: number
): QuoteTotals {
  const priced = computeQuote({
    lines: lines.map((line) => ({
      description: line.description,
      quantity: 1,
      unitPriceCents: line.lineCents,
    })),
    taxRate,
    discountKind,
    discountValue,
  });
  return { ...priced, lines };
}

export function acceptanceDecision(input: {
  status: ProposalStatus;
  validUntil: string | null;
  today: string;
  decision: "accept" | "decline";
}): { ok: true } | { ok: false; reason: string } {
  if (input.status !== "sent") {
    return { ok: false, reason: "Only a sent quotation can be accepted or declined." };
  }
  if (input.validUntil && input.validUntil < input.today) {
    return { ok: false, reason: "This quotation is past its valid-until date." };
  }
  return { ok: true };
}

export interface ForecastDeal {
  id: string;
  amount: number;
  currency: string;
  probability: number;
  status: "open" | "won" | "lost";
  expectedClose: string | null;
  wonOn: string | null;
}

export interface ForecastTarget {
  currency: string;
  periodStart: string;
  periodEnd: string;
  targetCents: number;
}

export interface ForecastProjection {
  currency: string;
  bestCents: number;
  expectedCents: number;
  conservativeCents: number;
  wonCents: number;
  bestTotalCents: number;
  expectedTotalCents: number;
  conservativeTotalCents: number;
  gapCents: number;
  excludedMissingDate: number;
  excludedOtherCurrency: number;
  openCounted: number;
  wonCounted: number;
}

export function projectAgainstTarget(deals: readonly ForecastDeal[], target: ForecastTarget): ForecastProjection {
  if (target.periodEnd < target.periodStart) throw new Error("Period end is before the start");
  if (!Number.isInteger(target.targetCents) || target.targetCents < 0) {
    throw new Error("Target must be a whole number of cents");
  }
  const currency = target.currency.toUpperCase();
  let best = 0;
  let expected = 0;
  let conservative = 0;
  let won = 0;
  let excludedMissingDate = 0;
  let excludedOtherCurrency = 0;
  let openCounted = 0;
  let wonCounted = 0;

  for (const deal of deals) {
    if (deal.currency.toUpperCase() !== currency) {
      excludedOtherCurrency += 1;
      continue;
    }
    if (!Number.isFinite(deal.amount) || deal.amount < 0) continue;
    const cents = Math.round(deal.amount * 100);
    if (deal.status === "won") {
      if (!deal.wonOn) {
        excludedMissingDate += 1;
        continue;
      }
      if (deal.wonOn >= target.periodStart && deal.wonOn <= target.periodEnd) {
        won += cents;
        wonCounted += 1;
      }
      continue;
    }
    if (deal.status !== "open") continue;
    if (!deal.expectedClose) {
      excludedMissingDate += 1;
      continue;
    }
    if (deal.expectedClose < target.periodStart || deal.expectedClose > target.periodEnd) continue;
    const probability = Math.min(100, Math.max(0, Math.round(deal.probability)));
    const weighted = Math.round((cents * probability) / 100);
    best += cents;
    expected += weighted;
    if (probability >= CONSERVATIVE_PROBABILITY) conservative += weighted;
    openCounted += 1;
  }

  return {
    currency,
    bestCents: best,
    expectedCents: expected,
    conservativeCents: conservative,
    wonCents: won,
    bestTotalCents: won + best,
    expectedTotalCents: won + expected,
    conservativeTotalCents: won + conservative,
    gapCents: target.targetCents - (won + expected),
    excludedMissingDate,
    excludedOtherCurrency,
    openCounted,
    wonCounted,
  };
}

export interface WonDealRef {
  companyId: string | null;
  companyName: string;
  wonOn: string;
  dealId: string;
  title: string;
}

export interface QuietCustomer extends WonDealRef {
  daysSinceWon: number;
}

export function quietCustomers(input: {
  won: readonly WonDealRef[];
  openCompanyIds: ReadonlySet<string>;
  today: string;
  quietDays?: number;
}): QuietCustomer[] {
  const quietDays = input.quietDays ?? QUIET_CUSTOMER_DAYS;
  const latest = new Map<string, WonDealRef>();
  for (const deal of input.won) {
    if (!deal.companyId || !deal.wonOn) continue;
    const prev = latest.get(deal.companyId);
    if (!prev || deal.wonOn > prev.wonOn) latest.set(deal.companyId, deal);
  }
  const out: QuietCustomer[] = [];
  for (const deal of latest.values()) {
    if (!deal.companyId || input.openCompanyIds.has(deal.companyId)) continue;
    const daysSinceWon = daysBetween(deal.wonOn, input.today);
    if (daysSinceWon >= quietDays) out.push({ ...deal, daysSinceWon });
  }
  out.sort((a, b) => b.daysSinceWon - a.daysSinceWon || a.companyName.localeCompare(b.companyName));
  return out;
}

export function initialCommitmentStatus(renewalDate: string, today: string): "upcoming" | "due" {
  return renewalDate > today ? "upcoming" : "due";
}

export interface WorkflowMatch {
  subjectType: "deal" | "action_item" | "proposal" | "commitment";
  subjectId: string;
  dedupeKey: string;
  title: string;
  detail: string;
  dealId: string | null;
  companyId: string | null;
}

export function workflowDedupeKey(workflowId: string, subjectId: string): string {
  return `${workflowId}:${subjectId}`;
}

export function matchWorkflow(
  workflow: { id: string; name: string; trigger: WorkflowTrigger; thresholdDays: number },
  ctx: {
    today: string;
    deals: readonly { id: string; title: string; status: string; stageChangedOn: string | null; companyId: string | null }[];
    followups: readonly { id: string; title: string; dueDate: string | null; status: string; dealId: string | null; companyId: string | null }[];
    proposals: readonly { id: string; number: string; title: string; status: string; dealId: string | null; companyId: string | null }[];
    commitments: readonly { id: string; title: string; renewalDate: string; status: string; dealId: string | null; companyId: string | null }[];
  }
): WorkflowMatch[] {
  const threshold = Math.max(1, Math.round(workflow.thresholdDays));
  const matches: WorkflowMatch[] = [];
  const push = (match: Omit<WorkflowMatch, "dedupeKey">) => {
    matches.push({ ...match, dedupeKey: workflowDedupeKey(workflow.id, match.subjectId) });
  };

  if (workflow.trigger === "deal_stage_unchanged") {
    for (const deal of ctx.deals) {
      if (deal.status !== "open" || !deal.stageChangedOn) continue;
      const days = daysBetween(deal.stageChangedOn, ctx.today);
      if (days < threshold) continue;
      push({
        subjectType: "deal",
        subjectId: deal.id,
        title: `Review stalled deal: ${deal.title}`,
        detail: `${deal.title} has stayed in its current stage for ${days} days (threshold ${threshold}).`,
        dealId: deal.id,
        companyId: deal.companyId,
      });
    }
  }

  if (workflow.trigger === "followup_overdue") {
    for (const item of ctx.followups) {
      if (item.status !== "pending" && item.status !== "overdue") continue;
      if (!item.dueDate || item.dueDate >= ctx.today) continue;
      const days = daysBetween(item.dueDate, ctx.today);
      if (days < 1) continue;
      push({
        subjectType: "action_item",
        subjectId: item.id,
        title: `Overdue follow-up: ${item.title}`,
        detail: `${item.title} was due ${item.dueDate} and is still open.`,
        dealId: item.dealId,
        companyId: item.companyId,
      });
    }
  }

  if (workflow.trigger === "proposal_accepted") {
    for (const proposal of ctx.proposals) {
      if (proposal.status !== "accepted") continue;
      push({
        subjectType: "proposal",
        subjectId: proposal.id,
        title: `Confirm accepted quotation ${proposal.number}`,
        detail: `${proposal.number} (${proposal.title}) was accepted. Confirm the order before marking the deal won.`,
        dealId: proposal.dealId,
        companyId: proposal.companyId,
      });
    }
  }

  if (workflow.trigger === "renewal_due") {
    const horizon = addCalendarDays(ctx.today, threshold);
    for (const commitment of ctx.commitments) {
      if (commitment.status !== "upcoming" && commitment.status !== "due") continue;
      if (commitment.renewalDate > horizon) continue;
      push({
        subjectType: "commitment",
        subjectId: commitment.id,
        title: `Renewal due: ${commitment.title}`,
        detail: `${commitment.title} is dated ${commitment.renewalDate}.`,
        dealId: commitment.dealId,
        companyId: commitment.companyId,
      });
    }
  }

  return matches;
}
