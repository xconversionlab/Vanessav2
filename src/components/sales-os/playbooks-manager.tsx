"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Sparkles, BookOpen, Archive, Plus } from "lucide-react";
import {
  archivePlaybook,
  createPlaybook,
  generateAiPlaybook,
} from "@/actions/intelligence";
import type { CatalogItem, SalesPlaybook } from "@/types/sales-os";

interface PlaybooksManagerProps {
  initialPlaybooks: SalesPlaybook[];
  catalogItems: CatalogItem[];
}

export function PlaybooksManager({
  initialPlaybooks,
  catalogItems,
}: PlaybooksManagerProps) {
  const router = useRouter();
  const [playbooks, setPlaybooks] = useState(initialPlaybooks);
  const [objective, setObjective] = useState(
    "Qualify buyer needs and book a next-step proposal review"
  );
  const [targetSegment, setTargetSegment] = useState("High-intent inbound prospects");
  const [businessModel, setBusinessModel] = useState<"any" | "b2b" | "b2c" | "d2c" | "hybrid">(
    "any"
  );
  const [catalogItemId, setCatalogItemId] = useState("");
  const [manualTitle, setManualTitle] = useState("");
  const [manualScript, setManualScript] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleAiGenerate(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    startTransition(async () => {
      const res = await generateAiPlaybook({
        objective,
        targetSegment,
        businessModel,
        catalogItemId: catalogItemId || null,
      });
      if (!res.success) {
        setErrorMsg(res.error);
        return;
      }
      setPlaybooks((prev) => [res.data, ...prev]);
      router.refresh();
    });
  }

  function handleManualCreate(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    startTransition(async () => {
      const res = await createPlaybook({
        title: manualTitle,
        business_model: businessModel,
        target_segment: targetSegment || null,
        objective: objective || null,
        opening_script: manualScript || null,
        catalog_item_id: catalogItemId || null,
      });
      if (!res.success) {
        setErrorMsg(res.error);
        return;
      }
      setPlaybooks((prev) => [res.data, ...prev]);
      setManualTitle("");
      setManualScript("");
      router.refresh();
    });
  }

  function handleArchive(id: string) {
    startTransition(async () => {
      const res = await archivePlaybook(id);
      if (res.success) {
        setPlaybooks((prev) => prev.filter((p) => p.id !== id));
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-3 text-xs text-danger">
          {errorMsg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <form
          onSubmit={handleAiGenerate}
          className="space-y-3 rounded-xl border border-border bg-surface p-5 text-xs"
        >
          <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-text-primary">
            <Sparkles className="h-4 w-4 text-accent-primary" aria-hidden="true" />
            AI Playbook Generator
          </h2>
          <p className="text-text-secondary">
            Generates discovery questions, value framing, and objection handlers tailored to your Business Profile and Catalogue.
          </p>
          <div>
            <label className="mb-1 block font-medium text-text-secondary">Sales Objective</label>
            <input
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-text-primary"
            />
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-text-secondary">Target Segment</label>
              <input
                value={targetSegment}
                onChange={(e) => setTargetSegment(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-text-primary"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-text-secondary">Motion</label>
              <select
                value={businessModel}
                onChange={(e) => setBusinessModel(e.target.value as typeof businessModel)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-text-primary"
              >
                <option value="any">Universal (All motions)</option>
                <option value="b2b">B2B</option>
                <option value="b2c">B2C</option>
                <option value="d2c">D2C</option>
                <option value="hybrid">Hybrid</option>
              </select>
            </div>
          </div>
          {catalogItems.length > 0 && (
            <div>
              <label className="mb-1 block font-medium text-text-secondary">
                Focus Offering (optional)
              </label>
              <select
                value={catalogItemId}
                onChange={(e) => setCatalogItemId(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-text-primary"
              >
                <option value="">All Business Offerings</option>
                {catalogItems.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent-primary px-4 py-2 text-xs font-semibold text-white hover:bg-accent-primary/90 disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            {isPending ? "Generating..." : "Generate Tailored Playbook"}
          </button>
        </form>

        <form
          onSubmit={handleManualCreate}
          className="space-y-3 rounded-xl border border-border bg-surface p-5 text-xs"
        >
          <h2 className="flex items-center gap-2 font-serif text-lg font-semibold text-text-primary">
            <Plus className="h-4 w-4 text-accent-primary" aria-hidden="true" />
            Create Custom Playbook
          </h2>
          <div>
            <label className="mb-1 block font-medium text-text-secondary">Playbook Title *</label>
            <input
              required
              value={manualTitle}
              onChange={(e) => setManualTitle(e.target.value)}
              placeholder="e.g., Inbound Consultation Discovery Guide"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-text-primary"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-text-secondary">Opening Script</label>
            <textarea
              rows={4}
              value={manualScript}
              onChange={(e) => setManualScript(e.target.value)}
              placeholder="How your team opens the conversation..."
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-text-primary"
            />
          </div>
          <button
            type="submit"
            disabled={isPending}
            className="rounded-lg border border-border bg-background px-4 py-2 text-xs font-semibold text-text-primary hover:border-accent-primary"
          >
            Save Playbook
          </button>
        </form>
      </div>

      {/* Playbook Cards */}
      <div className="space-y-4">
        <h2 className="font-serif text-lg font-semibold text-text-primary">
          Saved Playbooks ({playbooks.length})
        </h2>
        {playbooks.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface p-6 text-xs text-text-secondary">
            No playbooks saved yet. Generate one with Vanessa AI above or write your own.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {playbooks.map((pb) => {
              const handlers = Array.isArray(pb.objection_handlers)
                ? (pb.objection_handlers as { objection: string; response: string }[])
                : [];
              return (
                <div key={pb.id} className="rounded-xl border border-border bg-surface p-5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-text-primary">
                        <BookOpen className="h-4 w-4 text-accent-primary" aria-hidden="true" />
                        {pb.title}
                      </h3>
                      <p className="mt-0.5 text-text-secondary">
                        {[pb.business_model.toUpperCase(), pb.target_segment].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleArchive(pb.id)}
                      aria-label="Archive playbook"
                      className="rounded p-1 text-text-secondary hover:text-danger"
                    >
                      <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  {pb.opening_script && (
                    <p className="mt-3 rounded-lg bg-background p-3 text-text-primary">
                      <strong>Opening:</strong> {pb.opening_script}
                    </p>
                  )}
                  {pb.discovery_questions.length > 0 && (
                    <div className="mt-3">
                      <p className="font-semibold text-text-primary">Discovery Questions</p>
                      <ul className="mt-1 list-disc space-y-1 pl-4 text-text-secondary">
                        {pb.discovery_questions.map((q, i) => (
                          <li key={i}>{q}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {handlers.length > 0 && (
                    <div className="mt-3">
                      <p className="font-semibold text-text-primary">Objection Handlers</p>
                      <div className="mt-1 space-y-1.5">
                        {handlers.slice(0, 3).map((h, i) => (
                          <div key={i} className="rounded border border-border bg-background p-2">
                            <p className="font-medium text-text-primary">{h.objection}</p>
                            <p className="text-text-secondary">{h.response}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
