import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { getWorkspaceEntitlements } from "@/lib/billing/entitlements";
import { AccountPrivacyPanel } from "@/components/settings/account-privacy-panel";

export const metadata: Metadata = {
  title: "Account & Privacy — Vanessa",
};

export const dynamic = "force-dynamic";

export default async function AccountSettingsPage() {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    redirect("/login?next=/settings/account");
  }

  const entitlements = await getWorkspaceEntitlements(auth.supabase, auth.user.id);

  return (
    <AccountPrivacyPanel
      userEmail={auth.user.email ?? "Signed-in user"}
      workspaceName={entitlements.workspaceName}
      planName={entitlements.planName}
    />
  );
}
