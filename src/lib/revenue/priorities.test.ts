import { describe, expect, it } from "vitest";
import {
  daysSince,
  findDataHealthIssues,
  rankNextActions,
  weightedOpenForecast,
} from "./priorities";

const today = "2026-12-23";

describe("rankNextActions", () => {
  it("ranks overdue follow-ups ahead of stale companies and ignores future work", () => {
    const actions = rankNextActions(
      {
        followUps: [
          { id: "a1", title: "Call Priya", dueDate: "2026-12-20", companyId: "c1", dealId: null },
          { id: "a2", title: "Later", dueDate: "2026-12-30", companyId: "c1", dealId: null },
        ],
        promises: [
          { id: "p1", text: "Send the revised scope", dueDate: "2026-12-01", companyId: "c1", dealId: "d1" },
        ],
        companies: [
          { id: "c1", name: "Northwind", stage: "proposal_sent", stageChangedAt: "2026-11-01T00:00:00Z" },
          { id: "c2", name: "Fresh", stage: "raw", stageChangedAt: "2026-01-01T00:00:00Z" },
        ],
        deals: [
          {
            id: "d1",
            title: "Retainer",
            amount: 1000,
            currency: "usd",
            probability: 40,
            stageChangedAt: "2026-12-20T00:00:00Z",
            expectedCloseDate: "2026-12-10",
          },
        ],
      },
      today,
    );

    expect(actions.map((a) => a.id).slice(0, 2)).toEqual(["close-d1", "action-a1"]);
    expect(actions.some((a) => a.title === "Later")).toBe(false);
    expect(actions.some((a) => a.id === "company-c2")).toBe(false);
    expect(actions.find((a) => a.id === "promise-p1")?.href).toBe("/deals/d1");
  });

  it("does not treat an unparseable date as overdue", () => {
    expect(daysSince("not-a-date", today)).toBeNull();
    const actions = rankNextActions(
      {
        followUps: [{ id: "a", title: "Bad", dueDate: "soon", companyId: null, dealId: null }],
        promises: [],
        companies: [],
        deals: [],
      },
      today,
    );
    expect(actions).toEqual([]);
  });
});

describe("weightedOpenForecast", () => {
  it("keeps currencies separate and weights by probability", () => {
    const rows = weightedOpenForecast([
      { amount: 1000, currency: "usd", probability: 50 },
      { amount: 200, currency: "EUR", probability: 100 },
      { amount: 100, currency: "USD", probability: 0 },
    ]);
    expect(rows).toEqual([
      { currency: "EUR", count: 1, openTotal: 200, weightedTotal: 200 },
      { currency: "USD", count: 2, openTotal: 1100, weightedTotal: 500 },
    ]);
  });
});

describe("findDataHealthIssues", () => {
  it("flags missing channels and duplicates without inventing a merge", () => {
    const issues = findDataHealthIssues(
      [
        { id: "1", name: "Acme", email: "", phone: null },
        { id: "2", name: "Acme", email: "a@acme.test", phone: "1" },
        { id: "3", name: "Bright", email: "hi@bright.test", phone: null },
      ],
      [
        { id: "c1", name: "Ada", email: "ada@example.com", phone: null },
        { id: "c2", name: "A. Lovelace", email: "Ada@example.com", phone: "9" },
        { id: "c3", name: "No Channel", email: "  ", phone: "" },
      ],
    );
    expect(issues.map((i) => i.kind)).toEqual([
      "duplicate_email",
      "duplicate_company",
      "missing_channel",
      "missing_channel",
    ]);
    expect(issues.find((i) => i.kind === "duplicate_company")?.detail).toMatch(/nothing is deleted/i);
  });
});
