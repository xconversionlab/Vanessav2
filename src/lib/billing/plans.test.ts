import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ALL_FEATURE_KEYS,
  DEFAULT_PLANS,
  formatPriceMonthly,
  hasFeature,
  isPaymentGatewayConfigured,
  minimumPlanForFeature,
  resolveEffectiveEntitlements,
  type WorkspaceSubscriptionRowLike,
} from "./plans";

afterEach(() => vi.unstubAllEnvs());

function makeSub(overrides: Partial<WorkspaceSubscriptionRowLike> = {}): WorkspaceSubscriptionRowLike {
  return {
    workspace_id: "00000000-0000-0000-0000-000000000001",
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
    current_period_start: "2026-03-01T00:00:00.000Z",
    current_period_end: "2026-04-01T00:00:00.000Z",
    ai_actions_used: 9,
    ...overrides,
  };
}

describe("Freemium SaaS plans & entitlement resolution", () => {
  it("configures the 4 expected subscription tiers and Free plan limits", () => {
    expect(DEFAULT_PLANS.free.priceMonthlyCents).toBe(0);
    expect(DEFAULT_PLANS.free.seatLimit).toBe(1);
    expect(DEFAULT_PLANS.free.maxCompanies).toBe(50);
    expect(DEFAULT_PLANS.free.maxContacts).toBe(100);
    expect(DEFAULT_PLANS.free.monthlyAiActions).toBe(15);

    expect(DEFAULT_PLANS.studio.priceMonthlyCents).toBe(4900);
    expect(DEFAULT_PLANS.team.priceMonthlyCents).toBe(14900);
    expect(DEFAULT_PLANS.scale.priceMonthlyCents).toBe(39900);
    expect(DEFAULT_PLANS.scale.maxCompanies).toBeNull();
    expect(DEFAULT_PLANS.scale.maxContacts).toBeNull();

    for (const key of ALL_FEATURE_KEYS) {
      expect(DEFAULT_PLANS.free.features[key]).toBe(false);
      expect(DEFAULT_PLANS.scale.features[key]).toBe(true);
    }

    expect(formatPriceMonthly(0)).toBe("$0");
    expect(formatPriceMonthly(4900)).toBe("$49");
    expect(formatPriceMonthly(14900)).toBe("$149");
    expect(formatPriceMonthly(39900)).toBe("$399");
  });

  it("assigns features to Studio, Team, and Scale cleanly", () => {
    expect(minimumPlanForFeature("ai_daily_brief", Object.values(DEFAULT_PLANS)).id).toBe("studio");
    expect(minimumPlanForFeature("coaching_intelligence", Object.values(DEFAULT_PLANS)).id).toBe("studio");
    expect(minimumPlanForFeature("email_automation", Object.values(DEFAULT_PLANS)).id).toBe("team");
    expect(minimumPlanForFeature("team_collaboration", Object.values(DEFAULT_PLANS)).id).toBe("team");
    expect(minimumPlanForFeature("admin_controls", Object.values(DEFAULT_PLANS)).id).toBe("scale");
    expect(minimumPlanForFeature("commercial_proposals", Object.values(DEFAULT_PLANS)).id).toBe("studio");
    expect(minimumPlanForFeature("retention_intelligence", Object.values(DEFAULT_PLANS)).id).toBe("studio");
    expect(minimumPlanForFeature("revenue_forecasting", Object.values(DEFAULT_PLANS)).id).toBe("studio");
    expect(minimumPlanForFeature("workflow_automation", Object.values(DEFAULT_PLANS)).id).toBe("team");
  });

  it("resets AI usage automatically when the billing period rolls over", () => {
    const activePeriod = resolveEffectiveEntitlements({
      workspaceId: "ws-1",
      workspaceName: "Acme Logistics",
      onboardingCompleted: true,
      plan: DEFAULT_PLANS.free,
      subscription: makeSub({ ai_actions_used: 15 }),
      usage: { companiesCount: 12, contactsCount: 25, seatsUsed: 1 },
      now: new Date("2026-03-20T12:00:00.000Z"),
    });
    expect(activePeriod.aiActionsUsed).toBe(15);
    expect(activePeriod.aiActionsRemaining).toBe(0);

    const rolledOver = resolveEffectiveEntitlements({
      workspaceId: "ws-1",
      workspaceName: "Acme Logistics",
      onboardingCompleted: true,
      plan: DEFAULT_PLANS.free,
      subscription: makeSub({ ai_actions_used: 15 }),
      usage: { companiesCount: 12, contactsCount: 25, seatsUsed: 1 },
      now: new Date("2026-04-01T00:00:01.000Z"),
    });
    expect(rolledOver.aiActionsUsed).toBe(0);
    expect(rolledOver.aiActionsRemaining).toBe(15);
    expect(rolledOver.periodStart).toBe("2026-04-01T00:00:00.000Z");
    expect(rolledOver.periodEnd).toBe("2026-05-01T00:00:00.000Z");
  });

  it("applies founder overrides and locks paid features when subscription is past_due/canceled", () => {
    const overridden = resolveEffectiveEntitlements({
      workspaceId: "ws-2",
      workspaceName: "Beta Carrier",
      onboardingCompleted: true,
      plan: DEFAULT_PLANS.free,
      subscription: makeSub({
        is_complimentary: true,
        complimentary_reason: "Design partner",
        custom_monthly_ai_actions: 75,
        custom_max_companies: 250,
        feature_overrides: { ai_daily_brief: true, coaching_intelligence: true },
      }),
      usage: { companiesCount: 10, contactsCount: 15, seatsUsed: 1 },
      now: new Date("2026-03-10T00:00:00.000Z"),
    });

    expect(overridden.isComplimentary).toBe(true);
    expect(overridden.monthlyAiActions).toBe(75);
    expect(overridden.maxCompanies).toBe(250);
    expect(hasFeature(overridden, "ai_daily_brief")).toBe(true);
    expect(hasFeature(overridden, "coaching_intelligence")).toBe(true);
    expect(hasFeature(overridden, "admin_controls")).toBe(false);

    const canceled = resolveEffectiveEntitlements({
      workspaceId: "ws-3",
      workspaceName: "Canceled Team",
      onboardingCompleted: true,
      plan: DEFAULT_PLANS.team,
      subscription: makeSub({ plan_id: "team", status: "canceled" }),
      usage: { companiesCount: 10, contactsCount: 15, seatsUsed: 2 },
      now: new Date("2026-03-10T00:00:00.000Z"),
    });
    expect(hasFeature(canceled, "ai_daily_brief")).toBe(false);
    expect(hasFeature(canceled, "email_automation")).toBe(false);
    expect(hasFeature(canceled, "team_collaboration")).toBe(false);
  });

  it("does not advertise checkout from environment flags alone", () => {
    vi.stubEnv("STRIPE_SECRET_KEY", undefined);
    vi.stubEnv("VANESSA_PAYMENT_GATEWAY_ENABLED", undefined);
    expect(isPaymentGatewayConfigured()).toBe(false);

    vi.stubEnv("VANESSA_PAYMENT_GATEWAY_ENABLED", "true");
    expect(isPaymentGatewayConfigured()).toBe(false);
  });
});
