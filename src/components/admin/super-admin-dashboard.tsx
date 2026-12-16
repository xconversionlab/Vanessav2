"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, Save, Shield, SlidersHorizontal } from "lucide-react";
import {
  resetWorkspaceAiUsageAdmin,
  updateSubscriptionPlan,
  updateWorkspaceSubscriptionAdmin,
  type AdminAuditLogRow,
  type AdminWorkspaceSummary,
} from "@/actions/admin";
import {
  ALL_FEATURE_KEYS,
  FEATURE_DEFINITIONS,
  formatPriceMonthly,
  type FeatureKey,
  type PlanId,
  type SubscriptionPlanRecord,
} from "@/lib/billing/plans";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormError } from "@/components/ui/form-error";

export function SuperAdminDashboard({
  initialPlans,
  initialWorkspaces,
  initialAuditLogs,
  totalWorkspaces,
}: {
  initialPlans: SubscriptionPlanRecord[];
  initialWorkspaces: AdminWorkspaceSummary[];
  initialAuditLogs: AdminAuditLogRow[];
  totalWorkspaces?: number;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<"plans" | "workspaces" | "audit">("plans");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [plans, setPlans] = useState<SubscriptionPlanRecord[]>(initialPlans);
  const [selectedWsId, setSelectedWsId] = useState<string>(
    initialWorkspaces[0]?.workspaceId ?? ""
  );
  const [wsSearch, setWsSearch] = useState("");

  const selectedWs =
    initialWorkspaces.find((w) => w.workspaceId === selectedWsId) ?? initialWorkspaces[0] ?? null;

  const [wsPlanId, setWsPlanId] = useState<PlanId>(selectedWs?.planId ?? "free");
  const [wsStatus, setWsStatus] = useState<"active" | "trialing" | "past_due" | "canceled">(
    (selectedWs?.status as "active" | "trialing" | "past_due" | "canceled") ?? "active"
  );
  const [wsComplimentary, setWsComplimentary] = useState<boolean>(
    selectedWs?.isComplimentary ?? false
  );
  const [wsReason, setWsReason] = useState<string>(selectedWs?.complimentaryReason ?? "");
  const [wsSeatLimit, setWsSeatLimit] = useState<string>(
    selectedWs?.customSeatLimit?.toString() ?? ""
  );
  const [wsMaxCompanies, setWsMaxCompanies] = useState<string>(
    selectedWs?.customMaxCompanies?.toString() ?? ""
  );
  const [wsMaxContacts, setWsMaxContacts] = useState<string>(
    selectedWs?.customMaxContacts?.toString() ?? ""
  );
  const [wsAiActions, setWsAiActions] = useState<string>(
    selectedWs?.customMonthlyAiActions?.toString() ?? ""
  );
  const [wsFeatureOverrides, setWsFeatureOverrides] = useState<
    Partial<Record<FeatureKey, boolean | null>>
  >(selectedWs?.featureOverrides ?? {});

  function selectWorkspace(ws: AdminWorkspaceSummary) {
    setSelectedWsId(ws.workspaceId);
    setWsPlanId(ws.planId);
    setWsStatus((ws.status as "active" | "trialing" | "past_due" | "canceled") ?? "active");
    setWsComplimentary(ws.isComplimentary);
    setWsReason(ws.complimentaryReason ?? "");
    setWsSeatLimit(ws.customSeatLimit?.toString() ?? "");
    setWsMaxCompanies(ws.customMaxCompanies?.toString() ?? "");
    setWsMaxContacts(ws.customMaxContacts?.toString() ?? "");
    setWsAiActions(ws.customMonthlyAiActions?.toString() ?? "");
    setWsFeatureOverrides(ws.featureOverrides ?? {});
    setError(null);
    setFeedback(null);
  }

  function handlePlanSave(plan: SubscriptionPlanRecord) {
    setError(null);
    setFeedback(null);
    startTransition(async () => {
      const res = await updateSubscriptionPlan(plan);
      if (!res.success) {
        setError(res.error);
        return;
      }
      setFeedback(`Saved ${res.data.name} plan configuration.`);
      router.refresh();
    });
  }

  function handleWorkspaceSave(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedWs) return;
    setError(null);
    setFeedback(null);

    startTransition(async () => {
      const res = await updateWorkspaceSubscriptionAdmin({
        workspaceId: selectedWs.workspaceId,
        planId: wsPlanId,
        status: wsStatus,
        isComplimentary: wsComplimentary,
        complimentaryReason: wsReason.trim() || null,
        customSeatLimit: wsSeatLimit.trim() ? Number(wsSeatLimit) : null,
        customMaxCompanies: wsMaxCompanies.trim() ? Number(wsMaxCompanies) : null,
        customMaxContacts: wsMaxContacts.trim() ? Number(wsMaxContacts) : null,
        customMonthlyAiActions: wsAiActions.trim() ? Number(wsAiActions) : null,
        featureOverrides: wsFeatureOverrides,
      });
      if (!res.success) {
        setError(res.error);
        return;
      }
      setFeedback(`Updated subscription & overrides for ${selectedWs.workspaceName}.`);
      router.refresh();
    });
  }

  function handleResetAiUsage(workspaceId: string) {
    setError(null);
    setFeedback(null);
    startTransition(async () => {
      const res = await resetWorkspaceAiUsageAdmin(workspaceId);
      if (!res.success) {
        setError(res.error);
        return;
      }
      setFeedback("Monthly AI usage counter reset to 0.");
      router.refresh();
    });
  }

  const filteredWorkspaces = initialWorkspaces.filter((w) => {
    const q = wsSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      w.workspaceName.toLowerCase().includes(q) ||
      w.ownerEmail.toLowerCase().includes(q) ||
      w.planId.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-accent-primary">
            <Shield className="h-3.5 w-3.5" aria-hidden="true" /> Founder Super Admin
          </p>
          <h1 className="mt-1 font-serif text-3xl font-semibold text-text-primary">
            SaaS Plans, Limits &amp; Subscriptions
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            Configure pricing tiers, seat allowances, AI quotas, complimentary access and feature
            availability.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-xl border border-border bg-surface p-1">
          {(
            [
              { id: "plans", label: "Subscription Tiers" },
              {
                id: "workspaces",
                label: `Workspaces (${totalWorkspaces ?? initialWorkspaces.length})`,
              },
              { id: "audit", label: "Audit Log" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? "bg-accent-primary text-white"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {error && <FormError message={error} />}
      {feedback && (
        <p className="rounded-xl border border-[#15572E]/25 bg-[#DDF3E4] px-4 py-2.5 text-sm font-medium text-[#15572E]">
          {feedback}
        </p>
      )}

      {activeTab === "plans" && (
        <div className="grid gap-6 lg:grid-cols-2">
          {plans.map((plan, idx) => (
            <div
              key={plan.id}
              className="rounded-[20px] border border-border bg-surface p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-accent-primary">
                    Tier ID: {plan.id}
                  </span>
                  <h2 className="font-serif text-2xl font-semibold text-text-primary">
                    {plan.name} ({formatPriceMonthly(plan.priceMonthlyCents)}/mo)
                  </h2>
                </div>
                <label className="flex items-center gap-2 text-xs font-medium text-text-primary">
                  <input
                    type="checkbox"
                    checked={plan.isActive}
                    onChange={(e) => {
                      const next = [...plans];
                      next[idx] = { ...plan, isActive: e.target.checked };
                      setPlans(next);
                    }}
                  />
                  Active
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Display name</Label>
                  <Input
                    value={plan.name}
                    onChange={(e) => {
                      const next = [...plans];
                      next[idx] = { ...plan, name: e.target.value };
                      setPlans(next);
                    }}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label>Monthly price (USD cents)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={plan.priceMonthlyCents}
                    onChange={(e) => {
                      const next = [...plans];
                      next[idx] = { ...plan, priceMonthlyCents: Number(e.target.value) || 0 };
                      setPlans(next);
                    }}
                    className="mt-1"
                  />
                </div>
              </div>

              <div>
                <Label>Tagline</Label>
                <Input
                  value={plan.tagline}
                  onChange={(e) => {
                    const next = [...plans];
                    next[idx] = { ...plan, tagline: e.target.value };
                    setPlans(next);
                  }}
                  className="mt-1"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <Label>Seats</Label>
                  <Input
                    type="number"
                    min={1}
                    value={plan.seatLimit}
                    onChange={(e) => {
                      const next = [...plans];
                      next[idx] = { ...plan, seatLimit: Math.max(1, Number(e.target.value) || 1) };
                      setPlans(next);
                    }}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label>Companies (blank=∞)</Label>
                  <Input
                    type="number"
                    min={1}
                    value={plan.maxCompanies ?? ""}
                    placeholder="Unlimited"
                    onChange={(e) => {
                      const next = [...plans];
                      next[idx] = {
                        ...plan,
                        maxCompanies: e.target.value.trim() ? Number(e.target.value) : null,
                      };
                      setPlans(next);
                    }}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label>Contacts (blank=∞)</Label>
                  <Input
                    type="number"
                    min={1}
                    value={plan.maxContacts ?? ""}
                    placeholder="Unlimited"
                    onChange={(e) => {
                      const next = [...plans];
                      next[idx] = {
                        ...plan,
                        maxContacts: e.target.value.trim() ? Number(e.target.value) : null,
                      };
                      setPlans(next);
                    }}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label>AI / month</Label>
                  <Input
                    type="number"
                    min={0}
                    value={plan.monthlyAiActions}
                    onChange={(e) => {
                      const next = [...plans];
                      next[idx] = { ...plan, monthlyAiActions: Math.max(0, Number(e.target.value) || 0) };
                      setPlans(next);
                    }}
                    className="mt-1"
                  />
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-text-secondary">
                  Feature Availability
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {ALL_FEATURE_KEYS.map((key) => (
                    <label
                      key={key}
                      className="flex items-center gap-2 rounded-lg border border-border bg-background/50 px-2.5 py-1.5 text-xs text-text-primary"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(plan.features[key])}
                        onChange={(e) => {
                          const next = [...plans];
                          next[idx] = {
                            ...plan,
                            features: { ...plan.features, [key]: e.target.checked },
                          };
                          setPlans(next);
                        }}
                      />
                      <span>{FEATURE_DEFINITIONS[key].label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end">
                <Button
                  type="button"
                  disabled={isPending}
                  onClick={() => handlePlanSave(plan)}
                >
                  <Save className="h-4 w-4" />
                  Save {plan.name} tier
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === "workspaces" && (
        <div className="grid gap-6 lg:grid-cols-[1.05fr_1.35fr]">
          <div className="rounded-[20px] border border-border bg-surface p-5 space-y-4">
            <Input
              placeholder="Search workspace, owner email, or plan..."
              value={wsSearch}
              onChange={(e) => setWsSearch(e.target.value)}
            />
            <div className="max-h-[600px] divide-y divide-border overflow-y-auto">
              {filteredWorkspaces.map((ws) => (
                <button
                  key={ws.workspaceId}
                  type="button"
                  onClick={() => selectWorkspace(ws)}
                  className={`flex w-full items-start justify-between gap-2 px-3 py-3 text-left transition ${
                    selectedWs?.workspaceId === ws.workspaceId
                      ? "rounded-xl bg-[#EFEAFF]"
                      : "hover:bg-background"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-text-primary">
                      {ws.workspaceName}
                    </p>
                    <p className="truncate text-xs text-text-secondary">{ws.ownerEmail}</p>
                    <p className="mt-1 font-mono text-[11px] tabular-nums text-text-secondary">
                      {ws.companiesCount} co · {ws.contactsCount} contacts · {ws.aiActionsUsed} AI
                      used
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="font-mono text-[11px] font-semibold uppercase text-accent-primary">
                      {ws.planId}
                    </span>
                    {ws.isComplimentary && (
                      <p className="mt-0.5 text-[11px] font-semibold text-[#15572E]">Complimentary</p>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {selectedWs ? (
            <form
              onSubmit={handleWorkspaceSave}
              className="rounded-[20px] border border-border bg-surface p-6 space-y-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
                <div>
                  <h2 className="font-serif text-2xl font-semibold text-text-primary">
                    {selectedWs.workspaceName}
                  </h2>
                  <p className="text-xs text-text-secondary">
                    Owner: {selectedWs.ownerEmail} · Used {selectedWs.aiActionsUsed} AI actions
                    this period
                  </p>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isPending}
                  onClick={() => handleResetAiUsage(selectedWs.workspaceId)}
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Reset AI usage
                </Button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label>Assigned Plan</Label>
                  <select
                    value={wsPlanId}
                    onChange={(e) => setWsPlanId(e.target.value as PlanId)}
                    className="mt-1 h-10 w-full rounded-[6px] border border-border bg-surface px-3 text-sm"
                  >
                    <option value="free">Free</option>
                    <option value="studio">Studio</option>
                    <option value="team">Team</option>
                    <option value="scale">Scale</option>
                  </select>
                </div>
                <div>
                  <Label>Subscription Status</Label>
                  <select
                    value={wsStatus}
                    onChange={(e) =>
                      setWsStatus(
                        e.target.value as "active" | "trialing" | "past_due" | "canceled"
                      )
                    }
                    className="mt-1 h-10 w-full rounded-[6px] border border-border bg-surface px-3 text-sm"
                  >
                    <option value="active">Active</option>
                    <option value="trialing">Trialing</option>
                    <option value="past_due">Past due (locks premium features)</option>
                    <option value="canceled">Canceled (locks premium features)</option>
                  </select>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-background/50 p-4 space-y-3">
                <label className="flex items-center gap-2 text-sm font-medium text-text-primary">
                  <input
                    type="checkbox"
                    checked={wsComplimentary}
                    onChange={(e) => setWsComplimentary(e.target.checked)}
                  />
                  Grant complimentary access (comped subscription)
                </label>
                {wsComplimentary && (
                  <Input
                    value={wsReason}
                    onChange={(e) => setWsReason(e.target.value)}
                    placeholder="Reason (e.g. Design partner, founder pilot)"
                    maxLength={240}
                  />
                )}
              </div>

              <div>
                <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-text-secondary">
                  <SlidersHorizontal className="h-3.5 w-3.5" /> Custom Limit Overrides (leave
                  blank for plan defaults)
                </p>
                <div className="grid gap-3 sm:grid-cols-4">
                  <div>
                    <Label>Seat limit</Label>
                    <Input
                      type="number"
                      min={1}
                      value={wsSeatLimit}
                      onChange={(e) => setWsSeatLimit(e.target.value)}
                      placeholder="Default"
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label>Max companies</Label>
                    <Input
                      type="number"
                      min={1}
                      value={wsMaxCompanies}
                      onChange={(e) => setWsMaxCompanies(e.target.value)}
                      placeholder="Default"
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label>Max contacts</Label>
                    <Input
                      type="number"
                      min={1}
                      value={wsMaxContacts}
                      onChange={(e) => setWsMaxContacts(e.target.value)}
                      placeholder="Default"
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label>Monthly AI</Label>
                    <Input
                      type="number"
                      min={0}
                      value={wsAiActions}
                      onChange={(e) => setWsAiActions(e.target.value)}
                      placeholder="Default"
                      className="mt-1"
                    />
                  </div>
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-text-secondary">
                  Per-Workspace Feature Overrides
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {ALL_FEATURE_KEYS.map((key) => {
                    const val = wsFeatureOverrides[key];
                    const selectVal = val === true ? "enable" : val === false ? "disable" : "default";
                    return (
                      <div
                        key={key}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/40 px-3 py-1.5 text-xs"
                      >
                        <span className="truncate font-medium text-text-primary">
                          {FEATURE_DEFINITIONS[key].label}
                        </span>
                        <select
                          value={selectVal}
                          onChange={(e) => {
                            const nextVal =
                              e.target.value === "enable"
                                ? true
                                : e.target.value === "disable"
                                  ? false
                                  : null;
                            setWsFeatureOverrides((prev) => ({ ...prev, [key]: nextVal }));
                          }}
                          className="rounded border border-border bg-surface px-1.5 py-0.5 text-[11px]"
                        >
                          <option value="default">Plan default</option>
                          <option value="enable">Force enable</option>
                          <option value="disable">Force disable</option>
                        </select>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end">
                <Button type="submit" disabled={isPending}>
                  <Save className="h-4 w-4" />
                  Apply workspace subscription
                </Button>
              </div>
            </form>
          ) : (
            <div className="rounded-[20px] border border-border bg-surface p-8 text-sm text-text-secondary">
              No workspaces found yet.
            </div>
          )}
        </div>
      )}

      {activeTab === "audit" && (
        <div className="rounded-[20px] border border-border bg-surface p-6">
          <h2 className="mb-4 font-serif text-xl font-semibold text-text-primary">
            Founder Admin Audit Log
          </h2>
          {initialAuditLogs.length === 0 ? (
            <p className="text-sm text-text-secondary">No founder configuration changes logged yet.</p>
          ) : (
            <div className="divide-y divide-border text-xs">
              {initialAuditLogs.map((entry) => (
                <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <p className="font-semibold text-text-primary">
                      {entry.action} · {entry.target_type} ({entry.target_id})
                    </p>
                    <p className="text-text-secondary">Actor: {entry.actor_email}</p>
                  </div>
                  <span className="text-text-secondary">
                    {new Date(entry.created_at).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
