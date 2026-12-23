"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { addRoomItem, createRoom } from "@/actions/deal-rooms";
import { saveCommitment } from "@/actions/retention";
import { saveTarget } from "@/actions/forecast";
import { saveWorkflow } from "@/actions/workflows";
import { applyIndustryTemplate } from "@/actions/industry-templates";
import { Input } from "@/components/ui/input";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium">{label}</span>
      {children}
    </label>
  );
}

const selectClass =
  "h-10 w-full rounded-[8px] border border-border bg-surface px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary";

export function RoomForm({
  dealId,
  defaultTitle,
  deals = [],
}: {
  dealId?: string;
  defaultTitle?: string;
  deals?: { id: string; title: string }[];
}) {
  const router = useRouter();
  const [title, setTitle] = useState(defaultTitle ?? "");
  const [intro, setIntro] = useState("");
  const [deal, setDeal] = useState(dealId ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="space-y-3"
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setError(null);
        const result = await createRoom({ dealId: deal, title, intro });
        setPending(false);
        if (!result.success) {
          setError(result.error);
          return;
        }
        router.push(`/rooms/${result.data.id}`);
      }}
    >
      {!dealId && deals.length === 0 && (
        <p className="text-sm text-text-secondary">
          A room has to belong to a deal. Create one first, then come back. There is no sample deal.
        </p>
      )}
      {!dealId && deals.length > 0 && (
        <Field label="Deal">
          <select className={selectClass} value={deal} onChange={(event) => setDeal(event.target.value)} required>
            <option value="">Choose a deal</option>
            {deals.map((item) => (
              <option key={item.id} value={item.id}>{item.title}</option>
            ))}
          </select>
        </Field>
      )}
      <Field label="Room title">
        <Input value={title} onChange={(event) => setTitle(event.target.value)} required />
      </Field>
      <Field label="Introduction">
        <textarea className="min-h-24 w-full rounded-[8px] border border-border bg-surface px-3 py-2 text-sm" value={intro} onChange={(event) => setIntro(event.target.value)} />
      </Field>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <button
        type="submit"
        disabled={pending || (!dealId && deals.length === 0)}
        aria-busy={pending}
        className="rounded-xl bg-accent-primary px-4 py-2 text-sm font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary disabled:opacity-60"
      >
        {pending ? "Creating…" : "Create room"}
      </button>
    </form>
  );
}

export function RoomItemForm({
  roomId,
  proposals,
}: {
  roomId: string;
  proposals: { id: string; label: string }[];
}) {
  const router = useRouter();
  const [kind, setKind] = useState("note");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [proposalId, setProposalId] = useState(proposals[0]?.id ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="space-y-3"
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setError(null);
        const result = await addRoomItem({ roomId, kind, title, body, proposalId: kind === "proposal" ? proposalId : "" });
        setPending(false);
        if (!result.success) {
          setError(result.error);
          return;
        }
        setTitle("");
        setBody("");
        router.refresh();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Kind">
          <select className={selectClass} value={kind} onChange={(event) => setKind(event.target.value)}>
            <option value="note">Note</option>
            <option value="proposal">Quotation</option>
            <option value="milestone">Milestone</option>
            <option value="decision">Decision</option>
            <option value="document">Document note</option>
          </select>
        </Field>
        <Field label="Title">
          <Input value={title} onChange={(event) => setTitle(event.target.value)} required />
        </Field>
      </div>
      {kind === "proposal" && (
        <Field label="Quotation on this deal">
          <select className={selectClass} value={proposalId} onChange={(event) => setProposalId(event.target.value)}>
            {proposals.length === 0 && <option value="">No quotations on this deal yet</option>}
            {proposals.map((proposal) => (
              <option key={proposal.id} value={proposal.id}>{proposal.label}</option>
            ))}
          </select>
        </Field>
      )}
      <Field label="Body">
        <textarea className="min-h-20 w-full rounded-[8px] border border-border bg-surface px-3 py-2 text-sm" value={body} onChange={(event) => setBody(event.target.value)} />
      </Field>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <button disabled={pending} className="rounded-xl bg-accent-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
        {pending ? "Adding…" : "Add to room"}
      </button>
    </form>
  );
}

