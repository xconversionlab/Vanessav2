import { z } from "zod";

export const askVanessaResultSchema = z.object({
  answer: z.string().min(1),
  verified_facts: z.array(z.string()).default([]),
  ai_inferences: z.array(z.string()).default([]),
  citations: z
    .array(
      z.object({
        entity_type: z.enum([
          "company",
          "contact",
          "deal",
          "catalog_item",
          "meeting",
          "playbook",
          "action_item",
          "promise",
        ]),
        id: z.string().min(1),
        label: z.string().min(1),
        href: z.string().min(1),
      })
    )
    .default([]),
  suggested_follow_up_questions: z.array(z.string()).default([]),
  confidence: z.number().min(0).max(100),
});

export type AskVanessaResult = z.infer<typeof askVanessaResultSchema>;
