import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getWorkspaceOwnerName, requireAuthenticatedUser } from "@/lib/auth/require-user";
import { ensureWorkspaceProvisioned, getWorkspaceEntitlements } from "@/lib/billing/entitlements";
import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";

export const metadata: Metadata = { title: "Workspace Setup — Vanessa" };
export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    redirect("/login");
  }

  const ownerName = getWorkspaceOwnerName(auth.user);
  await ensureWorkspaceProvisioned(auth.user.id, auth.user.email ?? "", ownerName);

  const entitlements = await getWorkspaceEntitlements(
    auth.supabase,
    auth.user.id,
    auth.user.email ?? "",
    ownerName
  );

  const defaultName =
    entitlements.workspaceName && entitlements.workspaceName !== "My Workspace"
      ? entitlements.workspaceName
      : `${ownerName === "Sales professional" ? "My" : `${ownerName}'s`} Workspace`;

  return (
    <OnboardingWizard
      defaultWorkspaceName={defaultName}
      planName={entitlements.planName}
      maxCompanies={entitlements.maxCompanies}
      maxContacts={entitlements.maxContacts}
      monthlyAiActions={entitlements.monthlyAiActions}
    />
  );
}
