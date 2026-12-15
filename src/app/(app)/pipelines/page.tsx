import type { Metadata } from "next";
import Link from "next/link";
import { getPipelines } from "@/actions/pipelines";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { getWorkspaceEntitlements } from "@/lib/billing/entitlements";
import { hasFeature } from "@/lib/billing/plans";
import { PipelineEditor } from "@/components/sales-os/pipeline-editor";

export const metadata: Metadata = {
  title: "Sales Pipelines — Vanessa",
  description: "Configure customizable stages, probabilities, currencies, and qualification rules.",
};

export default async function PipelinesPage() {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8 text-sm text-text-secondary">
        Sign in to configure pipelines.
      </div>
    );
  }
  const { supabase, user } = auth;
  const [pipelinesRes, entitlements] = await Promise.all([
    getPipelines(),
    getWorkspaceEntitlements(supabase, user.id),
  ]);
  if (!pipelinesRes.success) return <div role="alert" className="mx-auto max-w-6xl px-4 py-8 text-sm text-danger">Couldn’t load pipelines. Refresh to try again.</div>;


  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 md:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-text-primary sm:text-3xl">
            Sales Pipelines &amp; Stages
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            Tailor stage order, probabilities, qualification criteria, default currency, and lost-deal reasons to your sales process.
          </p>
        </div>
        <Link
          href="/deals"
          className="rounded-lg border border-border bg-surface px-3.5 py-2 text-xs font-medium text-text-primary hover:border-accent-primary"
        >
          ← Back to Deals Board
        </Link>
      </div>

      <PipelineEditor
        initialPipelines={pipelinesRes.success ? pipelinesRes.data : []}
        canMultiPipeline={hasFeature(entitlements, "multi_pipeline")}
      />
    </div>
  );
}
