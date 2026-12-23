export type PlanId = "free" | "studio" | "team" | "scale";

export const PLAN_ORDER: readonly PlanId[] = ["free", "studio", "team", "scale"] as const;

export type FeatureKey =
  | "ai_daily_brief"
  | "ai_lead_research"
  | "ai_email_assist"
  | "coaching_intelligence"
  | "relationship_memory"
  | "bulk_csv_import"
  | "csv_export"
  | "deal_rescue_signals"
  | "multi_pipeline"
  | "ai_deal_autopsy"
  | "ai_revenue_radar"
  | "ai_matchmaker"
  | "ai_sales_simulator"
  | "sales_playbooks"
  | "ask_vanessa_ai"
  | "email_automation"
  | "team_collaboration"
  | "advanced_analytics"
  | "admin_controls"
  | "commercial_proposals"
  | "retention_intelligence"
  | "revenue_forecasting"
  | "workflow_automation";

export interface FeatureDefinition {
  key: FeatureKey;
  label: string;
  description: string;
  category:
    | "AI Intelligence"
    | "Coaching"
    | "Analytics"
    | "Automation"
    | "Collaboration"
    | "Administration";
  minimumPlan: PlanId;
  benefits: string[];
}

export const FEATURE_DEFINITIONS: Record<FeatureKey, FeatureDefinition> = {
  ai_daily_brief: {
    key: "ai_daily_brief",
    label: "Daily AI Intelligence Brief",
    description: "Generate morning sales briefings synthesized from your pipeline, follow-ups and hot leads.",
    category: "AI Intelligence",
    minimumPlan: "studio",
    benefits: [
      "Automatic morning priority synthesis across open deals",
      "Highlights overdue follow-ups and hot accounts before dialing",
      "Actionable recommendations tailored to your pipeline",
    ],
  },
  ai_lead_research: {
    key: "ai_lead_research",
    label: "AI Lead Research & Pre-Call Briefs",
    description: "Deep company research, objection prediction and fresh pre-call briefings right before you dial.",
    category: "AI Intelligence",
    minimumPlan: "studio",
    benefits: [
      "Predict likely objections and tailored call openers",
      "Fresh pre-call briefs combining CRM facts and past calls",
      "Automated opportunity and relationship scoring",
    ],
  },
  ai_email_assist: {
    key: "ai_email_assist",
    label: "AI Email Drafting & Call Follow-Ups",
    description: "Context-aware outbound email drafting powered by company records and call transcripts.",
    category: "AI Intelligence",
    minimumPlan: "studio",
    benefits: [
      "Draft personalized follow-up and cold outreach emails in seconds",
      "Automatic multi-variant email generation after call processing",
      "Uses real company context and prior conversation history",
    ],
  },
  coaching_intelligence: {
    key: "coaching_intelligence",
    label: "Conversation Coaching & Scorecards",
    description: "9-dimension call scorecards, trend charts, recurring pattern analysis and coaching goals.",
    category: "Coaching",
    minimumPlan: "studio",
    benefits: [
      "Automated 9-dimension scorecards on every processed call",
      "Track score trends, strengths and missed opportunities over time",
      "Set and monitor personal improvement goals",
    ],
  },
  relationship_memory: {
    key: "relationship_memory",
    label: "Relationship Memory Engine",
    description: "Cross-call memory insights, objection tracking, response velocity and full relationship search.",
    category: "AI Intelligence",
    minimumPlan: "studio",
    benefits: [
      "Surface most common objections and fastest-responding accounts",
      "Track fact change history and relationship score momentum",
      "Full-text relationship memory search across every interaction",
    ],
  },
  bulk_csv_import: {
    key: "bulk_csv_import",
    label: "Bulk CSV Import & Rollback",
    description: "Map, deduplicate and bulk-import companies, customers, contacts, deals and catalogue items.",
    category: "Automation",
    minimumPlan: "studio",
    benefits: [
      "Import multi-entity CSV lists with automatic duplicate checks",
      "Flexible column mapping with row-level validation reporting",
      "Safe one-click rollback for any imported batch",
    ],
  },
  csv_export: {
    key: "csv_export",
    label: "Sanitized Multi-Entity CSV Export",
    description: "Export companies, individual customers, deals and catalogues in formula-safe CSV files.",
    category: "Automation",
    minimumPlan: "studio",
    benefits: [
      "One-click sanitized CSV export across CRM records",
      "Preserves multi-currency values and custom attributes",
      "Protected against spreadsheet formula injection",
    ],
  },
  deal_rescue_signals: {
    key: "deal_rescue_signals",
    label: "Deal Rescue & Pipeline Signals",
    description: "Spot aged deals and stalled opportunities before momentum cools off.",
    category: "Analytics",
    minimumPlan: "studio",
    benefits: [
      "Automatic detection of stalled opportunities aged 14+ days",
      "Prioritized rescue queue directly on your Command Center",
      "Zero manual spreadsheet auditing required",
    ],
  },
  multi_pipeline: {
    key: "multi_pipeline",
    label: "Unlimited Custom Sales Pipelines",
    description: "Run distinct sales pipelines for B2B, B2C, renewals, partnerships or product lines.",
    category: "Automation",
    minimumPlan: "studio",
    benefits: [
      "Create multiple pipelines with custom stages and probabilities",
      "Separate lost-deal reasons and sales objectives per motion",
      "Drag-and-drop Kanban and multi-currency tracking per pipeline",
    ],
  },
  ai_deal_autopsy: {
    key: "ai_deal_autopsy",
    label: "AI Deal Autopsy",
    description: "Forensic root-cause analysis of lost deals based on recorded conversations and signals.",
    category: "AI Intelligence",
    minimumPlan: "studio",
    benefits: [
      "Identifies root causes, missed buying signals and timing breakdowns",
      "Generates reopen strategies grounded in real CRM history",
      "Builds repeatable lessons learned across your team",
    ],
  },
  ai_revenue_radar: {
    key: "ai_revenue_radar",
    label: "Revenue Radar & Relationship Pulse",
    description: "Surfaces overlooked revenue opportunities, cooling relationships and cross-sell momentum.",
    category: "AI Intelligence",
    minimumPlan: "studio",
    benefits: [
      "Detects high-fit quiet accounts and repeat-deal candidates",
      "Tracks Relationship Pulse across companies and individual buyers",
      "Suggests timely re-engagement actions backed by CRM history",
    ],
  },
  ai_matchmaker: {
    key: "ai_matchmaker",
    label: "AI Opportunity Matchmaker",
    description: "Matches customer pain points and needs against your Products & Services Catalogue.",
    category: "AI Intelligence",
    minimumPlan: "studio",
    benefits: [
      "Ranks best-fit offerings from your live catalogue",
      "Explains fit rationale and likely buyer objections",
      "Links matched offerings directly into new or active deals",
    ],
  },
  ai_sales_simulator: {
    key: "ai_sales_simulator",
    label: "Interactive AI Sales Simulator",
    description: "Practice discovery, objection handling and negotiation with realistic buyer personas.",
    category: "Coaching",
    minimumPlan: "studio",
    benefits: [
      "Role-play against buyers tailored to your Business Profile",
      "Receive real-time tactical coaching and phrasing tips",
      "Safe practice environment before high-stakes calls",
    ],
  },
  sales_playbooks: {
    key: "sales_playbooks",
    label: "Dynamic Sales Playbooks",
    description: "Build structured discovery questions, objection handlers and qualification checklists.",
    category: "Coaching",
    minimumPlan: "studio",
    benefits: [
      "Tie playbooks directly to products, services or segments",
      "Standardize opening scripts and qualification standards",
      "Generate adaptive playbook drafts from your Business Profile",
    ],
  },
  ask_vanessa_ai: {
    key: "ask_vanessa_ai",
    label: "Ask Vanessa Natural-Language CRM Q&A",
    description: "Ask questions across your CRM and receive answers linking directly to verified records.",
    category: "AI Intelligence",
    minimumPlan: "studio",
    benefits: [
      "Queries real companies, customers, deals, promises and meetings",
      "Clearly separates Verified Record facts from AI Inferences",
      "Direct one-click links to underlying CRM records",
    ],
  },
  email_automation: {
    key: "email_automation",
    label: "Automated Email Queue & Scheduled Sending",
    description: "Approve, schedule and automatically send outbound emails through the background delivery queue.",
    category: "Automation",
    minimumPlan: "team",
    benefits: [
      "Scheduled outbound email queue with automatic retries",
      "Webhook-verified delivery, open, click and reply tracking",
      "Reusable team email templates with live CRM variable substitution",
    ],
  },
  team_collaboration: {
    key: "team_collaboration",
    label: "Multi-Seat Team Collaboration",
    description: "Invite sales teammates to collaborate within your workspace up to your plan seat allowance.",
    category: "Collaboration",
    minimumPlan: "team",
    benefits: [
      "Invite account executives, SDRs and managers to shared seats",
      "Role-based seat governance enforced at the database layer",
      "Centralized team roster and seat utilization tracking",
    ],
  },
  advanced_analytics: {
    key: "advanced_analytics",
    label: "Advanced Email & Coaching Analytics",
    description: "Detailed open/reply/bounce performance metrics and period-over-period coaching progress analytics.",
    category: "Analytics",
    minimumPlan: "team",
    benefits: [
      "Outbound open, click, reply and bounce rate analytics",
      "Weekly and monthly coaching improvement breakdowns",
      "Measure sales execution trends across your pipeline",
    ],
  },
  admin_controls: {
    key: "admin_controls",
    label: "Organization Admin Controls & Audit Logs",
    description: "Workspace governance, security audit trails and enterprise policy oversight.",
    category: "Administration",
    minimumPlan: "scale",
    benefits: [
      "Complete workspace audit trail for compliance and oversight",
      "Higher seat and AI capacity with custom quota policies",
      "Dedicated administrative governance controls",
    ],
  },
  commercial_proposals: {
    key: "commercial_proposals",
    label: "Branded quotations & deal rooms",
    description: "Line-item quotations with tax, discount, revisions, PDF export, acceptance tracking, and a client room tied to the deal.",
    category: "Automation",
    minimumPlan: "studio",
    benefits: [
      "Quotations calculated from saved line items, not a pasted total",
      "Client acceptance recorded against the deal",
      "A deal room that only shows what you chose to share",
    ],
  },
  retention_intelligence: {
    key: "retention_intelligence",
    label: "Renewals & repeat-sales signals",
    description: "Saved renewal dates plus quiet won customers who have no open follow-on deal.",
    category: "Analytics",
    minimumPlan: "studio",
    benefits: [
      "Renewal dates you set, with due and overdue states",
      "Won customers with no open next deal after a quiet period",
      "No invented health score",
    ],
  },
  revenue_forecasting: {
    key: "revenue_forecasting",
    label: "Target forecasting",
    description: "Best, expected, and conservative projections for one currency and one date range, compared with a target you set.",
    category: "Analytics",
    minimumPlan: "studio",
    benefits: [
      "Expected value uses the probability saved on each deal",
      "Best case is the unweighted open amount",
      "Conservative counts only deals at 60% or higher",
    ],
  },
  workflow_automation: {
    key: "workflow_automation",
    label: "Checked workflows",
    description: "Trigger-and-action checks with a run history, duplicate prevention, and approval before a task is created.",
    category: "Automation",
    minimumPlan: "team",
    benefits: [
      "The same situation is not queued twice",
      "Creating a task waits for your approval",
      "Every run is stored with its outcome",
    ],
  },
};

