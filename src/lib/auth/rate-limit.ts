import "server-only";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";

const memoryWindow = new Map<string, { count: number; resetAt: number }>();

export async function getClientIp(): Promise<string> {
  try {
    const hdrs = await headers();
    const forwarded = hdrs.get("x-forwarded-for");
    if (forwarded) {
      return forwarded.split(",")[0]?.trim() || "unknown";
    }
    return hdrs.get("x-real-ip")?.trim() || "unknown";
  } catch {
    return "unknown";
  }
}

/**
 * Abuse-prevention rate limiter for public auth routes (signup, login, password reset).
 * Enforces both process-local sliding window and Supabase `check_rate_limit` RPC when available.
 */
export async function checkAuthRateLimit(
  bucket: string,
  identifier: string,
  maxAttempts: number,
  windowSeconds: number
): Promise<boolean> {
  const key = `${bucket}:${identifier.toLowerCase()}`;
  const now = Date.now();
  const existing = memoryWindow.get(key);

  if (!existing || existing.resetAt <= now) {
    memoryWindow.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
  } else {
    if (existing.count >= maxAttempts) {
      return false;
    }
    existing.count += 1;
  }

  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("check_rate_limit", {
      p_key: key,
      p_max_attempts: maxAttempts,
      p_window_seconds: windowSeconds,
    });
    if (!error && typeof data === "boolean") {
      return data;
    }
  } catch {
    // Fail closed: process-local state is not shared across production instances.
  }

  return false;
}

export function resetMemoryRateLimits(): void {
  memoryWindow.clear();
}
