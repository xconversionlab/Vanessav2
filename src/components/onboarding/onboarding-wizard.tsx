"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Sparkles, ArrowRight } from "lucide-react";
import { completeOnboarding, skipOnboarding } from "@/actions/onboarding";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { COMPANY_TYPE_LABELS, COMPANY_TYPE_VALUES, type CompanyType } from "@/types/company";
import { FormError } from "@/components/ui/form-error";

interface OnboardingWizardProps {
  defaultWorkspaceName: string;
  planName: string;
  maxCompanies: number | null;
  maxContacts: number | null;
  monthlyAiActions: number;
}

export function OnboardingWizard({
  defaultWorkspaceName,
  planName,
  maxCompanies,
  maxContacts,
  monthlyAiActions,
}: OnboardingWizardProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [workspaceName, setWorkspaceName] = useState(defaultWorkspaceName);
  const [role, setRole] = useState("Founder / Solo Seller");
  const [teamSize, setTeamSize] = useState("Just me (1 seat)");
  const [firstCompanyName, setFirstCompanyName] = useState("");
  const [firstCompanyType, setFirstCompanyType] = useState<CompanyType>("other");
  const [salesContext, setSalesContext] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await completeOnboarding({
        workspaceName,
        salesContext,
        role,
        teamSize,
        firstCompanyName: firstCompanyName.trim() || undefined,
        firstCompanyType,
      });
      if (!res.success) {
        setError(res.error);
        return;
      }
      router.push("/dashboard");
      router.refresh();
    });
  }

  function handleSkip() {
    setError(null);
    startTransition(async () => {
      await skipOnboarding();
      router.push("/dashboard");
      router.refresh();
    });
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 md:px-6">
      <div className="rounded-[24px] border border-border bg-surface p-6 shadow-sm sm:p-9">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-accent-primary">
            <Sparkles className="h-4 w-4" /> Welcome to Vanessa
          </div>
          <span className="rounded-full bg-[#DDEBE2] px-3 py-1 text-xs font-semibold text-[#246344]">
            {planName} Plan Active · $0/mo
          </span>
        </div>

        <h1 className="font-serif text-3xl font-semibold tracking-tight text-text-primary sm:text-4xl">
          Set up your sales workspace.
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-text-secondary">
          Your workspace is provisioned automatically on the {planName} tier — no payment details
          required.
        </p>

        <div className="mt-5 grid gap-2 rounded-2xl border border-border bg-background p-4 text-xs text-text-secondary sm:grid-cols-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#246344]" />
            <span>
              {maxCompanies === null ? "Unlimited companies" : `${maxCompanies} companies included`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#246344]" />
            <span>
              {maxContacts === null ? "Unlimited contacts" : `${maxContacts} contacts included`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#246344]" />
            <span>{monthlyAiActions} AI actions / month</span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div>
            <Label htmlFor="workspaceName">Workspace name</Label>
            <Input
              id="workspaceName"
              value={workspaceName}
              onChange={(e) => setWorkspaceName(e.target.value)}
              required
              maxLength={120}
              className="mt-1.5"
              placeholder="Acme Sales Workspace"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="role">Your primary role</Label>
              <select
                id="role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-[6px] border border-border bg-surface px-3 text-sm text-text-primary"
              >
                <option value="Founder / Solo Seller">Founder / Solo Seller</option>
                <option value="Account Executive">Account Executive</option>
                <option value="Sales Manager">Sales Manager</option>
                <option value="Business Development">Business Development</option>
                <option value="Recruiting Sales">Recruiting Sales</option>
                <option value="Customer Success">Customer Success</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <Label htmlFor="teamSize">Current team size</Label>
              <select
                id="teamSize"
                value={teamSize}
                onChange={(e) => setTeamSize(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-[6px] border border-border bg-surface px-3 text-sm text-text-primary"
              >
                <option value="Just me (1 seat)">Just me (1 seat)</option>
                <option value="2-5 people">2–5 people</option>
                <option value="6-15 people">6–15 people</option>
                <option value="16+ people">16+ people</option>
              </select>
            </div>
          </div>

          <div>
            <Label htmlFor="salesContext">What do you sell? (optional)</Label>
            <textarea id="salesContext" value={salesContext} onChange={(e) => setSalesContext(e.target.value)} maxLength={2000} rows={3} className="mt-1.5 w-full rounded-lg border border-border bg-surface p-3 text-sm" placeholder="Your products or services, ideal customers, and value proposition" />
            <p className="mt-1 text-xs text-text-secondary">Vanessa uses this to tailor AI recommendations. You can change it in Business Profile.</p>
          </div>
          <div className="rounded-2xl border border-border bg-background/60 p-4">
            <p className="text-sm font-semibold text-text-primary">
              Add your first prospect company (optional)
            </p>
            <p className="mt-1 text-xs text-text-secondary">
              Start tracking pipeline stage, contacts and follow-ups immediately.
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-[1.4fr_1fr]">
              <Input
                aria-label="First company name"
                value={firstCompanyName}
                onChange={(e) => setFirstCompanyName(e.target.value)}
                maxLength={255}
                placeholder="e.g. Harbor & Co."
              />
              <select
                aria-label="Company category"
                value={firstCompanyType}
                onChange={(e) =>
                  setFirstCompanyType(e.target.value as typeof firstCompanyType)
                }
                className="h-10 rounded-[6px] border border-border bg-surface px-3 text-sm text-text-primary"
              >
                {COMPANY_TYPE_VALUES.map((value) => <option key={value} value={value}>{COMPANY_TYPE_LABELS[value]}</option>)}
              </select>
            </div>
          </div>

          {error && <FormError message={error} />}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={handleSkip}
              disabled={isPending}
              className="text-sm font-medium text-text-secondary hover:text-text-primary"
            >
              Skip for now
            </button>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Saving workspace..." : "Finish setup & open CRM"}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
