import type { Database } from "@/types/database";
import type { Company } from "@/types/company";

/**
 * Domain types for contacts. Same rule as company.ts (Development-
 * Guide.md's TypeScript Rules): re-export database.ts's generated shape
 * rather than redefining it, so the two can never drift.
 */
export type Contact = Database["public"]["Tables"]["contacts"]["Row"];
export type ContactInsert = Database["public"]["Tables"]["contacts"]["Insert"];
export type ContactUpdate = Database["public"]["Tables"]["contacts"]["Update"];

export type ContactCompanyLink =
  Database["public"]["Tables"]["contact_companies"]["Row"];

export interface ContactWithCompany extends Contact {
  primary_company: Pick<Company, "id" | "name" | "company_type"> | null;
}

export interface ContactCompanyHistoryEntry extends ContactCompanyLink {
  company: Pick<Company, "id" | "name" | "company_type"> | null;
}

export const CONTACT_ROLE_LABELS: Record<string, string> = {
  owner: "Owner / Founder",
  executive: "Executive / Director",
  buyer: "Buyer / Decision Maker",
  operations_manager: "Operations Manager",
  recruiter: "Talent / Recruiting",
  hr: "People / HR",
  dispatcher: "Operations Coordinator",
  individual_customer: "Individual Consumer",
  other: "Other",
};

export const CUSTOMER_KIND_LABELS: Record<string, string> = {
  contact: "Business Contact",
  individual_customer: "Individual Customer",
  both: "Hybrid Contact & Buyer",
};

export const PREFERRED_CONTACT_METHOD_LABELS: Record<string, string> = {
  call: "Phone Call",
  email: "Email",
  linkedin: "LinkedIn",
  sms: "Text / Messaging",
};

export interface ContactFilters {
  search?: string;
  role?: string;
  companyId?: string;
  customerKind?: "contact" | "individual_customer" | "both" | "all";
  isActive?: boolean;
}
