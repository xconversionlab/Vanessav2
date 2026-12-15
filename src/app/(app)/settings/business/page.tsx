import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { BusinessProfileForm } from "@/components/onboarding/business-profile-form";

export const metadata: Metadata = { title: "Business Profile — Vanessa" };
export const dynamic = "force-dynamic";

export default async function BusinessProfilePage() {
  const auth = await requireAuthenticatedUser();
  if (!auth) redirect("/login");
  const { data, error } = await auth.supabase.from("workspaces").select("sales_context").eq("owner_user_id", auth.user.id).maybeSingle();
  return <section className="mx-auto max-w-2xl space-y-5 px-4 py-8 md:px-6">
    <div><h1 className="font-serif text-3xl font-semibold">Business profile</h1>
    <p className="mt-2 text-sm text-text-secondary">Teach Vanessa about your business so AI suggestions reflect what you actually sell.</p></div>
    {error || !data ? <p role="alert" className="text-sm text-text-secondary">Business profile is unavailable. Please try again as the workspace owner.</p> : <BusinessProfileForm initialValue={data.sales_context ?? ""} />}
  </section>;
}
