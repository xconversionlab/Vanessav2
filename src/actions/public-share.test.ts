import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => {
  const tables: Record<string, Record<string, unknown>[]> = {
    proposals: [],
    deals: [],
    proposal_lines: [],
    business_profiles: [],
  };

  let beforePatch: (() => void) | null = null;
  function from(table: string) {
    const filters: [string, unknown][] = [];
    let patch: Record<string, unknown> | null = null;
    const api = {
      select() {
        return api;
      },
      update(next: Record<string, unknown>) {
        patch = next;
        return api;
      },
      eq(column: string, value: unknown) {
        filters.push([column, value]);
        return api;
      },
      is(column: string, value: null | boolean) {
        filters.push([column, value]);
        return api;
      },
      order() {
        return api;
      },
      maybeSingle: async () => finish(true),
      then(resolve: (value: { data: unknown; error: null }) => unknown) {
        return Promise.resolve(resolve(finish(false)));
      },
    };
    function finish(single: boolean): { data: unknown; error: null } {
      if (patch && beforePatch) { const callback = beforePatch; beforePatch = null; callback(); }
      const rows = (tables[table] ?? []).filter((row) => filters.every(([key, value]) => value === null ? row[key] == null : row[key] === value));
      if (patch) {
        for (const row of rows) Object.assign(row, patch);
      }
      return { data: single ? rows[0] ?? null : rows, error: null };
    }
    return api;
  }

  return { tables, from, onNextPatch: (callback: () => void) => { beforePatch = callback; } };
});

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ from: harness.from }),
}));

const TOKEN = "a".repeat(64);

describe("public quotation response", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  beforeEach(() => {
    harness.tables.proposals = [
      {
        id: "p1",
        user_id: "user-1",
        deal_id: "deal-1",
        number: "Q-2026-0008",
        status: "sent",
        valid_until: "2026-12-31",
        share_token: TOKEN,
      },
    ];
    harness.tables.deals = [{ id: "deal-1", user_id: "user-1", status: "open", next_step: "Send quote" }];
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-23T12:00:00.000Z"));
  });

  it("records acceptance on the quotation and the deal next step without marking the deal won", async () => {
    const { respondToSharedProposal } = await import("./public-share");
    const result = await respondToSharedProposal({ token: TOKEN, decision: "accept", clientName: "Ada" });
    expect(result.success).toBe(true);
    const proposal = harness.tables.proposals?.[0];
    const deal = harness.tables.deals?.[0];
    expect(proposal?.status).toBe("accepted");
    expect(deal?.status).toBe("open");
    expect(deal?.won_at).toBeUndefined();
    expect(String(deal?.next_step)).toContain("accepted");
    expect(String(deal?.next_step)).toContain("Ada");
    expect(String(deal?.next_step)).toContain("before marking the deal won");
  });

  it("refuses an expired quotation and leaves the deal alone", async () => {
    const proposal = harness.tables.proposals?.[0];
    const deal = harness.tables.deals?.[0];
    if (proposal) proposal.valid_until = "2026-12-01";
    const { respondToSharedProposal } = await import("./public-share");
    const result = await respondToSharedProposal({ token: TOKEN, decision: "accept", clientName: "Ada" });
    expect(result.success).toBe(false);
    expect(proposal?.status).toBe("sent");
    expect(deal?.next_step).toBe("Send quote");
  });

  it("rejects a response when the link is revoked after lookup but before update", async () => {
    harness.onNextPatch(() => { const row = harness.tables.proposals?.[0]; if (row) row.share_revoked_at = "2026-12-23T12:00:00Z"; });
    const { respondToSharedProposal } = await import("./public-share");
    const result = await respondToSharedProposal({ token: TOKEN, decision: "accept", clientName: "Ada" });
    expect(result.success).toBe(false);
    expect(harness.tables.proposals?.[0]?.status).toBe("sent");
  });

  it("rejects a token that is not 64 hex characters", async () => {
    const { respondToSharedProposal } = await import("./public-share");
    const result = await respondToSharedProposal({ token: "short", decision: "decline" });
    expect(result.success).toBe(false);
    expect(harness.tables.proposals?.[0]?.status).toBe("sent");
  });

  it("does not accept a revoked link or a draft", async () => {
    const proposal = harness.tables.proposals?.[0];
    if (proposal) proposal.share_revoked_at = "2026-12-20T00:00:00.000Z";
    const { respondToSharedProposal, getSharedProposal } = await import("./public-share");
    const revoked = await respondToSharedProposal({ token: TOKEN, decision: "accept", clientName: "Ada" });
    expect(revoked.success).toBe(false);
    expect(proposal?.status).toBe("sent");
    if (proposal) {
      proposal.share_revoked_at = null;
      proposal.status = "draft";
    }
    const hidden = await getSharedProposal(TOKEN);
    expect(hidden.success).toBe(false);
    expect(proposal?.status).toBe("draft");
  });
});