export const ALL_FEATURE_KEYS = Object.keys(FEATURE_DEFINITIONS) as FeatureKey[];

export interface SubscriptionPlanRecord {
  id: PlanId;
  name: string;
  tagline: string;
  priceMonthlyCents: number;
  seatLimit: number;
  maxCompanies: number | null;
  maxContacts: number | null;
  monthlyAiActions: number;
  features: Record<FeatureKey, boolean>;
  isActive: boolean;
  sortOrder: number;
}

export const DEFAULT_PLANS: Record<PlanId, SubscriptionPlanRecord> = {
  free: {
    id: "free",
    name: "Free",
    tagline: "Essential CRM for solo sellers getting started — no card required.",
    priceMonthlyCents: 0,
    seatLimit: 1,
    maxCompanies: 50,
    maxContacts: 100,
    monthlyAiActions: 15,
    features: {
      ai_daily_brief: false,
      ai_lead_research: false,
      ai_email_assist: false,
      coaching_intelligence: false,
      relationship_memory: false,
      bulk_csv_import: false,
      csv_export: false,
      deal_rescue_signals: false,
      multi_pipeline: false,
      ai_deal_autopsy: false,
      ai_revenue_radar: false,
      ai_matchmaker: false,
      ai_sales_simulator: false,
      sales_playbooks: false,
      ask_vanessa_ai: false,
      email_automation: false,
      team_collaboration: false,
      advanced_analytics: false,
      admin_controls: false,
      commercial_proposals: false,
      retention_intelligence: false,
      revenue_forecasting: false,
      workflow_automation: false,
    },
    isActive: true,
    sortOrder: 1,
  },
  studio: {
    id: "studio",
    name: "Studio",
    tagline: "Full AI sales intelligence, coaching and multi-pipeline control for solo pros.",
    priceMonthlyCents: 4900,
    seatLimit: 3,
    maxCompanies: 500,
    maxContacts: 2000,
    monthlyAiActions: 300,
    features: {
      ai_daily_brief: true,
      ai_lead_research: true,
      ai_email_assist: true,
      coaching_intelligence: true,
      relationship_memory: true,
      bulk_csv_import: true,
      csv_export: true,
      deal_rescue_signals: true,
      multi_pipeline: true,
      ai_deal_autopsy: true,
      ai_revenue_radar: true,
      ai_matchmaker: true,
      ai_sales_simulator: true,
      sales_playbooks: true,
      ask_vanessa_ai: true,
      email_automation: false,
      team_collaboration: false,
      advanced_analytics: false,
      admin_controls: false,
      commercial_proposals: true,
      retention_intelligence: true,
      revenue_forecasting: true,
      workflow_automation: false,
    },
    isActive: true,
    sortOrder: 2,
  },
  team: {
    id: "team",
    name: "Team",
    tagline: "Shared team collaboration, email automation and multi-currency revenue analytics.",
    priceMonthlyCents: 14900,
    seatLimit: 8,
    maxCompanies: 2500,
    maxContacts: 10000,
    monthlyAiActions: 2000,
    features: {
      ai_daily_brief: true,
      ai_lead_research: true,
      ai_email_assist: true,
      coaching_intelligence: true,
      relationship_memory: true,
      bulk_csv_import: true,
      csv_export: true,
      deal_rescue_signals: true,
      multi_pipeline: true,
      ai_deal_autopsy: true,
      ai_revenue_radar: true,
      ai_matchmaker: true,
      ai_sales_simulator: true,
      sales_playbooks: true,
      ask_vanessa_ai: true,
      email_automation: true,
      team_collaboration: true,
      advanced_analytics: true,
      admin_controls: false,
      commercial_proposals: true,
      retention_intelligence: true,
      revenue_forecasting: true,
      workflow_automation: true,
    },
    isActive: true,
    sortOrder: 3,
  },
  scale: {
    id: "scale",
    name: "Scale",
    tagline: "High-volume AI capacity, unlimited CRM records and organization governance.",
    priceMonthlyCents: 39900,
    seatLimit: 30,
    maxCompanies: null,
    maxContacts: null,
    monthlyAiActions: 10000,
    features: {
      ai_daily_brief: true,
      ai_lead_research: true,
      ai_email_assist: true,
      coaching_intelligence: true,
      relationship_memory: true,
      bulk_csv_import: true,
      csv_export: true,
      deal_rescue_signals: true,
      multi_pipeline: true,
      ai_deal_autopsy: true,
      ai_revenue_radar: true,
      ai_matchmaker: true,
      ai_sales_simulator: true,
      sales_playbooks: true,
      ask_vanessa_ai: true,
      email_automation: true,
      team_collaboration: true,
      advanced_analytics: true,
      admin_controls: true,
      commercial_proposals: true,
      retention_intelligence: true,
      revenue_forecasting: true,
      workflow_automation: true,
    },
    isActive: true,
    sortOrder: 4,
  },
};

