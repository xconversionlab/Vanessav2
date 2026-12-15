import type { Database } from "@/types/database";

/**
 * Domain types for companies. Every field traces back to a real
 * database.ts column (Development-Guide.md's TypeScript Rules) — this
 * file re-exports the generated Row type under a friendlier name rather
 * than redefining the shape by hand, so the two can never drift apart.
 */
export type Company = Database["public"]["Tables"]["companies"]["Row"];
export type CompanyInsert = Database["public"]["Tables"]["companies"]["Insert"];
export type CompanyUpdate = Database["public"]["Tables"]["companies"]["Update"];

export type CompanyType = Database["public"]["Enums"]["company_type"];
export type LeadStage = Database["public"]["Enums"]["lead_stage"];
export type DataSource = Database["public"]["Enums"]["data_source"];

export const COMPANY_TYPE_VALUES = ["services","products","products_and_services","software_saas","retail_ecommerce","manufacturing","wholesale_distribution","professional_services","financial_services","healthcare","education","real_estate","hospitality","logistics","nonprofit","public_sector","amazon_dsp","amazon_freight","fedex_linehaul","fedex_pickup_delivery","other"] as const;

export const COMPANY_TYPE_LABELS: Record<CompanyType, string> = {
  services: "Services",
  products: "Products",
  products_and_services: "Products & services",
  software_saas: "Software / SaaS",
  retail_ecommerce: "Retail / e-commerce",
  manufacturing: "Manufacturing",
  wholesale_distribution: "Wholesale / distribution",
  professional_services: "Professional services",
  financial_services: "Financial services",
  healthcare: "Healthcare",
  education: "Education",
  real_estate: "Real estate",
  hospitality: "Hospitality",
  logistics: "Logistics / transportation",
  nonprofit: "Nonprofit",
  public_sector: "Public sector",
  amazon_dsp: "Amazon DSP",
  amazon_freight: "Amazon Freight Partner",
  fedex_linehaul: "FedEx Linehaul",
  fedex_pickup_delivery: "FedEx Pickup & Delivery",
  other: "Other / not specified",
};

export function formatCompanySectorLabel(company: {
  industry_label?: string | null;
  company_type: CompanyType;
}): string {
  if (company.industry_label && company.industry_label.trim().length > 0) {
    return company.industry_label.trim();
  }
  return COMPANY_TYPE_LABELS[company.company_type] ?? "General Business";
}

export const LEAD_STAGE_LABELS: Record<LeadStage, string> = {
  raw: "Raw",
  researched: "Researched",
  contacted: "Contacted",
  engaged: "Engaged",
  qualified: "Qualified",
  proposal_sent: "Proposal Sent",
  negotiating: "Negotiating",
  won: "Won",
  lost: "Lost",
  churned: "Churned",
  inactive: "Inactive",
};

/** Ordered for pipeline-style display (company-filters.tsx, future kanban). */
export const LEAD_STAGE_ORDER: LeadStage[] = [
  "raw", "researched", "contacted", "engaged", "qualified",
  "proposal_sent", "negotiating", "won", "lost", "churned", "inactive",
];

export interface CompanyFilters {
  search?: string;
  companyType?: CompanyType;
  leadStage?: LeadStage;
  state?: string;
  isActive?: boolean;
}
