import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { DEFAULT_PLANS, type WorkspaceEntitlements } from "@/lib/billing/plans";

const UUIDS = {
  user: "11111111-1111-4111-8111-111111111111",
  workspace: "22222222-2222-4222-8222-222222222222",
  pipeline: "33333333-3333-4333-8333-333333333333",
  stageOpen: "44444444-4444-4444-8444-444444444444",
  stageWon: "55555555-5555-4555-8555-555555555555",
  stageLost: "66666666-6666-4666-8666-666666666666",
  company: "77777777-7777-4777-8777-777777777777",
  customer: "88888888-8888-4888-8888-888888888888",
  deal: "99999999-9999-4999-8999-999999999999",
  catalog: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
};

function makeEntitlements(planId: "free" | "studio" | "scale"): WorkspaceEntitlements {
  const plan = DEFAULT_PLANS[planId];
  return {
    workspaceId: UUIDS.workspace,
    workspaceName: "Global Sales Workspace",
    onboardingCompleted: true,
    planId: plan.id,
    planName: plan.name,
    tagline: plan.tagline,
    status: "active",
    isComplimentary: planId === "scale",
    complimentaryReason: planId === "scale" ? "Founder lifetime Scale" : null,
    priceMonthlyCents: plan.priceMonthlyCents,
    seatLimit: plan.seatLimit,
    maxCompanies: plan.maxCompanies,
    maxContacts: plan.maxContacts,
    monthlyAiActions: plan.monthlyAiActions,
    aiActionsUsed: 0,
    aiActionsRemaining: plan.monthlyAiActions,
    periodStart: "2026-03-01T00:00:00.000Z",
    periodEnd: "2026-04-01T00:00:00.000Z",
    paymentGatewayStatus: "unconfigured",
    features: { ...plan.features },
    usage: { companiesCount: 2, contactsCount: 2, seatsUsed: 1 },
  };
}

const state = vi.hoisted(() => ({
  authenticated: true,
  entitlements: null as unknown as WorkspaceEntitlements,
  pipelineCount: 1,
  businessProfileRow: null as Record<string, unknown> | null,
  catalogItems: [
    {
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      user_id: "11111111-1111-4111-8111-111111111111",
      name: "Advisory Retainer",
      item_type: "retainer",
      category: "Consulting",
      sku: "ADV-01",
      unit_price: 2500,
      currency: "EUR",
      billing_interval: "monthly",
      description: "Monthly executive advisory",
      target_segments: ["Mid-Market"],
      key_benefits: ["Faster GTM execution"],
      objection_responses: [],
      is_active: true,
      created_at: "2026-03-01T00:00:00.000Z",
      updated_at: "2026-03-01T00:00:00.000Z",
    },
  ] as Record<string, unknown>[],
  companies: [
    {
      id: "77777777-7777-4777-8777-777777777777",
      name: "=MaliciousFormulaCo",
      industry_label: "Creative Studio",
      company_type: "other",
      lead_stage: "qualified",
      owner_name: "Elena",
      email: "elena@example.com",
      phone: "+44 20 7946 0958",
      website: null,
      city: "London",
      state: null,
      country: "United Kingdom",
      preferred_currency: "GBP",
      ai_opportunity_score: 84,
      created_at: "2026-03-01T00:00:00.000Z",
    },
  ],
  deals: [
    {
      id: "99999999-9999-4999-8999-999999999999",
      user_id: "11111111-1111-4111-8111-111111111111",
      pipeline_id: "33333333-3333-4333-8333-333333333333",
      stage_id: "44444444-4444-4444-8444-444444444444",
      company_id: null,
      contact_id: "88888888-8888-4888-8888-888888888888",
      title: "Private Wealth Coaching Package",
      amount: 3200,
      currency: "EUR",
      probability: 50,
      status: "lost",
      lost_reason: "Timing or priority shift",
      expected_close_date: "2026-05-01",
      next_step: "Check back in Q3",
      stage_changed_at: "2026-03-05T00:00:00.000Z",
      created_at: "2026-03-01T00:00:00.000Z",
    },
  ] as Record<string, unknown>[],
  executeAgentMock: vi.fn(),
  lastInserted: [] as { table: string; payload: unknown }[],
  lastUpdated: [] as { table: string; payload: unknown }[],
}));

