"use client";
import { useState, useTransition } from "react";
import { saveBusinessProfile } from "@/actions/business-profile";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { FormError } from "@/components/ui/form-error";

export function BusinessProfileForm({ initialValue }: { initialValue: string }) {
  const [value, setValue] = useState(initialValue);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  return <form className="space-y-4 rounded-2xl border border-border bg-surface p-5" onSubmit={(event) => {
    event.preventDefault(); setSaved(false); setError(null);
    startTransition(async () => {
      const result = await saveBusinessProfile(value);
      if (!result.success) setError(result.error);
      else setSaved(true);
    });
  }}>
    <Label htmlFor="salesContext">Products, services and ideal customers</Label>
    <textarea id="salesContext" rows={8} maxLength={2000} value={value} onChange={(event) => {setValue(event.target.value); setSaved(false);}} className="w-full rounded-lg border border-border bg-background p-3 text-sm" placeholder="Describe what you sell, the customers you serve, your value proposition and sales approach." />
    <p className="text-xs text-text-secondary">Used to personalize AI research, outreach and recommendations. Do not include secrets or sensitive customer data.</p>
    <FormError message={error} />
    {saved && <p role="status" className="text-sm text-text-primary">Business profile saved.</p>}
    <Button type="submit" isLoading={pending}>Save business profile</Button>
  </form>;
}
