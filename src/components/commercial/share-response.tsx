"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { respondToSharedProposal } from "@/actions/public-share";
import { Input } from "@/components/ui/input";

export function ShareResponseForm({ token }: { token: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [pending, setPending] = useState<"accept" | "decline" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function respond(decision: "accept" | "decline") {
    setPending(decision);
    setError(null);
    const result = await respondToSharedProposal({ token, decision, clientName: name });
    setPending(null);
    if (!result.success) {
      setError(result.error);
      return;
    }
    setDone(result.data.already ? `Already ${result.data.status}.` : `Recorded as ${result.data.status}.`);
    router.refresh();
  }

  if (done) return <p className="text-sm font-medium">{done}</p>;

  return (
    <div className="space-y-3">
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Your name (optional)</span>
        <Input value={name} onChange={(event) => setName(event.target.value)} maxLength={120} />
      </label>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={pending !== null}
          onClick={() => respond("accept")}
          className="rounded-xl bg-accent-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          {pending === "accept" ? "Saving…" : "Accept quotation"}
        </button>
        <button
          type="button"
          disabled={pending !== null}
          onClick={() => respond("decline")}
          className="rounded-xl border border-border bg-surface px-4 py-2 text-sm font-medium disabled:opacity-60"
        >
          {pending === "decline" ? "Saving…" : "Decline"}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <p className="text-xs text-text-secondary">
        This records your decision for the seller. It is not a certified electronic signature, and it does not by itself close the deal.
      </p>
    </div>
  );
}
