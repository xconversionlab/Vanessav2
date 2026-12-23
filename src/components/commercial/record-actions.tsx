"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { reviseProposal, sendProposal } from "@/actions/proposals";
import { setRoomStatus } from "@/actions/deal-rooms";
import { updateCommitmentStatus } from "@/actions/retention";
import { deleteTarget } from "@/actions/forecast";
import { approveWorkflowRun, dismissWorkflowRun, runWorkflow, setWorkflowActive } from "@/actions/workflows";

function useRun(action: () => Promise<{ success: boolean; error?: string }>, after?: (id?: string) => void) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run() {
    setPending(true);
    setError(null);
    const result = await action();
    setPending(false);
    if (!result.success) {
      setError(result.error ?? "Something went wrong.");
      return;
    }
    after?.();
    router.refresh();
  }
  return { pending, error, run };
}

export function BusyButton({
  label,
  pendingLabel,
  onClick,
  pending,
  tone = "primary",
}: {
  label: string;
  pendingLabel: string;
  onClick: () => void;
  pending: boolean;
  tone?: "primary" | "secondary";
}) {
  return (
    <button
      type="button"
      disabled={pending}
      onClick={onClick}
      className={
        tone === "primary"
          ? "rounded-xl bg-accent-primary px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
          : "rounded-xl border border-border bg-surface px-3 py-2 text-sm font-medium disabled:opacity-60"
      }
    >
      {pending ? pendingLabel : label}
    </button>
  );
}

export function InlineError({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="text-xs text-danger">
      {error}
    </p>
  );
}

export function SendProposalButton({ id }: { id: string }) {
  const state = useRun(() => sendProposal(id));
  return (
    <div>
      <BusyButton label="Mark sent" pendingLabel="Sending…" pending={state.pending} onClick={state.run} />
      <InlineError error={state.error} />
    </div>
  );
}

export function ReviseProposalButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <BusyButton
        label="New revision"
        pendingLabel="Copying…"
        pending={pending}
        tone="secondary"
        onClick={async () => {
          setPending(true);
          setError(null);
          const result = await reviseProposal(id);
          setPending(false);
          if (!result.success) {
            setError(result.error);
            return;
          }
          router.push(`/proposals/${result.data.id}`);
          router.refresh();
        }}
      />
      <InlineError error={error} />
    </div>
  );
}

export function RoomStatusButtons({ id, status }: { id: string; status: string }) {
  const share = useRun(() => setRoomStatus(id, "shared"));
  const close = useRun(() => setRoomStatus(id, "closed"));
  return (
    <div className="flex flex-wrap gap-2">
      {status !== "shared" && status !== "closed" && (
        <BusyButton label="Share with client" pendingLabel="Sharing…" pending={share.pending} onClick={share.run} />
      )}
      {status !== "closed" && (
        <BusyButton label="Close room" pendingLabel="Closing…" pending={close.pending} tone="secondary" onClick={close.run} />
      )}
      <InlineError error={share.error ?? close.error} />
    </div>
  );
}

export function CommitmentStatusSelect({ id, status }: { id: string; status: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  return (
    <div>
      <select
        aria-label="Renewal status"
        className="h-10 rounded-[8px] border border-border bg-surface px-2 text-sm"
        value={status}
        disabled={pending}
        onChange={async (event) => {
          setPending(true);
          setError(null);
          const result = await updateCommitmentStatus(id, event.target.value);
          setPending(false);
          if (!result.success) setError(result.error);
          else router.refresh();
        }}
      >
        <option value="upcoming">Upcoming</option>
        <option value="due">Due</option>
        <option value="won_again">Won again</option>
        <option value="lost">Lost</option>
        <option value="dismissed">Dismissed</option>
      </select>
      <InlineError error={error} />
    </div>
  );
}

export function DeleteTargetButton({ id }: { id: string }) {
  const state = useRun(() => deleteTarget(id));
  return (
    <div>
      <BusyButton label="Remove" pendingLabel="Removing…" pending={state.pending} tone="secondary" onClick={state.run} />
      <InlineError error={state.error} />
    </div>
  );
}

export function WorkflowButtons({ id, active }: { id: string; active: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState<"run" | "pause" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <BusyButton
        label="Run check"
        pendingLabel="Checking…"
        pending={pending === "run"}
        onClick={async () => {
          setPending("run");
          setError(null);
          setNote(null);
          const result = await runWorkflow(id);
          setPending(null);
          if (!result.success) {
            setError(result.error);
            return;
          }
          setNote(
            `Approval queue ${result.data.pending}. Completed ${result.data.created}. Already recorded ${result.data.skipped}.`
          );
          router.refresh();
        }}
      />
      <BusyButton
        label={active ? "Pause" : "Resume"}
        pendingLabel="Saving…"
        pending={pending === "pause"}
        tone="secondary"
        onClick={async () => {
          setPending("pause");
          setError(null);
          const result = await setWorkflowActive(id, !active);
          setPending(null);
          if (!result.success) setError(result.error);
          else router.refresh();
        }}
      />
      <InlineError error={error} />
      {note && <p className="text-xs text-text-secondary">{note}</p>}
    </div>
  );
}

export function RunDecisionButtons({ id }: { id: string }) {
  const approve = useRun(() => approveWorkflowRun(id));
  const dismiss = useRun(() => dismissWorkflowRun(id));
  return (
    <div className="flex flex-wrap gap-2">
      <BusyButton label="Approve" pendingLabel="Approving…" pending={approve.pending} onClick={approve.run} />
      <BusyButton label="Skip" pendingLabel="Skipping…" pending={dismiss.pending} tone="secondary" onClick={dismiss.run} />
      <InlineError error={approve.error ?? dismiss.error} />
    </div>
  );
}
