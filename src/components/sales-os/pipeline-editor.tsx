"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Save, Lock, Check } from "lucide-react";
import {
  createPipeline,
  updatePipelineSettings,
  upsertPipelineStage,
} from "@/actions/pipelines";
import type { PipelineStage, PipelineWithStages } from "@/types/sales-os";
import { SUPPORTED_CURRENCIES } from "@/lib/intl/format";
import { LockedFeatureCard } from "@/components/billing/locked-feature-card";

interface PipelineEditorProps {
  initialPipelines: PipelineWithStages[];
  canMultiPipeline: boolean;
}

export function PipelineEditor({
  initialPipelines,
  canMultiPipeline,
}: PipelineEditorProps) {
  const router = useRouter();
  const [pipelines, setPipelines] = useState(initialPipelines);
  const [selectedId, setSelectedId] = useState(initialPipelines[0]?.id ?? "");
  const [newName, setNewName] = useState("");
  const [newObjective, setNewObjective] = useState("");
  const [newCurrency, setNewCurrency] = useState("USD");
  const [showUpgrade, setShowUpgrade] = useState(false);

  // Add stage state
  const [addStageName, setAddStageName] = useState("");
  const [addStageProb, setAddStageProb] = useState("50");
  const [addStageCriteria, setAddStageCriteria] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const current = pipelines.find((p) => p.id === selectedId) ?? pipelines[0] ?? null;

  const [pipelineName, setPipelineName] = useState(current?.name ?? "");
  const [pipelineCurrency, setPipelineCurrency] = useState(current?.default_currency ?? "USD");
  const [pipelineObjective, setPipelineObjective] = useState(current?.sales_objective ?? "");
  const [lostReasonsText, setLostReasonsText] = useState(
    (current?.lost_reasons ?? []).join("\n")
  );

  function selectPipeline(p: PipelineWithStages) {
    setSelectedId(p.id);
    setPipelineName(p.name);
    setPipelineCurrency(p.default_currency);
    setPipelineObjective(p.sales_objective ?? "");
    setLostReasonsText((p.lost_reasons ?? []).join("\n"));
    setNotice(null);
    setErrorMsg(null);
  }

  function handleSavePipeline(e: React.FormEvent) {
    e.preventDefault();
    if (!current) return;
    setNotice(null);
    setErrorMsg(null);
    const lostReasons = lostReasonsText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    startTransition(async () => {
      const res = await updatePipelineSettings(current.id, {
        name: pipelineName,
        default_currency: pipelineCurrency,
        sales_objective: pipelineObjective || null,
        lost_reasons: lostReasons,
      });
      if (!res.success) {
        setErrorMsg(res.error);
        return;
      }
      setPipelines((prev) =>
        prev.map((p) => (p.id === current.id ? { ...p, ...res.data } : p))
      );
      setNotice("Pipeline settings saved.");
      router.refresh();
    });
  }

  function handleSaveStage(stage: PipelineStage, updates: Partial<PipelineStage>) {
    if (!current) return;
    setErrorMsg(null);
    setNotice(null);
    startTransition(async () => {
      const res = await upsertPipelineStage(current.id, {
        id: stage.id,
        name: updates.name ?? stage.name,
        sort_order: updates.sort_order ?? stage.sort_order,
        default_probability: updates.default_probability ?? stage.default_probability,
        qualification_criteria: updates.qualification_criteria ?? stage.qualification_criteria,
        color_token: stage.color_token,
        is_won: stage.is_won,
        is_lost: stage.is_lost,
      });
      if (!res.success) {
        setErrorMsg(res.error);
        return;
      }
      setPipelines((prev) =>
        prev.map((p) =>
          p.id === current.id
            ? {
                ...p,
                stages: p.stages
                  .map((s) => (s.id === stage.id ? res.data : s))
                  .sort((a, b) => a.sort_order - b.sort_order),
              }
            : p
        )
      );
      setNotice(`Stage "${res.data.name}" updated.`);
      router.refresh();
    });
  }

  function handleAddStage(e: React.FormEvent) {
    e.preventDefault();
    if (!current || !addStageName.trim()) return;
    setErrorMsg(null);
    setNotice(null);
    startTransition(async () => {
      const maxOrder = current.stages.reduce((m, s) => Math.max(m, s.sort_order), 0);
      const res = await upsertPipelineStage(current.id, {
        name: addStageName.trim(),
        sort_order: maxOrder + 1,
        default_probability: Number(addStageProb) || 50,
        qualification_criteria: addStageCriteria.trim() || null,
        color_token: "indigo",
        is_won: false,
        is_lost: false,
      });
      if (!res.success) {
        setErrorMsg(res.error);
        return;
      }
      setPipelines((prev) =>
        prev.map((p) =>
          p.id === current.id
            ? { ...p, stages: [...p.stages, res.data].sort((a, b) => a.sort_order - b.sort_order) }
            : p
        )
      );
      setAddStageName("");
      setAddStageCriteria("");
      setNotice(`Added stage "${res.data.name}".`);
      router.refresh();
    });
  }

  function handleCreatePipeline(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setNotice(null);
    startTransition(async () => {
      const res = await createPipeline({
        name: newName,
        sales_objective: newObjective || null,
        default_currency: newCurrency,
      });
      if (!res.success) {
        if (res.code === "PLAN_UPGRADE_REQUIRED" || res.code === "PLAN_LIMIT_EXCEEDED") {
          setShowUpgrade(true);
          return;
        }
        setErrorMsg(res.error);
        return;
      }
      setPipelines((prev) => [...prev, res.data]);
      selectPipeline(res.data);
      setNewName("");
      setNewObjective("");
      setNotice(`Created pipeline "${res.data.name}".`);
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {/* Pipeline Selector Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {pipelines.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => selectPipeline(p)}
            className={`rounded-lg px-3.5 py-2 text-xs font-medium ${
              current?.id === p.id
                ? "bg-accent-primary text-white"
                : "border border-border bg-surface text-text-secondary hover:text-text-primary"
            }`}
          >
            {p.name} ({p.default_currency})
          </button>
        ))}
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-3 text-xs text-danger">
          {errorMsg}
        </div>
      )}
      {notice && (
        <div className="flex items-center gap-2 rounded-lg border border-[#15572E]/25 bg-[#DDF3E4] px-4 py-3 text-xs font-medium text-[#15572E]">
          <Check className="h-4 w-4" aria-hidden="true" />
          {notice}
        </div>
      )}

      {current && (
        <div className="grid gap-6 lg:grid-cols-[2fr_3fr]">
          {/* Left: Pipeline settings + create new */}
          <div className="space-y-6">
            <form
              onSubmit={handleSavePipeline}
              className="space-y-3 rounded-xl border border-border bg-surface p-5 text-sm"
            >
              <h2 className="font-serif text-lg font-semibold text-text-primary">
                Pipeline Settings
              </h2>
              <div>
                <label className="mb-1 block text-xs font-medium text-text-secondary">
                  Pipeline Name
                </label>
                <input
                  required
                  value={pipelineName}
                  onChange={(e) => setPipelineName(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-text-secondary">
                  Default Currency
                </label>
                <select
                  value={pipelineCurrency}
                  onChange={(e) => setPipelineCurrency(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-sm text-text-primary"
                >
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-text-secondary">
                  Sales Objective
                </label>
                <input
                  value={pipelineObjective}
                  onChange={(e) => setPipelineObjective(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-text-secondary">
                  Lost-Deal Reasons (one per line)
                </label>
                <textarea
                  rows={4}
                  value={lostReasonsText}
                  onChange={(e) => setLostReasonsText(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-text-primary"
                />
              </div>
              <button
                type="submit"
                disabled={isPending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent-primary px-4 py-2 text-xs font-semibold text-white"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                Save Pipeline Settings
              </button>
            </form>

            {/* Create second / additional pipeline */}
            {canMultiPipeline || pipelines.length === 0 ? (
              <form
                onSubmit={handleCreatePipeline}
                className="space-y-3 rounded-xl border border-border bg-surface p-5 text-sm"
              >
                <h2 className="font-serif text-lg font-semibold text-text-primary">
                  Add Another Pipeline
                </h2>
                <input
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Pipeline name (e.g., Retail D2C, Enterprise RFPs)"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
                />
                <div className="grid gap-2 sm:grid-cols-2">
                  <select
                    value={newCurrency}
                    onChange={(e) => setNewCurrency(e.target.value)}
                    className="rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs text-text-primary"
                  >
                    {SUPPORTED_CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                  <input
                    value={newObjective}
                    onChange={(e) => setNewObjective(e.target.value)}
                    placeholder="Objective"
                    className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-text-primary"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-4 py-2 text-xs font-semibold text-text-primary hover:border-accent-primary"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Create Pipeline
                </button>
              </form>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-medium text-text-secondary">
                  <Lock className="h-3.5 w-3.5 text-accent-primary" aria-hidden="true" />
                  Free includes 1 customizable pipeline.
                </div>
                <LockedFeatureCard feature="multi_pipeline" compact />
              </div>
            )}

            {showUpgrade && <LockedFeatureCard feature="multi_pipeline" compact />}
          </div>

          {/* Right: Stage rows editor */}
          <div className="space-y-4 rounded-xl border border-border bg-surface p-5">
            <h2 className="font-serif text-lg font-semibold text-text-primary">
              Stages &amp; Qualification Criteria
            </h2>
            <p className="text-xs text-text-secondary">
              Customize stage names, order, win probabilities, and required qualification milestones.
            </p>

            <div className="space-y-3">
              {current.stages.map((stage) => (
                <StageRow
                  key={stage.id}
                  stage={stage}
                  isPending={isPending}
                  onSave={(updates) => handleSaveStage(stage, updates)}
                />
              ))}
            </div>

            <form
              onSubmit={handleAddStage}
              className="mt-4 grid gap-2 rounded-lg border border-dashed border-border bg-background p-3 sm:grid-cols-[2fr_90px_2fr_auto]"
            >
              <input
                value={addStageName}
                onChange={(e) => setAddStageName(e.target.value)}
                placeholder="New stage name"
                className="rounded border border-border bg-surface px-2.5 py-1.5 text-xs text-text-primary"
              />
              <input
                type="number"
                min="0"
                max="100"
                value={addStageProb}
                onChange={(e) => setAddStageProb(e.target.value)}
                aria-label="Probability percentage"
                className="rounded border border-border bg-surface px-2.5 py-1.5 font-mono text-xs text-text-primary"
              />
              <input
                value={addStageCriteria}
                onChange={(e) => setAddStageCriteria(e.target.value)}
                placeholder="Qualification milestone"
                className="rounded border border-border bg-surface px-2.5 py-1.5 text-xs text-text-primary"
              />
              <button
                type="submit"
                disabled={isPending}
                className="rounded bg-accent-primary px-3 py-1.5 text-xs font-semibold text-white"
              >
                + Add
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function StageRow({
  stage,
  isPending,
  onSave,
}: {
  stage: PipelineStage;
  isPending: boolean;
  onSave: (updates: Partial<PipelineStage>) => void;
}) {
  const [name, setName] = useState(stage.name);
  const [order, setOrder] = useState(String(stage.sort_order));
  const [prob, setProb] = useState(String(stage.default_probability));
  const [criteria, setCriteria] = useState(stage.qualification_criteria ?? "");

  return (
    <div className="rounded-lg border border-border bg-background p-3 text-xs">
      <div className="grid gap-2 sm:grid-cols-[64px_1fr_80px_auto]">
        <div>
          <label className="mb-0.5 block text-[10px] text-text-secondary">Order</label>
          <input
            type="number"
            min="1"
            value={order}
            onChange={(e) => setOrder(e.target.value)}
            className="w-full rounded border border-border bg-surface px-2 py-1 font-mono text-xs text-text-primary"
          />
        </div>
        <div>
          <label className="mb-0.5 block text-[10px] text-text-secondary">
            Stage Name {stage.is_won ? "(Won)" : stage.is_lost ? "(Lost)" : ""}
          </label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded border border-border bg-surface px-2.5 py-1 text-xs font-medium text-text-primary"
          />
        </div>
        <div>
          <label className="mb-0.5 block text-[10px] text-text-secondary">Prob %</label>
          <input
            type="number"
            min="0"
            max="100"
            value={prob}
            onChange={(e) => setProb(e.target.value)}
            className="w-full rounded border border-border bg-surface px-2 py-1 font-mono text-xs text-text-primary"
          />
        </div>
        <div className="flex items-end">
          <button
            type="button"
            disabled={isPending}
            onClick={() =>
              onSave({
                name,
                sort_order: Number(order) || stage.sort_order,
                default_probability: Number(prob) || 0,
                qualification_criteria: criteria || null,
              })
            }
            className="rounded border border-border bg-surface px-3 py-1 font-medium text-text-primary hover:border-accent-primary"
          >
            Save
          </button>
        </div>
      </div>
      <div className="mt-2">
        <input
          value={criteria}
          onChange={(e) => setCriteria(e.target.value)}
          placeholder="Qualification requirements for this stage..."
          className="w-full rounded border border-border bg-surface px-2.5 py-1 text-xs text-text-secondary"
        />
      </div>
    </div>
  );
}
