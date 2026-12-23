import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { buildProposalPdf } from "./pdf";
import { calendarDateInTimeZone, failedRunDecision, scheduleTickDecision } from "./schedule";
import { consumeRateLimit, proposalShareDecision, roomShareDecision } from "./share-guard";

const quote = {
  sellerName: "Northwind",
  number: "Q-2026-0004",
  title: "Smith (Holdings)",
  status: "sent",
  currency: "USD",
  validUntil: "2026-12-31",
  clientName: "Ada",
  notes: "Café deposit",
  country: "US",
  preparedOn: "2026-12-23",
  timeZone: "America/New_York",
  lines: [{ description: "Workshop", quantity: 2, unitPriceCents: 15000, lineCents: 30000 }],
  subtotalCents: 30000,
  discountCents: 0,
  taxCents: 0,
  taxRate: 0,
  totalCents: 30000,
};

function assertPdfStructure(bytes: Uint8Array) {
  const text = new TextDecoder().decode(bytes);
  const start = text.match(/startxref\n(\d+)/);
  expect(start?.[1]).toBeTruthy();
  const xrefAt = Number(start?.[1]);
  expect(text.slice(xrefAt, xrefAt + 4)).toBe("xref");
  const offsets = [...text.matchAll(/\n(\d{10}) 00000 n /g)].map((match) => Number(match[1]));
  expect(offsets.length).toBeGreaterThanOrEqual(6);
  for (const offset of offsets) {
    expect(text.slice(offset, offset + 12)).toMatch(/^\d+ 0 obj/);
  }
}

describe("multi-page quotation pdf", () => {
  it("uses more than one page and does not embed the share token", () => {
    const bytes = buildProposalPdf(quote);
    const text = new TextDecoder().decode(bytes);
    assertPdfStructure(bytes);
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text.match(/\/Type \/Page\b/g)?.length).toBeGreaterThanOrEqual(2);
    expect(text).toContain("/Count 2");
    expect(text).toContain("Terms");
    expect(text).toContain("not a certified");
    expect(text).toContain("Smith \\(Holdings\\)");
    expect(text).not.toContain("share_token");
  });

  it("keeps going onto another line page when there are many items", () => {
    const lines = Array.from({ length: 40 }, (_, index) => ({
      description: `Line item ${index + 1} for the workshop series`,
      quantity: 1,
      unitPriceCents: 1000,
      lineCents: 1000,
    }));
    const text = new TextDecoder().decode(
      buildProposalPdf({
        ...quote,
        lines,
        subtotalCents: 40000,
        totalCents: 40000,
      })
    );
    expect(text.match(/\/Type \/Page\b/g)?.length).toBeGreaterThanOrEqual(3);
    expect(text).toContain("Line item 1");
    expect(text).toContain("Line item 40");
  });
});

describe("workspace calendar and workflow retries", () => {
  const instant = new Date("2026-12-23T03:00:00.000Z");

  it("uses the workspace timezone for the calendar date", () => {
    expect(calendarDateInTimeZone(instant, "Asia/Kolkata").date).toBe("2026-12-23");
    expect(calendarDateInTimeZone(instant, "America/Los_Angeles").date).toBe("2026-12-22");
    expect(calendarDateInTimeZone(instant, "Not/AZone").fellBack).toBe(true);
    expect(calendarDateInTimeZone(instant, "Not/AZone").timeZone).toBe("UTC");
  });

  it("runs a schedule once per local date and retries a failed task only three times", () => {
    expect(scheduleTickDecision(null, "2026-12-23")).toBe("run");
    expect(scheduleTickDecision("2026-12-22", "2026-12-23")).toBe("run");
    expect(scheduleTickDecision("2026-12-23", "2026-12-23")).toBe("skip");
    expect(failedRunDecision("failed", 1)).toBe("retry");
    expect(failedRunDecision("failed", 2)).toBe("retry");
    expect(failedRunDecision("failed", 3)).toBe("skip");
    expect(failedRunDecision("completed", 1)).toBe("skip");
    expect(failedRunDecision("pending_approval", 1)).toBe("skip");
  });
});

describe("public link decisions", () => {
  it("hides drafts and revoked links, and blocks an expired acceptance", () => {
    expect(proposalShareDecision({ status: "draft", validUntil: null, revokedAt: null, today: "2026-12-23" }).visible).toBe(false);
    expect(proposalShareDecision({ status: "sent", validUntil: "2026-12-31", revokedAt: "2026-12-01T00:00:00Z", today: "2026-12-23" }).visible).toBe(false);
    const expired = proposalShareDecision({ status: "sent", validUntil: "2026-12-01", revokedAt: null, today: "2026-12-23" });
    expect(expired.visible).toBe(true);
    if (expired.visible) expect(expired.canRespond).toBe(false);
    const open = proposalShareDecision({ status: "sent", validUntil: "2026-12-31", revokedAt: null, today: "2026-12-23" });
    expect(open.visible && open.canRespond).toBe(true);
  });

  it("hides a room that is draft, revoked, or past its expiry", () => {
    expect(roomShareDecision({ status: "draft", revokedAt: null, expiresOn: null, today: "2026-12-23" }).visible).toBe(false);
    expect(roomShareDecision({ status: "shared", revokedAt: "x", expiresOn: null, today: "2026-12-23" }).visible).toBe(false);
    expect(roomShareDecision({ status: "shared", revokedAt: null, expiresOn: "2026-12-01", today: "2026-12-23" }).visible).toBe(false);
    expect(roomShareDecision({ status: "shared", revokedAt: null, expiresOn: "2026-12-23", today: "2026-12-23" }).visible).toBe(true);
    expect(roomShareDecision({ status: "shared", revokedAt: null, expiresOn: null, today: "2026-12-23" }).visible).toBe(true);
  });

  it("stops a token after 30 attempts inside the window", () => {
    let stamps: number[] = [];
    for (let i = 0; i < 30; i += 1) {
      const next = consumeRateLimit(stamps, 1_000 + i);
      expect(next.allowed).toBe(true);
      stamps = next.stamps;
    }
    const blocked = consumeRateLimit(stamps, 1_030);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);
  });
});

describe("commercial sql tenant boundaries", () => {
  it("forces row level security and does not grant the new rate-limit table to anon", () => {
    const phase2 = readFileSync(resolve(process.cwd(), "supabase/migrations/20261223120000_commercial_phase2.sql"), "utf8");
    const hardening = readFileSync(resolve(process.cwd(), "supabase/migrations/20261223180000_commercial_hardening.sql"), "utf8");
    for (const table of ["proposals", "deal_rooms", "workflows", "workflow_runs"]) {
      expect(phase2).toContain(`ALTER TABLE public.${table} FORCE ROW LEVEL SECURITY`);
      expect(phase2).toContain(`auth.uid() = user_id`);
    }
    expect(phase2).toContain("REVOKE ALL ON public.proposals");
    expect(phase2).toContain("FROM PUBLIC, anon");
    expect(hardening).toContain("ALTER TABLE public.public_share_attempts FORCE ROW LEVEL SECURITY");
    expect(hardening).toContain("GRANT SELECT, INSERT, DELETE ON public.public_share_attempts TO service_role");
    expect(hardening).not.toContain("GRANT SELECT, INSERT, DELETE ON public.public_share_attempts TO anon");
    expect(hardening).not.toContain("GRANT SELECT, INSERT, DELETE ON public.public_share_attempts TO authenticated");
    expect(hardening).toContain("auth.uid() = user_id");
  });
});
