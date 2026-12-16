import "server-only";
import { createHmac, timingSafeEqual } from "crypto";
import type { PlanId } from "./plans";

export function isRazorpayEnabled(): boolean {
  return (
    process.env.VANESSA_PAYMENT_GATEWAY_ENABLED === "true" &&
    process.env.VANESSA_RAZORPAY_ENABLED === "true" &&
    Boolean(
      process.env.RAZORPAY_KEY_ID?.trim() &&
        process.env.RAZORPAY_KEY_SECRET?.trim() &&
        process.env.RAZORPAY_WEBHOOK_SECRET?.trim()
    )
  );
}

export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signature: string | null,
  webhookSecret: string | undefined
): boolean {
  if (!signature || !webhookSecret) return false;
  const expected = createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
  const actualBuf = Buffer.from(signature.trim().toLowerCase(), "utf8");
  const expectedBuf = Buffer.from(expected.toLowerCase(), "utf8");
  if (actualBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(actualBuf, expectedBuf);
}

export function mapRazorpayPlanToPlanId(planRef: unknown): PlanId | null {
  if (typeof planRef !== "string") return null;
  const clean = planRef.trim().toLowerCase();
  if (clean === "studio" || clean === "team" || clean === "scale") {
    return clean;
  }
  if (process.env.RAZORPAY_PLAN_STUDIO && clean === process.env.RAZORPAY_PLAN_STUDIO.toLowerCase()) {
    return "studio";
  }
  if (process.env.RAZORPAY_PLAN_TEAM && clean === process.env.RAZORPAY_PLAN_TEAM.toLowerCase()) {
    return "team";
  }
  if (process.env.RAZORPAY_PLAN_SCALE && clean === process.env.RAZORPAY_PLAN_SCALE.toLowerCase()) {
    return "scale";
  }
  return null;
}
