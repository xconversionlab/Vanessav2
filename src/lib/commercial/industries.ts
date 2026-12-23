import type { CustomFieldDefinition } from "@/types/sales-os";
import type { WorkflowActionKind, WorkflowTrigger } from "./engine";

export interface IndustryStage {
  name: string;
  sort_order: number;
  default_probability: number;
  qualification_criteria: string;
  color_token: string;
  is_won: boolean;
  is_lost: boolean;
}

export interface IndustryWorkflow {
  name: string;
  trigger: WorkflowTrigger;
  action: WorkflowActionKind;
  thresholdDays: number;
}

export interface IndustryTemplate {
  id: string;
  label: string;
  summary: string;
  industryCategory: string;
  pipelineName: string;
  pipelineDescription: string;
  stages: IndustryStage[];
  fields: CustomFieldDefinition[];
  workflows: IndustryWorkflow[];
}

function stage(
  name: string,
  order: number,
  probability: number,
  criteria: string,
  color: string,
  flags?: { won?: boolean; lost?: boolean }
): IndustryStage {
  return {
    name,
    sort_order: order,
    default_probability: probability,
    qualification_criteria: criteria,
    color_token: color,
    is_won: Boolean(flags?.won),
    is_lost: Boolean(flags?.lost),
  };
}

function field(
  key: string,
  label: string,
  entity: CustomFieldDefinition["entity"],
  fieldType: CustomFieldDefinition["fieldType"],
  options?: string[]
): CustomFieldDefinition {
  return { key, label, entity, fieldType, options };
}

