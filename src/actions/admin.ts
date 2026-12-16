"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { isFounderUser } from "@/lib/auth/founder";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSubscriptionPlans } from "@/lib/billing/entitlements";
import {
  ALL_FEATURE_KEYS,
  normalizePlanId,
  type FeatureKey,
  type SubscriptionPlanRecord,
} from "@/lib/billing/plans";
import { ok, fail, type ActionResult } from "@/lib/utils/errors";
import type { Database } from "@/types/database";

export type AdminAuditLogRow = Database["public"]["Tables"]["admin_audit_logs"]["Row"];

export interface AdminWorkspaceSummary {
  workspaceId: string;
  workspaceName: string;
  ownerUserId: string;
  ownerEmail: string;
  onboardingCompleted: boolean;
  planId: "free" | "studio" | "team" | "scale";
  status: string;
  isComplimentary: boolean;
  complimentaryReason: string | null;
  customSeatLimit: number | null;
  customMaxCompanies: number | null;
  customMaxContacts: number | null;
  customMonthlyAiActions: number | null;
  featureOverrides: Partial<Record<FeatureKey, boolean>>;
  aiActionsUsed: number;
  currentPeriodEnd: string;
  companiesCount: number;
  contactsCount: number;
  seatsUsed: number;
  createdAt: string;
}

export interface SuperAdminDashboardData {
  plans: SubscriptionPlanRecord[];
  workspaces: AdminWorkspaceSummary[];
  totalWorkspaces: number;
  page: number;
  pageSize: number;
  auditLogs: AdminAuditLogRow[];
}

async function requireFounder() {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return { ok: false as const, error: "Authentication required", code: "UNAUTHORIZED" as const };
  }
  const founder = await isFounderUser(auth.user);
  if (!founder) {
    return {
      ok: false as const,
      error: "Founder access required to view or modify platform configuration.",
      code: "FORBIDDEN" as const,
    };
  }
  return { ok: true as const, user: auth.user };
}

export async function getSuperAdminDashboardData(options?: {
  page?: number;
  pageSize?: number;
  search?: string;
}): Promise<ActionResult<SuperAdminDashboardData>> {
  const gate = await requireFounder();
  if (!gate.ok) {
    return fail(gate.error, gate.code);
  }

  const safePage = Math.max(1, Math.floor(options?.page ?? 1));
  const safeSize = Math.min(200, Math.max(10, Math.floor(options?.pageSize ?? 100)));
  const from = (safePage - 1) * safeSize;
  const to = from + safeSize - 1;
  const cleanSearch = options?.search?.trim() ?? "";

  const admin = createAdminClient();
  let wsQuery = admin
    .from("workspaces")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false });

  if (cleanSearch) {
    const safe = cleanSearch.replace(/[.,()]/g, "");
    wsQuery = wsQuery.ilike("name", `%${safe}%`);
  }

  const [
    plans,
    { data: workspaces, count: workspaceTotal, error: wsError },
    { data: subscriptions },
    { data: usageCounts },
    { data: auditLogs },
    usersList,
  ] = await Promise.all([
    getSubscriptionPlans(),
    wsQuery.range(from, to),
    admin.from("workspace_subscriptions").select("*"),
    admin.rpc("get_admin_workspace_usage_counts"),
    admin.from("admin_audit_logs").select("*").order("created_at", { ascending: false }).limit(50),
    admin.auth.admin.listUsers({ page: 1, perPage: 200 }).catch(() => ({ data: { users: [] } })),
  ]);

  if (wsError) {
    return fail("Couldn't load workspace directory.", "DATABASE_ERROR");
  }

  const emailByUserId = new Map<string, string>();
  for (const u of usersList?.data?.users ?? []) {
    if (u.id && u.email) emailByUserId.set(u.id, u.email);
  }

  const subByWorkspace = new Map((subscriptions ?? []).map((s) => [s.workspace_id, s]));
  const countsByWorkspace = new Map(
    (usageCounts ?? []).map((row) => [row.workspace_id, row])
  );

  const summaries: AdminWorkspaceSummary[] = (workspaces ?? []).map((ws) => {
    const sub = subByWorkspace.get(ws.id);
    const counts = countsByWorkspace.get(ws.id);
    const rawOverrides =
      sub?.feature_overrides && typeof sub.feature_overrides === "object" && !Array.isArray(sub.feature_overrides)
        ? (sub.feature_overrides as Record<string, unknown>)
        : {};
    const featureOverrides: Partial<Record<FeatureKey, boolean>> = {};
    for (const k of ALL_FEATURE_KEYS) {
      if (typeof rawOverrides[k] === "boolean") {
        featureOverrides[k] = rawOverrides[k] as boolean;
      }
    }

    return {
      workspaceId: ws.id,
      workspaceName: ws.name,
      ownerUserId: ws.owner_user_id,
      ownerEmail: emailByUserId.get(ws.owner_user_id) ?? ws.owner_user_id.slice(0, 8),
      onboardingCompleted: ws.onboarding_completed,
      planId: normalizePlanId(sub?.plan_id),
      status: sub?.status ?? "active",
      isComplimentary: sub?.is_complimentary ?? false,
      complimentaryReason: sub?.complimentary_reason ?? null,
      customSeatLimit: sub?.custom_seat_limit ?? null,
      customMaxCompanies: sub?.custom_max_companies ?? null,
      customMaxContacts: sub?.custom_max_contacts ?? null,
      customMonthlyAiActions: sub?.custom_monthly_ai_actions ?? null,
      featureOverrides,
      aiActionsUsed: sub?.ai_actions_used ?? 0,
      currentPeriodEnd: sub?.current_period_end ?? new Date().toISOString(),
      companiesCount: Number(counts?.companies_count ?? 0),
      contactsCount: Number(counts?.contacts_count ?? 0),
      seatsUsed: Math.max(1, Number(counts?.seats_used ?? 1)),
      createdAt: ws.created_at,
    };
  });

  return ok({
    plans,
    workspaces: summaries,
    totalWorkspaces: workspaceTotal ?? summaries.length,
    page: safePage,
    pageSize: safeSize,
    auditLogs: auditLogs ?? [],
  });
}

