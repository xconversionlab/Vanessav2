import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { processEmailQueue } from "@/lib/email/queue";
import { getWorkspaceEntitlements } from "@/lib/billing/entitlements";
import { hasFeature } from "@/lib/billing/plans";
import { executeScheduledWorkflows } from "@/lib/commercial/workflow-schedule-run";

function isValidCronAuthorization(authHeader: string | null, cronSecret: string): boolean {
  if (!authHeader) return false;
  const expected = `Bearer ${cronSecret}`;
  const a = createHash("sha256").update(authHeader).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

/**
 * Vercel Cron endpoint (Module 8) — processes every user's pending
 * email queue on a schedule (see vercel.json) and resets expired monthly
 * AI quota periods.
 */
export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret) {
    console.error("CRON_SECRET is not configured");
    return NextResponse.json({ error: "Cron not configured" }, { status: 500 });
  }
  if (!isValidCronAuthorization(authHeader, cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createAdminClient();

  let rolledOverQuotas = 0;
  try {
    const { data: resetCount } = await supabase.rpc("reset_monthly_ai_quotas");
    if (typeof resetCount === "number") {
      rolledOverQuotas = resetCount;
    }
  } catch {
    // Non-fatal if migration hasn't been applied yet
  }

  const { data: usersWithPending, error } = await supabase
    .from("email_queue")
    .select("user_id")
    .eq("status", "pending")
    .lte("next_attempt_at", new Date().toISOString());

  if (error) {
    console.error("Cron queue query failed", { code: error.code });
    const workflows = await workflowSummary(supabase);
    return NextResponse.json({ error: "Couldn't query the queue", workflows }, { status: 500 });
  }

  const uniqueUserIds = Array.from(new Set((usersWithPending ?? []).map((r) => r.user_id)));
  const results: Record<string, unknown> = {};

  for (const userId of uniqueUserIds) {
    try {
      const entitlements = await getWorkspaceEntitlements(
        supabase as unknown as Parameters<typeof getWorkspaceEntitlements>[0],
        userId
      );
      if (!hasFeature(entitlements, "email_automation")) {
        results[userId] = { skipped: true, reason: "email_automation not included in current plan" };
        continue;
      }
      results[userId] = await processEmailQueue(supabase, userId);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error("Cron queue processing failed for user", { message });
      results[userId] = { error: message };
    }
  }

  const workflows = await workflowSummary(supabase);
  return NextResponse.json({
    processedUsers: uniqueUserIds.length,
    rolledOverQuotas,
    results,
    workflows,
  });
}

async function workflowSummary(supabase: ReturnType<typeof createAdminClient>) {
  try {
    return await executeScheduledWorkflows(supabase);
  } catch (err) {
    const message = err instanceof Error ? err.message : "workflow schedule failed";
    console.error("Scheduled workflows failed", { message });
    return { error: "Scheduled workflows failed" };
  }
}
