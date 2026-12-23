import type { Metadata } from "next";
import Link from "next/link";
import { INDUSTRY_TEMPLATES } from "@/lib/commercial/industries";
import { ApplyIndustryButton } from "@/components/commercial/extra-forms";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Industry setup — Vanessa" };

export default async function IndustryPage() {
  const auth = await requireAuthenticatedUser();
  if (!auth) redirect("/login");
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <h1 className="font-serif text-3xl font-semibold">Industry setup</h1>
      <p className="mt-2 max-w-2xl text-sm text-text-secondary">
        Applying a template creates a pipeline with real stages when that name is new, adds custom fields you do not already have, and saves recommended workflows if your plan includes them. The first pipeline is included. A second one needs Studio. Workflows need Team. Nothing here creates sample customers or sample revenue.
      </p>
      <p className="mt-2 text-sm">
        <Link href="/pipelines" className="font-semibold text-accent-primary">Open pipelines</Link>
        <span className="text-text-secondary"> after you apply one, then </span>
        <Link href="/deals?new=1" className="font-semibold text-accent-primary">add a deal</Link>.
      </p>
      <div className="mt-6 space-y-4">
        {INDUSTRY_TEMPLATES.map((template) => (
          <section key={template.id} className="rounded-2xl border border-border bg-surface p-4">
            <h2 className="font-medium">{template.label}</h2>
            <p className="mt-1 text-sm text-text-secondary">{template.summary}</p>
            <p className="mt-2 text-xs text-text-secondary">
              Pipeline “{template.pipelineName}”: {template.stages.map((stage) => stage.name).join(" → ")}
            </p>
            <p className="mt-1 text-xs text-text-secondary">
              Fields: {template.fields.map((field) => field.label).join(", ")}
            </p>
            <div className="mt-3"><ApplyIndustryButton id={template.id} /></div>
          </section>
        ))}
      </div>
    </div>
  );
}
