"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createContact } from "@/actions/contacts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SUPPORTED_CURRENCIES } from "@/lib/intl/format";

interface CustomerFormProps {
  defaultCurrency?: string;
}

export function IndividualCustomerForm({ defaultCurrency = "USD" }: CustomerFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [stateRegion, setStateRegion] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [country, setCountry] = useState("");
  const [preferredCurrency, setPreferredCurrency] = useState(defaultCurrency);
  const [preferredMethod, setPreferredMethod] = useState("email");
  const [notes, setNotes] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await createContact({
        first_name: firstName,
        last_name: lastName,
        email,
        phone,
        customer_kind: "individual_customer",
        role: "individual_customer",
        city,
        state_region: stateRegion,
        postal_code: postalCode,
        country,
        preferred_currency: preferredCurrency,
        preferred_contact_method: preferredMethod,
        notes,
      });
      if (res.success) {
        router.push(`/customers/${res.data.id}`);
      } else {
        setError(res.error);
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-xl border border-border bg-surface p-6 space-y-5">
      {error && (
        <div className="rounded-lg border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="ic-first">First Name</Label>
          <Input
            id="ic-first"
            required
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            className="mt-1.5"
          />
        </div>
        <div>
          <Label htmlFor="ic-last">Last Name</Label>
          <Input
            id="ic-last"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            className="mt-1.5"
          />
        </div>
        <div>
          <Label htmlFor="ic-email">Email</Label>
          <Input
            id="ic-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1.5"
          />
        </div>
        <div>
          <Label htmlFor="ic-phone">Phone (International formats supported)</Label>
          <Input
            id="ic-phone"
            placeholder="+44 20 7946 0921"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="mt-1.5"
          />
        </div>
        <div>
          <Label htmlFor="ic-city">City</Label>
          <Input
            id="ic-city"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="mt-1.5"
          />
        </div>
        <div>
          <Label htmlFor="ic-state">Region / State / Province</Label>
          <Input
            id="ic-state"
            value={stateRegion}
            onChange={(e) => setStateRegion(e.target.value)}
            className="mt-1.5"
          />
        </div>
        <div>
          <Label htmlFor="ic-postal">Postal / ZIP Code</Label>
          <Input
            id="ic-postal"
            value={postalCode}
            onChange={(e) => setPostalCode(e.target.value)}
            className="mt-1.5"
          />
        </div>
        <div>
          <Label htmlFor="ic-country">Country</Label>
          <Input
            id="ic-country"
            placeholder="e.g., Canada, India, Germany, United States"
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            className="mt-1.5"
          />
        </div>
        <div>
          <Label htmlFor="ic-cur">Preferred Currency</Label>
          <select
            id="ic-cur"
            value={preferredCurrency}
            onChange={(e) => setPreferredCurrency(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
          >
            {SUPPORTED_CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} ({c.symbol})
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="ic-method">Preferred Channel</Label>
          <select
            id="ic-method"
            value={preferredMethod}
            onChange={(e) => setPreferredMethod(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
          >
            <option value="email">Email</option>
            <option value="call">Phone Call</option>
            <option value="sms">Text / Messaging</option>
            <option value="linkedin">LinkedIn</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="ic-notes">Customer Context &amp; Preferences</Label>
          <textarea
            id="ic-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Interests, purchase intent, sizing/tier needs, or background notes..."
            className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text-primary"
          />
        </div>
      </div>

      <div className="flex justify-end">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Creating Customer..." : "Create Individual Customer"}
        </Button>
      </div>
    </form>
  );
}
