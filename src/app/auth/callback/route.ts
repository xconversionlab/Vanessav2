import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getPublicAppOrigin, isPrivateOwnerMode, isWorkspaceUserAllowed } from "@/lib/auth/mode";
import { ensureWorkspaceProvisioned, getWorkspaceEntitlements } from "@/lib/billing/entitlements";

export async function GET(request: NextRequest) {
  const origin = getPublicAppOrigin() ?? request.nextUrl.origin;
  const code = request.nextUrl.searchParams.get("code");
  if (!isPrivateOwnerMode() && code) {
    try {
      const supabase = await createClient();
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error && data.user && isWorkspaceUserAllowed(data.user)) {
        if (request.nextUrl.searchParams.get("flow") === "recovery") {
          return NextResponse.redirect(new URL("/reset-password", origin));
        }
        await ensureWorkspaceProvisioned(
          data.user.id,
          data.user.email ?? "",
          (data.user.user_metadata?.full_name as string | undefined) ?? null
        );
        const entitlements = await getWorkspaceEntitlements(
          supabase,
          data.user.id,
          data.user.email,
          (data.user.user_metadata?.full_name as string | undefined) ?? null
        );
        const target = entitlements.onboardingCompleted ? "/dashboard" : "/onboarding";
        return NextResponse.redirect(new URL(target, origin));
      }
    } catch { /* expired or invalid session */ }
  }
  return NextResponse.redirect(new URL("/login?status=expired", origin));
}
