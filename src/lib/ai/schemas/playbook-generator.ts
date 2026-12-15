import { z } from "zod";

export const playbookGeneratorResultSchema = z.object({
  title: z.string().min(1),
  target_segment: z.string().min(1),
  objective: z.string().min(1),
  opening_script: z.string().min(1),
  discovery_questions: z.array(z.string()).min(1),
  value_points: z.array(z.string()).min(1),
  objection_handlers: z
    .array(
      z.object({
        objection: z.string().min(1),
        response: z.string().min(1),
      })
    )
    .default([]),
  qualification_checklist: z.array(z.string()).default([]),
});

export type PlaybookGeneratorResult = z.infer<typeof playbookGeneratorResultSchema>;