export interface WorkspaceSubscriptionRowLike {
  workspace_id: string;
  plan_id: string;
  status: string;
  is_complimentary: boolean;
  complimentary_reason: string | null;
  custom_seat_limit: number | null;
  custom_max_companies: number | null;
  custom_max_contacts: number | null;
  custom_monthly_ai_actions: number | null;
  feature_overrides: unknown;
  payment_gateway_status: string;
  current_period_start: string;
  current_period_end: string;
  ai_actions_used: number;
}

export interface WorkspaceEntitlements {
  workspaceId: string;
  workspaceName: string;
  onboardingCompleted: boolean;
  planId: PlanId;
  planName: string;
  tagline: string;
  status: string;
  isComplimentary: boolean;
  complimentaryReason: string | null;
  priceMonthlyCents: number;
  seatLimit: number;
  maxCompanies: number | null;
  maxContacts: number | null;
  monthlyAiActions: number;
  aiActionsUsed: number;
  aiActionsRemaining: number;
  periodStart: string;
  periodEnd: string;
  paymentGatewayStatus: string;
  features: Record<FeatureKey, boolean>;
  usage: {
    companiesCount: number;
    contactsCount: number;
    seatsUsed: number;
  };
}

export function normalizePlanId(value: string | null | undefined): PlanId {
  if (value === "studio" || value === "team" || value === "scale") return value;
  return "free";
}

