import { z } from "zod";

export const dealAutopsyResultSchema = z.object({
  summary: z.string().min(1),
  primary_cause: z.string().min(1),
  contributing_factors: z
    .array(
      z.object({
        factor: z.string().min(1),
        impact: z.enum(["high", "medium", "low"]),
        evidence: z.string().min(1),
      })
    )
    .default([]),
  missed_signals: z
    .array(
      z.object({
        signal: z.string().min(1),
        when: z.string().default("During engagement"),
        what_to_do_differently: z.string().min(1),
      })
    )
    .default([]),
  lessons_learned: z.array(z.string()).default([]),
  reopen_strategy: z.string().nullable().default(null),
  confidence: z.number().min(0).max(100),
});

export type DealAutopsyResult = z.infer<typeof dealAutopsyResultSchema>;
