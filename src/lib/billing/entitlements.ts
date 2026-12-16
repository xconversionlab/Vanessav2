import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  DEFAULT_PLANS,
  PLAN_ORDER,
  currentMonthBounds,
  hasFeature,
  isPilotPausedFeature,
  normalizeFeatureMap,
  normalizePlanId,
  resolveEffectiveEntitlements,
  type FeatureKey,
  type PlanId,
  type SubscriptionPlanRecord,
  type WorkspaceEntitlements,
  FEATURE_DEFINITIONS,
} from "./plans";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

function mapPlanRow(row: {
  id: string;
  name: string;
  tagline: string;
  price_monthly_cents: number;
  seat_limit: number;
  max_companies: number | null;
  max_contacts: number | null;
  monthly_ai_actions: number;
  features: unknown;
  is_active: boolean;
  sort_order: number;
}): SubscriptionPlanRecord {
  const id = normalizePlanId(row.id);
  return {
    id,
    name: row.name,
    tagline: row.tagline,
    priceMonthlyCents: row.price_monthly_cents,
    seatLimit: row.seat_limit,
    maxCompanies: row.max_companies,
    maxContacts: row.max_contacts,
    monthlyAiActions: row.monthly_ai_actions,
    features: normalizeFeatureMap(row.features, DEFAULT_PLANS[id].features),
    isActive: row.is_active,
    sortOrder: row.sort_order,
  };
}

/** Loads the 4 configurable plans from Supabase (with safe fallback to defaults if unconfigured). */
export async function getSubscriptionPlans(
  supabase?: SupabaseClient
): Promise<SubscriptionPlanRecord[]> {
  try {
    const client = supabase ?? createAdminClient();
    const { data, error } = await client
      .from("subscription_plans")
      .select("*")
      .order("sort_order", { ascending: true });

    if (!error && data && data.length > 0) {
      return data.map(mapPlanRow);
    }
  } catch {
    // Fallback below keeps public pricing usable before Supabase is configured.
  }

  return PLAN_ORDER.map((id) => DEFAULT_PLANS[id]);
}

/**
 * Idempotently guarantees a signed-in user has a workspace and a Free
 * subscription row without requiring payment details.
 */
export async function ensureWorkspaceProvisioned(
  userId: string,
  email: string,
  fullName?: string | null
): Promise<string | null> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("provision_user_workspace", {
      p_user_id: userId,
      p_email: email,
      p_full_name: fullName ?? null,
    });
    if (!error && typeof data === "string") {
      return data;
    }
  } catch {
    // If service role is not configured in preview/tests, fall through cleanly.
  }
  return null;
}

export async function getWorkspaceEntitlements(
  supabase: SupabaseClient,
  userId: string,
  userEmail?: string | null,
  fullName?: string | null
): Promise<WorkspaceEntitlements> {
  let { data: workspace } = await supabase
    .from("workspaces")
    .select("*")
    .eq("owner_user_id", userId)
    .maybeSingle();

  if (!workspace) {
    await ensureWorkspaceProvisioned(userId, userEmail ?? "", fullName ?? null);
    const retry = await supabase
      .from("workspaces")
      .select("*")
      .eq("owner_user_id", userId)
      .maybeSingle();
    workspace = retry.data;
  }

  // Also check if user is an active invited member of another workspace.
  if (!workspace) {
    const { data: membership } = await supabase
      .from("workspace_members")
      .select("workspace_id")
      .eq("user_id", userId)
      .eq("status", "active")
      .limit(1)
      .maybeSingle();

    if (membership?.workspace_id) {
      const { data: memberWs } = await supabase
        .from("workspaces")
        .select("*")
        .eq("id", membership.workspace_id)
        .maybeSingle();
      workspace = memberWs;
    }
  }

  if (!workspace) {
    const bounds = currentMonthBounds();
    return resolveEffectiveEntitlements({
      workspaceId: userId,
      workspaceName: "My Workspace",
      onboardingCompleted: true,
      plan: DEFAULT_PLANS.free,
      subscription: {
        workspace_id: userId,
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
        current_period_start: bounds.startIso,
        current_period_end: bounds.endIso,
        ai_actions_used: 0,
      },
      usage: { companiesCount: 0, contactsCount: 0, seatsUsed: 1 },
    });
  }

  const [
    { data: subscription },
    plans,
    { count: companiesCount },
    { count: contactsCount },
    { count: seatsUsed },
  ] = await Promise.all([
    supabase
      .from("workspace_subscriptions")
      .select("*")
      .eq("workspace_id", workspace.id)
      .maybeSingle(),
    getSubscriptionPlans(supabase),
    supabase
      .from("companies")
      .select("id", { count: "exact", head: true })
      .or(
        `workspace_id.eq.${workspace.id},and(workspace_id.is.null,user_id.eq.${workspace.owner_user_id})`
      )
      .eq("is_active", true),
    supabase
      .from("contacts")
      .select("id", { count: "exact", head: true })
      .or(
        `workspace_id.eq.${workspace.id},and(workspace_id.is.null,user_id.eq.${workspace.owner_user_id})`
      )
      .eq("is_active", true),
    supabase
      .from("workspace_members")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspace.id)
      .in("status", ["active", "invited"]),
  ]);

  const planId = normalizePlanId(subscription?.plan_id);
  const plan = plans.find((p) => p.id === planId) ?? DEFAULT_PLANS[planId];
  const bounds = currentMonthBounds();

  return resolveEffectiveEntitlements({
    workspaceId: workspace.id,
    workspaceName: workspace.name,
    onboardingCompleted: workspace.onboarding_completed,
    plan,
    subscription: subscription ?? {
      workspace_id: workspace.id,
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
      current_period_start: bounds.startIso,
      current_period_end: bounds.endIso,
      ai_actions_used: 0,
    },
    usage: {
      companiesCount: companiesCount ?? 0,
      contactsCount: contactsCount ?? 0,
      seatsUsed: Math.max(1, seatsUsed ?? 1),
    },
  });
}

