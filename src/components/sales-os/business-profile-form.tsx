"use client";

import { useState, useTransition } from "react";
import { Building2, Globe, Sparkles, Plus, X, Check } from "lucide-react";
import { upsertBusinessProfile } from "@/actions/business-profile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { COMMON_TIMEZONES, SUPPORTED_CURRENCIES } from "@/lib/intl/format";
import {
  BRAND_TONE_LABELS,
  BUSINESS_MODEL_LABELS,
  ORG_SIZE_LABELS,
  UNIVERSAL_INDUSTRY_CATEGORIES,
  type BusinessProfile,
  type CustomFieldDefinition,
  type IdealCustomerProfile,
} from "@/types/sales-os";

interface BusinessProfileFormProps {
  initialProfile: BusinessProfile | null;
  workspaceName: string;
}

export function BusinessProfileForm({
  initialProfile,
  workspaceName,
}: BusinessProfileFormProps) {
  const [isPending, startTransition] = useTransition();
  const [statusMessage, setStatusMessage] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const [businessName, setBusinessName] = useState(
    initialProfile?.business_name ?? workspaceName ?? "My Business"
  );
  const [businessModel, setBusinessModel] = useState(
    initialProfile?.business_model ?? "b2b"
  );
  const [orgSize, setOrgSize] = useState(initialProfile?.org_size ?? "sme");
  const [industryCategory, setIndustryCategory] = useState(
    initialProfile?.industry_category ?? "general"
  );
  const [customIndustry, setCustomIndustry] = useState(
    initialProfile?.custom_industry ?? ""
  );
  const [productsSummary, setProductsSummary] = useState(
    initialProfile?.products_summary ?? ""
  );
  const [targetMarketsText, setTargetMarketsText] = useState(
    (initialProfile?.target_markets ?? []).join(", ")
  );
  const [valuePropsText, setValuePropsText] = useState(
    (initialProfile?.value_propositions ?? []).join("\n")
  );
  const [salesObjectivesText, setSalesObjectivesText] = useState(
    (initialProfile?.sales_objectives ?? []).join("\n")
  );
  const [typicalMin, setTypicalMin] = useState(
    initialProfile?.typical_deal_min != null ? String(initialProfile.typical_deal_min) : ""
  );
  const [typicalMax, setTypicalMax] = useState(
    initialProfile?.typical_deal_max != null ? String(initialProfile.typical_deal_max) : ""
  );
  const [typicalCurrency, setTypicalCurrency] = useState(
    initialProfile?.typical_deal_currency ?? "USD"
  );
  const [brandTone, setBrandTone] = useState(
    initialProfile?.brand_tone ?? "consultative"
  );
  const [brandGuidelines, setBrandGuidelines] = useState(
    initialProfile?.brand_guidelines ?? ""
  );
  const [defaultCurrency, setDefaultCurrency] = useState(
    initialProfile?.default_currency ?? "USD"
  );
  const [operatingCurrencies, setOperatingCurrencies] = useState<string[]>(
    initialProfile?.operating_currencies?.length
      ? initialProfile.operating_currencies
      : ["USD"]
  );
  const [timezone, setTimezone] = useState(initialProfile?.timezone ?? "UTC");
  const [dateFormat, setDateFormat] = useState(
    initialProfile?.date_format ?? "DD MMM YYYY"
  );
  const [defaultCountry, setDefaultCountry] = useState(
    initialProfile?.default_country ?? ""
  );

  const [icps, setIcps] = useState<IdealCustomerProfile[]>(
    Array.isArray(initialProfile?.ideal_customer_profiles)
      ? (initialProfile.ideal_customer_profiles as unknown as IdealCustomerProfile[])
      : []
  );
  const [newIcpName, setNewIcpName] = useState("");
  const [newIcpSegment, setNewIcpSegment] = useState("");
  const [newIcpPains, setNewIcpPains] = useState("");

  const [customFields, setCustomFields] = useState<CustomFieldDefinition[]>(
    Array.isArray(initialProfile?.custom_field_definitions)
      ? (initialProfile.custom_field_definitions as unknown as CustomFieldDefinition[])
      : []
  );
  const [newFieldLabel, setNewFieldLabel] = useState("");
  const [newFieldEntity, setNewFieldEntity] =
    useState<CustomFieldDefinition["entity"]>("all");
  const [newFieldType, setNewFieldType] =
    useState<CustomFieldDefinition["fieldType"]>("text");

  function toggleCurrency(code: string) {
    setOperatingCurrencies((prev) =>
      prev.includes(code)
        ? prev.length > 1
          ? prev.filter((c) => c !== code)
          : prev
        : [...prev, code]
    );
  }

  function addIcp() {
    if (!newIcpName.trim()) return;
    setIcps((prev) => [
      ...prev,
      {
        name: newIcpName.trim(),
        segment: newIcpSegment.trim(),
        painPoints: newIcpPains
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      },
    ]);
    setNewIcpName("");
    setNewIcpSegment("");
    setNewIcpPains("");
  }

  function addCustomField() {
    const label = newFieldLabel.trim();
    if (!label) return;
    const key = label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 50);
    if (!key || customFields.some((f) => f.key === key)) return;
    setCustomFields((prev) => [
      ...prev,
      { key, label, entity: newFieldEntity, fieldType: newFieldType },
    ]);
    setNewFieldLabel("");
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatusMessage(null);
    startTransition(async () => {
      const res = await upsertBusinessProfile({
        business_name: businessName,
        business_model: businessModel,
        org_size: orgSize,
        industry_category: industryCategory,
        custom_industry: industryCategory === "custom" ? customIndustry : null,
        products_summary: productsSummary,
        ideal_customer_profiles: icps,
        target_markets: targetMarketsText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        value_propositions: valuePropsText
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
        typical_deal_min: typicalMin ? Number(typicalMin) : null,
        typical_deal_max: typicalMax ? Number(typicalMax) : null,
        typical_deal_currency: typicalCurrency,
        sales_objectives: salesObjectivesText
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
        brand_tone: brandTone,
        brand_guidelines: brandGuidelines,
        default_currency: defaultCurrency,
        operating_currencies: operatingCurrencies,
        timezone,
        date_format: dateFormat,
        default_country: defaultCountry,
        custom_field_definitions: customFields,
      });

      if (res.success) {
        setStatusMessage({
          type: "ok",
          text: "Business Profile saved. Every Vanessa AI agent and sales tool now adapts to your context.",
        });
      } else {
        setStatusMessage({ type: "err", text: res.error });
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {statusMessage && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            statusMessage.type === "ok"
              ? "border-emerald-200 bg-emerald-50/70 text-emerald-900"
              : "border-danger/30 bg-danger/5 text-danger"
          }`}
        >
          {statusMessage.text}
        </div>
      )}

      {/* Identity & Industry */}
      <section className="rounded-xl border border-border bg-surface p-6">
        <div className="flex items-center gap-2 border-b border-border pb-4">
          <Building2 className="h-4 w-4 text-accent-primary" />
          <div>
            <h2 className="text-base font-semibold text-text-primary">
              Business Identity &amp; Model
            </h2>
            <p className="text-xs text-text-secondary">
              Defines who you sell to and how Vanessa frames discovery, research, emails, and coaching.
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="bp-name">Business or Brand Name</Label>
            <Input
              id="bp-name"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              required
              className="mt-1.5"
            />
          </div>

          <div>
            <Label htmlFor="bp-model">Business Model</Label>
            <select
              id="bp-model"
              value={businessModel}
              onChange={(e) => setBusinessModel(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
            >
              {Object.entries(BUSINESS_MODEL_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <Label htmlFor="bp-size">Organization Scale</Label>
            <select
              id="bp-size"
              value={orgSize}
              onChange={(e) => setOrgSize(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
            >
              {Object.entries(ORG_SIZE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <Label htmlFor="bp-industry">Primary Industry</Label>
            <select
              id="bp-industry"
              value={industryCategory}
              onChange={(e) => setIndustryCategory(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
            >
              {UNIVERSAL_INDUSTRY_CATEGORIES.map((ind) => (
                <option key={ind.value} value={ind.value}>
                  {ind.label}
                </option>
              ))}
            </select>
          </div>

          {industryCategory === "custom" && (
            <div className="sm:col-span-2">
              <Label htmlFor="bp-custom-ind">Custom Industry Name</Label>
              <Input
                id="bp-custom-ind"
                placeholder="e.g., Specialty Coffee Roastery, Architectural Engineering, Boutique Wellness"
                value={customIndustry}
                onChange={(e) => setCustomIndustry(e.target.value)}
                className="mt-1.5"
              />
            </div>
          )}

          <div className="sm:col-span-2">
            <Label htmlFor="bp-products">Products &amp; Services Overview</Label>
            <textarea
              id="bp-products"
              rows={3}
              value={productsSummary}
              onChange={(e) => setProductsSummary(e.target.value)}
              placeholder="Summarize what you sell, how pricing works, and what problems you solve..."
              className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
            />
          </div>
        </div>
      </section>

      {/* Positioning, ICPs & Sales Objectives */}
      <section className="rounded-xl border border-border bg-surface p-6">
        <div className="flex items-center gap-2 border-b border-border pb-4">
          <Sparkles className="h-4 w-4 text-accent-primary" />
          <div>
            <h2 className="text-base font-semibold text-text-primary">
              Positioning, Target Markets &amp; AI Voice
            </h2>
            <p className="text-xs text-text-secondary">
              Injected dynamically into Vanessa AI research, Opportunity Matchmaker, Sales Simulator, and email generation.
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="bp-markets">Target Markets / Geographies (comma-separated)</Label>
            <Input
              id="bp-markets"
              value={targetMarketsText}
              onChange={(e) => setTargetMarketsText(e.target.value)}
              placeholder="e.g., UK, Europe, India, North America, Local Metro"
              className="mt-1.5"
            />
          </div>

          <div>
            <Label htmlFor="bp-tone">Brand Communication Tone</Label>
            <select
              id="bp-tone"
              value={brandTone}
              onChange={(e) => setBrandTone(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
            >
              {Object.entries(BRAND_TONE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <Label htmlFor="bp-vprops">Core Value Propositions (one per line)</Label>
            <textarea
              id="bp-vprops"
              rows={3}
              value={valuePropsText}
              onChange={(e) => setValuePropsText(e.target.value)}
              placeholder="Fast 14-day onboarding&#10;Dedicated compliance guidance&#10;Transparent subscription pricing"
              className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
            />
          </div>

          <div>
            <Label htmlFor="bp-objectives">Sales Objectives (one per line)</Label>
            <textarea
              id="bp-objectives"
              rows={3}
              value={salesObjectivesText}
              onChange={(e) => setSalesObjectivesText(e.target.value)}
              placeholder="Convert inbound demos within 21 days&#10;Expand annual renewals across key accounts"
              className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
            />
          </div>

          <div className="grid grid-cols-3 gap-3 sm:col-span-2">
            <div>
              <Label htmlFor="bp-dmin">Typical Deal Min</Label>
              <Input
                id="bp-dmin"
                type="number"
                min={0}
                value={typicalMin}
                onChange={(e) => setTypicalMin(e.target.value)}
                placeholder="500"
                className="mt-1.5 font-mono tabular-nums"
              />
            </div>
            <div>
              <Label htmlFor="bp-dmax">Typical Deal Max</Label>
              <Input
                id="bp-dmax"
                type="number"
                min={0}
                value={typicalMax}
                onChange={(e) => setTypicalMax(e.target.value)}
                placeholder="25000"
                className="mt-1.5 font-mono tabular-nums"
              />
            </div>
            <div>
              <Label htmlFor="bp-dcur">Deal Range Currency</Label>
              <select
                id="bp-dcur"
                value={typicalCurrency}
                onChange={(e) => setTypicalCurrency(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="sm:col-span-2">
            <Label htmlFor="bp-guidelines">Brand Communication Guidelines</Label>
            <textarea
              id="bp-guidelines"
              rows={2}
              value={brandGuidelines}
              onChange={(e) => setBrandGuidelines(e.target.value)}
              placeholder="Preferences on phrasing, compliance disclaimers, words to avoid, or signature style..."
              className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
            />
          </div>
        </div>

        {/* ICP builder */}
        <div className="mt-6 border-t border-border pt-5">
          <p className="text-sm font-medium text-text-primary">
            Ideal Customer Profiles ({icps.length})
          </p>
          <div className="mt-2 space-y-2">
            {icps.map((icp, idx) => (
              <div
                key={`${icp.name}-${idx}`}
                className="flex items-start justify-between gap-3 rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                <div>
                  <span className="font-medium text-text-primary">{icp.name}</span>
                  {icp.segment && (
                    <span className="text-text-secondary"> · {icp.segment}</span>
                  )}
                  {icp.painPoints.length > 0 && (
                    <p className="mt-0.5 text-xs text-text-secondary">
                      Pain points: {icp.painPoints.join(", ")}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setIcps((prev) => prev.filter((_, i) => i !== idx))}
                  className="text-text-secondary hover:text-danger"
                  aria-label="Remove ICP"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_1.4fr_auto]">
            <Input
              placeholder="ICP name (e.g., Mid-market Clinics)"
              value={newIcpName}
              onChange={(e) => setNewIcpName(e.target.value)}
            />
            <Input
              placeholder="Segment (e.g., 10-50 staff)"
              value={newIcpSegment}
              onChange={(e) => setNewIcpSegment(e.target.value)}
            />
            <Input
              placeholder="Pain points (comma-separated)"
              value={newIcpPains}
              onChange={(e) => setNewIcpPains(e.target.value)}
            />
            <Button type="button" variant="secondary" onClick={addIcp}>
              <Plus className="h-4 w-4" /> Add ICP
            </Button>
          </div>
        </div>
      </section>

      {/* International & Custom Fields */}
      <section className="rounded-xl border border-border bg-surface p-6">
        <div className="flex items-center gap-2 border-b border-border pb-4">
          <Globe className="h-4 w-4 text-accent-primary" />
          <div>
            <h2 className="text-base font-semibold text-text-primary">
              International Localization &amp; Custom Fields
            </h2>
            <p className="text-xs text-text-secondary">
              Configure currencies, timezone, regional date formatting, and optional custom CRM attributes.
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Label htmlFor="bp-def-cur">Default Currency</Label>
            <select
              id="bp-def-cur"
              value={defaultCurrency}
              onChange={(e) => {
                const v = e.target.value;
                setDefaultCurrency(v);
                if (!operatingCurrencies.includes(v)) {
                  setOperatingCurrencies((prev) => [...prev, v]);
                }
              }}
              className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <Label htmlFor="bp-tz">Workspace Timezone</Label>
            <select
              id="bp-tz"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
            >
              {COMMON_TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>

          <div>
            <Label htmlFor="bp-dfmt">Date Format</Label>
            <select
              id="bp-dfmt"
              value={dateFormat}
              onChange={(e) => setDateFormat(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
            >
              <option value="DD MMM YYYY">15 Dec 2026 (International)</option>
              <option value="DD/MM/YYYY">15/12/2026 (DD/MM/YYYY)</option>
              <option value="MM/DD/YYYY">12/15/2026 (MM/DD/YYYY)</option>
              <option value="YYYY-MM-DD">2026-12-15 (ISO)</option>
            </select>
          </div>

          <div>
            <Label htmlFor="bp-country">Default Country / Region</Label>
            <Input
              id="bp-country"
              value={defaultCountry}
              onChange={(e) => setDefaultCountry(e.target.value)}
              placeholder="e.g., United Kingdom, India, Global"
              className="mt-1.5"
            />
          </div>
        </div>

        <div className="mt-4">
          <Label>Active Operating Currencies</Label>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {SUPPORTED_CURRENCIES.slice(0, 14).map((cur) => {
              const active = operatingCurrencies.includes(cur.code);
              return (
                <button
                  key={cur.code}
                  type="button"
                  onClick={() => toggleCurrency(cur.code)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? "border-accent-primary bg-accent-primary/10 text-accent-primary"
                      : "border-border bg-background text-text-secondary hover:text-text-primary"
                  }`}
                >
                  {active && <Check className="h-3 w-3" />}
                  {cur.code}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-6 border-t border-border pt-5">
          <p className="text-sm font-medium text-text-primary">
            Optional Custom Fields ({customFields.length})
          </p>
          <div className="mt-2 space-y-2">
            {customFields.map((cf) => (
              <div
                key={cf.key}
                className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                <div>
                  <span className="font-medium text-text-primary">{cf.label}</span>
                  <span className="ml-2 font-mono text-xs text-text-secondary">
                    {cf.key} · {cf.entity} · {cf.fieldType}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setCustomFields((prev) => prev.filter((item) => item.key !== cf.key))
                  }
                  className="text-text-secondary hover:text-danger"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="mt-3 grid gap-2 sm:grid-cols-[1.5fr_1fr_1fr_auto]">
            <Input
              placeholder="Field label (e.g., Contract Renewal Month)"
              value={newFieldLabel}
              onChange={(e) => setNewFieldLabel(e.target.value)}
            />
            <select
              value={newFieldEntity}
              onChange={(e) =>
                setNewFieldEntity(e.target.value as CustomFieldDefinition["entity"])
              }
              className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
            >
              <option value="all">All records</option>
              <option value="company">Companies</option>
              <option value="contact">Customers / Contacts</option>
              <option value="deal">Deals</option>
            </select>
            <select
              value={newFieldType}
              onChange={(e) =>
                setNewFieldType(e.target.value as CustomFieldDefinition["fieldType"])
              }
              className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
            >
              <option value="text">Text</option>
              <option value="number">Number</option>
              <option value="date">Date</option>
              <option value="select">Selection</option>
            </select>
            <Button type="button" variant="secondary" onClick={addCustomField}>
              <Plus className="h-4 w-4" /> Add Field
            </Button>
          </div>
        </div>
      </section>

      <div className="flex justify-end">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving Business Profile..." : "Save Business Profile"}
        </Button>
      </div>
    </form>
  );
}
