import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_PLANS, resolveEffectiveEntitlements, type WorkspaceEntitlements } from "@/lib/billing/plans";
import { resetMemoryRateLimits } from "@/lib/auth/rate-limit";

const mockRedirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});

const mockRevalidatePath = vi.fn();
const mockHeaders = vi.fn(async () => new Headers({ "x-forwarded-for": "203.0.113.10" }));
const mockSignUp = vi.fn();
const mockSignInWithPassword = vi.fn();
const mockCallClaude = vi.fn();

const mockState = {
  user: {
    id: "11111111-1111-4111-8111-111111111111",
    email: "founder-trial@example.com",
    email_confirmed_at: "2026-01-01T00:00:00Z",
    user_metadata: { full_name: "Alex Rivera" },
  },
  entitlements: null as unknown as WorkspaceEntitlements,
  consumeQuotaResult: {
    allowed: true,
    actionsUsed: 1,
    monthlyAllowance: 15,
    planId: "free" as const,
    periodEnd: "2026-05-01T00:00:00.000Z",
  },
  companyInsertResult: {
    data: { id: "comp-1", name: "Acme Freight" },
    error: null as { message: string } | null,
  },
  contactInsertResult: {
    data: { id: "cont-1", first_name: "Sam" },
    error: null as { message: string } | null,
  },
  companyLookup: {
    id: "comp-1",
    user_id: "11111111-1111-4111-8111-111111111111",
    name: "Acme Freight",
    company_type: "fedex_linehaul",
    ai_relationship_score: 45,
  },
  interactionsLookup: [] as unknown[],
  interactionInsert: {
    id: "int-1",
    user_id: "11111111-1111-4111-8111-111111111111",
    company_id: "comp-1",
  },
  rpcCalls: [] as Array<{ fn: string; args: unknown }>,
  adminPlanUpdateResult: {
    data: {
      id: "studio",
      name: "Studio",
      tagline: "Updated tagline",
      price_monthly_cents: 5900,
      seat_limit: 5,
      max_companies: 750,
      max_contacts: 3000,
      monthly_ai_actions: 500,
      features: DEFAULT_PLANS.studio.features,
      is_active: true,
      sort_order: 2,
    },
    error: null as { message: string } | null,
  },
  adminSubUpdateError: null as { message: string } | null,
  auditInserts: [] as Array<{ table: string; payload: unknown }>,
};

function makeFreeEntitlements(overrides: Partial<WorkspaceEntitlements> = {}): WorkspaceEntitlements {
  const base = resolveEffectiveEntitlements({
    workspaceId: "22222222-2222-4222-8222-222222222222",
    workspaceName: "Alex's Workspace",
    onboardingCompleted: false,
    plan: DEFAULT_PLANS.free,
    subscription: {
      workspace_id: "22222222-2222-4222-8222-222222222222",
      plan_id: "free",
      status: "active",
      is_complimentary: false,
      complimentary_reason: null,
      custom_seat_limit: null,
      custom_max_companies: null,
      custom_max_contacts: null,
      custom_monthly_ai_actions: null,
      feature_overrides: {},
      payment_gateway_status: "unconfigured",
      current_period_start: "2026-04-01T00:00:00.000Z",
      current_period_end: "2026-05-01T00:00:00.000Z",
      ai_actions_used: 0,
    },
    usage: { companiesCount: 0, contactsCount: 0, seatsUsed: 1 },
  });
  return { ...base, ...overrides };
}

