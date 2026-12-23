"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { completeOnboarding, skipOnboarding } from "@/actions/onboarding";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormError } from "@/components/ui/form-error";
import {
  BUSINESS_MODEL_LABELS,
  UNIVERSAL_INDUSTRY_CATEGORIES,
  type BusinessModel,
} from "@/types/sales-os";
import { COMMON_TIMEZONES, SUPPORTED_CURRENCIES } from "@/lib/intl/format";

interface OnboardingWizardProps {
  defaultWorkspaceName: string;
  planName: string;
  maxCompanies: number | null;
  maxContacts: number | null;
  monthlyAiActions: number;
}

const STEPS = ["Business", "First records", "Start selling"] as const;

export function OnboardingWizard({
  defaultWorkspaceName,
  planName,
  maxCompanies,
  maxContacts,
  monthlyAiActions,
}: OnboardingWizardProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [step, setStep] = useState(0);
  const [ready, setReady] = useState(false);
  const [workspaceName, setWorkspaceName] = useState(defaultWorkspaceName);
  const [role, setRole] = useState("Founder / Solo Seller");
  const [teamSize, setTeamSize] = useState("Just me (1 seat)");
  const [businessModel, setBusinessModel] = useState<BusinessModel>("b2b");
  const [industryCategory, setIndustryCategory] = useState("general");
  const [customIndustry, setCustomIndustry] = useState("");
  const [defaultCurrency, setDefaultCurrency] = useState("USD");
  const [timezone, setTimezone] = useState(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    } catch {
      return "UTC";
    }
  });
  const [firstProductName, setFirstProductName] = useState("");
  const [firstProductPrice, setFirstProductPrice] = useState("");
  const [firstProductType, setFirstProductType] = useState<
    "product" | "service" | "subscription" | "retainer" | "bundle"
  >("service");
  const [firstCompanyName, setFirstCompanyName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const tzOptions = COMMON_TIMEZONES.includes(timezone) ? COMMON_TIMEZONES : [timezone, ...COMMON_TIMEZONES];

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await completeOnboarding({
        workspaceName,
        role,
        teamSize,
        businessModel,
        industryCategory,
        customIndustry: industryCategory === "custom" ? customIndustry.trim() || undefined : undefined,
        defaultCurrency,
        timezone,
        firstProductName: firstProductName.trim() || undefined,
        firstProductPrice: firstProductPrice ? Number(firstProductPrice) : undefined,
        firstProductType,
        firstCompanyName: firstCompanyName.trim() || undefined,
        firstCompanyType: "other",
      });
      if (!res.success) {
        setError(res.error);
        return;
      }
      setReady(true);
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

  if (ready) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10 md:px-6">
        <div className="rounded-[24px] border border-border bg-surface p-6 shadow-sm sm:p-9">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent-primary">Workspace ready</p>
          <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight">You can start selling now.</h1>
          <p className="mt-2 text-sm leading-relaxed text-text-secondary">
            {workspaceName} is saved on the {planName} plan, in {defaultCurrency} and {timezone}. Nothing has been imported yet.
          </p>
          <ol className="mt-6 space-y-3 text-sm">
            <li className="rounded-xl border border-border p-4">
              <p className="font-semibold">1. Bring in customers</p>
              <p className="mt-1 text-text-secondary">Import a CSV or add one company. Empty fields are left empty. Nothing is invented.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link href="/companies/import" className="rounded-xl bg-accent-primary px-3 py-2 text-sm font-semibold text-white">Import CSV</Link>
                <Link href="/companies/new" className="rounded-xl border border-border px-3 py-2 text-sm font-medium">Add a company</Link>
              </div>
            </li>
            <li className="rounded-xl border border-border p-4">
              <p className="font-semibold">2. Open a deal</p>
              <p className="mt-1 text-text-secondary">A default pipeline is requested during setup. If it is missing, create one from Pipelines before the first deal.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link href="/deals?new=1" className="rounded-xl bg-accent-primary px-3 py-2 text-sm font-semibold text-white">New deal</Link>
                <Link href="/pipelines" className="rounded-xl border border-border px-3 py-2 text-sm font-medium">Pipelines</Link>
              </div>
            </li>
            <li className="rounded-xl border border-border p-4">
              <p className="font-semibold">3. Match the industry, if you want</p>
              <p className="mt-1 text-text-secondary">Templates add stages and fields. They do not create sample customers.</p>
              <Link href="/settings/industry" className="mt-3 inline-block rounded-xl border border-border px-3 py-2 text-sm font-medium">Industry setup</Link>
            </li>
          </ol>
          <Link href="/dashboard" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-accent-primary">
            Go to the command center <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 md:px-6">
      <div className="rounded-[24px] border border-border bg-surface p-6 shadow-sm sm:p-9">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent-primary">Workspace setup</p>
        <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-text-primary sm:text-4xl">
          Set the business up, then add real customers.
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-text-secondary">
          This takes a few minutes. Payment is not collected. AI features stay inside your plan limits ({monthlyAiActions} actions this month) and are not required to sell.
        </p>
        <ol className="mt-4 flex flex-wrap gap-2" aria-label="Setup steps">
          {STEPS.map((label, index) => (
            <li
              key={label}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${index === step ? "bg-accent-primary text-white" : "bg-background text-text-secondary"}`}
              aria-current={index === step ? "step" : undefined}
            >
              {index + 1}. {label}
            </li>
          ))}
        </ol>
        <div className="mt-5 grid gap-2 rounded-2xl border border-border bg-background p-4 text-xs text-text-secondary sm:grid-cols-3">
          <p className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-[#15572E]" />{planName} plan</p>
          <p className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-[#15572E]" />{maxCompanies === null ? "Company limit not capped here" : `${maxCompanies} companies included`}</p>
          <p className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-[#15572E]" />{maxContacts === null ? "Contact limit not capped here" : `${maxContacts} contacts included`}</p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          {step === 0 && (
            <>
              <div>
                <Label htmlFor="workspaceName">Business or workspace name</Label>
                <Input id="workspaceName" value={workspaceName} onChange={(e) => setWorkspaceName(e.target.value)} required maxLength={120} className="mt-1.5" placeholder="Northwind Advisory" />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="businessModel">Business model</Label>
                  <select id="businessModel" value={businessModel} onChange={(e) => setBusinessModel(e.target.value as BusinessModel)} className="mt-1.5 h-10 w-full rounded-[6px] border border-border bg-surface px-3 text-sm">
                    {(Object.keys(BUSINESS_MODEL_LABELS) as BusinessModel[]).map((model) => (
                      <option key={model} value={model}>{BUSINESS_MODEL_LABELS[model]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label htmlFor="industryCategory">Industry</Label>
                  <select id="industryCategory" value={industryCategory} onChange={(e) => setIndustryCategory(e.target.value)} className="mt-1.5 h-10 w-full rounded-[6px] border border-border bg-surface px-3 text-sm">
                    {UNIVERSAL_INDUSTRY_CATEGORIES.map((item) => (
                      <option key={item.value} value={item.value}>{item.label}</option>
                    ))}
                  </select>
                </div>
              </div>
              {industryCategory === "custom" && (
                <div>
                  <Label htmlFor="customIndustry">Describe your industry</Label>
                  <Input id="customIndustry" value={customIndustry} onChange={(e) => setCustomIndustry(e.target.value)} maxLength={120} className="mt-1.5" />
                </div>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="defaultCurrency">Primary currency</Label>
                  <select id="defaultCurrency" value={defaultCurrency} onChange={(e) => setDefaultCurrency(e.target.value)} className="mt-1.5 h-10 w-full rounded-[6px] border border-border bg-surface px-3 text-sm">
                    {SUPPORTED_CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>{c.code} — {c.name} ({c.symbol})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label htmlFor="timezone">Operating timezone</Label>
                  <select id="timezone" value={timezone} onChange={(e) => setTimezone(e.target.value)} className="mt-1.5 h-10 w-full rounded-[6px] border border-border bg-surface px-3 text-sm">
                    {tzOptions.map((tz) => (
                      <option key={tz} value={tz}>{tz}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="role">Your primary role</Label>
                  <select id="role" value={role} onChange={(e) => setRole(e.target.value)} className="mt-1.5 h-10 w-full rounded-[6px] border border-border bg-surface px-3 text-sm">
                    <option>Founder / Solo Seller</option>
                    <option>Consultant / Freelancer</option>
                    <option>Account Executive</option>
                    <option>Sales Manager</option>
                    <option>Business Development</option>
                    <option>Customer Success / Partnerships</option>
                  </select>
                </div>
                <div>
                  <Label htmlFor="teamSize">Current team size</Label>
                  <select id="teamSize" value={teamSize} onChange={(e) => setTeamSize(e.target.value)} className="mt-1.5 h-10 w-full rounded-[6px] border border-border bg-surface px-3 text-sm">
                    <option value="Just me (1 seat)">Just me (1 seat)</option>
                    <option value="2-5 people">2–5 people</option>
                    <option value="6-15 people">6–15 people</option>
                    <option value="16+ people">16+ people</option>
                  </select>
                </div>
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <div className="rounded-2xl border border-border bg-background/60 p-4 space-y-3">
                <p className="text-sm font-semibold">First product or service, optional</p>
                <p className="text-xs text-text-secondary">Skip this if the catalogue can wait. You can add it later.</p>
                <div className="grid gap-3 sm:grid-cols-[1.4fr_0.9fr_0.7fr]">
                  <Input aria-label="Product or service name" value={firstProductName} onChange={(e) => setFirstProductName(e.target.value)} maxLength={200} placeholder="Growth retainer" />
                  <select aria-label="Offering type" value={firstProductType} onChange={(e) => setFirstProductType(e.target.value as typeof firstProductType)} className="h-10 rounded-[6px] border border-border bg-surface px-3 text-sm">
                    <option value="service">Service</option>
                    <option value="product">Product</option>
                    <option value="subscription">Subscription</option>
                    <option value="retainer">Retainer</option>
                    <option value="bundle">Bundle</option>
                  </select>
                  <Input aria-label="Unit price" type="number" min={0} step="0.01" value={firstProductPrice} onChange={(e) => setFirstProductPrice(e.target.value)} placeholder={`Price (${defaultCurrency})`} />
                </div>
              </div>
              <div className="rounded-2xl border border-border bg-background/60 p-4">
                <p className="text-sm font-semibold">First company, optional</p>
                <p className="mt-1 text-xs text-text-secondary">Individuals can be added later without a company.</p>
                <Input aria-label="First company name" className="mt-3" value={firstCompanyName} onChange={(e) => setFirstCompanyName(e.target.value)} maxLength={255} placeholder="Northwind Partners" />
              </div>
            </>
          )}

          {step === 2 && (
            <div className="rounded-2xl border border-border bg-background p-4 text-sm">
              <p className="font-semibold">{workspaceName}</p>
              <p className="mt-2 text-text-secondary">{BUSINESS_MODEL_LABELS[businessModel]} · {defaultCurrency} · {timezone}</p>
              <p className="mt-2 text-text-secondary">
                {firstCompanyName.trim() ? `Starter company: ${firstCompanyName.trim()}.` : "No starter company."}{" "}
                {firstProductName.trim() ? `Offering: ${firstProductName.trim()}.` : "No starter offering."}
              </p>
              <p className="mt-3 text-text-secondary">After this save, import customers or open a deal. The next screen has those links.</p>
            </div>
          )}

          {error && <FormError message={error} />}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button type="button" onClick={handleSkip} disabled={isPending} className="text-sm font-medium text-text-secondary hover:text-text-primary">
              Skip for now
            </button>
            <div className="flex flex-wrap gap-2">
              {step > 0 && (
                <Button type="button" variant="secondary" onClick={() => setStep((value) => value - 1)} disabled={isPending}>
                  Back
                </Button>
              )}
              {step < 2 ? (
                <Button type="button" onClick={() => setStep((value) => value + 1)} disabled={!workspaceName.trim()}>
                  Continue <ArrowRight className="h-4 w-4" />
                </Button>
              ) : (
                <Button type="submit" disabled={isPending || !workspaceName.trim()}>
                  {isPending ? "Saving workspace..." : "Save and continue"}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