function buildQueryMock(table: string) {
  let isCountHead = false;
  let filterEqs: Record<string, unknown> = {};
  let pendingInsert: unknown = null;
  let pendingUpdate: unknown = null;
  let pendingUpsert: unknown = null;

  const resolveResult = () => {
    if (pendingInsert) {
      state.lastInserted.push({ table, payload: pendingInsert });
      const obj = Array.isArray(pendingInsert) ? pendingInsert[0] : pendingInsert;
      return {
        data: {
          id: UUIDS.deal,
          created_at: "2026-03-10T00:00:00.000Z",
          updated_at: "2026-03-10T00:00:00.000Z",
          ...(obj as Record<string, unknown>),
        },
        error: null,
      };
    }
    if (pendingUpsert) {
      state.lastInserted.push({ table, payload: pendingUpsert });
      return {
        data: {
          id: "bp-1",
          ...(pendingUpsert as Record<string, unknown>),
        },
        error: null,
      };
    }
    if (pendingUpdate) {
      state.lastUpdated.push({ table, payload: pendingUpdate });
      if (table === "deals") {
        return {
          data: {
            ...state.deals[0],
            ...(pendingUpdate as Record<string, unknown>),
          },
          error: null,
        };
      }
      return {
        data: { id: filterEqs.id ?? UUIDS.catalog, ...(pendingUpdate as Record<string, unknown>) },
        error: null,
      };
    }
    if (isCountHead && table === "sales_pipelines") {
      return { data: null, count: state.pipelineCount, error: null };
    }
    if (table === "workspaces") {
      return { data: { id: UUIDS.workspace }, error: null };
    }
    if (table === "business_profiles") {
      return { data: state.businessProfileRow, error: null };
    }
    if (table === "catalog_items") {
      return { data: state.catalogItems, error: null };
    }
    if (table === "companies") {
      return { data: state.companies, error: null };
    }
    if (table === "pipeline_stages") {
      const targetId = filterEqs.id;
      if (targetId === UUIDS.stageWon) {
        return {
          data: {
            id: UUIDS.stageWon,
            pipeline_id: UUIDS.pipeline,
            name: "Closed Won",
            default_probability: 100,
            is_won: true,
            is_lost: false,
          },
          error: null,
        };
      }
      if (targetId === UUIDS.stageLost) {
        return {
          data: {
            id: UUIDS.stageLost,
            pipeline_id: UUIDS.pipeline,
            name: "Closed Lost",
            default_probability: 0,
            is_won: false,
            is_lost: true,
          },
          error: null,
        };
      }
      return {
        data: {
          id: UUIDS.stageOpen,
          pipeline_id: UUIDS.pipeline,
          name: "Discovery",
          default_probability: 25,
          is_won: false,
          is_lost: false,
        },
        error: null,
      };
    }
    if (table === "deals") {
      return { data: state.deals, error: null };
    }
    return { data: [], error: null };
  };

  const chain: Record<string, unknown> = {
    select: (_cols?: string, opts?: { count?: string; head?: boolean }) => {
      if (opts?.head) isCountHead = true;
      return chain;
    },
    insert: (payload: unknown) => {
      pendingInsert = payload;
      return chain;
    },
    update: (payload: unknown) => {
      pendingUpdate = payload;
      return chain;
    },
    upsert: (payload: unknown) => {
      pendingUpsert = payload;
      return chain;
    },
    eq: (col: string, val: unknown) => {
      filterEqs[col] = val;
      return chain;
    },
    in: () => chain,
    not: () => chain,
    or: () => chain,
    order: () => chain,
    limit: () => chain,
    single: async () => resolveResult(),
    maybeSingle: async () => {
      const r = resolveResult();
      if (Array.isArray(r.data)) {
        return { data: r.data[0] ?? null, error: r.error };
      }
      return r;
    },
    then: (resolve: (val: unknown) => void) => resolve(resolveResult()),
  };
  return chain;
}

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth/require-user", () => ({
  requireAuthenticatedUser: async () =>
    state.authenticated
      ? {
          user: { id: UUIDS.user, email: "annie@vanessa.app", user_metadata: { full_name: "Annie" } },
          supabase: {
            from: (table: string) => buildQueryMock(table),
            rpc: async () => ({ data: [], error: null }),
          },
        }
      : null,
}));

vi.mock("@/lib/billing/entitlements", () => ({
  getWorkspaceEntitlements: async () => state.entitlements,
  requireFeatureEntitlement: async (_sb: unknown, _uid: string, feature: keyof WorkspaceEntitlements["features"]) => {
    if (!state.entitlements.features[feature]) {
      return {
        allowed: false,
        entitlements: state.entitlements,
        error: `Upgrade required to use ${feature}.`,
      };
    }
    return { allowed: true, entitlements: state.entitlements };
  },
  parseDatabaseLimitError: () => null,
}));

vi.mock("@/lib/ai/agent", () => ({
  executeAgent: (...args: unknown[]) => state.executeAgentMock(...args),
}));