function createQueryChain(table: string) {
  const chain: Record<string, unknown> = {
    select: () => chain,
    insert: (payload: unknown) => {
      if (table === "workspace_audit_logs" || table === "admin_audit_logs") {
        mockState.auditInserts.push({ table, payload });
      }
      return chain;
    },
    update: () => chain,
    delete: () => chain,
    eq: () => chain,
    neq: () => chain,
    in: () => chain,
    or: () => chain,
    order: () => chain,
    ilike: () => chain,
    range: () => chain,
    limit: () => chain,
    single: async () => {
      if (table === "companies") return mockState.companyInsertResult;
      if (table === "contacts") return mockState.contactInsertResult;
      if (table === "interactions") return { data: mockState.interactionInsert, error: null };
      if (table === "subscription_plans") return mockState.adminPlanUpdateResult;
      return { data: { id: "row-1" }, error: null };
    },
    maybeSingle: async () => {
      if (table === "companies") return { data: mockState.companyLookup, error: null };
      if (table === "founder_admins") return { data: mockState.user.id === "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" ? { id: "founder-row" } : null, error: null };
      return { data: null, error: null };
    },
    then: (resolve: (value: unknown) => unknown) => {
      if (table === "interactions") {
        return Promise.resolve(resolve({ data: mockState.interactionsLookup, error: null }));
      }
      if (table === "action_items" || table === "promises" || table === "emails") {
        return Promise.resolve(resolve({ data: [], error: null }));
      }
      if (table === "workspaces" || table === "workspace_subscriptions" || table === "workspace_members" || table === "admin_audit_logs") {
        if (table === "workspace_subscriptions" && mockState.adminSubUpdateError) {
          return Promise.resolve(resolve({ data: null, error: mockState.adminSubUpdateError }));
        }
        return Promise.resolve(resolve({ data: [], count: 0, error: null }));
      }
      if (table === "subscription_plans") {
        return Promise.resolve(
          resolve({
            data: Object.values(DEFAULT_PLANS).map((p) => ({
              id: p.id,
              name: p.name,
              tagline: p.tagline,
              price_monthly_cents: p.priceMonthlyCents,
              seat_limit: p.seatLimit,
              max_companies: p.maxCompanies,
              max_contacts: p.maxContacts,
              monthly_ai_actions: p.monthlyAiActions,
              features: p.features,
              is_active: p.isActive,
              sort_order: p.sortOrder,
            })),
            error: null,
          })
        );
      }
      return Promise.resolve(resolve({ data: [], error: null }));
    },
  };
  return chain;
}

const fakeSupabaseClient = {
  auth: {
    signUp: mockSignUp,
    signInWithPassword: mockSignInWithPassword,
  },
  from: (table: string) => createQueryChain(table),
};

const fakeAdminClient = {
  auth: {
    admin: {
      listUsers: async () => ({ data: { users: [mockState.user] } }),
    },
  },
  from: (table: string) => createQueryChain(table),
  rpc: async (fn: string, args: unknown) => {
    mockState.rpcCalls.push({ fn, args });
    if (fn === "provision_user_workspace") {
      return { data: "22222222-2222-4222-8222-222222222222", error: null };
    }
    if (fn === "check_rate_limit") {
      return { data: true, error: null };
    }
    if (fn === "get_admin_workspace_usage_counts") {
      return { data: [], error: null };
    }
    return { data: null, error: null };
  },
};

vi.mock("next/navigation", () => ({
  redirect: (url: string) => mockRedirect(url),
}));

vi.mock("next/cache", () => ({
  revalidatePath: (path: string) => mockRevalidatePath(path),
}));

