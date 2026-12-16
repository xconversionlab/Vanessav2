"use server";

import { revalidatePath } from "next/cache";
import { createHash, randomBytes } from "crypto";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { getPublicAppOrigin } from "@/lib/auth/mode";
import {
  checkWorkspaceResourceLimit,
  ensureWorkspaceProvisioned,
  getSubscriptionPlans,
  getWorkspaceEntitlements,
  parseDatabaseLimitError,
  requireFeatureEntitlement,
} from "@/lib/billing/entitlements";
import { isPaymentGatewayConfigured, type SubscriptionPlanRecord, type WorkspaceEntitlements } from "@/lib/billing/plans";
import { ok, fail, type ActionResult } from "@/lib/utils/errors";
import type { Database } from "@/types/database";

export type UsagePeriodRow = Database["public"]["Tables"]["ai_usage_periods"]["Row"];
export type WorkspaceMemberRow = Database["public"]["Tables"]["workspace_members"]["Row"];
export type WorkspaceAuditLogRow = Database["public"]["Tables"]["workspace_audit_logs"]["Row"];

export interface BillingOverviewData {
  entitlements: WorkspaceEntitlements;
  plans: SubscriptionPlanRecord[];
  usageHistory: UsagePeriodRow[];
  paymentGatewayConfigured: boolean;
}

export async function getBillingOverview(): Promise<ActionResult<BillingOverviewData>> {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  await ensureWorkspaceProvisioned(
    user.id,
    user.email ?? "",
    typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : null
  );

  const [entitlements, plans] = await Promise.all([
    getWorkspaceEntitlements(supabase, user.id, user.email ?? ""),
    getSubscriptionPlans(supabase),
  ]);

  const { data: usageHistory } = await supabase
    .from("ai_usage_periods")
    .select("*")
    .eq("workspace_id", entitlements.workspaceId)
    .order("period_start", { ascending: false })
    .limit(12);

  return ok({
    entitlements,
    plans: plans.filter((p) => p.isActive || p.id === entitlements.planId),
    usageHistory: usageHistory ?? [],
    paymentGatewayConfigured: isPaymentGatewayConfigured(),
  });
}

export async function getTeamRoster(): Promise<
  ActionResult<{ entitlements: WorkspaceEntitlements; members: WorkspaceMemberRow[] }>
> {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const entitlements = await getWorkspaceEntitlements(supabase, user.id, user.email ?? "");

  const { data: members, error } = await supabase
    .from("workspace_members")
    .select("*")
    .eq("workspace_id", entitlements.workspaceId)
    .neq("status", "revoked")
    .order("created_at", { ascending: true });

  if (error) {
    return fail("Couldn't load workspace members.", "DATABASE_ERROR");
  }

  return ok({ entitlements, members: members ?? [] });
}

const inviteSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").max(255),
  role: z.enum(["admin", "member"]).default("member"),
});

export async function inviteWorkspaceMember(
  input: unknown
): Promise<ActionResult<WorkspaceMemberRow & { invite_url?: string }>> {
  const parsed = inviteSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid team invite", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const gate = await requireFeatureEntitlement(supabase, user.id, "team_collaboration");
  if (!gate.allowed) {
    return fail(gate.error, "PLAN_UPGRADE_REQUIRED");
  }

  const limitCheck = await checkWorkspaceResourceLimit(supabase, user.id, "seats", 1);
  if (!limitCheck.allowed) {
    return fail(limitCheck.error, "PLAN_LIMIT_EXCEEDED");
  }

  const normalizedEmail = parsed.data.email.toLowerCase();

  const { data: workspace } = await supabase
    .from("workspaces")
    .select("id, owner_user_id")
    .eq("id", gate.entitlements.workspaceId)
    .maybeSingle();

  if (!workspace || workspace.owner_user_id !== user.id) {
    return fail("Only the workspace owner can manage team seats.", "FORBIDDEN");
  }

  const { data: existing } = await supabase
    .from("workspace_members")
    .select("id, status")
    .eq("workspace_id", workspace.id)
    .eq("invited_email", normalizedEmail)
    .maybeSingle();

  if (existing && existing.status !== "revoked") {
    return fail("This email already holds a seat or pending invite in your workspace.", "VALIDATION_ERROR");
  }

  let member: WorkspaceMemberRow | null = null;
  if (existing && existing.status === "revoked") {
    const { data, error } = await supabase
      .from("workspace_members")
      .update({ role: parsed.data.role, status: "invited" })
      .eq("id", existing.id)
      .select("*")
      .single();
    if (error) {
      const limitMessage = parseDatabaseLimitError(error.message);
      if (limitMessage) return fail(limitMessage, "PLAN_LIMIT_EXCEEDED");
      return fail("Couldn't invite teammate. Try again.", "DATABASE_ERROR");
    }
    member = data;
  } else {
    const { data, error } = await supabase
      .from("workspace_members")
      .insert({
        workspace_id: workspace.id,
        invited_email: normalizedEmail,
        role: parsed.data.role,
        status: "invited",
      })
      .select("*")
      .single();
    if (error) {
      const limitMessage = parseDatabaseLimitError(error.message);
      if (limitMessage) return fail(limitMessage, "PLAN_LIMIT_EXCEEDED");
      return fail("Couldn't invite teammate. Try again.", "DATABASE_ERROR");
    }
    member = data;
  }

  const rawToken = randomBytes(24).toString("base64url");
  const tokenHash = createHash("sha256").update(rawToken).digest("hex");
  await supabase.from("workspace_invites").insert({
    workspace_id: workspace.id,
    member_id: member.id,
    email: normalizedEmail,
    role: parsed.data.role,
    token_hash: tokenHash,
    invited_by: user.id,
  });

  await supabase.from("workspace_audit_logs").insert({
    workspace_id: workspace.id,
    actor_user_id: user.id,
    event_type: "team.member_invited",
    summary: `Invited ${normalizedEmail} (${parsed.data.role})`,
    metadata: { invited_email: normalizedEmail, role: parsed.data.role },
  });

  const origin = getPublicAppOrigin() ?? "";
  const inviteUrl = origin ? `${origin}/invites/${rawToken}` : `/invites/${rawToken}`;

  revalidatePath("/settings/team");
  revalidatePath("/settings/billing");
  return ok({ ...member, invite_url: inviteUrl });
}

