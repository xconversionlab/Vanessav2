import { z } from "zod";

const emptyToNull = (val: unknown) =>
  typeof val === "string" && val.trim() === "" ? null : val;

export const currencyCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, "Use a 3-letter ISO currency code (e.g., USD, EUR, INR, GBP)");

export const businessProfileUpsertSchema = z.object({
  business_name: z.string().trim().min(1, "Business name is required").max(160),
  business_model: z.enum(["b2b", "b2c", "d2c", "hybrid"]),
  org_size: z.enum(["solo", "freelancer", "startup", "sme", "enterprise"]),
  industry_category: z.string().trim().min(1).max(80),
  custom_industry: z.preprocess(emptyToNull, z.string().max(120).nullable().optional()),
  products_summary: z.preprocess(emptyToNull, z.string().max(4000).nullable().optional()),
  ideal_customer_profiles: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(120),
        segment: z.string().trim().max(120).default(""),
        painPoints: z.array(z.string().trim().max(200)).default([]),
        budgetRange: z.string().trim().max(80).optional(),
      })
    )
    .max(10)
    .default([]),
  target_markets: z.array(z.string().trim().max(120)).max(25).default([]),
  value_propositions: z.array(z.string().trim().max(300)).max(20).default([]),
  typical_deal_min: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().min(0).nullable().optional()
  ),
  typical_deal_max: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().min(0).nullable().optional()
  ),
  typical_deal_currency: currencyCodeSchema.default("USD"),
  sales_objectives: z.array(z.string().trim().max(200)).max(20).default([]),
  brand_tone: z
    .enum(["consultative", "warm_editorial", "direct_executive", "friendly_casual", "technical"])
    .default("consultative"),
  brand_guidelines: z.preprocess(emptyToNull, z.string().max(4000).nullable().optional()),
  default_currency: currencyCodeSchema.default("USD"),
  operating_currencies: z.array(currencyCodeSchema).min(1).max(25).default(["USD"]),
  timezone: z.string().trim().min(1).max(80).default("UTC"),
  date_format: z
    .enum(["YYYY-MM-DD", "DD/MM/YYYY", "MM/DD/YYYY", "DD MMM YYYY"])
    .default("DD MMM YYYY"),
  default_country: z.string().trim().max(100).default(""),
  custom_field_definitions: z
    .array(
      z.object({
        key: z.string().trim().min(1).max(60).regex(/^[a-z0-9_]+$/),
        label: z.string().trim().min(1).max(80),
        entity: z.enum(["company", "contact", "deal", "all"]),
        fieldType: z.enum(["text", "number", "select", "date"]),
        options: z.array(z.string().trim().max(80)).optional(),
      })
    )
    .max(30)
    .default([]),
});

export const catalogItemSchema = z.object({
  name: z.string().trim().min(1, "Offering name is required").max(160),
  sku: z.preprocess(emptyToNull, z.string().max(64).nullable().optional()),
  item_type: z.enum(["product", "service", "subscription", "retainer", "bundle"]).default("service"),
  category: z.preprocess(emptyToNull, z.string().max(100).nullable().optional()),
  description: z.preprocess(emptyToNull, z.string().max(3000).nullable().optional()),
  unit_price: z.coerce.number().min(0, "Price must be zero or positive").default(0),
  currency: currencyCodeSchema.default("USD"),
  billing_interval: z
    .enum(["one_time", "monthly", "quarterly", "annual", "custom"])
    .default("one_time"),
  target_segments: z.array(z.string().trim().max(120)).max(20).default([]),
  key_benefits: z.array(z.string().trim().max(250)).max(20).default([]),
  objection_responses: z
    .array(
      z.object({
        objection: z.string().trim().min(1).max(250),
        response: z.string().trim().min(1).max(600),
      })
    )
    .max(15)
    .default([]),
  is_active: z.boolean().default(true),
});

export const pipelineStageInputSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, "Stage name is required").max(80),
  sort_order: z.coerce.number().int().min(0).max(100),
  default_probability: z.coerce.number().int().min(0).max(100),
  qualification_criteria: z.preprocess(emptyToNull, z.string().max(500).nullable().optional()),
  color_token: z.string().trim().max(30).default("slate"),
  is_won: z.boolean().default(false),
  is_lost: z.boolean().default(false),
});

