"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  FileText,
  Building2,
  Users,
  UserCheck,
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
} from "lucide-react";
import { cn } from "@/lib/utils/cn";
import type { FeatureKey, WorkspaceEntitlements } from "@/lib/billing/plans";

interface NavItem {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  feature?: FeatureKey;
  exact?: boolean;
}

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Command",
    items: [
      { href: "/dashboard", label: "Command Center", icon: LayoutDashboard },
      { href: "/revenue", label: "Revenue leaks", icon: Radar },
      { href: "/health", label: "Data health", icon: ShieldAlert },
      {
        href: "/intelligence",
        label: "Intelligence Hub",
        icon: Wand2,
        feature: "ask_vanessa_ai",
      },
      { href: "/search", label: "Search CRM", icon: Search },
    ],
  },
  {
    label: "Customers & Deals",
    items: [
      { href: "/deals", label: "Deals & Kanban", icon: Kanban },
      { href: "/pipelines", label: "Pipelines", icon: GitBranch },
      { href: "/customers", label: "Customers (B2C)", icon: UserCheck },
      { href: "/companies", label: "Companies", icon: Building2 },
      { href: "/contacts", label: "Contacts", icon: Users },
      { href: "/catalog", label: "Products & Services", icon: Package },
    ],
  },
  {
    label: "Revenue system",
    items: [
      { href: "/proposals", label: "Quotations", icon: Receipt, feature: "commercial_proposals" },
      { href: "/rooms", label: "Deal rooms", icon: FolderOpen, feature: "commercial_proposals" },
      { href: "/retention", label: "Renewals", icon: Repeat, feature: "retention_intelligence" },
      { href: "/forecast", label: "Forecast", icon: TrendingUp, feature: "revenue_forecasting" },
      { href: "/automations", label: "Workflows", icon: Workflow, feature: "workflow_automation" },
      { href: "/settings/industry", label: "Industry setup", icon: Factory },
    ],
  },
  {
    label: "Execution",
    items: [
      { href: "/activities", label: "Activities & Meetings", icon: CalendarClock },
      { href: "/process", label: "Process Conversation", icon: FileText },
      { href: "/emails", label: "Emails", icon: Mail },
      { href: "/leads", label: "Lead Intelligence", icon: Target },
    ],
  },
  {
    label: "Insights & Coaching",
    items: [
      {
        href: "/relationships",
        label: "Relationships",
        icon: Brain,
        feature: "relationship_memory",
      },
      {
        href: "/coaching",
        label: "Sales Coaching",
        icon: GraduationCap,
        feature: "coaching_intelligence",
      },
      {
        href: "/playbooks",
        label: "Playbooks",
        icon: BookOpen,
        feature: "sales_playbooks",
      },
      { href: "/reports", label: "Reports & Analytics", icon: BarChart3 },
    ],
  },
  {
    label: "Workspace",
    items: [
      { href: "/settings/business", label: "Business Profile", icon: BriefcaseBusiness },
      { href: "/settings/billing", label: "Plan & Usage", icon: CreditCard },
      { href: "/settings/account", label: "Account & Privacy", icon: UserCog },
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
    <aside className="hidden w-[236px] shrink-0 flex-col overflow-y-auto border-r border-border bg-surface md:flex xl:w-[258px]">
      <Link href="/dashboard" className="flex min-h-[76px] items-center gap-3 border-b border-border/60 px-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-primary text-white">
          <Sparkles size={20} />
        </div>
        <div className="min-w-0">
          <span className="font-serif text-xl font-bold tracking-tight text-text-primary">
            Vanessa<span className="text-accent-primary">.</span>
          </span>
          <p className="truncate text-[10px] font-medium uppercase tracking-wider text-text-secondary">
            Sales OS
          </p>
        </div>
      </Link>

      <nav className="flex flex-1 flex-col gap-5 px-3 py-4" aria-label="Primary">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-text-secondary">
              {group.label}
            </p>
            <div className="flex flex-col gap-0.5">
              {group.items.map(({ href, label, icon: Icon, feature, exact }) => {
                const active = exact
                  ? pathname === href
                  : pathname === href || pathname.startsWith(`${href}/`);
                const locked = feature ? !entitlements.features[feature] : false;
                return (
                  <Link
                    key={href}
                    href={href}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[13px] font-medium transition",
                      active
                        ? "bg-[#EFEAFF] text-accent-primary"
                        : "text-text-secondary hover:bg-background hover:text-text-primary"
                    )}
                    aria-current={active ? "page" : undefined}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{label}</span>
                    </span>
                    {href === "/settings/billing" ? (
                      <span className="shrink-0 font-mono text-[10px] font-semibold uppercase text-text-primary">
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
            <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-accent-primary">
              Founder
            </p>
            <Link
              href="/admin"
              className={cn(
                "flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium transition",
                pathname === "/admin" || pathname.startsWith("/admin/")
                  ? "bg-[#EFEAFF] text-accent-primary"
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
