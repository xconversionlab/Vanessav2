import "server-only";
import { redirect } from "next/navigation";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { getWorkspaceEntitlements, requireFeatureEntitlement } from "@/lib/billing/entitlements";
import { hasFeature, type FeatureKey } from "@/lib/billing/plans";
import { fail, type ActionResult } from "@/lib/utils/errors";
import { blankToNull } from "./db";

export { blankToNull };

export async function requireCommercial(feature: FeatureKey): Promise<
  | {
      ok: true;
      supabase: NonNullable<Awaited<ReturnType<typeof requireAuthenticatedUser>>>["supabase"];
      userId: string;
    }
  | { ok: false; error: ActionResult<never> }
> {
  const auth = await requireAuthenticatedUser();
  if (!auth) return { ok: false, error: fail("Workspace session unavailable", "UNAUTHORIZED") };
  const gate = await requireFeatureEntitlement(auth.supabase, auth.user.id, feature);
  if (!gate.allowed) return { ok: false, error: fail(gate.error, "PLAN_UPGRADE_REQUIRED") };
  return { ok: true, supabase: auth.supabase, userId: auth.user.id };
}

export function migrationHint(feature: string): string {
  return `Apply the commercial phase 2 migration before using ${feature}.`;
}

export async function pageFeature(feature: FeatureKey) {
  const auth = await requireAuthenticatedUser();
  if (!auth) redirect("/login");
  const entitlements = await getWorkspaceEntitlements(auth.supabase, auth.user.id, auth.user.email ?? "");
  return { allowed: hasFeature(entitlements, feature), planName: entitlements.planName };
}
