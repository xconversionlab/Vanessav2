import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/** Founder privilege is pinned to an explicitly granted, verified Auth user ID. */
export async function isFounderUser(user: { id: string; email?: string | null; email_confirmed_at?: string | null }): Promise<boolean> {
  if (!user.email_confirmed_at) return false;
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.from("founder_admins").select("id").eq("user_id", user.id).maybeSingle();
    return !error && Boolean(data);
  } catch { return false; }
}
