import type { Metadata } from "next";
import { listWorkflows } from "@/actions/workflows";
import { LockedFeatureCard } from "@/components/billing/locked-feature-card";
import { WorkflowForm } from "@/components/commercial/extra-forms";
import { RunDecisionButtons, WorkflowButtons } from "@/components/commercial/record-actions";
import { pageFeature } from "@/lib/commercial/session";

export const metadata: Metadata = { title: "Workflows — Vanessa" };

const TRIGGERS: Record<string, string> = {
  deal_stage_unchanged: "Stage unchanged",
  followup_overdue: "Follow-up overdue",
  proposal_accepted: "Quotation accepted",
  renewal_due: "Renewal due",
};

export default async function AutomationsPage() {
  const gate = await pageFeature("workflow_automation");
  if (!gate.allowed) return <LockedFeatureCard feature="workflow_automation" currentPlanName={gate.planName} />;
  const result = await listWorkflows();
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <h1 className="font-serif text-3xl font-semibold">Workflows</h1>
      <p className="mt-2 max-w-2xl text-sm text-text-secondary">
        The daily job at 03:00 UTC evaluates active workflows once per workspace-local date, for plans that include workflows. It creates tasks or an approval queue. It does not send email. Run check does the same immediately. The same record is not queued twice. A failed task create is retried up to three times. If more than 100 workspaces are active, the rest wait for a later run.
      </p>
      {!result.success && <p role="alert" className="mt-4 rounded-xl border border-danger/30 bg-danger/5 p-4 text-sm text-danger">{result.error}</p>}
      {result.success && (
        <>
          <ul className="mt-6 space-y-3">
            {result.data.workflows.length === 0 && <li className="text-sm text-text-secondary">No workflows yet.</li>}
            {result.data.workflows.map((workflow) => (
              <li key={workflow.id} className="rounded-xl border border-border bg-surface p-4">
                <p className="font-medium">{workflow.name}</p>
                <p className="mt-1 text-sm text-text-secondary">
                  {TRIGGERS[workflow.trigger_kind]} · {workflow.action_kind === "create_task" ? "Create a task" : "Flag only"} · {workflow.threshold_days} days · {workflow.requires_approval ? "approval on" : "approval off"} · {workflow.is_active ? "active" : "paused"}
                </p>
                <div className="mt-3"><WorkflowButtons id={workflow.id} active={workflow.is_active} /></div>
              </li>
            ))}
          </ul>
          <section className="mt-8">
            <h2 className="font-serif text-xl">Recent runs</h2>
            <ul className="mt-3 space-y-2">
              {result.data.runs.length === 0 && <li className="text-sm text-text-secondary">No runs yet.</li>}
              {result.data.runs.map((run) => (
                <li key={run.id} className="rounded-xl border border-border p-4">
                  <p className="text-sm">{run.summary}</p>
                  <p className="mt-1 text-xs text-text-secondary">
                    {run.status} · {run.source} · attempts {run.attempt_count}
                    {run.evaluated_on ? ` · evaluated ${run.evaluated_on}` : ""} · {run.created_at.slice(0, 16).replace("T", " ")}
                  </p>
                  {run.error_message && <p className="mt-1 text-xs text-danger">{run.error_message}</p>}
                  {run.status === "pending_approval" && <div className="mt-2"><RunDecisionButtons id={run.id} /></div>}
                </li>
              ))}
            </ul>
          </section>
          <section className="mt-8 rounded-2xl border border-border bg-surface p-4">
            <h2 className="mb-3 font-serif text-xl">New workflow</h2>
            <WorkflowForm />
          </section>
        </>
      )}
    </div>
  );
}