export function normalizeFeatureMap(
  raw: unknown,
  fallback: Record<FeatureKey, boolean> = DEFAULT_PLANS.free.features
): Record<FeatureKey, boolean> {
  const obj = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const result = { ...fallback };
  for (const key of ALL_FEATURE_KEYS) {
    if (typeof obj[key] === "boolean") {
      result[key] = obj[key] as boolean;
    }
  }
  return result;
}

export function currentMonthBounds(now: Date = new Date()): { startIso: string; endIso: string } {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0, 0));
  return { startIso: start.toISOString(), endIso: end.toISOString() };
}

export function resolveEffectiveEntitlements(params: {
  workspaceId: string;
  workspaceName: string;
  onboardingCompleted: boolean;
  plan: SubscriptionPlanRecord;
  subscription: WorkspaceSubscriptionRowLike;
  usage: { companiesCount: number; contactsCount: number; seatsUsed: number };
  now?: Date;
}): WorkspaceEntitlements {
  const now = params.now ?? new Date();
  const { plan, subscription } = params;
  const periodEndMs = Date.parse(subscription.current_period_end);
  const rolledOver = Number.isFinite(periodEndMs) && now.getTime() >= periodEndMs;
  const monthBounds = currentMonthBounds(now);

  const periodStart = rolledOver ? monthBounds.startIso : subscription.current_period_start;
  const periodEnd = rolledOver ? monthBounds.endIso : subscription.current_period_end;
  const aiActionsUsed = rolledOver ? 0 : Math.max(0, subscription.ai_actions_used);

  const seatLimit = subscription.custom_seat_limit ?? plan.seatLimit;
  const maxCompanies =
    subscription.custom_max_companies !== null ? subscription.custom_max_companies : plan.maxCompanies;
  const maxContacts =
    subscription.custom_max_contacts !== null ? subscription.custom_max_contacts : plan.maxContacts;
  const monthlyAiActions = subscription.custom_monthly_ai_actions ?? plan.monthlyAiActions;

  const baseFeatures = normalizeFeatureMap(plan.features, DEFAULT_PLANS[plan.id].features);
  const overrides =
    subscription.feature_overrides &&
    typeof subscription.feature_overrides === "object" &&
    !Array.isArray(subscription.feature_overrides)
      ? (subscription.feature_overrides as Record<string, unknown>)
      : {};

  const features = { ...baseFeatures };
  for (const key of ALL_FEATURE_KEYS) {
    if (typeof overrides[key] === "boolean") {
      features[key] = overrides[key] as boolean;
    }
  }

  features.email_automation = false;
  features.team_collaboration = false;

  // Suspended or canceled subscriptions fall back to non-AI / read-only limits cleanly.
  const inactiveStatus = subscription.status === "past_due" || subscription.status === "canceled";
  if (inactiveStatus) {
    for (const key of ALL_FEATURE_KEYS) {
      features[key] = false;
    }
  }

  return {
    workspaceId: params.workspaceId,
    workspaceName: params.workspaceName,
    onboardingCompleted: params.onboardingCompleted,
    planId: plan.id,
    planName: plan.name,
    tagline: plan.tagline,
    status: subscription.status,
    isComplimentary: subscription.is_complimentary,
    complimentaryReason: subscription.complimentary_reason,
    priceMonthlyCents: plan.priceMonthlyCents,
    seatLimit,
    maxCompanies,
    maxContacts,
    monthlyAiActions,
    aiActionsUsed,
    aiActionsRemaining: Math.max(0, monthlyAiActions - aiActionsUsed),
    periodStart,
    periodEnd,
    paymentGatewayStatus: subscription.payment_gateway_status,
    features,
    usage: params.usage,
  };
}

