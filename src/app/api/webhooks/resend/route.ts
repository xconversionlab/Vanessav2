import "server-only";
import { Webhook } from "svix";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/types/database";

type EmailUpdate = Database["public"]["Tables"]["emails"]["Update"];

/**
 * Resend webhook handler (Module 8).
 * Security comes from Svix signature verification before touching DB,
 * svix_id deduplication preventing webhook replay duplicates, and
 * auto-suppression when bounced or complained events arrive.
 */
export async function POST(request: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) {
    console.error("RESEND_WEBHOOK_SECRET is not configured");
    return NextResponse.json({ error: "Webhook not configured" }, { status: 500 });
  }

  const payload = await request.text();
  const svixId = request.headers.get("svix-id");
  const svixTimestamp = request.headers.get("svix-timestamp");
  const svixSignature = request.headers.get("svix-signature");

  if (!svixId || !svixTimestamp || !svixSignature) {
    return NextResponse.json({ error: "Missing webhook signature headers" }, { status: 400 });
  }

  let event: unknown;
  try {
    const wh = new Webhook(secret);
    event = wh.verify(payload, {
      "svix-id": svixId,
      "svix-timestamp": svixTimestamp,
      "svix-signature": svixSignature,
    });
  } catch {
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
  }

  const parsed = parseResendEvent(event);
  if (!parsed) {
    return NextResponse.json({ received: true, processed: false });
  }

  const supabase = createAdminClient();

  const { data: email } = await supabase
    .from("emails")
    .select("id, user_id, workspace_id, to_email")
    .eq("provider_message_id", parsed.providerMessageId)
    .maybeSingle();

  if (!email) {
    return NextResponse.json({ received: true, processed: false, reason: "no matching email" });
  }

  const { error: eventError } = await supabase.from("email_events").insert({
    user_id: email.user_id,
    email_id: email.id,
    event_type: parsed.eventType,
    provider: "resend",
    svix_id: svixId,
    raw_payload: JSON.parse(JSON.stringify(parsed.rawPayload)),
    occurred_at: parsed.occurredAt,
  });

  if (eventError) {
    // Unique constraint on svix_id means this webhook delivery was already processed.
    if (eventError.code === "23505" || eventError.message.includes("idx_email_events_svix_id")) {
      return NextResponse.json({ received: true, duplicate: true });
    }
    console.error("Failed to record email webhook event", { code: eventError.code });
    return NextResponse.json({ error: "Database write failed" }, { status: 500 });
  }

  // Auto-suppress hard bounces and spam complaints to protect domain reputation.
  if ((parsed.eventType === "bounced" || parsed.eventType === "complained") && email.to_email) {
    const cleanEmail = email.to_email.trim().toLowerCase();
    const { error: supErr } = await supabase.from("email_suppressions").insert({
      workspace_id: email.workspace_id ?? null,
      user_id: email.user_id,
      email: cleanEmail,
      reason: parsed.eventType,
      source_email_id: email.id,
    });
    if (supErr && supErr.code !== "23505") {
      console.error("Suppression insert warning", { code: supErr.code });
    }
  }

  const statusUpdate = mapEventToEmailUpdate(parsed.eventType, parsed.occurredAt);
  if (statusUpdate) {
    const { error: updateError } = await supabase
      .from("emails")
      .update(statusUpdate)
      .eq("id", email.id);
    if (updateError) {
      console.error("Failed to update email status from webhook", { code: updateError.code });
      return NextResponse.json({ error: "Database update failed" }, { status: 500 });
    }
  }

  return NextResponse.json({ received: true, processed: true });
}

interface ParsedResendEvent {
  eventType: "delivered" | "opened" | "clicked" | "bounced" | "complained" | "deferred" | "sent";
  providerMessageId: string;
  occurredAt: string;
  rawPayload: Record<string, unknown>;
}

const RESEND_EVENT_MAP: Record<string, ParsedResendEvent["eventType"]> = {
  "email.delivered": "delivered",
  "email.opened": "opened",
  "email.clicked": "clicked",
  "email.bounced": "bounced",
  "email.complained": "complained",
  "email.delivery_delayed": "deferred",
  "email.sent": "sent",
};

function parseResendEvent(event: unknown): ParsedResendEvent | null {
  if (!event || typeof event !== "object") return null;
  const e = event as Record<string, unknown>;
  const type = typeof e.type === "string" ? e.type : null;
  const data = e.data as Record<string, unknown> | undefined;
  const messageId = data && typeof data.email_id === "string" ? data.email_id : null;

  if (!type || !messageId || !(type in RESEND_EVENT_MAP)) return null;

  return {
    eventType: RESEND_EVENT_MAP[type]!,
    providerMessageId: messageId,
    occurredAt: typeof e.created_at === "string" ? e.created_at : new Date().toISOString(),
    rawPayload: e,
  };
}

function mapEventToEmailUpdate(
  eventType: ParsedResendEvent["eventType"],
  occurredAt: string
): EmailUpdate | null {
  switch (eventType) {
    case "delivered":
      return { status: "delivered", delivered_at: occurredAt };
    case "opened":
      return { status: "opened", opened_at: occurredAt };
    case "clicked":
      return { status: "clicked", clicked_at: occurredAt };
    case "bounced":
      return { status: "bounced", bounced_at: occurredAt };
    case "complained":
      return { status: "complained", complained_at: occurredAt };
    case "deferred":
      return { deferred_at: occurredAt };
    default:
      return null;
  }
}
