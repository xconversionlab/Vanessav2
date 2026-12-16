import Link from "next/link";
import { LogOut, Plus, Search, Shield, Sparkles } from "lucide-react";
import { signOut } from "@/actions/auth";

export function AppHeader({
  name,
  privateMode,
  planName,
  aiRemaining,
  aiAllowance,
  isFounder,
}: {
  name: string;
  privateMode: boolean;
  planName: string;
  aiRemaining: number;
  aiAllowance: number;
  isFounder: boolean;
}) {
  const initial =
    name === "Sales professional" ? "V" : name.trim().slice(0, 1).toUpperCase();

  return (
    <header className="flex h-[72px] shrink-0 items-center justify-between gap-3 border-b border-border bg-surface px-4 md:px-7">
      <Link
        href="/dashboard"
        className="shrink-0 rounded-xl bg-accent-primary p-2 text-white md:hidden"
        aria-label="Vanessa Command Center"
      >
        <Sparkles size={20} />
      </Link>
      <Link
        href="/search"
        className="flex h-10 min-w-0 max-w-md flex-1 items-center gap-2 rounded-xl border border-border bg-background px-3 text-sm text-text-secondary hover:border-accent-primary"
      >
        <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="truncate">Search CRM records or press ⌘K</span>
        <kbd className="ml-auto hidden rounded border border-border px-1.5 py-0.5 font-mono text-[11px] sm:block">
          ⌘K
        </kbd>
      </Link>
      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        <Link
          href="/deals?new=1"
          className="hidden whitespace-nowrap shrink-0 items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold text-text-primary transition hover:border-accent-primary hover:text-accent-primary lg:inline-flex"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          New Deal
        </Link>
        <Link
          href="/settings/billing"
          className="hidden whitespace-nowrap shrink-0 items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-medium text-text-primary transition hover:border-accent-primary sm:inline-flex"
          title="View plan and monthly AI usage"
        >
          <span className="font-semibold text-accent-primary">{planName}</span>
          <span className="text-text-secondary" aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-text-secondary">
            {aiRemaining}/{aiAllowance} AI
          </span>
        </Link>

        {isFounder && (
          <Link
            href="/admin"
            className="hidden whitespace-nowrap shrink-0 items-center gap-1 rounded-xl bg-[#20202C] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-accent-primary md:inline-flex"
          >
            <Shield className="h-3.5 w-3.5" aria-hidden="true" />
            Founder
          </Link>
        )}

        <Link
          href="/settings/account"
          className="flex items-center gap-2 rounded-xl px-1.5 py-1 transition hover:bg-background"
          title="Account & privacy settings"
        >
          <span className="hidden max-w-[150px] truncate text-sm font-semibold sm:inline">
            {name === "Sales professional" ? "Your workspace" : name}
          </span>
          <span
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EFEAFF] text-sm font-bold text-accent-primary"
            aria-hidden="true"
          >
            {initial}
          </span>
        </Link>
        {!privateMode && (
          <form action={signOut}>
            <button
              type="submit"
              aria-label="Sign out"
              title="Sign out"
              className="rounded-xl border border-border p-2 text-text-secondary transition hover:border-accent-primary hover:text-accent-primary"
            >
              <LogOut size={17} />
            </button>
          </form>
        )}
      </div>
    </header>
  );
}
