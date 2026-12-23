import { describe, expect, it } from "vitest";
import {
  acceptanceDecision,
  computeQuote,
  decimalToCents,
  initialCommitmentStatus,
  lineCentsFromParts,
  matchWorkflow,
  nextQuoteNumber,
  projectAgainstTarget,
  quietCustomers,
  workflowDedupeKey,
} from "./engine";
import { mergeFieldDefinitions, INDUSTRY_TEMPLATES } from "./industries";
import { buildProposalPdf } from "./pdf";

describe("quotation totals", () => {
  it("keeps tax and percent discount in integer cents", () => {
    const quote = computeQuote({
      lines: [{ description: "Retainer", quantity: 1.5, unitPriceCents: 10_000 }],
      taxRate: 10,
      discountKind: "percent",
      discountValue: 10,
    });
    expect(quote.subtotalCents).toBe(15_000);
    expect(quote.discountCents).toBe(1_500);
    expect(quote.taxCents).toBe(1_350);
    expect(quote.totalCents).toBe(14_850);
  });

  it("caps an amount discount at the subtotal", () => {
    const quote = computeQuote({
      lines: [{ description: "Visit", quantity: 1, unitPriceCents: 5_000 }],
      taxRate: 0,
      discountKind: "amount",
      discountValue: 9_000,
    });
    expect(quote.discountCents).toBe(5_000);
    expect(quote.totalCents).toBe(0);
  });

  it("parses decimal strings without binary float drift", () => {
    expect(decimalToCents("10.10")).toBe(1010);
    expect(lineCentsFromParts("1.5", "10.00")).toBe(1500);
    expect(() => lineCentsFromParts("0", "10.00")).toThrow(/greater than zero/);
  });

  it("allocates the next quote number for the year", () => {
    expect(nextQuoteNumber(["Q-2025-0009", "Q-2026-0002", "Q-2026-0010"], 2026)).toBe("Q-2026-0011");
  });
});

describe("acceptance", () => {
  it("allows a sent quotation that is still valid", () => {
    expect(
      acceptanceDecision({ status: "sent", validUntil: "2026-12-31", today: "2026-12-23", decision: "accept" }).ok
    ).toBe(true);
    expect(acceptanceDecision({ status: "sent", validUntil: null, today: "2026-12-23", decision: "decline" }).ok).toBe(
      true
    );
  });

  it("refuses drafts and expired quotations", () => {
    expect(acceptanceDecision({ status: "draft", validUntil: null, today: "2026-12-23", decision: "accept" }).ok).toBe(
      false
    );
    expect(
      acceptanceDecision({ status: "sent", validUntil: "2026-12-01", today: "2026-12-23", decision: "accept" }).ok
    ).toBe(false);
  });
});

describe("forecast and retention", () => {
  it("projects one currency and does not invent missing close dates", () => {
    const projection = projectAgainstTarget(
      [
        { id: "a", amount: 1000, currency: "USD", probability: 50, status: "open", expectedClose: "2026-06-01", wonOn: null },
        { id: "b", amount: 1000, currency: "USD", probability: 80, status: "open", expectedClose: "2026-06-15", wonOn: null },
        { id: "c", amount: 9000, currency: "EUR", probability: 90, status: "open", expectedClose: "2026-06-01", wonOn: null },
        { id: "d", amount: 400, currency: "USD", probability: 70, status: "open", expectedClose: null, wonOn: null },
        { id: "e", amount: 200, currency: "USD", probability: 100, status: "won", expectedClose: null, wonOn: "2026-05-02" },
      ],
      { currency: "usd", periodStart: "2026-04-01", periodEnd: "2026-06-30", targetCents: 300_000 }
    );
    expect(projection.bestCents).toBe(200_000);
    expect(projection.expectedCents).toBe(130_000);
    expect(projection.conservativeCents).toBe(80_000);
    expect(projection.wonCents).toBe(20_000);
    expect(projection.gapCents).toBe(150_000);
    expect(projection.excludedOtherCurrency).toBe(1);
    expect(projection.excludedMissingDate).toBe(1);
  });

  it("flags won customers with no open follow-on deal after 90 days", () => {
    const quiet = quietCustomers({
      today: "2026-12-23",
      openCompanyIds: new Set(["open-co"]),
      won: [
        { companyId: "quiet-co", companyName: "Quiet Co", wonOn: "2026-08-01", dealId: "d1", title: "Phase 1" },
        { companyId: "recent-co", companyName: "Recent", wonOn: "2026-12-01", dealId: "d2", title: "Phase 1" },
        { companyId: "open-co", companyName: "Open", wonOn: "2026-01-01", dealId: "d3", title: "Old" },
        { companyId: null, companyName: "No company", wonOn: "2026-01-01", dealId: "d4", title: "Loose" },
      ],
    });
    expect(quiet.map((row) => row.companyId)).toEqual(["quiet-co"]);
    expect(initialCommitmentStatus("2026-12-24", "2026-12-23")).toBe("upcoming");
    expect(initialCommitmentStatus("2026-12-23", "2026-12-23")).toBe("due");
  });
});

