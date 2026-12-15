import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCustomer360 } from "@/actions/customer-360";
import { Customer360Panel } from "@/components/sales-os/customer-360-panel";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const res = await getCustomer360("contact", id);
  if (!res.success || !res.data.contact) return { title: "Customer 360 — Vanessa" };
  const name = [res.data.contact.first_name, res.data.contact.last_name].filter(Boolean).join(" ");
  return { title: `${name} — Customer 360 — Vanessa` };
}

export default async function IndividualCustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const res = await getCustomer360("contact", id);

  if (!res.success || !res.data.contact) {
    if (!res.success && res.code === "NOT_FOUND") notFound();
    return (
      <div className="mx-auto max-w-5xl px-4 py-8">
        <div className="rounded-xl border border-danger/30 bg-danger/5 p-6 text-sm text-danger">
          {res.success ? "Customer not found" : res.error}
        </div>
      </div>
    );
  }

  const c = res.data.contact;
  const fullName = [c.first_name, c.last_name].filter(Boolean).join(" ");

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-6">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/customers" className="text-xs font-medium text-accent-primary hover:underline">
            ← Individual Customers
          </Link>
          <h1 className="mt-1 font-serif text-2xl font-semibold text-text-primary sm:text-3xl">
            {fullName}
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            {[c.email, c.phone, [c.city, c.country].filter(Boolean).join(", "), c.preferred_currency]
              .filter(Boolean)
              .join(" · ") || "Individual Customer"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <Link
            href={`/contacts/${c.id}/edit`}
            className="rounded-lg border border-border bg-surface px-3 py-2 font-medium text-text-primary hover:border-accent-primary"
          >
            Edit Profile
          </Link>
          <Link
            href={`/deals?new=1&contactId=${c.id}`}
            className="rounded-lg bg-accent-primary px-3.5 py-2 font-medium text-white hover:bg-accent-primary/90"
          >
            + New Deal
          </Link>
        </div>
      </div>

      <Customer360Panel data={res.data} />
    </div>
  );
}
