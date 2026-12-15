import type { Metadata } from "next";
import { getExecutionHubData } from "@/actions/activities";
import { getBusinessProfile } from "@/actions/business-profile";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { ExecutionHub } from "@/components/sales-os/execution-hub";

export const metadata: Metadata = {
  title: "Activities, Meetings & Promises — Vanessa",
  description: "Schedule meetings, complete tasks, and uphold customer commitments.",
};

export default async function ActivitiesPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const sp = await searchParams;
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8 text-sm text-text-secondary">
        Sign in to manage activities and meetings.
      </div>
    );
  }
  const { supabase, user } = auth;

  const [hubRes, profileRes, companiesRes, contactsRes, dealsRes] = await Promise.all([
    getExecutionHubData(),
    getBusinessProfile(),
    supabase
      .from("companies")
      .select("id, name")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("name", { ascending: true })
      .limit(100),
    supabase
      .from("contacts")
      .select("id, first_name, last_name")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("first_name", { ascending: true })
      .limit(100),
    supabase
      .from("deals")
      .select("id, title")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("updated_at", { ascending: false })
      .limit(100),
  ]);
  if (!hubRes.success || companiesRes.error || contactsRes.error || dealsRes.error) return <div role="alert" className="mx-auto max-w-6xl px-4 py-8 text-sm text-danger">Couldn’t load activities or related records. Refresh to try again.</div>;


  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 md:px-6">
      <div>
        <h1 className="font-serif text-2xl font-semibold text-text-primary sm:text-3xl">
          Activities, Meetings &amp; Promise Guardian
        </h1>
        <p className="mt-1 text-sm text-text-secondary">
          Coordinate appointments across timezones, execute follow-up tasks, and fulfill every commitment made to buyers.
        </p>
      </div>

      <ExecutionHub
        initialData={
          hubRes.success ? hubRes.data : { meetings: [], tasks: [], promises: [] }
        }
        companies={companiesRes.data ?? []}
        contacts={(contactsRes.data ?? []).map((c) => ({
          id: c.id,
          label: [c.first_name, c.last_name].filter(Boolean).join(" "),
        }))}
        deals={dealsRes.data ?? []}
        defaultTimezone={(profileRes.success ? profileRes.data?.timezone : undefined) ?? "UTC"}
        initialTab={sp.tab}
      />
    </div>
  );
}