/** Operational availability is independent of a customer's purchased or complimentary tier. */
export function isPilotPausedFeature(feature: FeatureKey): boolean {
  return feature === "email_automation" || feature === "team_collaboration";
}
export function hasFeature(entitlements: WorkspaceEntitlements, feature: FeatureKey): boolean {
  return !isPilotPausedFeature(feature) && Boolean(entitlements.features[feature]);
}

export function formatPriceMonthly(cents: number): string {
  if (cents <= 0) return "$0";
  const dollars = cents / 100;
  return Number.isInteger(dollars) ? `$${dollars}` : `$${dollars.toFixed(2)}`;
}

export function isPaymentGatewayConfigured(): boolean {
  return (
    process.env.VANESSA_PAYMENT_GATEWAY_ENABLED === "true" &&
    process.env.VANESSA_RAZORPAY_ENABLED === "true" &&
    Boolean(
      process.env.RAZORPAY_KEY_ID?.trim() &&
        process.env.RAZORPAY_KEY_SECRET?.trim() &&
        process.env.RAZORPAY_WEBHOOK_SECRET?.trim()
    )
  );
}

export function minimumPlanForFeature(
  feature: FeatureKey,
  plans: SubscriptionPlanRecord[]
): SubscriptionPlanRecord {
  const ordered = [...plans].sort((a, b) => a.sortOrder - b.sortOrder);
  const match = ordered.find((p) => p.features[feature]);
  return match ?? DEFAULT_PLANS[FEATURE_DEFINITIONS[feature].minimumPlan];
}
