import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

function getFounderEnvAllowlist(): Set<string> {
  const raw = process.env.VANESSA_FOUNDER_EMAILS ?? "";
  return new Set(
    raw
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
  );
}

/**
 * Authorizes Super Admin founder access strictly from verified server-side
 * Supabase user identity (`email` / `id`) matched against `VANESSA_FOUNDER_EMAILS`
 * or the `founder_admins` database table. Never trusts client claims.
 */
export async function isFounderUser(user: {
  id: string;
  email?: string | null;
}): Promise<boolean> {
  const normalizedEmail = user.email?.trim().toLowerCase();
  if (!normalizedEmail) return false;

  if (getFounderEnvAllowlist().has(normalizedEmail)) {
    return true;
  }

  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("founder_admins")
      .select("id")
      .or(`user_id.eq.${user.id},email.eq.${normalizedEmail}`)
      .limit(1)
      .maybeSingle();

    if (!error && data) {
      return true;
    }
  } catch {
    // Fail closed if admin client is unavailable
  }

  return false;
}
