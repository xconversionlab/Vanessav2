import { createHmac } from "crypto";
import { afterEach, describe, expect, it } from "vitest";
import { isPaymentGatewayConfigured } from "@/lib/billing/plans";
import {
  isRazorpayEnabled,
  mapRazorpayPlanToPlanId,
  verifyRazorpayWebhookSignature,
} from "@/lib/billing/razorpay";
import {
  appendUnsubscribeFooter,
  createUnsubscribeToken,
  verifyUnsubscribeToken,
} from "@/lib/email/unsubscribe";

const ORIGINAL_ENV = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
});

describe("Commercial readiness: Razorpay gateway gating and webhook verification", () => {
  it("keeps payment gateway disabled by default unless explicit flags and keys exist", () => {
    delete process.env.VANESSA_PAYMENT_GATEWAY_ENABLED;
    delete process.env.VANESSA_RAZORPAY_ENABLED;
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;
    delete process.env.RAZORPAY_WEBHOOK_SECRET;

    expect(isPaymentGatewayConfigured()).toBe(false);
    expect(isRazorpayEnabled()).toBe(false);

    process.env.VANESSA_PAYMENT_GATEWAY_ENABLED = "true";
    process.env.VANESSA_RAZORPAY_ENABLED = "false";
    process.env.RAZORPAY_KEY_ID = "rzp_test_123";
    process.env.RAZORPAY_KEY_SECRET = "secret_123";
    process.env.RAZORPAY_WEBHOOK_SECRET = "whsec_123";
    expect(isPaymentGatewayConfigured()).toBe(false);
    expect(isRazorpayEnabled()).toBe(false);

    process.env.VANESSA_RAZORPAY_ENABLED = "true";
    expect(isPaymentGatewayConfigured()).toBe(true);
    expect(isRazorpayEnabled()).toBe(true);
  });

  it("verifies Razorpay HMAC-SHA256 webhook signatures securely", () => {
    const secret = "whsec_super_secret_test_key";
    const body = JSON.stringify({ event: "subscription.charged", payload: { id: "sub_123" } });
    const sig = createHmac("sha256", secret).update(body).digest("hex");

    expect(verifyRazorpayWebhookSignature(body, sig, secret)).toBe(true);
    expect(verifyRazorpayWebhookSignature(body, `  ${sig.toUpperCase()}  `, secret)).toBe(true);
    expect(verifyRazorpayWebhookSignature(`${body} `, sig, secret)).toBe(false);
    expect(verifyRazorpayWebhookSignature(body, "deadbeef", secret)).toBe(false);
    expect(verifyRazorpayWebhookSignature(body, null, secret)).toBe(false);
    expect(verifyRazorpayWebhookSignature(body, sig, undefined)).toBe(false);
  });

  it("maps Razorpay plan references cleanly without guessing unknown plans", () => {
    process.env.RAZORPAY_PLAN_STUDIO = "plan_rzp_studio";
    process.env.RAZORPAY_PLAN_TEAM = "plan_rzp_team";
    process.env.RAZORPAY_PLAN_SCALE = "plan_rzp_scale";

    expect(mapRazorpayPlanToPlanId("studio")).toBe("studio");
    expect(mapRazorpayPlanToPlanId("plan_rzp_team")).toBe("team");
    expect(mapRazorpayPlanToPlanId("PLAN_RZP_SCALE")).toBe("scale");
    expect(mapRazorpayPlanToPlanId("unknown_plan")).toBeNull();
    expect(mapRazorpayPlanToPlanId(null)).toBeNull();
  });
});

describe("Commercial readiness: Signed one-click email unsubscribe tokens", () => {
  it("signs and verifies unsubscribe tokens with email normalization", () => {
    process.env.UNSUBSCRIBE_SECRET = "test-unsubscribe-secret-at-least-16-chars";

    const token = createUnsubscribeToken({
      userId: "user-1",
      workspaceId: "ws-1",
      emailId: "email-1",
      toEmail: "Alice@Example.COM ",
    });

    expect(token).toBeTruthy();
    const verified = verifyUnsubscribeToken(token!);
    expect(verified).not.toBeNull();
    expect(verified?.userId).toBe("user-1");
    expect(verified?.workspaceId).toBe("ws-1");
    expect(verified?.emailId).toBe("email-1");
    expect(verified?.toEmail).toBe("alice@example.com");
  });

  it("rejects tampered, malformed, and expired unsubscribe tokens", () => {
    process.env.UNSUBSCRIBE_SECRET = "test-unsubscribe-secret-at-least-16-chars";

    const valid = createUnsubscribeToken({
      userId: "user-1",
      workspaceId: null,
      emailId: "email-1",
      toEmail: "buyer@example.com",
    })!;

    const [payloadPart = "", sigPart = ""] = valid.split(".");
    expect(sigPart.length).toBeGreaterThan(0);
    const tamperedSig = `${sigPart.slice(0, -1)}${sigPart.endsWith("A") ? "B" : "A"}`;
    expect(verifyUnsubscribeToken(`${payloadPart}.${tamperedSig}`)).toBeNull();
    expect(verifyUnsubscribeToken("not-a-valid-token")).toBeNull();

    const expired = createUnsubscribeToken({
      userId: "user-1",
      workspaceId: null,
      emailId: "email-1",
      toEmail: "buyer@example.com",
      ttlDays: -1,
    })!;
    expect(verifyUnsubscribeToken(expired)).toBeNull();
  });

  it("escapes unsafe quotes when appending the unsubscribe footer", () => {
    const out = appendUnsubscribeFooter(
      "<p>Hello</p>",
      'https://app.example.com/api/unsubscribe?token="abc"'
    );
    expect(out).toContain("<p>Hello</p>");
    expect(out).toContain("token=%22abc%22");
    expect(out).toContain("Unsubscribe from future outreach");
  });
});
