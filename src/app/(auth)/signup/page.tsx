import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { createWorkspace } from "@/actions/auth";
import { AuthPanel, fieldClass, submitClass } from "@/components/auth/auth-panel";
import { isSignupEnabled } from "@/lib/auth/mode";

export const metadata: Metadata = { title: "Start Free — Create Account — Vanessa" };
export const dynamic = "force-dynamic";

const messages: Record<string, string> = {
  invalid: "Enter a valid name, email and a password of at least 10 characters.",
  error: "Registration could not be completed. Check your details and try again.",
  unavailable: "Registration is temporarily unavailable. Please contact your administrator.",
  closed: "Self-service registration is currently closed.",
  rate_limited: "Too many registration attempts. Please wait a few minutes before trying again.",
};

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  const enabled = isSignupEnabled();

  return (
    <AuthPanel
      title="Start Free with Vanessa."
      subtitle={
        enabled
          ? "Create your account in seconds. Every new account receives the Free plan automatically — no payment details required."
          : "Self-service registration is currently paused. Contact your workspace administrator."
      }
      status={status ? messages[status] : undefined}
    >
      {enabled && (
        <>
          <div className="mb-5 rounded-2xl border border-border bg-background p-3.5 text-xs text-text-secondary">
            <p className="font-semibold text-text-primary">Free plan included automatically ($0/mo):</p>
            <ul className="mt-2 space-y-1">
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-[#15572E]" />
                <span>1 user · 50 companies · 100 contacts</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-[#15572E]" />
                <span>Sales pipeline, tasks, follow-ups &amp; 15 monthly AI actions</span>
              </li>
            </ul>
          </div>

          <form action={createWorkspace} className="space-y-4">
            <div className="hidden" aria-hidden="true">
              <label>
                Company website
                <input
                  type="text"
                  name="company_website"
                  tabIndex={-1}
                  autoComplete="off"
                />
              </label>
            </div>
            <label className="block text-sm font-medium">
              Full name
              <input
                className={fieldClass}
                name="name"
                autoComplete="name"
                required
                maxLength={100}
              />
            </label>
            <label className="block text-sm font-medium">
              Work email
              <input
                className={fieldClass}
                type="email"
                name="email"
                autoComplete="email"
                required
                maxLength={254}
              />
            </label>
            <label className="block text-sm font-medium">
              Password (10+ characters)
              <input
                className={fieldClass}
                type="password"
                name="password"
                autoComplete="new-password"
                required
                minLength={10}
                maxLength={128}
              />
            </label>
            <button className={submitClass}>Start Free · Create Account</button>
          </form>
        </>
      )}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm font-medium text-accent-primary">
        <Link href="/login" className="hover:underline">
          Already have an account? Sign in
        </Link>
        <Link href="/pricing" className="text-text-secondary hover:text-accent-primary">
          View plans
        </Link>
      </div>
    </AuthPanel>
  );
}
