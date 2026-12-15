"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { ok, fail, type ActionResult } from "@/lib/utils/errors";

export async function saveBusinessProfile(input: unknown): Promise<ActionResult<null>> {
  const parsed = z.string().trim().max(2000).safeParse(input);
  if (!parsed.success) return fail("Describe your offering in 2,000 characters or fewer.", "VALIDATION_ERROR");
  const auth = await requireAuthenticatedUser();
  if (!auth) return fail("Sign in to update your business profile.", "UNAUTHORIZED");
  const { supabase, user } = auth;
  const { data, error } = await supabase.from("workspaces").update({ sales_context: parsed.data || null })
    .eq("owner_user_id", user.id).select("id").maybeSingle();
  if (error || !data) return fail("Could not save your business profile. You must own the workspace.", "DATABASE_ERROR");
  revalidatePath("/settings/business");
  return ok(null);
}
