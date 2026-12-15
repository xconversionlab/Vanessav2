"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createCompany, updateCompany } from "@/actions/companies";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormError } from "@/components/ui/form-error";
import { COMPANY_TYPE_LABELS } from "@/types/company";
import { SUPPORTED_CURRENCIES } from "@/lib/intl/format";
import type { Company } from "@/types/company";

export function CompanyForm({ company }: { company?: Company }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const isEdit = Boolean(company);

  function handleSubmit(formData: FormData) {
    setError(null);

    const input = {
      name: formData.get("name"),
      company_type: formData.get("company_type") || "other",
      industry_label: formData.get("industry_label"),
      preferred_currency: formData.get("preferred_currency") || undefined,
      country: formData.get("country"),
      dot_number: formData.get("dot_number"),
      fleet_size: formData.get("fleet_size"),
      phone: formData.get("phone"),
      email: formData.get("email"),
      website: formData.get("website"),
      address_line1: formData.get("address_line1"),
      city: formData.get("city"),
      state: formData.get("state"),
      zip: formData.get("zip"),
      owner_name: formData.get("owner_name"),
      has_internal_recruiter: formData.get("has_internal_recruiter") === "true"
        ? true
        : formData.get("has_internal_recruiter") === "false"
          ? false
          : null,
      currently_hiring: formData.get("currently_hiring") === "true"
        ? true
        : formData.get("currently_hiring") === "false"
          ? false
          : null,
      notes: formData.get("notes"),
    };

    startTransition(async () => {
      const result = isEdit
        ? await updateCompany(company!.id, input)
        : await createCompany(input);

      if (!result.success) {
        setError(result.error);
        return;
      }

      router.push(`/companies/${result.data.id}`);
      router.refresh();
    });
  }

  return (
    <form action={handleSubmit} className="flex flex-col gap-6" noValidate>
      <section className="flex flex-col gap-4">
        <h2 className="text-sm font-semibold text-text-primary">Organization profile</h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="name">Company or organization name</Label>
            <Input
              id="name"
              name="name"
              required
              defaultValue={company?.name ?? ""}
              placeholder="Acme Solutions Ltd"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="industry_label">Industry / Sector (any industry)</Label>
            <Input
              id="industry_label"
              name="industry_label"
              defaultValue={company?.industry_label ?? ""}
              placeholder="e.g., SaaS, Healthcare Clinic, Retail, Consulting..."
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="company_type">Category preset</Label>
            <select
              id="company_type"
              name="company_type"
              defaultValue={company?.company_type ?? "other"}
              className="h-10 rounded-[8px] border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
            >
              {Object.entries(COMPANY_TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="owner_name">Primary owner / Key executive</Label>
            <Input
              id="owner_name"
              name="owner_name"
              defaultValue={company?.owner_name ?? ""}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="preferred_currency">Preferred Currency</Label>
            <select
              id="preferred_currency"
              name="preferred_currency"
              defaultValue={company?.preferred_currency ?? "USD"}
              className="h-10 rounded-[8px] border border-border bg-surface px-3 font-mono text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="phone">Phone (international supported)</Label>
            <Input
              id="phone"
              name="phone"
              defaultValue={company?.phone ?? ""}
              placeholder="+44 20 7946 0958"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              name="email"
              type="email"
              defaultValue={company?.email ?? ""}
            />
          </div>

          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="website">Website</Label>
            <Input
              id="website"
              name="website"
              defaultValue={company?.website ?? ""}
              placeholder="https://"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="city">City</Label>
            <Input id="city" name="city" defaultValue={company?.city ?? ""} />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="state">State / Province / Region</Label>
            <Input id="state" name="state" defaultValue={company?.state ?? ""} />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="zip">Postal / ZIP Code</Label>
            <Input id="zip" name="zip" defaultValue={company?.zip ?? ""} />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="country">Country</Label>
            <Input
              id="country"
              name="country"
              defaultValue={company?.country ?? ""}
              placeholder="e.g., United Kingdom, India, Canada, US..."
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="address_line1">Street / Office Address</Label>
          <Input
            id="address_line1"
            name="address_line1"
            defaultValue={company?.address_line1 ?? ""}
          />
        </div>
      </section>

      <details className="rounded-xl border border-border bg-surface p-4">
        <summary className="cursor-pointer text-xs font-semibold text-text-secondary">
          Optional Fleet, Staffing &amp; Operations Attributes (if applicable)
        </summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="dot_number">DOT / Registry number</Label>
            <Input
              id="dot_number"
              name="dot_number"
              defaultValue={company?.dot_number ?? ""}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="fleet_size">Team / Fleet / Unit count</Label>
            <Input
              id="fleet_size"
              name="fleet_size"
              type="number"
              min={0}
              defaultValue={company?.fleet_size ?? ""}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="has_internal_recruiter">Has internal talent team</Label>
            <select
              id="has_internal_recruiter"
              name="has_internal_recruiter"
              defaultValue={
                company?.has_internal_recruiter === null ||
                company?.has_internal_recruiter === undefined
                  ? ""
                  : String(company.has_internal_recruiter)
              }
              className="h-10 rounded-[8px] border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
            >
              <option value="">Unknown</option>
              <option value="true">Yes</option>
              <option value="false">No</option>
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="currently_hiring">Currently hiring / expanding</Label>
            <select
              id="currently_hiring"
              name="currently_hiring"
              defaultValue={
                company?.currently_hiring === null ||
                company?.currently_hiring === undefined
                  ? ""
                  : String(company.currently_hiring)
              }
              className="h-10 rounded-[8px] border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
            >
              <option value="">Unknown</option>
              <option value="true">Yes</option>
              <option value="false">No</option>
            </select>
          </div>
        </div>
      </details>

      <section className="flex flex-col gap-1.5 border-t border-border pt-6">
        <Label htmlFor="notes">Notes</Label>
        <textarea
          id="notes"
          name="notes"
          rows={4}
          defaultValue={company?.notes ?? ""}
          className="rounded-[8px] border border-border bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
          placeholder="Context, goals, or requirements worth remembering…"
        />
      </section>

      <FormError message={error} />

      <div className="flex gap-3">
        <Button type="submit" isLoading={isPending}>
          {isEdit ? "Save changes" : "Add company"}
        </Button>
        <Button
          type="button"
          variant="secondary"
          onClick={() => router.back()}
          disabled={isPending}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
