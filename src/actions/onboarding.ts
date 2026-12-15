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
import { COMPANY_TYPE_VALUES } from "@/types/company";

const onboardingSchema = z.object({
  workspaceName: z.string().trim().min(1, "Workspace name is required").max(120),
  salesContext: z.string().trim().max(2000).optional(),
  role: z.string().trim().max(80).optional(),
  teamSize: z.string().trim().max(40).optional(),
  firstCompanyName: z.string().trim().max(255).optional(),
  firstCompanyType: z
    .enum(COMPANY_TYPE_VALUES)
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
      ...(parsed.data.salesContext !== undefined ? { sales_context: parsed.data.salesContext || null } : {}),
      onboarding_role: parsed.data.role || null,
      onboarding_team_size: parsed.data.teamSize || null,
      onboarding_completed: true,
    })
    .eq("id", entitlements.workspaceId)
    .eq("owner_user_id", user.id);

  if (wsError) {
    return fail("Couldn't save your workspace setup. Try again.", "DATABASE_ERROR");
  }

  let createdCompanyId: string | null = null;
  if (parsed.data.firstCompanyName && parsed.data.firstCompanyName.length > 0) {
    const limitCheck = await checkWorkspaceResourceLimit(supabase, user.id, "companies", 1);
    if (!limitCheck.allowed) {
      return fail(limitCheck.error, "PLAN_LIMIT_EXCEEDED");
    }

    const companyType: Database["public"]["Enums"]["company_type"] =
      parsed.data.firstCompanyType ?? "other";

    const { data: company, error: compErr } = await supabase
      .from("companies")
      .insert({
        user_id: user.id,
        name: parsed.data.firstCompanyName,
        company_type: companyType,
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
    summary: `Completed workspace setup (${parsed.data.workspaceName}) on Free plan`,
    metadata: {
      role: parsed.data.role ?? null,
      team_size: parsed.data.teamSize ?? null,
      starter_company_created: Boolean(createdCompanyId),
    },
  });

  revalidatePath("/dashboard");
  revalidatePath("/onboarding");
  revalidatePath("/companies");
  revalidatePath("/settings/billing");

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
