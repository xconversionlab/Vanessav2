import type { Database } from "@/types/database";

export type BusinessProfile = Database["public"]["Tables"]["business_profiles"]["Row"];
export type BusinessProfileInsert = Database["public"]["Tables"]["business_profiles"]["Insert"];
export type BusinessProfileUpdate = Database["public"]["Tables"]["business_profiles"]["Update"];

export type CatalogItem = Database["public"]["Tables"]["catalog_items"]["Row"];
export type CatalogItemInsert = Database["public"]["Tables"]["catalog_items"]["Insert"];
export type CatalogItemUpdate = Database["public"]["Tables"]["catalog_items"]["Update"];

export type SalesPipeline = Database["public"]["Tables"]["sales_pipelines"]["Row"];
export type PipelineStage = Database["public"]["Tables"]["pipeline_stages"]["Row"];
export type Deal = Database["public"]["Tables"]["deals"]["Row"];
export type DealItem = Database["public"]["Tables"]["deal_items"]["Row"];
export type DealAutopsy = Database["public"]["Tables"]["deal_autopsies"]["Row"];
export type Meeting = Database["public"]["Tables"]["meetings"]["Row"];
export type SalesPlaybook = Database["public"]["Tables"]["sales_playbooks"]["Row"];

export type BusinessModel = "b2b" | "b2c" | "d2c" | "hybrid";
export type OrgSize = "solo" | "freelancer" | "startup" | "sme" | "enterprise";
export type BrandTone =
  | "consultative"
  | "warm_editorial"
  | "direct_executive"
  | "friendly_casual"
  | "technical";

export interface IdealCustomerProfile {
  name: string;
  segment: string;
  painPoints: string[];
  budgetRange?: string;
}

export interface CustomFieldDefinition {
  key: string;
  label: string;
  entity: "company" | "contact" | "deal" | "all";
  fieldType: "text" | "number" | "select" | "date";
  options?: string[];
}

export const BUSINESS_MODEL_LABELS: Record<BusinessModel, string> = {
  b2b: "B2B (Business-to-Business)",
  b2c: "B2C (Direct to Consumers)",
  d2c: "D2C (Direct-to-Consumer Brand)",
  hybrid: "Hybrid (B2B + B2C)",
};

export const ORG_SIZE_LABELS: Record<OrgSize, string> = {
  solo: "Solo Operator",
  freelancer: "Freelancer / Consultant",
  startup: "Startup",
  sme: "SME / Growing Business",
  enterprise: "Enterprise Sales Team",
};

export const BRAND_TONE_LABELS: Record<BrandTone, string> = {
  consultative: "Consultative & Insightful",
  warm_editorial: "Warm & Editorial",
  direct_executive: "Direct & Executive",
  friendly_casual: "Friendly & Conversational",
  technical: "Technical & Analytical",
};

export const UNIVERSAL_INDUSTRY_CATEGORIES: readonly { value: string; label: string }[] = [
  { value: "general", label: "General / Multi-Industry" },
  { value: "saas_software", label: "SaaS & Software" },
  { value: "consulting_agency", label: "Consulting & Professional Services" },
  { value: "ecommerce_retail", label: "E-commerce & Retail (D2C / B2C)" },
  { value: "healthcare_wellness", label: "Healthcare, Clinics & Wellness" },
  { value: "financial_advisory", label: "Finance, Accounting & Insurance" },
  { value: "real_estate", label: "Real Estate & Property" },
  { value: "education_coaching", label: "Education, Training & Coaching" },
  { value: "manufacturing_industrial", label: "Manufacturing & Industrial" },
  { value: "logistics_supply_chain", label: "Logistics, Fleet & Supply Chain" },
  { value: "staffing_recruiting", label: "Staffing & Talent Solutions" },
  { value: "hospitality_events", label: "Hospitality, Travel & Events" },
  { value: "media_marketing", label: "Media, Creative & Marketing" },
  { value: "legal_compliance", label: "Legal & Compliance" },
  { value: "nonprofit_civic", label: "Nonprofit & Community" },
  { value: "custom", label: "Custom Industry..." },
] as const;

export const CATALOG_ITEM_TYPE_LABELS: Record<string, string> = {
  product: "Product",
  service: "Service",
  subscription: "Subscription",
  retainer: "Retainer",
  bundle: "Bundle",
};

export const BILLING_INTERVAL_LABELS: Record<string, string> = {
  one_time: "One-time",
  monthly: "Monthly",
  quarterly: "Quarterly",
  annual: "Annual",
  custom: "Custom",
};

export const MEETING_TYPE_LABELS: Record<string, string> = {
  discovery: "Discovery",
  demo: "Product / Service Demo",
  negotiation: "Commercial Review",
  check_in: "Relationship Check-in",
  onboarding: "Customer Onboarding",
  other: "Other",
};

export interface PipelineWithStages extends SalesPipeline {
  stages: PipelineStage[];
}

export interface DealWithRelations extends Deal {
  company: { id: string; name: string; industry_label: string | null } | null;
  contact: {
    id: string;
    first_name: string;
    last_name: string | null;
    email: string | null;
    customer_kind: string;
  } | null;
  stage: PipelineStage | null;
  pipeline: Pick<SalesPipeline, "id" | "name" | "default_currency"> | null;
  items?: DealItem[];
}
