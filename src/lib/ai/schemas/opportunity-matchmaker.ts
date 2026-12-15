import { z } from "zod";

export const opportunityMatchmakerResultSchema = z.object({
  buyer_need_summary: z.string().min(1),
  matches: z
    .array(
      z.object({
        catalog_item_id: z.string().nullable().default(null),
        item_name: z.string().min(1),
        fit_score: z.number().min(0).max(100),
        rationale: z.string().min(1),
        suggested_pitch: z.string().min(1),
        likely_objections: z.array(z.string()).default([]),
      })
    )
    .default([]),
  cross_sell_ideas: z.array(z.string()).default([]),
  confidence: z.number().min(0).max(100),
});

export type OpportunityMatchmakerResult = z.infer<
  typeof opportunityMatchmakerResultSchema
>;
