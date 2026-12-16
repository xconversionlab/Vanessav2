import "server-only";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  isRazorpayEnabled,
  mapRazorpayPlanToPlanId,
  verifyRazorpayWebhookSignature,
} from "@/lib/billing/razorpay";
import type { Json } from "@/types/database";

/**
 * Razorpay Webhook Endpoint (inactive until explicitly configured & approved).
 * Validates HMAC-SHA256 signature and guarantees idempotent event processing.
 */
export async function POST(request: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!isRazorpayEnabled() || !secret) {
    return NextResponse.json(
      {
        error:
          "Payment collection and Razorpay integration are deferred during the private testing period.",
      },
      { status: 503 }
    );
  }

  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature");

  if (!verifyRazorpayWebhookSignature(rawBody, signature, secret)) {
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Malformed webhook payload" }, { status: 400 });
  }

  const eventType = typeof body.event === "string" ? body.event : "";
  const headerEventId = request.headers.get("x-razorpay-event-id");
  const payloadNode = (body.payload as Record<string, unknown> | undefined) ?? {};
  const subEntity = (
    (payloadNode.subscription as Record<string, unknown> | undefined)?.entity as
      | Record<string, unknown>
      | undefined
  ) ?? {};
  const paymentEntity = (
    (payloadNode.payment as Record<string, unknown> | undefined)?.entity as
      | Record<string, unknown>
      | undefined
  ) ?? {};

  const eventId =
    headerEventId?.trim() ||
    `${eventType}:${String(subEntity.id ?? paymentEntity.id ?? Date.now())}`;

  const notes = (subEntity.notes as Record<string, unknown> | undefined) ??
    (paymentEntity.notes as Record<string, unknown> | undefined) ?? {};
  const workspaceId = typeof notes.workspace_id === "string" ? notes.workspace_id : null;
  const planId = mapRazorpayPlanToPlanId(notes.plan_id ?? subEntity.plan_id);

  const admin = createAdminClient();
  const { error: dedupError } = await admin.from("payment_webhook_events").insert({
    provider: "razorpay",
    event_id: eventId,
    event_type: eventType,
    workspace_id: workspaceId,
    payload: body as Json,
  });

  if (dedupError) {
    if (dedupError.code === "23505" || dedupError.message.includes("duplicate")) {
      return NextResponse.json({ received: true, duplicate: true });
    }
    return NextResponse.json({ error: "Failed to persist webhook event" }, { status: 500 });
  }

  if (workspaceId) {
    if (
      (eventType === "subscription.activated" || eventType === "subscription.charged") &&
      planId
    ) {
      await admin
        .from("workspace_subscriptions")
        .update({
          plan_id: planId,
          status: "active",
          payment_gateway_status: "active",
        })
        .eq("workspace_id", workspaceId)
        .eq("is_complimentary", false);
    } else if (eventType === "subscription.halted" || eventType === "payment.failed") {
      await admin
        .from("workspace_subscriptions")
        .update({ status: "past_due" })
        .eq("workspace_id", workspaceId)
        .eq("is_complimentary", false);
    } else if (eventType === "subscription.cancelled" || eventType === "subscription.completed") {
      await admin
        .from("workspace_subscriptions")
        .update({ status: "canceled" })
        .eq("workspace_id", workspaceId)
        .eq("is_complimentary", false);
    }
  }

  return NextResponse.json({ received: true, processed: true });
}