export function CommitmentForm({
  companyId,
  dealId,
  defaultTitle,
}: {
  companyId?: string;
  dealId?: string;
  defaultTitle?: string;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(defaultTitle ?? "");
  const [kind, setKind] = useState(companyId ? "reactivation" : "renewal");
  const [renewalDate, setRenewalDate] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [notes, setNotes] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="space-y-3"
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setError(null);
        const result = await saveCommitment({
          title,
          kind,
          renewalDate,
          amount,
          currency,
          companyId: companyId ?? "",
          dealId: dealId ?? "",
          notes,
        });
        setPending(false);
        if (!result.success) {
          setError(result.error);
          return;
        }
        setTitle("");
        router.refresh();
      }}
    >
      <Field label="Title">
        <Input value={title} onChange={(event) => setTitle(event.target.value)} required />
      </Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Kind">
          <select className={selectClass} value={kind} onChange={(event) => setKind(event.target.value)}>
            <option value="renewal">Renewal</option>
            <option value="reactivation">Reactivation</option>
            <option value="repeat">Repeat sale</option>
          </select>
        </Field>
        <Field label="Date">
          <Input type="date" value={renewalDate} onChange={(event) => setRenewalDate(event.target.value)} required />
        </Field>
        <Field label="Amount (optional)">
          <Input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" />
        </Field>
      </div>
      <Field label="Currency">
        <Input value={currency} onChange={(event) => setCurrency(event.target.value.toUpperCase())} maxLength={3} />
      </Field>
      <Field label="Notes">
        <Input value={notes} onChange={(event) => setNotes(event.target.value)} />
      </Field>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <button disabled={pending} className="rounded-xl bg-accent-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
        {pending ? "Saving…" : "Save renewal"}
      </button>
    </form>
  );
}

export function TargetForm() {
  const router = useRouter();
  const [label, setLabel] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="space-y-3"
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setError(null);
        const result = await saveTarget({ label, currency, periodStart, periodEnd, targetAmount });
        setPending(false);
        if (!result.success) {
          setError(result.error);
          return;
        }
        setLabel("");
        setTargetAmount("");
        router.refresh();
      }}
    >
      <Field label="Label">
        <Input value={label} onChange={(event) => setLabel(event.target.value)} required />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Start">
          <Input type="date" value={periodStart} onChange={(event) => setPeriodStart(event.target.value)} required />
        </Field>
        <Field label="End">
          <Input type="date" value={periodEnd} onChange={(event) => setPeriodEnd(event.target.value)} required />
        </Field>
        <Field label="Currency">
          <Input value={currency} onChange={(event) => setCurrency(event.target.value.toUpperCase())} maxLength={3} required />
        </Field>
        <Field label="Target amount">
          <Input value={targetAmount} onChange={(event) => setTargetAmount(event.target.value)} inputMode="decimal" required />
        </Field>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <button disabled={pending} className="rounded-xl bg-accent-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
        {pending ? "Saving…" : "Save target"}
      </button>
    </form>
  );
}

export function WorkflowForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [trigger, setTrigger] = useState("deal_stage_unchanged");
  const [action, setAction] = useState("create_task");
  const [thresholdDays, setThresholdDays] = useState("14");
  const [requiresApproval, setRequiresApproval] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="space-y-3"
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setError(null);
        const result = await saveWorkflow({
          name,
          trigger,
          action,
          thresholdDays: Number(thresholdDays),
          requiresApproval,
        });
        setPending(false);
        if (!result.success) {
          setError(result.error);
          return;
        }
        setName("");
        router.refresh();
      }}
    >
      <Field label="Name">
        <Input value={name} onChange={(event) => setName(event.target.value)} required />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="When">
          <select className={selectClass} value={trigger} onChange={(event) => setTrigger(event.target.value)}>
            <option value="deal_stage_unchanged">Deal stage has not changed</option>
            <option value="followup_overdue">Follow-up is overdue</option>
            <option value="proposal_accepted">Quotation was accepted</option>
            <option value="renewal_due">Renewal date is near</option>
          </select>
        </Field>
        <Field label="Then">
          <select className={selectClass} value={action} onChange={(event) => setAction(event.target.value)}>
            <option value="create_task">Create a task</option>
            <option value="flag_review">Flag for review only</option>
          </select>
        </Field>
      </div>
      <Field label="Threshold in days">
        <Input value={thresholdDays} onChange={(event) => setThresholdDays(event.target.value)} inputMode="numeric" required />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={requiresApproval} onChange={(event) => setRequiresApproval(event.target.checked)} />
        Require approval before a task is created
      </label>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <button disabled={pending} className="rounded-xl bg-accent-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
        {pending ? "Saving…" : "Save workflow"}
      </button>
    </form>
  );
}

export function ApplyIndustryButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <button
        type="button"
        disabled={pending}
        className="rounded-xl bg-accent-primary px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
        onClick={async () => {
          setPending(true);
          setError(null);
          setMessage(null);
          const result = await applyIndustryTemplate(id);
          setPending(false);
          if (!result.success) {
            setError(result.error);
            return;
          }
          setMessage(`${result.data.pipelineMessage} ${result.data.fieldsNote} ${result.data.workflowsNote}`);
          router.refresh();
        }}
      >
        {pending ? "Applying…" : "Apply template"}
      </button>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      {message && <p className="mt-2 text-sm text-text-secondary">{message}</p>}
    </div>
  );
}
