"use server";

import { revalidatePath } from "next/cache";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { businessProfileUpsertSchema } from "@/lib/validators/sales-os";
import { ok, fail, type ActionResult } from "@/lib/utils/errors";
import type { BusinessProfile } from "@/types/sales-os";
import type { Json } from "@/types/database";

export async function getBusinessProfile(): Promise<ActionResult<BusinessProfile | null>> {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const { data, error } = await supabase
    .from("business_profiles")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    return fail("Couldn't load your Business Profile. Try again.", "DATABASE_ERROR");
  }

  return ok(data ?? null);
}

export async function upsertBusinessProfile(
  input: unknown
): Promise<ActionResult<BusinessProfile>> {
  const parsed = businessProfileUpsertSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid business profile fields", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  let { data: workspace } = await supabase
    .from("workspaces")
    .select("id")
    .eq("owner_user_id", user.id)
    .maybeSingle();

  if (!workspace) {
    const { data: membership } = await supabase
      .from("workspace_members")
      .select("workspace_id")
      .eq("user_id", user.id)
      .eq("status", "active")
      .limit(1)
      .maybeSingle();
    if (membership?.workspace_id) {
      workspace = { id: membership.workspace_id };
    }
  }

  if (!workspace) {
    return fail("Workspace not initialized yet. Refresh and try again.", "NOT_FOUND");
  }

  const d = parsed.data;
  const operatingCurrencies = Array.from(
    new Set([d.default_currency, ...d.operating_currencies])
  );

  const payload = {
    workspace_id: workspace.id,
    user_id: user.id,
    business_name: d.business_name,
    business_model: d.business_model,
    org_size: d.org_size,
    industry_category: d.industry_category,
    custom_industry: d.custom_industry ?? null,
    products_summary: d.products_summary ?? null,
    ideal_customer_profiles: d.ideal_customer_profiles as unknown as Json,
    target_markets: d.target_markets,
    value_propositions: d.value_propositions,
    typical_deal_min: d.typical_deal_min ?? null,
    typical_deal_max: d.typical_deal_max ?? null,
    typical_deal_currency: d.typical_deal_currency,
    sales_objectives: d.sales_objectives,
    brand_tone: d.brand_tone,
    brand_guidelines: d.brand_guidelines ?? null,
    default_currency: d.default_currency,
    operating_currencies: operatingCurrencies,
    timezone: d.timezone,
    date_format: d.date_format,
    default_country: d.default_country,
    custom_field_definitions: d.custom_field_definitions as unknown as Json,
  };

  const { data, error } = await supabase
    .from("business_profiles")
    .upsert(payload, { onConflict: "user_id" })
    .select("*")
    .single();

  if (error || !data) {
    return fail("Couldn't save your Business Profile. Try again.", "DATABASE_ERROR");
  }

  revalidatePath("/settings/business");
  revalidatePath("/dashboard");
  revalidatePath("/deals");
  revalidatePath("/intelligence");
  return ok(data);
}
