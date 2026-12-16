/** Public deployments must require authentication. Legacy owner mode is opt-in
 * and is only suitable behind a separate, trusted access-control boundary. */
export const LEGACY_OWNER_EMAIL = "owner@vanessa.local";

export function isPrivateOwnerMode(): boolean {
  return process.env.NODE_ENV !== "production" && process.env.VANESSA_PRIVATE_OWNER_MODE === "true";
}

export function isSignupEnabled(): boolean {
  // Public registration remains closed during the verified-account pilot.
  return process.env.NODE_ENV !== "production" && !isPrivateOwnerMode() && process.env.VANESSA_ALLOW_SIGNUP === "true";
}

export function isWorkspaceUserAllowed(user: { email?: string | null; email_confirmed_at?: string | null }): boolean {
  return isPrivateOwnerMode() || (Boolean(user.email && user.email_confirmed_at) && user.email?.trim().toLowerCase() !== LEGACY_OWNER_EMAIL);
}

/** Only the operator-configured origin (or trusted HTTPS deployment origin) may receive authentication callbacks. */
export function getPublicAppOrigin(): string | null {
  const raw = process.env.VANESSA_APP_URL;
  if (raw && raw.trim().length > 0) {
    try {
      const url = new URL(raw);
      if (
        url.username ||
        url.password ||
        (url.protocol !== "https:" &&
          !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname)))
      ) {
        return null;
      }
      return url.origin;
    } catch {
      return null;
    }
  }

  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  if (vercelHost && vercelHost.trim().length > 0) {
    try {
      return new URL(`https://${vercelHost.trim()}`).origin;
    } catch {
      return null;
    }
  }

  if (process.env.NODE_ENV !== "production") {
    return "http://localhost:3000";
  }

  return null;
}
