"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { UserPlus, Trash2, UsersRound } from "lucide-react";
import { inviteWorkspaceMember, revokeWorkspaceMember, type WorkspaceMemberRow } from "@/actions/billing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormError } from "@/components/ui/form-error";

export function TeamManager({
  workspaceName,
  seatsUsed,
  seatLimit,
  initialMembers,
}: {
  workspaceName: string;
  seatsUsed: number;
  seatLimit: number;
  initialMembers: WorkspaceMemberRow[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"member" | "admin">("member");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const res = await inviteWorkspaceMember({ email, role });
      if (!res.success) {
        setError(res.error);
        return;
      }
      setNotice(`Invited ${res.data.invited_email} (${res.data.role}).`);
      setEmail("");
      router.refresh();
    });
  }

  function handleRevoke(memberId: string) {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const res = await revokeWorkspaceMember(memberId);
      if (!res.success) {
        setError(res.error);
        return;
      }
      setNotice("Team seat revoked.");
      router.refresh();
    });
  }

  const seatsRemaining = Math.max(0, seatLimit - seatsUsed);

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent-primary">
            Collaboration
          </p>
          <h1 className="mt-1 font-serif text-3xl font-semibold text-text-primary">
            Team &amp; Seats
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            Manage members in <strong className="text-text-primary">{workspaceName}</strong>.
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-surface px-4 py-2.5 text-sm">
          <span className="font-semibold text-text-primary">
            {seatsUsed} / {seatLimit} seats used
          </span>
          <span className="ml-2 text-xs text-text-secondary">
            ({seatsRemaining} remaining)
          </span>
        </div>
      </div>

      <form
        onSubmit={handleInvite}
        className="rounded-[20px] border border-border bg-surface p-6 space-y-4"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-text-primary">
          <UserPlus className="h-4 w-4 text-accent-primary" />
          <span>Invite a teammate</span>
        </div>

        <div className="grid gap-3 sm:grid-cols-[1.5fr_.7fr_auto] sm:items-end">
          <div>
            <Label htmlFor="inviteEmail">Teammate email</Label>
            <Input
              id="inviteEmail"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="teammate@company.com"
              className="mt-1.5"
            />
          </div>
          <div>
            <Label htmlFor="inviteRole">Role</Label>
            <select
              id="inviteRole"
              value={role}
              onChange={(e) => setRole(e.target.value as "member" | "admin")}
              className="mt-1.5 h-10 w-full rounded-[6px] border border-border bg-surface px-3 text-sm text-text-primary"
            >
              <option value="member">Member</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <Button type="submit" disabled={isPending || seatsRemaining === 0}>
            {isPending ? "Inviting..." : "Send invite"}
          </Button>
        </div>

        {error && <FormError message={error} />}
        {notice && (
          <p className="rounded-xl border border-[#246344]/30 bg-[#DDEBE2]/60 px-3 py-2 text-xs font-medium text-[#246344]">
            {notice}
          </p>
        )}
      </form>

      <div className="rounded-[20px] border border-border bg-surface p-6">
        <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-text-primary">
          <UsersRound className="h-4 w-4 text-accent-primary" />
          <span>Workspace Roster</span>
        </div>

        <div className="divide-y divide-border">
          {initialMembers.map((member) => (
            <div
              key={member.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
            >
              <div>
                <p className="font-medium text-text-primary">{member.invited_email}</p>
                <p className="text-xs capitalize text-text-secondary">
                  {member.role} · {member.status}
                </p>
              </div>
              {member.role !== "owner" && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isPending}
                  onClick={() => handleRevoke(member.id)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Revoke
                </Button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
