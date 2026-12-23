/** Decisions for public quotation and deal-room links. No database access. */

export const SHARE_WINDOW_MS = 10 * 60 * 1000;
export const SHARE_MAX_ATTEMPTS = 30;

const PUBLIC_PROPOSAL_STATUSES = new Set(["sent", "accepted", "declined", "expired"]);

export type ProposalShareDecision =
  | { visible: false; reason: "revoked" | "unpublished" }
  | { visible: true; canRespond: boolean; note: string | null };

export function proposalShareDecision(input: {
  status: string;
  validUntil: string | null;
  revokedAt: string | null;
  today: string;
}): ProposalShareDecision {
  if (input.revokedAt) return { visible: false, reason: "revoked" };
  if (!PUBLIC_PROPOSAL_STATUSES.has(input.status)) return { visible: false, reason: "unpublished" };
  if (input.status === "sent" && (!input.validUntil || input.validUntil >= input.today)) {
    return { visible: true, canRespond: true, note: null };
  }
  if (input.status === "sent" && input.validUntil && input.validUntil < input.today) {
    return {
      visible: true,
      canRespond: false,
      note: "This quotation is past its valid-until date. It can be read, not accepted.",
    };
  }
  if (input.status === "accepted") {
    return {
      visible: true,
      canRespond: false,
      note: "This quotation was accepted. That records the decision only. It does not collect payment or mark a deal won.",
    };
  }
  if (input.status === "declined") {
    return { visible: true, canRespond: false, note: "This quotation was declined." };
  }
  return { visible: true, canRespond: false, note: "This quotation is not open for a response." };
}

export function roomShareDecision(input: {
  status: string;
  revokedAt: string | null;
  expiresOn: string | null;
  today: string;
}): { visible: boolean } {
  if (input.revokedAt) return { visible: false };
  if (input.status !== "shared") return { visible: false };
  if (input.expiresOn && input.expiresOn < input.today) return { visible: false };
  return { visible: true };
}

export function consumeRateLimit(
  stamps: readonly number[],
  now: number,
  windowMs = SHARE_WINDOW_MS,
  max = SHARE_MAX_ATTEMPTS
): { allowed: boolean; stamps: number[]; retryAfterSec: number } {
  const recent = stamps.filter((stamp) => now - stamp < windowMs && now >= stamp);
  if (recent.length >= max) {
    const oldest = Math.min(...recent);
    return {
      allowed: false,
      stamps: recent,
      retryAfterSec: Math.max(1, Math.ceil((oldest + windowMs - now) / 1000)),
    };
  }
  return { allowed: true, stamps: [...recent, now], retryAfterSec: 0 };
}
