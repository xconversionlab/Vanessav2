import { z } from "zod";

/**
 * Contact validators, matching the pattern established in
 * src/lib/validators/company.ts. Empty-string form fields coerced to
 * null before email/url validation, same reasoning as companyCreateSchema.
 */
const emptyToNull = (val: unknown) =>
  typeof val === "string" && val.trim() === "" ? null : val;

export const contactCreateSchema = z.object({
  first_name: z.string().trim().min(1, "First name is required").max(100),
  last_name: z.preprocess(emptyToNull, z.string().max(100).nullable().optional()),
  title: z.preprocess(emptyToNull, z.string().max(150).nullable().optional()),
  role: z.preprocess(emptyToNull, z.string().max(50).nullable().optional()),
  phone: z.preprocess(emptyToNull, z.string().max(40).nullable().optional()),
  email: z.preprocess(
    emptyToNull,
    z.string().email("Enter a valid email").nullable().optional()
  ),
  linkedin_url: z.preprocess(
    emptyToNull,
    z.string().url("Enter a valid URL, including https://").nullable().optional()
  ),
  customer_kind: z
    .enum(["contact", "individual_customer", "both"])
    .default("contact"),
  company_name_override: z.preprocess(emptyToNull, z.string().max(150).nullable().optional()),
  address_line1: z.preprocess(emptyToNull, z.string().max(255).nullable().optional()),
  city: z.preprocess(emptyToNull, z.string().max(100).nullable().optional()),
  state_region: z.preprocess(emptyToNull, z.string().max(100).nullable().optional()),
  postal_code: z.preprocess(emptyToNull, z.string().max(32).nullable().optional()),
  country: z.preprocess(emptyToNull, z.string().max(100).nullable().optional()),
  preferred_currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/)
    .optional(),
  custom_fields: z.record(z.string(), z.unknown()).optional(),
  // Not a direct column write — see contacts.ts: when present, this
  // drives the contact_companies link-preserving logic (linkContactToCompany)
  // rather than being passed straight through to the contacts table.
  company_id: z.preprocess(emptyToNull, z.string().uuid().nullable().optional()),
  role_at_company: z.preprocess(emptyToNull, z.string().max(150).nullable().optional()),
  timezone: z.preprocess(emptyToNull, z.string().max(80).nullable().optional()),
  preferred_contact_method: z.preprocess(
    emptyToNull,
    z.enum(["call", "email", "linkedin", "sms"]).nullable().optional()
  ),
  best_time_to_call: z.preprocess(emptyToNull, z.string().max(100).nullable().optional()),
  notes: z.preprocess(emptyToNull, z.string().max(5000).nullable().optional()),
  tags: z.array(z.string().max(50)).max(20).optional(),
  source: z
    .enum([
      "manual", "import", "quo_transcript", "ai_research",
      "ai_inference", "n8n_automation", "api",
    ])
    .default("manual"),
});

export const contactUpdateSchema = contactCreateSchema.partial().extend({
  is_active: z.boolean().optional(),
});

export const contactFiltersSchema = z.object({
  search: z.string().trim().max(200).optional(),
  role: z.string().trim().max(50).optional(),
  companyId: z.string().uuid().optional(),
  customerKind: z.enum(["contact", "individual_customer", "both", "all"]).optional(),
  isActive: z.boolean().optional(),
});

export const contactIdSchema = z.string().uuid("Invalid contact id");

export const linkContactSchema = z.object({
  contactId: z.string().uuid(),
  companyId: z.string().uuid(),
  roleAtCompany: z.preprocess(emptyToNull, z.string().max(150).nullable().optional()),
});

export type ContactCreateInput = z.infer<typeof contactCreateSchema>;
export type ContactUpdateInput = z.infer<typeof contactUpdateSchema>;
export type ContactFiltersInput = z.infer<typeof contactFiltersSchema>;
export type LinkContactInput = z.infer<typeof linkContactSchema>;