beforeEach(() => {
  state.authenticated = true;
  state.entitlements = makeEntitlements("studio");
  state.pipelineCount = 1;
  state.businessProfileRow = {
    id: "bp-1",
    workspace_id: UUIDS.workspace,
    user_id: UUIDS.user,
    business_name: "Meridian Advisory",
    business_model: "hybrid",
    org_size: "sme",
    industry_category: "custom",
    custom_industry: "Fractional Executive Coaching",
    products_summary: "Executive retainers and sprint workshops",
    ideal_customer_profiles: [],
    target_markets: ["United Kingdom", "European Union"],
    value_propositions: ["Hands-on board prep"],
    typical_deal_min: 2000,
    typical_deal_max: 25000,
    typical_deal_currency: "EUR",
    sales_objectives: ["Annual retainers"],
    brand_tone: "consultative",
    brand_guidelines: null,
    default_currency: "EUR",
    operating_currencies: ["EUR", "GBP", "USD"],
    timezone: "Europe/London",
    date_format: "DD MMM YYYY",
    default_country: "United Kingdom",
    custom_field_definitions: [],
    created_at: "2026-03-01T00:00:00.000Z",
    updated_at: "2026-03-01T00:00:00.000Z",
  };
  state.lastInserted = [];
  state.lastUpdated = [];
  state.executeAgentMock.mockReset();
});