const updatePlanSchema = z.object({
  id: z.enum(["free", "studio", "team", "scale"]),
  name: z.string().trim().min(1).max(60),
  tagline: z.string().trim().min(1).max(240),
  priceMonthlyCents: z.number().int().min(0).max(100_000_000),
  seatLimit: z.number().int().min(1).max(10_000),
  maxCompanies: z.number().int().min(1).max(1_000_000).nullable(),
  maxContacts: z.number().int().min(1).max(5_000_000).nullable(),
  monthlyAiActions: z.number().int().min(0).max(10_000_000),
  isActive: z.boolean(),
  features: z.record(z.string(), z.boolean()),
});

export async function updateSubscriptionPlan(
  input: unknown
): Promise<ActionResult<SubscriptionPlanRecord>> {
  const gate = await requireFounder();
  if (!gate.ok) {
    return fail(gate.error, gate.code);
  }

  const parsed = updatePlanSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid plan configuration", "VALIDATION_ERROR");
  }

  const features: Record<FeatureKey, boolean> = {} as Record<FeatureKey, boolean>;
  for (const k of ALL_FEATURE_KEYS) {
    features[k] = Boolean(parsed.data.features[k]);
  }

  const admin = createAdminClient();
  const { data: updated, error } = await admin
    .from("subscription_plans")
    .update({
      name: parsed.data.name,
      tagline: parsed.data.tagline,
      price_monthly_cents: parsed.data.priceMonthlyCents,
      seat_limit: parsed.data.seatLimit,
      max_companies: parsed.data.maxCompanies,
      max_contacts: parsed.data.maxContacts,
      monthly_ai_actions: parsed.data.monthlyAiActions,
      is_active: parsed.data.isActive,
      features,
    })
    .eq("id", parsed.data.id)
    .select("*")
    .single();

  if (error || !updated) {
    return fail("Couldn't update subscription tier.", "DATABASE_ERROR");
  }

  await admin.from("admin_audit_logs").insert({
    actor_user_id: gate.user.id,
    actor_email: gate.user.email ?? "founder",
    action: "plan.updated",
    target_type: "subscription_plan",
    target_id: parsed.data.id,
    details: {
      price_monthly_cents: parsed.data.priceMonthlyCents,
      seat_limit: parsed.data.seatLimit,
      max_companies: parsed.data.maxCompanies,
      max_contacts: parsed.data.maxContacts,
      monthly_ai_actions: parsed.data.monthlyAiActions,
      is_active: parsed.data.isActive,
      features,
    },
  });

  revalidatePath("/admin");
  revalidatePath("/pricing");
  revalidatePath("/settings/billing");
  revalidatePath("/");

  return ok({
    id: normalizePlanId(updated.id),
    name: updated.name,
    tagline: updated.tagline,
    priceMonthlyCents: updated.price_monthly_cents,
    seatLimit: updated.seat_limit,
    maxCompanies: updated.max_companies,
    maxContacts: updated.max_contacts,
    monthlyAiActions: updated.monthly_ai_actions,
    features,
    isActive: updated.is_active,
    sortOrder: updated.sort_order,
  });
}

