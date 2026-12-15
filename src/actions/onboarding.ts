"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import {
  checkWorkspaceResourceLimit,
  ensureWorkspaceProvisioned,
  getWorkspaceEntitlements,
  parseDatabaseLimitError,
} from "@/lib/billing/entitlements";
import { ok, fail, type ActionResult } from "@/lib/utils/errors";
import type { Database } from "@/types/database";

const onboardingSchema = z.object({
  workspaceName: z.string().trim().min(1, "Workspace name is required").max(120),
  role: z.string().trim().max(80).optional(),
  teamSize: z.string().trim().max(40).optional(),
  businessModel: z.enum(["b2b", "b2c", "d2c", "hybrid"]).optional(),
  industryCategory: z.string().trim().max(80).optional(),
  customIndustry: z.string().trim().max(120).optional(),
  defaultCurrency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/)
    .optional(),
  timezone: z.string().trim().max(80).optional(),
  firstProductName: z.string().trim().max(200).optional(),
  firstProductPrice: z.coerce.number().min(0).max(1_000_000_000).optional(),
  firstProductType: z
    .enum(["product", "service", "subscription", "retainer", "bundle"])
    .optional(),
  firstCompanyName: z.string().trim().max(255).optional(),
  firstCompanyType: z
    .enum(["services","products","products_and_services","software_saas","retail_ecommerce","manufacturing","wholesale_distribution","professional_services","financial_services","healthcare","education","real_estate","hospitality","logistics","nonprofit","public_sector","amazon_dsp","amazon_freight","fedex_linehaul","fedex_pickup_delivery","other"])
    .optional(),
});

export async function completeOnboarding(
  input: unknown
): Promise<ActionResult<{ workspaceId: string; createdCompanyId: string | null }>> {
  const parsed = onboardingSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid onboarding details", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  await ensureWorkspaceProvisioned(
    user.id,
    user.email ?? "",
    typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : null
  );

  const entitlements = await getWorkspaceEntitlements(supabase, user.id, user.email ?? "");

  const { error: wsError } = await supabase
    .from("workspaces")
    .update({
      name: parsed.data.workspaceName,
      onboarding_role: parsed.data.role || null,
      onboarding_team_size: parsed.data.teamSize || null,
      onboarding_completed: true,
    })
    .eq("id", entitlements.workspaceId)
    .eq("owner_user_id", user.id);

  if (wsError) {
    return fail("Couldn't save your workspace setup. Try again.", "DATABASE_ERROR");
  }

  const currency = parsed.data.defaultCurrency ?? "USD";
  const timezone = parsed.data.timezone || "UTC";

  // Best-effort Business Profile + starter Product/Service + default pipeline setup.
  // Wrapped safely so partial/legacy mocks never block onboarding completion.
  if (parsed.data.businessModel || parsed.data.industryCategory || parsed.data.defaultCurrency) {
    try {
      await supabase.from("business_profiles").upsert(
        {
          workspace_id: entitlements.workspaceId,
          user_id: user.id,
          business_name: parsed.data.workspaceName,
          business_model: parsed.data.businessModel ?? "hybrid",
          industry_category: parsed.data.industryCategory ?? "general",
          custom_industry: parsed.data.customIndustry || null,
          default_currency: currency,
          operating_currencies: [currency],
          typical_deal_currency: currency,
          timezone,
          org_size:
            parsed.data.teamSize?.includes("1 seat")
              ? "solo"
              : parsed.data.teamSize?.includes("2-5")
                ? "startup"
                : "sme",
        },
        { onConflict: "user_id" }
      );
    } catch {
      // Non-blocking if business_profiles isn't initialized yet
    }
  }

  if (parsed.data.firstProductName && parsed.data.firstProductName.length > 0) {
    try {
      await supabase.from("catalog_items").insert({
        user_id: user.id,
        name: parsed.data.firstProductName,
        item_type: parsed.data.firstProductType ?? "service",
        unit_price: parsed.data.firstProductPrice ?? 0,
        currency,
        billing_interval: parsed.data.firstProductType === "subscription" ? "monthly" : "one_time",
        is_active: true,
      });
    } catch {
      // Non-blocking
    }
  }

  try {
    await supabase.rpc("provision_default_pipeline", { p_user_id: user.id });
  } catch {
    // Non-blocking
  }

  let createdCompanyId: string | null = null;
  if (parsed.data.firstCompanyName && parsed.data.firstCompanyName.length > 0) {
    const limitCheck = await checkWorkspaceResourceLimit(supabase, user.id, "companies", 1);
    if (!limitCheck.allowed) {
      return fail(limitCheck.error, "PLAN_LIMIT_EXCEEDED");
    }

    const companyType: Database["public"]["Enums"]["company_type"] =
      parsed.data.firstCompanyType ?? "other";

    const industryLabel =
      parsed.data.customIndustry?.trim() ||
      (parsed.data.industryCategory && parsed.data.industryCategory !== "general"
        ? parsed.data.industryCategory
        : null);

    const { data: company, error: compErr } = await supabase
      .from("companies")
      .insert({
        user_id: user.id,
        name: parsed.data.firstCompanyName,
        company_type: companyType,
        industry_label: industryLabel,
        preferred_currency: currency,
        source: "manual",
        stage_changed_at: new Date().toISOString(),
      })
      .select("id")
      .single();

    if (compErr) {
      const limitMsg = parseDatabaseLimitError(compErr.message);
      if (limitMsg) {
        return fail(limitMsg, "PLAN_LIMIT_EXCEEDED");
      }
      return fail("Workspace saved, but couldn't add the starter company.", "DATABASE_ERROR");
    }
    createdCompanyId = company?.id ?? null;
  }

  await supabase.from("workspace_audit_logs").insert({
    workspace_id: entitlements.workspaceId,
    actor_user_id: user.id,
    event_type: "onboarding.completed",
    summary: `Completed workspace setup (${parsed.data.workspaceName}) on ${entitlements.planName} plan`,
    metadata: {
      role: parsed.data.role ?? null,
      team_size: parsed.data.teamSize ?? null,
      business_model: parsed.data.businessModel ?? null,
      default_currency: currency,
      starter_company_created: Boolean(createdCompanyId),
    },
  });

  revalidatePath("/dashboard");
  revalidatePath("/onboarding");
  revalidatePath("/companies");
  revalidatePath("/settings/billing");
  revalidatePath("/settings/business");
  revalidatePath("/catalog");
  revalidatePath("/deals");

  return ok({ workspaceId: entitlements.workspaceId, createdCompanyId });
}

export async function skipOnboarding(): Promise<ActionResult<{ workspaceId: string }>> {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  await ensureWorkspaceProvisioned(user.id, user.email ?? "");
  const entitlements = await getWorkspaceEntitlements(supabase, user.id, user.email ?? "");

  await supabase
    .from("workspaces")
    .update({ onboarding_completed: true })
    .eq("id", entitlements.workspaceId)
    .eq("owner_user_id", user.id);

  revalidatePath("/dashboard");
  revalidatePath("/onboarding");

  return ok({ workspaceId: entitlements.workspaceId });
}