vi.mock("next/headers", () => ({
  headers: () => mockHeaders(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => fakeSupabaseClient,
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => fakeAdminClient,
}));

vi.mock("@/lib/auth/require-user", () => ({
  requireAuthenticatedUser: async () => ({
    supabase: fakeSupabaseClient,
    user: mockState.user,
  }),
}));

vi.mock("@/lib/ai/claude", () => ({
  callClaude: (opts: unknown) => mockCallClaude(opts),
}));

vi.mock("@/lib/billing/entitlements", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/billing/entitlements")>();
  return {
    ...actual,
    ensureWorkspaceProvisioned: vi.fn(async (userId: string, email: string, fullName?: string | null) => {
      mockState.rpcCalls.push({
        fn: "provision_user_workspace",
        args: { p_user_id: userId, p_email: email, p_full_name: fullName ?? null },
      });
      return "22222222-2222-4222-8222-222222222222";
    }),
    getWorkspaceEntitlements: vi.fn(async () => mockState.entitlements),
    requireFeatureEntitlement: vi.fn(async (_supabase, _userId, feature: string) => {
      const ent = mockState.entitlements;
      if ((ent.features as Record<string, boolean>)[feature]) {
        return { allowed: true as const, entitlements: ent };
      }
      return {
        allowed: false as const,
        entitlements: ent,
        requiredPlan: "studio" as const,
        error: `Upgrade required for ${feature}`,
      };
    }),
    checkWorkspaceResourceLimit: vi.fn(async (_supabase, _userId, resource, addingCount = 1) => {
      const ent = mockState.entitlements;
      const current =
        resource === "companies"
          ? ent.usage.companiesCount
          : resource === "contacts"
            ? ent.usage.contactsCount
            : ent.usage.seatsUsed;
      const limit =
        resource === "companies"
          ? ent.maxCompanies
          : resource === "contacts"
            ? ent.maxContacts
            : ent.seatLimit;
      if (limit !== null && current + addingCount > limit) {
        return {
          allowed: false as const,
          entitlements: ent,
          error: `Your ${ent.planName} plan includes up to ${limit} ${resource} (${current}/${limit} used).`,
        };
      }
      return { allowed: true as const, entitlements: ent };
    }),
    consumeAiActionQuota: vi.fn(async () => mockState.consumeQuotaResult),
    refundAiActionQuota: vi.fn(async () => {
      mockState.rpcCalls.push({ fn: "refund_ai_action", args: { amount: 1 } });
    }),
  };
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NODE_ENV", "test");
  resetMemoryRateLimits();
  vi.stubEnv("VANESSA_PRIVATE_OWNER_MODE", "false");
  vi.stubEnv("VANESSA_ALLOW_SIGNUP", "true");
  vi.stubEnv("VANESSA_APP_URL", "https://vanessa.example.com");
  vi.stubEnv("VANESSA_FOUNDER_EMAILS", "superfounder@example.com");

  mockState.user = {
    id: "11111111-1111-4111-8111-111111111111",
    email: "newuser@example.com",
    email_confirmed_at: "2026-01-01T00:00:00Z",
    user_metadata: { full_name: "Alex Rivera" },
  };
  mockState.entitlements = makeFreeEntitlements();
  mockState.consumeQuotaResult = {
    allowed: true,
    actionsUsed: 1,
    monthlyAllowance: 15,
    planId: "free",
    periodEnd: "2026-05-01T00:00:00.000Z",
  };
  mockState.companyInsertResult = { data: { id: "comp-1", name: "Acme Freight" }, error: null };
  mockState.contactInsertResult = { data: { id: "cont-1", first_name: "Sam" }, error: null };
  mockState.rpcCalls = [];
  mockState.auditInserts = [];
  mockState.adminSubUpdateError = null;
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Freemium SaaS End-to-End Flows", () => {
  it("provisions newly registered users onto Free plan without card details and blocks bots/rate limits", async () => {
    const { createWorkspace } = await import("@/actions/auth");

    // 1. Honeypot triggered -> rejected cleanly
    const botForm = new FormData();
    botForm.set("name", "Bot");
    botForm.set("email", "bot@example.com");
    botForm.set("password", "VeryStrongPass123!");
    botForm.set("company_website", "https://spam.invalid");
    await expect(createWorkspace(botForm)).rejects.toThrow("NEXT_REDIRECT:/signup?status=invalid");
    expect(mockSignUp).not.toHaveBeenCalled();

    // 2. Weak password -> rejected cleanly
    const weakForm = new FormData();
    weakForm.set("name", "Alex");
    weakForm.set("email", "alex@example.com");
    weakForm.set("password", "short");
    await expect(createWorkspace(weakForm)).rejects.toThrow("NEXT_REDIRECT:/signup?status=invalid");

    // 3. Valid signup -> auto-provisions Free workspace and sends to /onboarding
    mockSignUp.mockResolvedValueOnce({
      data: { user: { id: "new-user-1", email: "alex@example.com", email_confirmed_at: "2026-01-01" }, session: { access_token: "tok" } },
      error: null,
    });
    const validForm = new FormData();
    validForm.set("name", "Alex Rivera");
    validForm.set("email", "alex@example.com");
    validForm.set("password", "SecurePassword!2026");
    await expect(createWorkspace(validForm)).rejects.toThrow("NEXT_REDIRECT:/onboarding");

    expect(mockState.rpcCalls.some((c) => c.fn === "provision_user_workspace")).toBe(true);

    // 4. Rate limiting triggers after 4 signup attempts for same email
    for (let i = 0; i < 4; i++) {
      mockSignUp.mockResolvedValueOnce({
        data: { user: { id: "new-user-2" }, session: null },
        error: null,
      });
      const form = new FormData();
      form.set("name", "Repeat");
      form.set("email", "repeat@example.com");
      form.set("password", "SecurePassword!2026");
      await expect(createWorkspace(form)).rejects.toThrow("NEXT_REDIRECT:/login?status=sent");
    }
    const blockedForm = new FormData();
    blockedForm.set("name", "Repeat");
    blockedForm.set("email", "repeat@example.com");
    blockedForm.set("password", "SecurePassword!2026");
    await expect(createWorkspace(blockedForm)).rejects.toThrow("NEXT_REDIRECT:/signup?status=rate_limited");
  });

  it("completes onboarding on the Free plan and creates an optional starter company", async () => {
    const { completeOnboarding } = await import("@/actions/onboarding");
    const res = await completeOnboarding({
      workspaceName: "Rivera Freight Ops",
      role: "Founder",
      teamSize: "Just me",
      firstCompanyName: "Midwest Linehaul",
      firstCompanyType: "fedex_linehaul",
    });

    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.workspaceId).toBe("22222222-2222-4222-8222-222222222222");
      expect(res.data.createdCompanyId).toBe("comp-1");
    }
    expect(mockState.auditInserts.some((a) => a.table === "workspace_audit_logs")).toBe(true);
  });

  it("enforces Free plan CRM record limits (50 companies, 100 contacts) in app + DB trigger parsing", async () => {
    const { createCompany } = await import("@/actions/companies");
    const { createContact } = await import("@/actions/contacts");

    // Pre-check at 50 companies
    mockState.entitlements = makeFreeEntitlements({
      usage: { companiesCount: 50, contactsCount: 20, seatsUsed: 1 },
    });
    const blockedCompany = await createCompany({ name: "Company #51", company_type: "other" });
    expect(blockedCompany.success).toBe(false);
    if (!blockedCompany.success) {
      expect(blockedCompany.code).toBe("PLAN_LIMIT_EXCEEDED");
    }

    // DB trigger exception fallback if concurrent request bypassed pre-check
    mockState.entitlements = makeFreeEntitlements({
      usage: { companiesCount: 49, contactsCount: 20, seatsUsed: 1 },
    });
    mockState.companyInsertResult = {
      data: null as never,
      error: { message: "PLAN_LIMIT_EXCEEDED:company_limit:50" },
    };
    const triggerBlocked = await createCompany({ name: "Race Condition Co", company_type: "other" });
    expect(triggerBlocked.success).toBe(false);
    if (!triggerBlocked.success) {
      expect(triggerBlocked.code).toBe("PLAN_LIMIT_EXCEEDED");
      expect(triggerBlocked.error).toContain("50 active companies");
    }

    // Pre-check at 100 contacts
    mockState.entitlements = makeFreeEntitlements({
      usage: { companiesCount: 10, contactsCount: 100, seatsUsed: 1 },
    });
    const blockedContact = await createContact({ first_name: "Contact #101" });
    expect(blockedContact.success).toBe(false);
    if (!blockedContact.success) {
      expect(blockedContact.code).toBe("PLAN_LIMIT_EXCEEDED");
    }
  });

  it("enforces monthly AI quota in executeAgent and refunds quota on provider API failure", async () => {
    const { executeAgent } = await import("@/lib/ai/agent");
    const { callProcessingResultSchema } = await import("@/lib/ai/schemas/call-processing");

    // 1. Quota exhausted -> refuses to call Gemini
    mockState.consumeQuotaResult = {
      allowed: false,
      actionsUsed: 15,
      monthlyAllowance: 15,
      planId: "free",
      periodEnd: "2026-05-01T00:00:00.000Z",
    };

    const blocked = await executeAgent({
      promptId: "call-processing",
      systemPrompt: "sys",
      userMessage: "transcript",
      outputSchema: callProcessingResultSchema,
      userId: mockState.user.id,
    });
    expect(blocked.data).toBeNull();
    expect(blocked.audit.status).toBe("rate_limited");
    expect(mockCallClaude).not.toHaveBeenCalled();

    // 2. Quota available, provider throws -> refunds 1 action
    mockState.consumeQuotaResult = {
      allowed: true,
      actionsUsed: 4,
      monthlyAllowance: 15,
      planId: "free",
      periodEnd: "2026-05-01T00:00:00.000Z",
    };
    mockCallClaude.mockRejectedValueOnce(new Error("Upstream Gemini 503"));

    const failed = await executeAgent({
      promptId: "call-processing",
      systemPrompt: "sys",
      userMessage: "transcript",
      outputSchema: callProcessingResultSchema,
      userId: mockState.user.id,
    });
    expect(failed.audit.status).toBe("api_error");
    expect(mockState.rpcCalls.some((c) => c.fn === "refund_ai_action")).toBe(true);
  });

  it("blocks unauthorized premium features on the Free plan across all gated server actions", async () => {
    mockState.entitlements = makeFreeEntitlements();

    const { generateDailyBrief } = await import("@/actions/daily-brief");
    const { researchCompany, getPreCallBrief } = await import("@/actions/lead-intelligence");
    const { getCoachingDashboard } = await import("@/actions/coaching");
    const { parseImportFile } = await import("@/actions/import");
    const { approveAndQueueEmail, generateEmailDraft } = await import("@/actions/email");
    const { getMemoryInsights } = await import("@/actions/memory");
    const { getDealRescue } = await import("@/actions/sales-signals");
    const { inviteWorkspaceMember, getWorkspaceGovernanceData } = await import("@/actions/billing");

    const csvForm = new FormData();
    csvForm.set("file", new File(["name\nAcme"], "leads.csv", { type: "text/csv" }));

    const results = await Promise.all([
      generateDailyBrief(),
      researchCompany("33333333-3333-4333-8333-333333333333"),
      getPreCallBrief("33333333-3333-4333-8333-333333333333"),
      getCoachingDashboard(),
      parseImportFile(csvForm),
      generateEmailDraft({
        company_id: "33333333-3333-4333-8333-333333333333",
        email_type: "introduction",
      }),
      approveAndQueueEmail("44444444-4444-4444-8444-444444444444"),
      getMemoryInsights(),
      getDealRescue(),
      inviteWorkspaceMember({ email: "teammate@example.com", role: "member" }),
      getWorkspaceGovernanceData(),
    ]);

    for (const res of results) {
      expect(res.success).toBe(false);
      if (!res.success) {
        expect(["PLAN_UPGRADE_REQUIRED", "FORBIDDEN"]).toContain(res.code);
      }
    }
    expect(mockCallClaude).not.toHaveBeenCalled();
  });

  it("runs Stage 3a call analysis on Free plan while skipping paid email & coaching stages", async () => {
    mockState.entitlements = makeFreeEntitlements();
    mockCallClaude.mockResolvedValueOnce({
      text: JSON.stringify({
        summary: "Good introductory call about hiring drivers.",
        crm_notes: "Hiring 3 drivers next month.",
        outcome: "interested",
        sentiment: "positive",
        interest_level: 8,
        pain_points: ["Driver turnover"],
        buying_signals: ["Asked about pricing"],
        objections: [],
        promises_made: ["Send rate sheet"],
        promises_received: [],
        key_quotes: [],
        company_updates: {},
        contact_updates: {},
        action_items: [
          { title: "Follow up Tuesday", description: "Send summary", action_type: "follow_up_call", priority: 2 },
        ],
        confidence: 88,
      }),
      model: "gemini-2.5-flash",
      promptTokens: 300,
      completionTokens: 180,
    });

    const { processCallPipeline } = await import("@/lib/process/universal-processor");
    const result = await processCallPipeline(fakeSupabaseClient as never, mockState.user.id, {
      company_id: "33333333-3333-4333-8333-333333333333",
      transcript: "Rep: Hi! Owner: We need 3 new drivers next month.",
      channel: "call",
    });

    expect(mockCallClaude).toHaveBeenCalledTimes(1);
    expect(result.stages.find((s) => s.stage === "call_analysis")?.status).toBe("success");
    expect(result.stages.find((s) => s.stage === "email")?.status).toBe("skipped");
    expect(result.stages.find((s) => s.stage === "coaching")?.status).toBe("skipped");
  });

  it("restricts Super Admin endpoints strictly to authorized founders", async () => {
    const {
      getSuperAdminDashboardData,
      updateSubscriptionPlan,
      updateWorkspaceSubscriptionAdmin,
    } = await import("@/actions/admin");

    // 1. Regular user is denied with FORBIDDEN
    mockState.user.email = "regular-user@example.com";
    const deniedDash = await getSuperAdminDashboardData();
    const deniedPlan = await updateSubscriptionPlan({
      id: "studio",
      name: "Studio",
      tagline: "Hacked",
      priceMonthlyCents: 1,
      seatLimit: 99,
      maxCompanies: 999,
      maxContacts: 999,
      monthlyAiActions: 9999,
      isActive: true,
      features: DEFAULT_PLANS.studio.features,
    });
    expect(deniedDash.success).toBe(false);
    expect(deniedPlan.success).toBe(false);
    if (!deniedDash.success) expect(deniedDash.code).toBe("FORBIDDEN");
    if (!deniedPlan.success) expect(deniedPlan.code).toBe("FORBIDDEN");

    // 2. Authorized founder succeeds and writes admin audit log
    mockState.user.email = "superfounder@example.com";
    mockState.user.id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const allowedDash = await getSuperAdminDashboardData();
    expect(allowedDash.success).toBe(true);

    const allowedPlan = await updateSubscriptionPlan({
      id: "studio",
      name: "Studio",
      tagline: "Updated tagline",
      priceMonthlyCents: 5900,
      seatLimit: 5,
      maxCompanies: 750,
      maxContacts: 3000,
      monthlyAiActions: 500,
      isActive: true,
      features: DEFAULT_PLANS.studio.features,
    });
    expect(allowedPlan.success).toBe(true);

    const compGrant = await updateWorkspaceSubscriptionAdmin({
      workspaceId: "22222222-2222-4222-8222-222222222222",
      planId: "scale",
      status: "active",
      isComplimentary: true,
      complimentaryReason: "Beta advisory partner",
      customMonthlyAiActions: 15000,
    });
    expect(compGrant.success).toBe(true);
    expect(mockState.auditInserts.some((a) => a.table === "admin_audit_logs")).toBe(true);
  });
});
