"use server";

import { revalidatePath } from "next/cache";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { isPrivateOwnerMode } from "@/lib/auth/mode";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { ok, fail, type ActionResult } from "@/lib/utils/errors";

/**
 * Self-service account deletion for commercial mode.
 * Preserves complimentary_grants history safely via FK ON DELETE SET NULL
 * and deletes the authenticated user cleanly via Supabase Admin API.
 */
export async function deleteMyAccount(
  confirmation: string
): Promise<ActionResult<{ redirectTo: string }>> {
  if (isPrivateOwnerMode()) {
    return fail("Account deletion is disabled in single-owner private mode.", "FORBIDDEN");
  }

  if (confirmation.trim() !== "DELETE") {
    return fail('Type "DELETE" in all caps to confirm permanent account removal.', "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { user } = auth;

  const admin = createAdminClient();

  try {
    await admin.from("admin_audit_logs").insert({
      actor_user_id: null,
      actor_email: "self-service",
      action: "account.self_deleted",
      target_type: "user",
      target_id: user.id,
      details: {
        email_domain: user.email?.split("@")[1] ?? "unknown",
        deleted_at: new Date().toISOString(),
      },
    });
  } catch {
    // Non-blocking audit record
  }

  const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
  if (deleteError) {
    return fail("Could not delete your account right now. Please contact support.", "DATABASE_ERROR");
  }

  try {
    const serverClient = await createClient();
    await serverClient.auth.signOut({ scope: "local" });
  } catch {
    // Session cookie already invalidated or expires shortly
  }

  revalidatePath("/");
  return ok({ redirectTo: "/login?status=deleted" });
}