const updateWorkspaceSubSchema = z.object({
  workspaceId: z.string().uuid(),
  planId: z.enum(["free", "studio", "team", "scale"]),
  status: z.enum(["active", "trialing", "past_due", "canceled"]),
  isComplimentary: z.boolean(),
  complimentaryReason: z.string().trim().max(240).nullable().optional(),
  customSeatLimit: z.number().int().min(1).max(10_000).nullable().optional(),
  customMaxCompanies: z.number().int().min(1).max(1_000_000).nullable().optional(),
  customMaxContacts: z.number().int().min(1).max(5_000_000).nullable().optional(),
  customMonthlyAiActions: z.number().int().min(0).max(10_000_000).nullable().optional(),
  featureOverrides: z.record(z.string(), z.boolean().nullable()).optional(),
});

export async function updateWorkspaceSubscriptionAdmin(
  input: unknown
): Promise<ActionResult<null>> {
  const gate = await requireFounder();
  if (!gate.ok) {
    return fail(gate.error, gate.code);
  }

  const parsed = updateWorkspaceSubSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid subscription override", "VALIDATION_ERROR");
  }

  const cleanOverrides: Record<string, boolean> = {};
  if (parsed.data.featureOverrides) {
    for (const k of ALL_FEATURE_KEYS) {
      const val = parsed.data.featureOverrides[k];
      if (typeof val === "boolean") {
        cleanOverrides[k] = val;
      }
    }
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from("workspace_subscriptions")
    .update({
      plan_id: parsed.data.planId,
      status: parsed.data.status,
      is_complimentary: parsed.data.isComplimentary,
      complimentary_reason: parsed.data.isComplimentary
        ? (parsed.data.complimentaryReason || "Founder complimentary grant")
        : null,
      custom_seat_limit: parsed.data.customSeatLimit ?? null,
      custom_max_companies: parsed.data.customMaxCompanies ?? null,
      custom_max_contacts: parsed.data.customMaxContacts ?? null,
      custom_monthly_ai_actions: parsed.data.customMonthlyAiActions ?? null,
      feature_overrides: cleanOverrides,
    })
    .eq("workspace_id", parsed.data.workspaceId);

  if (error) {
    return fail("Couldn't update workspace subscription.", "DATABASE_ERROR");
  }

  await admin.from("admin_audit_logs").insert({
    actor_user_id: gate.user.id,
    actor_email: gate.user.email ?? "founder",
    action: "workspace_subscription.updated",
    target_type: "workspace",
    target_id: parsed.data.workspaceId,
    details: {
      plan_id: parsed.data.planId,
      status: parsed.data.status,
      is_complimentary: parsed.data.isComplimentary,
      complimentary_reason: parsed.data.complimentaryReason ?? null,
      custom_seat_limit: parsed.data.customSeatLimit ?? null,
      custom_max_companies: parsed.data.customMaxCompanies ?? null,
      custom_max_contacts: parsed.data.customMaxContacts ?? null,
      custom_monthly_ai_actions: parsed.data.customMonthlyAiActions ?? null,
      feature_overrides: cleanOverrides,
    },
  });

  revalidatePath("/admin");
  revalidatePath("/settings/billing");
  revalidatePath("/dashboard");
  return ok(null);
}

const workspaceIdSchema = z.string().uuid();

export async function resetWorkspaceAiUsageAdmin(workspaceId: string): Promise<ActionResult<null>> {
  const gate = await requireFounder();
  if (!gate.ok) {
    return fail(gate.error, gate.code);
  }

  const parsedId = workspaceIdSchema.safeParse(workspaceId);
  if (!parsedId.success) {
    return fail("Invalid workspace id", "VALIDATION_ERROR");
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from("workspace_subscriptions")
    .update({ ai_actions_used: 0 })
    .eq("workspace_id", parsedId.data);

  if (error) {
    return fail("Couldn't reset AI usage.", "DATABASE_ERROR");
  }

  await admin.from("admin_audit_logs").insert({
    actor_user_id: gate.user.id,
    actor_email: gate.user.email ?? "founder",
    action: "workspace_usage.reset",
    target_type: "workspace",
    target_id: parsedId.data,
    details: { ai_actions_used: 0 },
  });

  revalidatePath("/admin");
  revalidatePath("/settings/billing");
  return ok(null);
}