export async function acceptWorkspaceInviteAction(
  rawToken: string
): Promise<ActionResult<{ workspaceId: string }>> {
  const cleanToken = rawToken.trim();
  if (!cleanToken || cleanToken.length < 16) {
    return fail("Invalid invite token", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Sign in to accept this workspace invitation.", "UNAUTHORIZED");
  }
  const { supabase } = auth;

  const tokenHash = createHash("sha256").update(cleanToken).digest("hex");
  const { data: workspaceId, error } = await supabase.rpc("accept_workspace_invite", {
    p_token_hash: tokenHash,
  });

  if (error || !workspaceId) {
    return fail(error?.message || "Invite is invalid, expired, or meant for another email address.", "VALIDATION_ERROR");
  }

  revalidatePath("/dashboard");
  revalidatePath("/settings/team");
  revalidatePath("/settings/billing");
  return ok({ workspaceId });
}

const memberIdSchema = z.string().uuid("Invalid member id");

export async function revokeWorkspaceMember(memberId: string): Promise<ActionResult<null>> {
  const parsedId = memberIdSchema.safeParse(memberId);
  if (!parsedId.success) {
    return fail("Invalid member id", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const gate = await requireFeatureEntitlement(supabase, user.id, "team_collaboration");
  if (!gate.allowed) {
    return fail(gate.error, "PLAN_UPGRADE_REQUIRED");
  }

  const { data: member } = await supabase
    .from("workspace_members")
    .select("*")
    .eq("id", parsedId.data)
    .eq("workspace_id", gate.entitlements.workspaceId)
    .maybeSingle();

  if (!member) {
    return fail("Member not found", "NOT_FOUND");
  }
  if (member.role === "owner" || member.user_id === user.id) {
    return fail("The workspace owner seat cannot be revoked.", "VALIDATION_ERROR");
  }

  const { error } = await supabase
    .from("workspace_members")
    .update({ status: "revoked" })
    .eq("id", member.id);

  if (error) {
    return fail("Couldn't revoke seat. Try again.", "DATABASE_ERROR");
  }

  await supabase.from("workspace_audit_logs").insert({
    workspace_id: gate.entitlements.workspaceId,
    actor_user_id: user.id,
    event_type: "team.member_revoked",
    summary: `Revoked seat for ${member.invited_email}`,
    metadata: { member_id: member.id, email: member.invited_email },
  });

  revalidatePath("/settings/team");
  revalidatePath("/settings/billing");
  return ok(null);
}

export async function getWorkspaceGovernanceData(): Promise<
  ActionResult<{
    entitlements: WorkspaceEntitlements;
    auditLogs: WorkspaceAuditLogRow[];
    members: WorkspaceMemberRow[];
  }>
> {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const gate = await requireFeatureEntitlement(supabase, user.id, "admin_controls");
  if (!gate.allowed) {
    return fail(gate.error, "PLAN_UPGRADE_REQUIRED");
  }

  const [{ data: auditLogs }, { data: members }] = await Promise.all([
    supabase
      .from("workspace_audit_logs")
      .select("*")
      .eq("workspace_id", gate.entitlements.workspaceId)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("workspace_members")
      .select("*")
      .eq("workspace_id", gate.entitlements.workspaceId)
      .order("created_at", { ascending: true }),
  ]);

  return ok({
    entitlements: gate.entitlements,
    auditLogs: auditLogs ?? [],
    members: members ?? [],
  });
}
