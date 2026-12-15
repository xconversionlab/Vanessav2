"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createContact, updateContact } from "@/actions/contacts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormError } from "@/components/ui/form-error";
import {
  CONTACT_ROLE_LABELS,
  CUSTOMER_KIND_LABELS,
  PREFERRED_CONTACT_METHOD_LABELS,
} from "@/types/contact";
import { COMMON_TIMEZONES, SUPPORTED_CURRENCIES } from "@/lib/intl/format";
import type { ContactWithCompany } from "@/types/contact";

interface CompanyOption {
  id: string;
  name: string;
}

export function ContactForm({
  contact,
  companies,
}: {
  contact?: ContactWithCompany;
  companies: CompanyOption[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const isEdit = Boolean(contact);

  function handleSubmit(formData: FormData) {
    setError(null);

    const input = {
      first_name: formData.get("first_name"),
      last_name: formData.get("last_name"),
      title: formData.get("title"),
      role: formData.get("role"),
      customer_kind: formData.get("customer_kind") || "contact",
      phone: formData.get("phone"),
      email: formData.get("email"),
      linkedin_url: formData.get("linkedin_url"),
      city: formData.get("city"),
      country: formData.get("country"),
      preferred_currency: formData.get("preferred_currency") || undefined,
      company_id: formData.get("company_id"),
      role_at_company: formData.get("role_at_company"),
      timezone: formData.get("timezone"),
      preferred_contact_method: formData.get("preferred_contact_method"),
      best_time_to_call: formData.get("best_time_to_call"),
      notes: formData.get("notes"),
    };

    startTransition(async () => {
      const result = isEdit
        ? await updateContact(contact!.id, input)
        : await createContact(input);

      if (!result.success) {
        setError(result.error);
        return;
      }

      const dest =
        result.data.customer_kind === "individual_customer"
          ? `/customers/${result.data.id}`
          : `/contacts/${result.data.id}`;
      router.push(dest);
      router.refresh();
    });
  }

  return (
    <form action={handleSubmit} className="flex flex-col gap-6" noValidate>
      <section className="flex flex-col gap-4">
        <h2 className="text-sm font-semibold text-text-primary">Contact / Customer profile</h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="first_name">First name</Label>
            <Input
              id="first_name"
              name="first_name"
              required
              defaultValue={contact?.first_name ?? ""}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="last_name">Last name</Label>
            <Input id="last_name" name="last_name" defaultValue={contact?.last_name ?? ""} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="customer_kind">Record type</Label>
            <select
              id="customer_kind"
              name="customer_kind"
              defaultValue={contact?.customer_kind ?? "contact"}
              className="h-10 rounded-[8px] border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
            >
              {Object.entries(CUSTOMER_KIND_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="role">Role</Label>
            <select
              id="role"
              name="role"
              defaultValue={contact?.role ?? ""}
              className="h-10 rounded-[8px] border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
            >
              <option value="">Unspecified</option>
              {Object.entries(CONTACT_ROLE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="title">Title</Label>
            <Input id="title" name="title" defaultValue={contact?.title ?? ""} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="phone">Phone (international supported)</Label>
            <Input
              id="phone"
              name="phone"
              defaultValue={contact?.phone ?? ""}
              placeholder="+1 415 555 0199"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" defaultValue={contact?.email ?? ""} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="preferred_currency">Preferred Currency</Label>
            <select
              id="preferred_currency"
              name="preferred_currency"
              defaultValue={contact?.preferred_currency ?? "USD"}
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
            <Label htmlFor="city">City</Label>
            <Input id="city" name="city" defaultValue={contact?.city ?? ""} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="country">Country</Label>
            <Input id="country" name="country" defaultValue={contact?.country ?? ""} />
          </div>
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="linkedin_url">LinkedIn / Social URL</Label>
            <Input
              id="linkedin_url"
              name="linkedin_url"
              defaultValue={contact?.linkedin_url ?? ""}
              placeholder="https://linkedin.com/in/…"
            />
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-4 border-t border-border pt-6">
        <h2 className="text-sm font-semibold text-text-primary">Company (Optional for Individual Consumers)</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="company_id">Current company</Label>
            <select
              id="company_id"
              name="company_id"
              defaultValue={contact?.primary_company_id ?? ""}
              className="h-10 rounded-[8px] border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
            >
              <option value="">No company linked (B2C / independent)</option>
              {companies.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))}
            </select>
            <p className="text-xs text-text-secondary">
              Changing this preserves history at previous companies.
            </p>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="role_at_company">Their role there</Label>
            <Input id="role_at_company" name="role_at_company" placeholder="e.g. Ops Manager" />
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-4 border-t border-border pt-6">
        <h2 className="text-sm font-semibold text-text-primary">Communication Preferences</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="preferred_contact_method">Preferred method</Label>
            <select
              id="preferred_contact_method"
              name="preferred_contact_method"
              defaultValue={contact?.preferred_contact_method ?? ""}
              className="h-10 rounded-[8px] border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
            >
              <option value="">Unspecified</option>
              {Object.entries(PREFERRED_CONTACT_METHOD_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="timezone">Timezone</Label>
            <select
              id="timezone"
              name="timezone"
              defaultValue={contact?.timezone ?? ""}
              className="h-10 rounded-[8px] border border-border bg-surface px-3 font-mono text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
            >
              <option value="">Workspace default</option>
              {COMMON_TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="best_time_to_call">Best time to reach them</Label>
            <Input
              id="best_time_to_call"
              name="best_time_to_call"
              defaultValue={contact?.best_time_to_call ?? ""}
              placeholder="e.g. mornings"
            />
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-1.5 border-t border-border pt-6">
        <Label htmlFor="notes">Notes</Label>
        <textarea
          id="notes"
          name="notes"
          rows={4}
          defaultValue={contact?.notes ?? ""}
          className="rounded-[8px] border border-border bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
          placeholder="Personality, preferences, anything worth remembering…"
        />
      </section>

      <FormError message={error} />

      <div className="flex gap-3">
        <Button type="submit" isLoading={isPending}>
          {isEdit ? "Save changes" : "Add contact"}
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
