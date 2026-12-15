import type { Database } from "@/types/database";

export type LeadImport = Database["public"]["Tables"]["lead_imports"]["Row"];
export type LeadImportInsert = Database["public"]["Tables"]["lead_imports"]["Insert"];

export type ImportEntityType =
  | "companies"
  | "individual_customers"
  | "contacts"
  | "deals"
  | "catalog_items";

export const IMPORT_ENTITY_LABELS: Record<ImportEntityType, string> = {
  companies: "Companies & Organizations",
  individual_customers: "Individual Customers (B2C)",
  contacts: "Business Contacts",
  deals: "Deals & Opportunities",
  catalog_items: "Products & Services Catalogue",
};

export interface ImportColumnMapping {
  name: string | null;
  company_type?: string | null;
  industry_label?: string | null;
  country?: string | null;
  preferred_currency?: string | null;
  dot_number: string | null;
  mc_number: string | null;
  fleet_size: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  address_line1: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  owner_name: string | null;
  currently_hiring: string | null;
  has_internal_recruiter: string | null;
  outsources_recruiting: string | null;
  notes: string | null;
}

export const IMPORTABLE_FIELDS: { key: keyof ImportColumnMapping; label: string; required: boolean }[] = [
  { key: "name", label: "Company name", required: true },
  { key: "industry_label", label: "Industry / Sector", required: false },
  { key: "company_type", label: "Category preset", required: false },
  { key: "owner_name", label: "Owner / Primary contact", required: false },
  { key: "phone", label: "Phone", required: false },
  { key: "email", label: "Email", required: false },
  { key: "website", label: "Website", required: false },
  { key: "address_line1", label: "Address", required: false },
  { key: "city", label: "City", required: false },
  { key: "state", label: "State / Region", required: false },
  { key: "zip", label: "Postal / ZIP", required: false },
  { key: "country", label: "Country", required: false },
  { key: "preferred_currency", label: "Currency (ISO e.g. USD, EUR)", required: false },
  { key: "dot_number", label: "DOT / Registry ID", required: false },
  { key: "mc_number", label: "MC number", required: false },
  { key: "fleet_size", label: "Team / Fleet size", required: false },
  { key: "currently_hiring", label: "Currently hiring (yes/no)", required: false },
  { key: "has_internal_recruiter", label: "Has internal recruiter (yes/no)", required: false },
  { key: "outsources_recruiting", label: "Outsources recruiting (yes/no)", required: false },
  { key: "notes", label: "Notes", required: false },
];

export const ENTITY_IMPORTABLE_FIELDS: Record<
  ImportEntityType,
  { key: string; label: string; required: boolean }[]
> = {
  companies: IMPORTABLE_FIELDS,
  individual_customers: [
    { key: "first_name", label: "First name", required: true },
    { key: "last_name", label: "Last name", required: false },
    { key: "email", label: "Email", required: false },
    { key: "phone", label: "Phone", required: false },
    { key: "city", label: "City", required: false },
    { key: "country", label: "Country", required: false },
    { key: "preferred_currency", label: "Preferred Currency", required: false },
    { key: "notes", label: "Notes", required: false },
  ],
  contacts: [
    { key: "first_name", label: "First name", required: true },
    { key: "last_name", label: "Last name", required: false },
    { key: "title", label: "Job Title", required: false },
    { key: "email", label: "Email", required: false },
    { key: "phone", label: "Phone", required: false },
    { key: "company_name", label: "Company Name (matches existing)", required: false },
    { key: "city", label: "City", required: false },
    { key: "country", label: "Country", required: false },
    { key: "notes", label: "Notes", required: false },
  ],
  deals: [
    { key: "title", label: "Deal Title", required: true },
    { key: "amount", label: "Amount", required: false },
    { key: "currency", label: "Currency (ISO e.g. USD)", required: false },
    { key: "stage_name", label: "Stage Name", required: false },
    { key: "company_name", label: "Company Name (optional)", required: false },
    { key: "expected_close_date", label: "Expected Close Date (YYYY-MM-DD)", required: false },
    { key: "next_step", label: "Next Step", required: false },
  ],
  catalog_items: [
    { key: "name", label: "Product / Service Name", required: true },
    { key: "item_type", label: "Type (product/service/subscription)", required: false },
    { key: "category", label: "Category", required: false },
    { key: "sku", label: "SKU / Code", required: false },
    { key: "unit_price", label: "Unit Price", required: false },
    { key: "currency", label: "Currency (ISO)", required: false },
    { key: "billing_interval", label: "Billing Interval (one_time/monthly/annual)", required: false },
    { key: "description", label: "Description", required: false },
  ],
};

export interface ImportRowError {
  [key: string]: string | number | undefined;
  row: number;
  type: "duplicate" | "validation" | "database";
  message: string;
}

export interface ParseImportResult {
  importId: string;
  entityType?: ImportEntityType;
  headers: string[];
  preview: Record<string, string>[];
  totalRows: number;
  duplicateFileWarning: { importedAt: string; importedCount: number } | null;
}

export interface ExecuteImportResult {
  imported: number;
  skipped: number;
  errors: ImportRowError[];
}