export async function requireFeatureEntitlement(
  supabase: SupabaseClient,
  userId: string,
  feature: FeatureKey
): Promise<
  | { allowed: true; entitlements: WorkspaceEntitlements }
  | {
      allowed: false;
      entitlements: WorkspaceEntitlements;
      error: string;
      requiredPlan: PlanId;
    }
> {
  const entitlements = await getWorkspaceEntitlements(supabase, userId);
  if (hasFeature(entitlements, feature)) {
    return { allowed: true, entitlements };
  }
  const def = FEATURE_DEFINITIONS[feature];
  if (isPilotPausedFeature(feature)) return { allowed: false, entitlements, requiredPlan: def.minimumPlan, error: `${def.label} is temporarily paused during the private pilot; changing plans will not unlock it.` };
  const minLabel = DEFAULT_PLANS[def.minimumPlan].name;
  return {
    allowed: false,
    entitlements,
    requiredPlan: def.minimumPlan,
    error: `${def.label} requires the ${minLabel} plan or higher. Upgrade in Plan & Usage to unlock it.`,
  };
}

export async function checkWorkspaceResourceLimit(
  supabase: SupabaseClient,
  userId: string,
  resource: "companies" | "contacts" | "seats",
  addingCount: number = 1
): Promise<
  | { allowed: true; entitlements: WorkspaceEntitlements }
  | { allowed: false; entitlements: WorkspaceEntitlements; error: string }
> {
  const entitlements = await getWorkspaceEntitlements(supabase, userId);
  const current =
    resource === "companies"
      ? entitlements.usage.companiesCount
      : resource === "contacts"
        ? entitlements.usage.contactsCount
        : entitlements.usage.seatsUsed;
  const limit =
    resource === "companies"
      ? entitlements.maxCompanies
      : resource === "contacts"
        ? entitlements.maxContacts
        : entitlements.seatLimit;

  if (limit !== null && current + addingCount > limit) {
    return {
      allowed: false,
      entitlements,
      error: `Your ${entitlements.planName} plan includes up to ${limit} ${resource} (${current}/${limit} used). Upgrade your plan to add more.`,
    };
  }

  return { allowed: true, entitlements };
}

export interface ConsumeAiQuotaResult {
  allowed: boolean;
  actionsUsed: number;
  monthlyAllowance: number;
  planId: PlanId;
  periodEnd: string;
  error?: string;
}

export async function consumeAiActionQuota(
  supabase: SupabaseClient,
  userId: string,
  amount: number = 1
): Promise<ConsumeAiQuotaResult> {
  const { data, error } = await supabase.rpc("consume_ai_action", {
    p_user_id: userId,
    p_amount: amount,
  });

  if (error || !Array.isArray(data) || data.length === 0) {
    return {
      allowed: false,
      actionsUsed: 0,
      monthlyAllowance: 0,
      planId: "free",
      periodEnd: currentMonthBounds().endIso,
      error: "Unable to verify monthly AI quota right now. Please try again.",
    };
  }

  const row = data[0]!;
  const planId = normalizePlanId(row.plan_id);
  if (!row.allowed) {
    return {
      allowed: false,
      actionsUsed: row.actions_used,
      monthlyAllowance: row.monthly_allowance,
      planId,
      periodEnd: row.period_end,
      error: `Monthly AI action allowance reached (${row.actions_used}/${row.monthly_allowance} on ${DEFAULT_PLANS[planId].name}). Upgrade your plan or wait until ${new Date(row.period_end).toLocaleDateString()}.`,
    };
  }

  return {
    allowed: true,
    actionsUsed: row.actions_used,
    monthlyAllowance: row.monthly_allowance,
    planId,
    periodEnd: row.period_end,
  };
}

export async function refundAiActionQuota(
  supabase: SupabaseClient,
  userId: string,
  amount: number = 1
): Promise<void> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (user?.id !== userId) return;
    await createAdminClient().rpc("refund_ai_action", {
      p_user_id: userId,
      p_amount: amount,
    });
  } catch {
    // Best-effort refund on transient provider errors
  }
}

export function parseDatabaseLimitError(errorMessage: string | null | undefined): string | null {
  if (!errorMessage) return null;
  const match = errorMessage.match(
    /PLAN_LIMIT_EXCEEDED:(company_limit|contact_limit|seat_limit|pipeline_limit):(\d+)/
  );
  if (!match) return null;
  const [, kind, limit] = match;
  if (kind === "company_limit") {
    return `Your workspace has reached its limit of ${limit} active companies. Upgrade your plan to add more.`;
  }
  if (kind === "contact_limit") {
    return `Your workspace has reached its limit of ${limit} active contacts. Upgrade your plan to add more.`;
  }
  if (kind === "seat_limit") {
    return `Your workspace has reached its limit of ${limit} team seat(s). Upgrade your plan to invite more members.`;
  }
  if (kind === "pipeline_limit") {
    return `Your Free plan includes ${limit} customizable sales pipeline. Upgrade to Studio or higher to create unlimited pipelines.`;
  }
  return "Plan limit exceeded. Upgrade your plan to continue.";
}
