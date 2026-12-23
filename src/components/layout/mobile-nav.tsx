"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  LayoutDashboard,
  FileText,
  Building2,
  Users,
  UserCheck,
  Mail,
  MoreHorizontal,
  Brain,
  GraduationCap,
  Search,
  Target,
  CreditCard,
  UsersRound,
  SlidersHorizontal,
  Kanban,
  GitBranch,
  Package,
  CalendarClock,
  BookOpen,
  BarChart3,
  BriefcaseBusiness,
  Wand2,
  UserCog,
  Radar,
  ShieldAlert,
  Receipt,
  FolderOpen,
  Repeat,
  TrendingUp,
  Workflow,
  Factory,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";

const NAV = [
  { href: "/dashboard", label: "Home", icon: LayoutDashboard },
  { href: "/revenue", label: "Leaks", icon: Radar },
  { href: "/deals", label: "Deals", icon: Kanban },
  { href: "/activities", label: "Tasks", icon: CalendarClock },
] as const;

const MORE = [
  { href: "/process", label: "Process", icon: FileText },
  { href: "/intelligence", label: "Intelligence Hub", icon: Wand2 },
  { href: "/health", label: "Data health", icon: ShieldAlert },
  { href: "/proposals", label: "Quotations", icon: Receipt },
  { href: "/rooms", label: "Deal rooms", icon: FolderOpen },
  { href: "/retention", label: "Renewals", icon: Repeat },
  { href: "/forecast", label: "Forecast", icon: TrendingUp },
  { href: "/automations", label: "Workflows", icon: Workflow },
  { href: "/settings/industry", label: "Industry setup", icon: Factory },
  { href: "/pipelines", label: "Pipelines", icon: GitBranch },
  { href: "/customers", label: "Customers (B2C)", icon: UserCheck },
  { href: "/companies", label: "Companies", icon: Building2 },
  { href: "/contacts", label: "Contacts", icon: Users },
  { href: "/catalog", label: "Products & Services", icon: Package },
  { href: "/leads", label: "Lead Intelligence", icon: Target },
  { href: "/relationships", label: "Relationships", icon: Brain },
  { href: "/emails", label: "Emails", icon: Mail },
  { href: "/coaching", label: "Sales Coaching", icon: GraduationCap },
  { href: "/playbooks", label: "Playbooks", icon: BookOpen },
  { href: "/reports", label: "Reports & Analytics", icon: BarChart3 },
  { href: "/search", label: "Search CRM", icon: Search },
  { href: "/settings/business", label: "Business Profile", icon: BriefcaseBusiness },
  { href: "/settings/billing", label: "Plan & Usage", icon: CreditCard },
  { href: "/settings/account", label: "Account & Privacy", icon: UserCog },
  { href: "/settings/team", label: "Team", icon: UsersRound },
] as const;

export function MobileNav({ isFounder = false }: { isFounder?: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const active = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  const moreItems = isFounder
    ? [...MORE, { href: "/admin", label: "Founder Admin", icon: SlidersHorizontal }]
    : MORE;

  return (
    <>
      {open && (
        <div
          className="fixed inset-x-0 bottom-16 z-50 max-h-[75vh] overflow-y-auto rounded-t-3xl border border-border bg-surface p-4 shadow-xl md:hidden"
          id="mobile-more-menu"
        >
          <div className="mb-3 flex items-center justify-between">
            <span className="font-semibold">All CRM Modules</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-xl border border-border p-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary"
              aria-label="Close navigation"
            >
              <X size={18} />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {moreItems.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                onClick={() => setOpen(false)}
                aria-current={active(href) ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-xl p-3 text-xs font-medium",
                  active(href)
                    ? "bg-[#EFEAFF] text-accent-primary"
                    : "bg-background text-text-secondary"
                )}
              >
                <Icon size={16} className="shrink-0" />
                <span className="truncate">{label}</span>
              </Link>
            ))}
          </div>
        </div>
      )}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 flex h-16 items-center justify-around border-t border-border bg-surface md:hidden"
        aria-label="Primary"
      >
        {NAV.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            onClick={() => setOpen(false)}
            className={cn(
              "flex flex-col items-center gap-1 px-1.5 py-1 text-[11px] font-medium",
              active(href) ? "text-accent-primary" : "text-text-secondary"
            )}
            aria-current={active(href) ? "page" : undefined}
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
            {label}
          </Link>
        ))}
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls="mobile-more-menu"
          className={cn(
            "flex flex-col items-center gap-1 px-1.5 py-1 text-[11px] font-medium",
            open || moreItems.some((i) => active(i.href))
              ? "text-accent-primary"
              : "text-text-secondary"
          )}
        >
          <MoreHorizontal size={20} />
          More
        </button>
      </nav>
    </>
  );
}