export const INDUSTRY_TEMPLATES: readonly IndustryTemplate[] = [
  {
    id: "service",
    label: "Field & home services",
    summary: "Inquiry through site visit, quote, and scheduled job.",
    industryCategory: "general",
    pipelineName: "Service jobs",
    pipelineDescription: "Booked work from the first inquiry to a completed job.",
    stages: [
      stage("New inquiry", 1, 10, "Someone asked for the service.", "slate"),
      stage("Site visit booked", 2, 35, "A visit or call is on the calendar.", "indigo"),
      stage("Quote sent", 3, 60, "A price was given for the job.", "amber"),
      stage("Scheduled", 4, 85, "The customer accepted and a date is booked.", "blue"),
      stage("Job won", 5, 100, "The job was completed or the order was confirmed.", "emerald", { won: true }),
      stage("Lost", 6, 0, "They chose someone else or went quiet.", "rose", { lost: true }),
    ],
    fields: [
      field("service_address", "Service address", "deal", "text"),
      field("job_type", "Job type", "deal", "text"),
      field("access_notes", "Access notes", "company", "text"),
    ],
    workflows: [
      { name: "Stalled service quote", trigger: "deal_stage_unchanged", action: "create_task", thresholdDays: 7 },
    ],
  },
  {
    id: "agency",
    label: "Agency",
    summary: "Intro, discovery, scope, proposal, then contract.",
    industryCategory: "media_marketing",
    pipelineName: "Agency engagements",
    pipelineDescription: "Retainers and projects from the first conversation to a signed scope.",
    stages: [
      stage("Intro", 1, 10, "A fit conversation is open.", "slate"),
      stage("Discovery", 2, 30, "Goals, audience, and constraints are known.", "indigo"),
      stage("Scope", 3, 50, "Deliverables and timeline are drafted.", "blue"),
      stage("Proposal", 4, 70, "A quotation is with the client.", "amber"),
      stage("Contracting", 5, 85, "Terms are the remaining open item.", "violet"),
      stage("Won", 6, 100, "The engagement is confirmed.", "emerald", { won: true }),
      stage("Lost", 7, 0, "The brief was paused or awarded elsewhere.", "rose", { lost: true }),
    ],
    fields: [
      field("engagement_shape", "Retainer or project", "deal", "select", ["Retainer", "Project", "Mixed"]),
      field("primary_channel", "Primary channel", "deal", "text"),
    ],
    workflows: [
      { name: "Accepted agency quote", trigger: "proposal_accepted", action: "create_task", thresholdDays: 1 },
    ],
  },
  {
    id: "consulting",
    label: "Consulting",
    summary: "Diagnostic, proposal, and a named decision maker.",
    industryCategory: "consulting_agency",
    pipelineName: "Consulting engagements",
    pipelineDescription: "Advisory work from inquiry to a confirmed engagement.",
    stages: [
      stage("Inquiry", 1, 15, "The problem is stated.", "slate"),
      stage("Diagnostic", 2, 40, "Scope of the problem is verified.", "indigo"),
      stage("Proposal", 3, 70, "Fees and outcomes are written down.", "amber"),
      stage("Negotiation", 4, 85, "Commercial terms are in review.", "violet"),
      stage("Won", 5, 100, "The engagement is agreed.", "emerald", { won: true }),
      stage("Lost", 6, 0, "No engagement.", "rose", { lost: true }),
    ],
    fields: [
      field("engagement_type", "Engagement type", "deal", "text"),
      field("decision_maker", "Decision maker", "deal", "text"),
    ],
    workflows: [
      { name: "Consulting stage idle", trigger: "deal_stage_unchanged", action: "create_task", thresholdDays: 14 },
    ],
  },
  {
    id: "real_estate",
    label: "Real estate",
    summary: "Lead, viewing, offer, and contract.",
    industryCategory: "real_estate",
    pipelineName: "Property deals",
    pipelineDescription: "Buyer or seller opportunities through contract.",
    stages: [
      stage("New lead", 1, 10, "A buyer or seller made contact.", "slate"),
      stage("Viewing", 2, 35, "A property has been seen or listed.", "indigo"),
      stage("Offer", 3, 60, "A number is on the table.", "amber"),
      stage("Under contract", 4, 85, "Terms are agreed and conditions remain.", "blue"),
      stage("Closed", 5, 100, "The transaction completed.", "emerald", { won: true }),
      stage("Lost", 6, 0, "The party withdrew or bought elsewhere.", "rose", { lost: true }),
    ],
    fields: [
      field("property_ref", "Property reference", "deal", "text"),
      field("buyer_or_seller", "Buyer or seller", "deal", "select", ["Buyer", "Seller", "Landlord", "Tenant"]),
    ],
    workflows: [
      { name: "Offer gone quiet", trigger: "deal_stage_unchanged", action: "create_task", thresholdDays: 10 },
    ],
  },
  {
    id: "automotive",
    label: "Automotive",
    summary: "Inquiry, test drive, quote, and finance.",
    industryCategory: "general",
    pipelineName: "Vehicle sales",
    pipelineDescription: "From the first enquiry to delivery.",
    stages: [
      stage("Inquiry", 1, 15, "A vehicle or service was requested.", "slate"),
      stage("Test drive", 2, 40, "The customer has driven it or seen it.", "indigo"),
      stage("Quote", 3, 65, "A price, including trade-in if any, is out.", "amber"),
      stage("Finance review", 4, 80, "Funding or payment is being confirmed.", "violet"),
      stage("Delivered", 5, 100, "The vehicle was handed over or the order paid.", "emerald", { won: true }),
      stage("Lost", 6, 0, "They bought elsewhere or deferred.", "rose", { lost: true }),
    ],
    fields: [
      field("vehicle_interest", "Vehicle of interest", "deal", "text"),
      field("trade_in", "Trade-in", "deal", "text"),
    ],
    workflows: [
      { name: "Quote follow-up overdue", trigger: "followup_overdue", action: "create_task", thresholdDays: 1 },
    ],
  },
  {
    id: "recruitment",
    label: "Recruitment",
    summary: "Role intake through shortlist, interview, and placement.",
    industryCategory: "staffing_recruiting",
    pipelineName: "Placements",
    pipelineDescription: "Open roles from intake to a placed candidate.",
    stages: [
      stage("Role intake", 1, 15, "The role, fee, and hiring manager are known.", "slate"),
      stage("Sourcing", 2, 30, "Candidates are being found.", "indigo"),
      stage("Shortlist", 3, 50, "A shortlist is with the client.", "blue"),
      stage("Interview", 4, 70, "Interviews are underway.", "amber"),
      stage("Offer", 5, 85, "An offer is out.", "violet"),
      stage("Placed", 6, 100, "The candidate started or the fee is confirmed.", "emerald", { won: true }),
      stage("Lost", 7, 0, "The role was filled elsewhere or cancelled.", "rose", { lost: true }),
    ],
    fields: [
      field("role_title", "Role title", "deal", "text"),
      field("fee_basis", "Fee basis", "deal", "select", ["Retained", "Contingent", "Contract"]),
    ],
    workflows: [
      { name: "Role not moving", trigger: "deal_stage_unchanged", action: "create_task", thresholdDays: 14 },
    ],
  },
  {
    id: "retail",
    label: "Retail & wholesale",
    summary: "Quote, order, fulfilment, and a repeat-order stage.",
    industryCategory: "ecommerce_retail",
    pipelineName: "Orders",
    pipelineDescription: "Account orders from inquiry to a fulfilled or repeat order.",
    stages: [
      stage("Inquiry", 1, 15, "A product or account enquiry arrived.", "slate"),
      stage("Quoted", 2, 45, "Pricing was sent.", "amber"),
      stage("Order placed", 3, 75, "The buyer committed to quantities.", "blue"),
      stage("Fulfilled", 4, 100, "The order was delivered or collected.", "emerald", { won: true }),
      stage("Lost", 5, 0, "The order did not happen.", "rose", { lost: true }),
    ],
    fields: [
      field("order_channel", "Order channel", "deal", "select", ["Counter", "Phone", "Web", "Account manager"]),
      field("account_type", "Account type", "company", "select", ["Walk-in", "Trade", "Wholesale"]),
    ],
    workflows: [
      { name: "Reorder window", trigger: "renewal_due", action: "create_task", thresholdDays: 14 },
    ],
  },
  {
    id: "b2b",
    label: "B2B sales",
    summary: "A standard opportunity path with a buying committee field.",
    industryCategory: "saas_software",
    pipelineName: "B2B opportunities",
    pipelineDescription: "New business from first meeting to a won contract.",
    stages: [
      stage("New", 1, 10, "The account is identified.", "slate"),
      stage("Discovery", 2, 25, "Need and timeline are discussed.", "indigo"),
      stage("Qualified", 3, 50, "Fit, budget range, and path to a decision are known.", "blue"),
      stage("Proposal", 4, 70, "A quotation is with the buyer.", "amber"),
      stage("Negotiation", 5, 85, "Terms are under review.", "violet"),
      stage("Won", 6, 100, "The contract is agreed.", "emerald", { won: true }),
      stage("Lost", 7, 0, "The opportunity closed without a win.", "rose", { lost: true }),
    ],
    fields: [
      field("buying_committee", "Buying committee", "deal", "text"),
      field("contract_term", "Contract term", "deal", "text"),
    ],
    workflows: [
      { name: "Accepted B2B quote", trigger: "proposal_accepted", action: "create_task", thresholdDays: 1 },
      { name: "Opportunity idle", trigger: "deal_stage_unchanged", action: "flag_review", thresholdDays: 14 },
    ],
  },
  {
    id: "freelancer",
    label: "Freelancer",
    summary: "Scope, quote, in progress, then paid.",
    industryCategory: "consulting_agency",
    pipelineName: "Freelance projects",
    pipelineDescription: "Solo projects from the first message to payment.",
    stages: [
      stage("Inquiry", 1, 20, "The client described the work.", "slate"),
      stage("Scoped", 2, 45, "Deliverables and dates are agreed in outline.", "indigo"),
      stage("Quoted", 3, 70, "A price was sent.", "amber"),
      stage("In progress", 4, 90, "Work has started.", "blue"),
      stage("Paid", 5, 100, "The invoice was paid or the project was accepted.", "emerald", { won: true }),
      stage("Lost", 6, 0, "The project did not start.", "rose", { lost: true }),
    ],
    fields: [
      field("deliverable", "Deliverable", "deal", "text"),
      field("rush", "Rush job", "deal", "select", ["No", "Yes"]),
    ],
    workflows: [
      { name: "Quote waiting", trigger: "deal_stage_unchanged", action: "create_task", thresholdDays: 5 },
    ],
  },
];

export function industryTemplateById(id: string): IndustryTemplate | undefined {
  return INDUSTRY_TEMPLATES.find((template) => template.id === id);
}

export function mergeFieldDefinitions(
  existing: readonly CustomFieldDefinition[],
  incoming: readonly CustomFieldDefinition[]
): { merged: CustomFieldDefinition[]; added: string[] } {
  const merged = existing.filter((field) => field && typeof field.key === "string").slice(0, 30);
  const keys = new Set(merged.map((field) => field.key));
  const added: string[] = [];
  for (const field of incoming) {
    if (keys.has(field.key)) continue;
    if (merged.length >= 30) break;
    merged.push(field);
    keys.add(field.key);
    added.push(field.key);
  }
  return { merged, added };
}