describe("workflows and industry templates", () => {
  it("matches real records and keeps a stable dedupe key", () => {
    const workflowId = "11111111-1111-4111-8111-111111111111";
    const matches = matchWorkflow(
      { id: workflowId, name: "Idle", trigger: "deal_stage_unchanged", thresholdDays: 14 },
      {
        today: "2026-12-23",
        deals: [
          { id: "deal-old", title: "Old", status: "open", stageChangedOn: "2026-12-01", companyId: "c1" },
          { id: "deal-new", title: "New", status: "open", stageChangedOn: "2026-12-20", companyId: "c1" },
        ],
        followups: [],
        proposals: [],
        commitments: [],
      }
    );
    expect(matches.map((match) => match.subjectId)).toEqual(["deal-old"]);
    expect(matches[0]?.dedupeKey).toBe(workflowDedupeKey(workflowId, "deal-old"));

    const overdue = matchWorkflow(
      { id: workflowId, name: "Overdue", trigger: "followup_overdue", thresholdDays: 1 },
      {
        today: "2026-12-23",
        deals: [],
        followups: [
          { id: "a1", title: "Call", dueDate: "2026-12-22", status: "pending", dealId: null, companyId: null },
          { id: "a2", title: "Today", dueDate: "2026-12-23", status: "pending", dealId: null, companyId: null },
        ],
        proposals: [{ id: "p1", number: "Q-2026-0001", title: "Quote", status: "accepted", dealId: "d", companyId: null }],
        commitments: [{ id: "r1", title: "Renew", renewalDate: "2027-02-01", status: "upcoming", dealId: null, companyId: null }],
      }
    );
    expect(overdue.map((match) => match.subjectId)).toEqual(["a1"]);
  });

  it("gives every industry a won stage, a lost stage, and unique field keys", () => {
    expect(INDUSTRY_TEMPLATES.length).toBeGreaterThanOrEqual(9);
    for (const template of INDUSTRY_TEMPLATES) {
      expect(template.stages.filter((stage) => stage.is_won)).toHaveLength(1);
      expect(template.stages.filter((stage) => stage.is_lost)).toHaveLength(1);
      const keys = template.fields.map((field) => field.key);
      expect(new Set(keys).size).toBe(keys.length);
      for (const key of keys) expect(key).toMatch(/^[a-z0-9_]+$/);
      expect(template.workflows.length).toBeGreaterThan(0);
    }
    const merged = mergeFieldDefinitions(
      [{ key: "job_type", label: "Mine", entity: "deal", fieldType: "text" }],
      INDUSTRY_TEMPLATES[0]!.fields
    );
    expect(merged.added).not.toContain("job_type");
    expect(merged.merged[0]?.label).toBe("Mine");
  });
});

describe("proposal pdf", () => {
  it("emits a PDF that contains the quote number and escaped parentheses", () => {
    const bytes = buildProposalPdf({
      sellerName: "Northwind",
      number: "Q-2026-0004",
      title: "Smith (Holdings)",
      status: "sent",
      currency: "USD",
      validUntil: "2026-12-31",
      clientName: null,
      notes: "Café deposit",
      lines: [{ description: "Workshop", quantity: 2, unitPriceCents: 15000, lineCents: 30000 }],
      subtotalCents: 30000,
      discountCents: 0,
      taxCents: 0,
      taxRate: 0,
      totalCents: 30000,
    });
    const text = new TextDecoder().decode(bytes);
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text).toContain("Q-2026-0004");
    expect(text).toContain("Smith \\(Holdings\\)");
    expect(text).toContain("Caf?");
    expect(text).not.toContain("share_token");
  });
});
