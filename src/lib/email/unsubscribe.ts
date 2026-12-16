import "server-only";
import { createHmac, timingSafeEqual } from "crypto";

export interface UnsubscribeTokenPayload {
  userId: string;
  workspaceId: string | null;
  emailId: string;
  toEmail: string;
  exp: number;
}

function getUnsubscribeSecret(): string | null {
  const secret =
    process.env.UNSUBSCRIBE_SECRET?.trim() ||
    process.env.CRON_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "";
  return secret.length >= 16 ? secret : null;
}

export function createUnsubscribeToken(params: {
  userId: string;
  workspaceId: string | null;
  emailId: string;
  toEmail: string;
  ttlDays?: number;
}): string | null {
  const secret = getUnsubscribeSecret();
  if (!secret) return null;

  const payload: UnsubscribeTokenPayload = {
    userId: params.userId,
    workspaceId: params.workspaceId,
    emailId: params.emailId,
    toEmail: params.toEmail.trim().toLowerCase(),
    exp: Date.now() + (params.ttlDays ?? 180) * 86_400_000,
  };

  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = createHmac("sha256", secret).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyUnsubscribeToken(token: string): UnsubscribeTokenPayload | null {
  const secret = getUnsubscribeSecret();
  if (!secret || !token) return null;

  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = createHmac("sha256", secret).update(encoded).digest("base64url");
  const actualBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (actualBuf.length !== expectedBuf.length || !timingSafeEqual(actualBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as UnsubscribeTokenPayload;
    if (
      !parsed ||
      typeof parsed.userId !== "string" ||
      typeof parsed.emailId !== "string" ||
      typeof parsed.toEmail !== "string" ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }
    if (Date.now() > parsed.exp) {
      return null;
    }
    return {
      userId: parsed.userId,
      workspaceId: typeof parsed.workspaceId === "string" ? parsed.workspaceId : null,
      emailId: parsed.emailId,
      toEmail: parsed.toEmail.trim().toLowerCase(),
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function appendUnsubscribeFooter(html: string, unsubscribeUrl: string): string {
  const safeUrl = unsubscribeUrl.replace(/"/g, "%22");
  const footer = `<hr style="margin:24px 0;border:none;border-top:1px solid #e5e7eb;"/><p style="font-size:12px;color:#6b7280;line-height:1.4;">Prefer fewer emails? <a href="${safeUrl}" style="color:#6338E8;text-decoration:underline;">Unsubscribe from future outreach</a>.</p>`;
  return `${html}${footer}`;
}
