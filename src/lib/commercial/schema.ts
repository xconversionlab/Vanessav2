import { z } from "zod";

const money = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,2})?$/, "Use a non-negative amount with up to 2 decimal places");

const quantity = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,3})?$/, "Quantity must be greater than zero, with up to 3 decimal places");

const optionalId = z.union([z.string().uuid(), z.literal("")]).optional();
const optionalDate = z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal("")]).optional();

export const proposalLineSchema = z
  .object({
    description: z.string().trim().min(1, "Each line needs a description").max(200),
    quantity,
    unitPrice: money,
  })
  .superRefine((line, ctx) => {
    if (Number(line.quantity) <= 0) {
      ctx.addIssue({ code: "custom", message: "Quantity must be greater than zero", path: ["quantity"] });
    }
  });

export const proposalInputSchema = z
  .object({
    title: z.string().trim().min(1, "Title is required").max(160),
    dealId: optionalId,
    currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Use a 3-letter currency code"),
    taxRate: money,
    discountKind: z.enum(["none", "percent", "amount"]),
    discountValue: money.default("0"),
    validUntil: optionalDate,
    notes: z.string().trim().max(4000).optional().or(z.literal("")),
    lines: z.array(proposalLineSchema).min(1, "Add at least one line").max(40),
  })
  .superRefine((value, ctx) => {
    const tax = Number(value.taxRate);
    if (tax > 100) ctx.addIssue({ code: "custom", message: "Tax rate must be between 0 and 100", path: ["taxRate"] });
    if (value.discountKind === "percent" && Number(value.discountValue) > 100) {
      ctx.addIssue({ code: "custom", message: "Discount percent must be between 0 and 100", path: ["discountValue"] });
    }
  });

export const roomInputSchema = z.object({
  dealId: z.string().uuid("Choose a deal"),
  title: z.string().trim().min(1, "Title is required").max(160),
  intro: z.string().trim().max(4000).optional().or(z.literal("")),
});

export const roomItemSchema = z
  .object({
    roomId: z.string().uuid(),
    kind: z.enum(["proposal", "note", "milestone", "decision", "document"]),
    title: z.string().trim().min(1).max(160),
    body: z.string().trim().max(4000).optional().or(z.literal("")),
    proposalId: optionalId,
  })
  .superRefine((value, ctx) => {
    if (value.kind === "proposal" && !value.proposalId) {
      ctx.addIssue({ code: "custom", message: "Choose the quotation to show in the room", path: ["proposalId"] });
    }
  });

export const commitmentSchema = z.object({
  title: z.string().trim().min(1).max(160),
  kind: z.enum(["renewal", "reactivation", "repeat"]),
  renewalDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a real date"),
  amount: z.union([money, z.literal("")]).optional(),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).default("USD"),
  companyId: optionalId,
  dealId: optionalId,
  notes: z.string().trim().max(2000).optional().or(z.literal("")),
});

export const commitmentStatusSchema = z.enum(["upcoming", "due", "won_again", "lost", "dismissed"]);

export const targetSchema = z
  .object({
    label: z.string().trim().min(1).max(120),
    currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
    periodStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    periodEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    targetAmount: money,
  })
  .superRefine((value, ctx) => {
    if (value.periodEnd < value.periodStart) {
      ctx.addIssue({ code: "custom", message: "Period end is before the start", path: ["periodEnd"] });
    }
  });

export const workflowSchema = z.object({
  name: z.string().trim().min(1).max(120),
  trigger: z.enum(["deal_stage_unchanged", "followup_overdue", "proposal_accepted", "renewal_due"]),
  action: z.enum(["create_task", "flag_review"]),
  thresholdDays: z.coerce.number().int().min(1).max(365),
  requiresApproval: z.boolean().default(true),
});

export const shareResponseSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/, "This link is not valid."),
  decision: z.enum(["accept", "decline"]),
  clientName: z.string().trim().max(120).optional().or(z.literal("")),
});

export const shareTokenSchema = z.string().regex(/^[a-f0-9]{64}$/);