export const pipelineCreateSchema = z.object({
  name: z.string().trim().min(1, "Pipeline name is required").max(120),
  description: z.preprocess(emptyToNull, z.string().max(1000).nullable().optional()),
  sales_objective: z.preprocess(emptyToNull, z.string().max(500).nullable().optional()),
  default_currency: currencyCodeSchema.default("USD"),
  lost_reasons: z.array(z.string().trim().min(1).max(160)).max(20).optional(),
  stages: z.array(pipelineStageInputSchema).min(2).max(15).optional(),
});

export const dealCreateSchema = z.object({
  pipeline_id: z.string().uuid(),
  stage_id: z.string().uuid(),
  company_id: z.preprocess(emptyToNull, z.string().uuid().nullable().optional()),
  contact_id: z.preprocess(emptyToNull, z.string().uuid().nullable().optional()),
  title: z.string().trim().min(1, "Deal title is required").max(200),
  amount: z.coerce.number().min(0, "Deal value must be non-negative").default(0),
  currency: currencyCodeSchema.default("USD"),
  probability: z.coerce.number().int().min(0).max(100).optional(),
  expected_close_date: z.preprocess(emptyToNull, z.string().max(32).nullable().optional()),
  next_step: z.preprocess(emptyToNull, z.string().max(300).nullable().optional()),
  qualification_notes: z.preprocess(emptyToNull, z.string().max(4000).nullable().optional()),
  sales_objective: z.preprocess(emptyToNull, z.string().max(500).nullable().optional()),
  owner_name: z.preprocess(emptyToNull, z.string().max(120).nullable().optional()),
  custom_fields: z.record(z.string(), z.unknown()).optional(),
  catalog_items: z
    .array(
      z.object({
        catalog_item_id: z.string().uuid().nullable().optional(),
        item_name: z.string().trim().min(1).max(160),
        quantity: z.coerce.number().positive().default(1),
        unit_price: z.coerce.number().min(0),
        currency: currencyCodeSchema.default("USD"),
      })
    )
    .optional(),
});

export const dealMoveStageSchema = z.object({
  dealId: z.string().uuid(),
  stageId: z.string().uuid(),
  lostReason: z.preprocess(emptyToNull, z.string().max(250).nullable().optional()),
  lostNotes: z.preprocess(emptyToNull, z.string().max(2000).nullable().optional()),
});

export const meetingCreateSchema = z.object({
  title: z.string().trim().min(1, "Meeting title is required").max(200),
  meeting_type: z
    .enum(["discovery", "demo", "negotiation", "check_in", "onboarding", "other"])
    .default("discovery"),
  starts_at: z.string().trim().min(1, "Start date & time is required"),
  ends_at: z.preprocess(emptyToNull, z.string().nullable().optional()),
  timezone: z.string().trim().max(80).default("UTC"),
  location_or_link: z.preprocess(emptyToNull, z.string().max(500).nullable().optional()),
  company_id: z.preprocess(emptyToNull, z.string().uuid().nullable().optional()),
  contact_id: z.preprocess(emptyToNull, z.string().uuid().nullable().optional()),
  deal_id: z.preprocess(emptyToNull, z.string().uuid().nullable().optional()),
  agenda: z.preprocess(emptyToNull, z.string().max(3000).nullable().optional()),
  notes: z.preprocess(emptyToNull, z.string().max(3000).nullable().optional()),
  status: z.enum(["scheduled", "completed", "canceled", "no_show"]).default("scheduled"),
  outcome: z.preprocess(emptyToNull, z.string().max(1000).nullable().optional()),
});

export const playbookCreateSchema = z.object({
  title: z.string().trim().min(1, "Playbook title is required").max(160),
  catalog_item_id: z.preprocess(emptyToNull, z.string().uuid().nullable().optional()),
  target_segment: z.preprocess(emptyToNull, z.string().max(200).nullable().optional()),
  business_model: z.enum(["any", "b2b", "b2c", "d2c", "hybrid"]).default("any"),
  objective: z.preprocess(emptyToNull, z.string().max(500).nullable().optional()),
  opening_script: z.preprocess(emptyToNull, z.string().max(2000).nullable().optional()),
  discovery_questions: z.array(z.string().trim().min(1).max(400)).max(25).default([]),
  value_points: z.array(z.string().trim().min(1).max(400)).max(25).default([]),
  objection_handlers: z
    .array(
      z.object({
        objection: z.string().trim().min(1).max(300),
        response: z.string().trim().min(1).max(800),
      })
    )
    .max(20)
    .default([]),
  qualification_checklist: z.array(z.string().trim().min(1).max(300)).max(20).default([]),
});
