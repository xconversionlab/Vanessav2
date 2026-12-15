"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  FileText,
  Building2,
  Users,
  Mail,
  GraduationCap,
  Brain,
  Target,
  Sparkles,
  Search,
  CreditCard,
  UsersRound,
  ShieldCheck,
  SlidersHorizontal,
  Lock,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";
import type { FeatureKey, WorkspaceEntitlements } from "@/lib/billing/plans";

interface NavItem {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  feature?: FeatureKey;
}

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Workspace",
    items: [
      { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
      { href: "/search", label: "Ask Vanessa", icon: Search },
      { href: "/companies", label: "Companies", icon: Building2 },
      { href: "/contacts", label: "Contacts", icon: Users },
    ],
  },
  {
    label: "Sales intelligence",
    items: [
      { href: "/leads", label: "Lead intelligence", icon: Target },
      {
        href: "/relationships",
        label: "Relationships",
        icon: Brain,
        feature: "relationship_memory",
      },
      { href: "/process", label: "Process a call", icon: FileText },
      { href: "/emails", label: "Emails", icon: Mail },
      {
        href: "/coaching",
        label: "Coaching",
        icon: GraduationCap,
        feature: "coaching_intelligence",
      },
    ],
  },
  {
    label: "Account & Plan",
    items: [
      { href: "/settings/business", label: "Business Profile", icon: Building2 },
      { href: "/settings/billing", label: "Plan & Usage", icon: CreditCard },
      {
        href: "/settings/team",
        label: "Team",
        icon: UsersRound,
        feature: "team_collaboration",
      },
      {
        href: "/settings/admin",
        label: "Governance",
        icon: ShieldCheck,
        feature: "admin_controls",
      },
    ],
  },
];

export function AppSidebar({
  entitlements,
  isFounder,
}: {
  entitlements: WorkspaceEntitlements;
  isFounder: boolean;
}) {
  const pathname = usePathname();

  return (
    <aside className="hidden w-[228px] shrink-0 flex-col overflow-y-auto border-r border-border bg-surface md:flex xl:w-[250px]">
      <Link href="/dashboard" className="flex min-h-[88px] items-center gap-3 px-6">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-primary text-white">
          <Sparkles size={23} />
        </div>
        <span className="font-serif text-2xl font-bold tracking-tight">
          Vanessa<span className="text-accent-primary">.</span>
        </span>
      </Link>

      <nav className="flex flex-1 flex-col gap-6 px-3 py-3" aria-label="Primary">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
              {group.label}
            </p>
            <div className="flex flex-col gap-1">
              {group.items.map(({ href, label, icon: Icon, feature }) => {
                const active = pathname === href || pathname.startsWith(`${href}/`);
                const locked = feature ? !entitlements.features[feature] : false;
                return (
                  <Link
                    key={href}
                    href={href}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                      active
                        ? "bg-[#EDE5FD] text-accent-primary"
                        : "text-text-secondary hover:bg-background hover:text-text-primary"
                    )}
                    aria-current={active ? "page" : undefined}
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{label}</span>
                    </span>
                    {href === "/settings/billing" ? (
                      <span className="shrink-0 rounded-full bg-background px-2 py-0.5 text-[10px] font-semibold text-text-primary">
                        {entitlements.planName}
                      </span>
                    ) : locked ? (
                      <Lock
                        className="h-3.5 w-3.5 shrink-0 text-text-secondary/60"
                        aria-label="Paid plan feature"
                      />
                    ) : null}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}

        {isFounder && (
          <div>
            <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-accent-primary">
              Founder
            </p>
            <Link
              href="/admin"
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                pathname === "/admin" || pathname.startsWith("/admin/")
                  ? "bg-[#EDE5FD] text-accent-primary"
                  : "text-text-secondary hover:bg-background hover:text-text-primary"
              )}
              aria-current={pathname === "/admin" ? "page" : undefined}
            >
              <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Super Admin</span>
            </Link>
          </div>
        )}
      </nav>
    </aside>
  );
}
