"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getPublicAppOrigin, isPrivateOwnerMode, isSignupEnabled, isWorkspaceUserAllowed, LEGACY_OWNER_EMAIL } from "@/lib/auth/mode";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { checkAuthRateLimit, getClientIp } from "@/lib/auth/rate-limit";
import { ensureWorkspaceProvisioned, getWorkspaceEntitlements } from "@/lib/billing/entitlements";

const emailSchema = z.string().trim().email().max(254).transform((email) => email.toLowerCase());
const passwordSchema = z.string().min(10).max(128);
const loginSchema = z.object({ email: emailSchema, password: z.string().min(1).max(128) });
const signupSchema = z.object({ email: emailSchema, password: passwordSchema, name: z.string().trim().min(1).max(100) });

export async function signIn(formData: FormData): Promise<void> {
  if (isPrivateOwnerMode()) redirect("/dashboard");
  const parsed = loginSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success || parsed.data.email === LEGACY_OWNER_EMAIL) redirect("/login?status=invalid");

  const ip = await getClientIp();
  const allowed = await checkAuthRateLimit("signin", `${ip}:${parsed.data.email}`, 12, 300);
  if (!allowed) redirect("/login?status=rate_limited");

  let result = "invalid";
  let nextPath = "/dashboard";
  try {
    const client = await createClient();
    const { data, error } = await client.auth.signInWithPassword(parsed.data);
    if (!error && data.user && isWorkspaceUserAllowed(data.user)) {
      await ensureWorkspaceProvisioned(
        data.user.id,
        data.user.email ?? parsed.data.email,
        (data.user.user_metadata?.full_name as string | undefined) ?? null
      );
      const entitlements = await getWorkspaceEntitlements(
        client,
        data.user.id,
        data.user.email,
        (data.user.user_metadata?.full_name as string | undefined) ?? null
      );
      nextPath = entitlements.onboardingCompleted ? "/dashboard" : "/onboarding";
      result = "ok";
    } else if (error?.code === "email_not_confirmed") {
      result = "confirm";
    }
  } catch {
    result = "unavailable";
  }
  redirect(result === "ok" ? nextPath : `/login?status=${result}`);
}

export async function createWorkspace(formData: FormData): Promise<void> {
  if (isPrivateOwnerMode()) redirect("/dashboard");
  if (!isSignupEnabled()) redirect("/signup?status=closed");

  // Honeypot abuse prevention: reject automated bot submissions that fill hidden field.
  const honeypot = formData.get("company_website");
  if (typeof honeypot === "string" && honeypot.trim().length > 0) {
    redirect("/signup?status=invalid");
  }

  const parsed = signupSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    name: formData.get("name"),
  });
  if (!parsed.success || parsed.data.email === LEGACY_OWNER_EMAIL) redirect("/signup?status=invalid");

  const ip = await getClientIp();
  const allowedIp = await checkAuthRateLimit("signup-ip", ip, 8, 900);
  const allowedEmail = await checkAuthRateLimit("signup-email", parsed.data.email, 4, 900);
  if (!allowedIp || !allowedEmail) redirect("/signup?status=rate_limited");

  const origin = getPublicAppOrigin();
  if (!origin) redirect("/signup?status=unavailable");
  let result = "error";
  try {
    const client = await createClient();
    const { data, error } = await client.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: {
        data: { full_name: parsed.data.name },
        emailRedirectTo: `${origin}/auth/callback`,
      },
    });
    if (!error && data.user) {
      if (data.session && isWorkspaceUserAllowed(data.user)) await ensureWorkspaceProvisioned(data.user.id, parsed.data.email, parsed.data.name);
      result = data.session && isWorkspaceUserAllowed(data.user) ? "ok" : "sent";
    } else if (!error) {
      result = data.session ? "ok" : "sent";
    }
  } catch {
    result = "unavailable";
  }
  redirect(result === "ok" ? "/onboarding" : result === "sent" ? "/login?status=sent" : `/signup?status=${result}`);
}

export async function requestPasswordReset(formData: FormData): Promise<void> {
  if (isPrivateOwnerMode()) redirect("/dashboard");
  const parsed = emailSchema.safeParse(formData.get("email"));
  if (!parsed.success || parsed.data === LEGACY_OWNER_EMAIL) redirect("/forgot-password?status=invalid");

  const ip = await getClientIp();
  const allowed = await checkAuthRateLimit("reset", `${ip}:${parsed.data}`, 5, 900);
  if (!allowed) redirect("/forgot-password?status=sent");

  const origin = getPublicAppOrigin();
  if (!origin) redirect("/forgot-password?status=unavailable");
  try {
    const client = await createClient();
    await client.auth.resetPasswordForEmail(parsed.data, { redirectTo: `${origin}/auth/callback?flow=recovery` });
  } catch {
    redirect("/forgot-password?status=unavailable");
  }
  // Same response regardless of whether the account exists.
  redirect("/forgot-password?status=sent");
}

export async function updatePassword(formData: FormData): Promise<void> {
  if (isPrivateOwnerMode()) redirect("/dashboard");
  const parsed = passwordSchema.safeParse(formData.get("password"));
  if (!parsed.success || parsed.data !== formData.get("confirmPassword")) redirect("/reset-password?status=invalid");
  const auth = await requireAuthenticatedUser();
  if (!auth) redirect("/forgot-password?status=expired");
  let changed = false;
  try {
    const { error } = await auth.supabase.auth.updateUser({ password: parsed.data });
    changed = !error;
  } catch { /* show generic status */ }
  redirect(changed ? "/dashboard" : "/reset-password?status=error");
}

export async function signOut(): Promise<void> {
  if (isPrivateOwnerMode()) redirect("/dashboard");
  let success = false;
  try {
    const client = await createClient();
    const { error } = await client.auth.signOut({ scope: "local" });
    success = !error;
  } catch { /* show generic status */ }
  redirect(success ? "/login" : "/login?status=unavailable");
}