describe("Vanessa Universal Sales OS actions, entitlements, and security", () => {
  it("saves universal Business Profile across custom industries, business models, and operating currencies", async () => {
    const { upsertBusinessProfile } = await import("@/actions/business-profile");
    const res = await upsertBusinessProfile({
      business_name: "Atelier Nord",
      business_model: "d2c",
      org_size: "startup",
      industry_category: "custom",
      custom_industry: "Architectural Lighting",
      products_summary: "Bespoke pendant fixtures",
      ideal_customer_profiles: [
        { name: "Interior Designers", segment: "Residential Luxury", painPoints: ["Lead times"] },
      ],
      target_markets: ["France", "Nordics"],
      value_propositions: ["Made-to-order brass"],
      typical_deal_currency: "EUR",
      sales_objectives: ["Trade partnerships"],
      brand_tone: "warm_editorial",
      default_currency: "EUR",
      operating_currencies: ["SEK", "GBP"],
      timezone: "Europe/Paris",
      date_format: "DD/MM/YYYY",
      default_country: "France",
      custom_field_definitions: [],
    });

    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.custom_industry).toBe("Architectural Lighting");
      expect(res.data.operating_currencies).toEqual(["EUR", "SEK", "GBP"]);
    }
  });

  it("creates and updates multi-currency Products & Services Catalogue items", async () => {
    const { createCatalogItem, updateCatalogItem, deleteCatalogItem } = await import("@/actions/catalog");
    const created = await createCatalogItem({
      name: "Bespoke Lighting Audit",
      item_type: "service",
      unit_price: 1850,
      currency: "GBP",
      billing_interval: "one_time",
      target_segments: ["Architects"],
      key_benefits: ["Energy compliance report"],
      objection_responses: [{ objection: "Too pricey", response: "Includes CAD overlay." }],
      is_active: true,
    });

    expect(created.success).toBe(true);
    if (created.success) {
      expect(created.data.currency).toBe("GBP");
    }

    const edited = await updateCatalogItem(UUIDS.catalog, { name: "Updated offering", unit_price: 2000 });
    expect(edited.success).toBe(true);
    const archived = await deleteCatalogItem(UUIDS.catalog);
    expect(archived.success).toBe(true);
  });

  it("allows 1 pipeline on Free, blocks creating a 2nd pipeline, and allows Studio+ multi-pipeline + B2C deals + Kanban move", async () => {
    const { createPipeline, createDeal, moveDealStage } = await import("@/actions/pipelines");

    state.entitlements = makeEntitlements("free");
    state.pipelineCount = 1;
    const blocked = await createPipeline({ name: "B2C Renewals", default_currency: "EUR" });
    expect(blocked.success).toBe(false);
    if (!blocked.success) {
      expect(blocked.code).toBe("PLAN_UPGRADE_REQUIRED");
    }

    state.entitlements = makeEntitlements("studio");
    const allowed = await createPipeline({
      name: "B2C Coaching",
      default_currency: "EUR",
      sales_objective: "Convert inbound leads into quarterly cohorts",
    });
    expect(allowed.success).toBe(true);

    // Individual B2C deal without requiring company_id
    const b2cDeal = await createDeal({
      pipeline_id: UUIDS.pipeline,
      stage_id: UUIDS.stageOpen,
      company_id: null,
      contact_id: UUIDS.customer,
      title: "Individual Executive Sprint",
      amount: 4500,
      currency: "EUR",
    });
    expect(b2cDeal.success).toBe(true);

    const invalidCurrency = await createDeal({
      pipeline_id: UUIDS.pipeline, stage_id: UUIDS.stageOpen, title: "Mixed currency deal",
      amount: 0, currency: "EUR", catalog_items: [{ item_name: "Service", quantity: 1, unit_price: 100, currency: "GBP" }],
    });
    expect(invalidCurrency.success).toBe(false);
    // Move deal stage to Closed Won persists stage + probability + status
    const moved = await moveDealStage({
      dealId: UUIDS.deal,
      stageId: UUIDS.stageWon,
    });
    expect(moved.success).toBe(true);
    if (moved.success) {
      expect(moved.data.status).toBe("won");
      expect(moved.data.probability).toBe(100);
    }
  });

  it("gates Ask Vanessa, Deal Autopsy, Matchmaker, Simulator, and Playbooks on Free and executes on Studio+ with Business Profile context", async () => {
    const {
      askVanessa,
      runDealAutopsy,
      runOpportunityMatchmaker,
      runSalesSimulatorTurn,
      createPlaybook,
    } = await import("@/actions/intelligence");

    // Free plan blocked cleanly
    state.entitlements = makeEntitlements("free");
    const freeAsk = await askVanessa("Which deals need attention this week?");
    expect(freeAsk.success).toBe(false);
    if (!freeAsk.success) expect(freeAsk.code).toBe("PLAN_UPGRADE_REQUIRED");

    const freeAutopsy = await runDealAutopsy(UUIDS.deal);
    expect(freeAutopsy.success).toBe(false);

    const freeMatch = await runOpportunityMatchmaker({ entityType: "company", id: UUIDS.company });
    expect(freeMatch.success).toBe(false);

    const freeSim = await runSalesSimulatorTurn({
      scenario: "Discovery",
      buyerPersona: "CFO",
      history: [],
      sellerMessage: "Hello",
    });
    expect(freeSim.success).toBe(false);

    const freePlaybook = await createPlaybook({ title: "Inbound Discovery" });
    expect(freePlaybook.success).toBe(false);

    // Studio+ executes with Business Profile context injected
    state.entitlements = makeEntitlements("studio");
    state.executeAgentMock.mockResolvedValueOnce({
      data: {
        answer: "One lost EUR deal has an open Q3 follow-up window.",
        verified_facts: [
          "Private Wealth Coaching Package is marked lost at EUR 3,200.",
        ],
        ai_inferences: [
          "Timing shift suggests re-engaging two weeks before Q3.",
        ],
        citations: [
          {
            entity_type: "deal",
            id: UUIDS.deal,
            label: "Private Wealth Coaching Package",
            href: `/deals/${UUIDS.deal}`,
          },
        ],
        suggested_follow_up_questions: ["Draft a Q3 check-in note"],
        confidence: 88,
      },
      audit: { errorMessage: null },
    });

    const studioAsk = await askVanessa("What happened with Private Wealth Coaching?");
    expect(studioAsk.success).toBe(true);
    if (studioAsk.success) {
      expect(studioAsk.data.citations[0]?.href).toBe(`/deals/${UUIDS.deal}`);
      expect(studioAsk.data.ai_inferences[0]).toContain("Q3");
    }
    expect(state.executeAgentMock).toHaveBeenCalledTimes(1);
    const callArgs = state.executeAgentMock.mock.calls[0]?.[0] as {
      systemPrompt: string;
      userMessage: string;
    };
    expect(callArgs.systemPrompt).toContain("Meridian Advisory");
    expect(callArgs.systemPrompt).toContain("Advisory Retainer");
  });

  it("enforces auth, Studio+ entitlement, and formula-injection sanitization on GET /api/export", async () => {
    const { GET } = await import("@/app/api/export/route");

    state.authenticated = false;
    const unauthRes = await GET(new NextRequest("http://localhost:3000/api/export?entity=companies"));
    expect(unauthRes.status).toBe(401);

    state.authenticated = true;
    state.entitlements = makeEntitlements("free");
    const freeRes = await GET(new NextRequest("http://localhost:3000/api/export?entity=companies"));
    expect(freeRes.status).toBe(403);

    state.entitlements = makeEntitlements("studio");
    const studioRes = await GET(new NextRequest("http://localhost:3000/api/export?entity=companies"));
    expect(studioRes.status).toBe(200);
    expect(studioRes.headers.get("content-type")).toContain("text/csv");
    const body = await studioRes.text();
    // Formula prefix "=" must be neutralized with leading single quote
    expect(body).toContain("'=MaliciousFormulaCo");
    expect(body).toContain("GBP");
  });
});
