import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { getEmailProvider } from "./providers";
import { sanitizeEmailHtml } from "./sanitize";
import { isPilotPausedFeature } from "@/lib/billing/plans";
import { getPublicAppOrigin } from "@/lib/auth/mode";
import { appendUnsubscribeFooter, createUnsubscribeToken } from "./unsubscribe";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Email queue processor (Module 8). Resumable and crash-safe: rows are
 * claimed atomically (UPDATE ... WHERE status = 'pending' ... RETURNING),
 * with an initial stale-claim sweep reclaiming 'processing' rows older than
 * 10 minutes, plus pre-send suppression checks and List-Unsubscribe headers.
 */

const BASE_DELAY_MS = 60_000; // 1 minute
const MAX_DELAY_MS = 30 * 60_000; // 30 minutes
const DAILY_SEND_LIMIT = 200; // Section 9.5-style cap, generous for a single SDR
const STALE_CLAIM_MS = 10 * 60_000; // 10 minutes

export interface ProcessQueueResult {
  claimed: number;
  sent: number;
  failed: number;
  deadLettered: number;
  rateLimited: number;
  reclaimed?: number;
  suppressed?: number;
}

export async function processEmailQueue(
  supabase: SupabaseClient,
  userId: string,
  batchSize: number = 10
): Promise<ProcessQueueResult> {
  const result: ProcessQueueResult = {
    claimed: 0,
    sent: 0,
    failed: 0,
    deadLettered: 0,
    rateLimited: 0,
    reclaimed: 0,
    suppressed: 0,
  };

  if (isPilotPausedFeature("email_automation")) return result;

  // Sweep stale 'processing' claims (crash recovery: claimed > 10 minutes ago)
  const staleBeforeIso = new Date(Date.now() - STALE_CLAIM_MS).toISOString();
  const { data: reclaimedRows } = await supabase
    .from("email_queue")
    .update({
      status: "pending",
      claimed_at: null,
      claimed_by: null,
      next_attempt_at: new Date().toISOString(),
    })
    .eq("user_id", userId)
    .eq("status", "processing")
    .lt("claimed_at", staleBeforeIso)
    .select("id");
  result.reclaimed = reclaimedRows?.length ?? 0;

  // Daily sending limit check BEFORE claiming anything — enforced at
  // the point of actual send, not just at generation time (DL-015).
  const { data: sentTodayCount, error: countError } = await supabase.rpc("count_emails_sent_today", {
    check_user_id: userId,
  });
  if (countError || sentTodayCount == null || sentTodayCount >= DAILY_SEND_LIMIT) {
    result.rateLimited = 1;
    return result;
  }
  const remainingBudget = DAILY_SEND_LIMIT - (sentTodayCount ?? 0);
  const effectiveBatch = Math.min(batchSize, remainingBudget);
  if (effectiveBatch <= 0) {
    result.rateLimited = 1;
    return result;
  }

  // Atomic claim: only rows still 'pending' with next_attempt_at due.
  const { data: claimed, error: claimError } = await supabase
    .from("email_queue")
    .update({ status: "processing", claimed_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("status", "pending")
    .lte("next_attempt_at", new Date().toISOString())
    .select("*")
    .limit(effectiveBatch);

  if (claimError || !claimed) {
    return result;
  }
  result.claimed = claimed.length;

  for (const queueRow of claimed) {
    const { data: emailRow } = await supabase
      .from("emails")
      .select("*")
      .eq("id", queueRow.email_id)
      .eq("user_id", userId)
      .eq("status", "queued")
      .maybeSingle();

    if (!emailRow) {
      await supabase
        .from("email_queue")
        .update({ status: "dead_letter", last_error: "Referenced email row not found" })
        .eq("id", queueRow.id);
      result.deadLettered++;
      continue;
    }

    const toEmail = (emailRow.to_email ?? "").trim().toLowerCase();
    if (!toEmail) {
      await supabase
        .from("email_queue")
        .update({ status: "dead_letter", last_error: "Missing recipient email address" })
        .eq("id", queueRow.id);
      await supabase
        .from("emails")
        .update({ status: "failed", last_error: "Missing recipient email address" })
        .eq("id", emailRow.id);
      result.deadLettered++;
      continue;
    }

    // Pre-send suppression check (respect unsubscribed/bounced/complained recipients)
    const { data: suppression } = await supabase
      .from("email_suppressions")
      .select("id, reason")
      .ilike("email", toEmail)
      .limit(1)
      .maybeSingle();

    if (suppression) {
      const reasonMsg = `Recipient is suppressed (${suppression.reason}).`;
      await supabase
        .from("email_queue")
        .update({ status: "cancelled", last_error: reasonMsg })
        .eq("id", queueRow.id);
      await supabase
        .from("emails")
        .update({ status: "cancelled", last_error: reasonMsg })
        .eq("id", emailRow.id);
      result.suppressed = (result.suppressed ?? 0) + 1;
      continue;
    }

    const fromAddress = process.env.RESEND_FROM_EMAIL?.trim() || "";
    if (!fromAddress) {
      await supabase
        .from("email_queue")
        .update({
          status: "dead_letter",
          attempts: queueRow.attempts + 1,
          last_error:
            "Sender email is not configured. Set RESEND_FROM_EMAIL or specify from_email.",
        })
        .eq("id", queueRow.id);
      await supabase
        .from("emails")
        .update({
          status: "failed",
          retry_count: queueRow.attempts + 1,
          last_error:
            "Sender email is not configured. Set RESEND_FROM_EMAIL or specify from_email.",
        })
        .eq("id", emailRow.id);
      result.deadLettered++;
      continue;
    }

    let finalHtml = sanitizeEmailHtml(emailRow.body);
    let headers: Record<string, string> | undefined;
    const origin = getPublicAppOrigin();
    const unsubToken =
      emailRow.unsubscribe_token ??
      createUnsubscribeToken({
        userId,
        workspaceId: emailRow.workspace_id ?? null,
        emailId: emailRow.id,
        toEmail,
      });

    if (origin && unsubToken) {
      const unsubscribeUrl = `${origin}/api/unsubscribe?token=${encodeURIComponent(unsubToken)}`;
      finalHtml = appendUnsubscribeFooter(finalHtml, unsubscribeUrl);
      headers = {
        "List-Unsubscribe": `<${unsubscribeUrl}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      };
    }

    const provider = getEmailProvider(emailRow.provider);
    const sendResult = await provider.send({
      from: fromAddress,
      to: toEmail,
      subject: emailRow.subject ?? "(no subject)",
      html: finalHtml,
      idempotencyKey: queueRow.idempotency_key,
      headers,
    });

    if (sendResult.success) {
      await supabase
        .from("emails")
        .update({
          status: "sent",
          is_sent: true,
          sent_at: new Date().toISOString(),
          provider_message_id: sendResult.providerMessageId,
          resend_id: emailRow.provider === "resend" ? sendResult.providerMessageId : null,
          ...(unsubToken ? { unsubscribe_token: unsubToken } : {}),
        })
        .eq("id", emailRow.id);

      await supabase.from("email_events").insert({
        user_id: userId,
        email_id: emailRow.id,
        event_type: "sent",
        provider: emailRow.provider,
        raw_payload: { provider_message_id: sendResult.providerMessageId },
      });

      await supabase.from("email_queue").update({ status: "sent" }).eq("id", queueRow.id);
      result.sent++;
    } else {
      const attempts = queueRow.attempts + 1;
      const isFinalAttempt = attempts >= queueRow.max_attempts || !sendResult.retryable;

      if (isFinalAttempt) {
        await supabase
          .from("email_queue")
          .update({ status: "dead_letter", attempts, last_error: sendResult.message })
          .eq("id", queueRow.id);
        await supabase
          .from("emails")
          .update({ status: "failed", last_error: sendResult.message, retry_count: attempts })
          .eq("id", emailRow.id);
        result.deadLettered++;
      } else {
        const delay = Math.min(BASE_DELAY_MS * Math.pow(2, attempts - 1), MAX_DELAY_MS);
        await supabase
          .from("email_queue")
          .update({
            status: "pending",
            attempts,
            last_error: sendResult.message,
            next_attempt_at: new Date(Date.now() + delay).toISOString(),
          })
          .eq("id", queueRow.id);
        await supabase
          .from("emails")
          .update({ retry_count: attempts, last_error: sendResult.message })
          .eq("id", emailRow.id);
        result.failed++;
      }
    }
  }

  return result;
}
