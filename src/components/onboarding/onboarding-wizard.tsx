"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Sparkles, ArrowRight } from "lucide-react";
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

  const tzOptions = COMMON_TIMEZONES.includes(timezone)
    ? COMMON_TIMEZONES
    : [timezone, ...COMMON_TIMEZONES];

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
        customIndustry:
          industryCategory === "custom" ? customIndustry.trim() || undefined : undefined,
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
          <span className="rounded-xl bg-[#DDF3E4] px-3 py-1 text-xs font-semibold text-[#15572E]">
            {planName} Plan Active · $0/mo
          </span>
        </div>

        <h1 className="font-serif text-3xl font-semibold tracking-tight text-text-primary sm:text-4xl">
          Tailor Vanessa to your business.
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-text-secondary">
          Your workspace is provisioned automatically on the {planName} tier — no payment details
          required. Vanessa adapts every AI briefing, call analysis, and playbook to your business
          model and currency.
        </p>

        <div className="mt-5 grid gap-2 rounded-2xl border border-border bg-background p-4 text-xs text-text-secondary sm:grid-cols-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#15572E]" />
            <span>
              {maxCompanies === null ? "Unlimited companies" : `${maxCompanies} companies included`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#15572E]" />
            <span>
              {maxContacts === null ? "Unlimited contacts" : `${maxContacts} contacts included`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#15572E]" />
            <span>{monthlyAiActions} AI actions / month</span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div>
            <Label htmlFor="workspaceName">Business or workspace name</Label>
            <Input
              id="workspaceName"
              value={workspaceName}
              onChange={(e) => setWorkspaceName(e.target.value)}
              required
              maxLength={120}
              className="mt-1.5"
              placeholder="Acme Studio or Northwind Advisory"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="businessModel">Business model</Label>
              <select
                id="businessModel"
                value={businessModel}
                onChange={(e) => setBusinessModel(e.target.value as BusinessModel)}
                className="mt-1.5 h-10 w-full rounded-[6px] border border-border bg-surface px-3 text-sm text-text-primary"
              >
                {(Object.keys(BUSINESS_MODEL_LABELS) as BusinessModel[]).map((model) => (
                  <option key={model} value={model}>
                    {BUSINESS_MODEL_LABELS[model]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="industryCategory">Industry</Label>
              <select
                id="industryCategory"
                value={industryCategory}
                onChange={(e) => setIndustryCategory(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-[6px] border border-border bg-surface px-3 text-sm text-text-primary"
              >
                {UNIVERSAL_INDUSTRY_CATEGORIES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {industryCategory === "custom" && (
            <div>
              <Label htmlFor="customIndustry">Describe your industry</Label>
              <Input
                id="customIndustry"
                value={customIndustry}
                onChange={(e) => setCustomIndustry(e.target.value)}
                maxLength={120}
                className="mt-1.5"
                placeholder="e.g. Boutique Architecture, Renewable Energy, Medical Aesthetics"
              />
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="defaultCurrency">Primary currency</Label>
              <select
                id="defaultCurrency"
                value={defaultCurrency}
                onChange={(e) => setDefaultCurrency(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-[6px] border border-border bg-surface px-3 text-sm text-text-primary"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name} ({c.symbol})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="timezone">Operating timezone</Label>
              <select
                id="timezone"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-[6px] border border-border bg-surface px-3 text-sm text-text-primary"
              >
                {tzOptions.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>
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
                <option value="Consultant / Freelancer">Consultant / Freelancer</option>
                <option value="Account Executive">Account Executive</option>
                <option value="Sales Manager">Sales Manager</option>
                <option value="Business Development">Business Development</option>
                <option value="Customer Success / Partnerships">
                  Customer Success / Partnerships
                </option>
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

          <div className="rounded-2xl border border-border bg-background/60 p-4 space-y-3">
            <div>
              <p className="text-sm font-semibold text-text-primary">
                Add your first product or service (optional)
              </p>
              <p className="mt-0.5 text-xs text-text-secondary">
                Populate your catalogue so Vanessa can match offerings to buyer needs.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-[1.4fr_0.9fr_0.7fr]">
              <Input
                aria-label="Product or service name"
                value={firstProductName}
                onChange={(e) => setFirstProductName(e.target.value)}
                maxLength={200}
                placeholder="e.g. Growth Retainer or Starter Kit"
              />
              <select
                aria-label="Offering type"
                value={firstProductType}
                onChange={(e) =>
                  setFirstProductType(e.target.value as typeof firstProductType)
                }
                className="h-10 rounded-[6px] border border-border bg-surface px-3 text-sm text-text-primary"
              >
                <option value="service">Service</option>
                <option value="product">Product</option>
                <option value="subscription">Subscription</option>
                <option value="retainer">Retainer</option>
                <option value="bundle">Bundle</option>
              </select>
              <Input
                aria-label="Unit price"
                type="number"
                min={0}
                step="0.01"
                value={firstProductPrice}
                onChange={(e) => setFirstProductPrice(e.target.value)}
                placeholder={`Price (${defaultCurrency})`}
              />
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-background/60 p-4">
            <p className="text-sm font-semibold text-text-primary">
              Add your first prospect company (optional)
            </p>
            <p className="mt-1 text-xs text-text-secondary">
              You can also add B2C individual customers anytime without needing a company record.
            </p>
            <div className="mt-3">
              <Input
                aria-label="First company name"
                value={firstCompanyName}
                onChange={(e) => setFirstCompanyName(e.target.value)}
                maxLength={255}
                placeholder="e.g. Northwind Partners or Meridian Retail"
              />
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
              {isPending ? "Saving workspace..." : "Finish setup & open Sales OS"}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
