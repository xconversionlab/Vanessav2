import { z } from "zod";

export const salesSimulatorTurnResultSchema = z.object({
  buyer_reply: z.string().min(1),
  buyer_mood: z.enum(["skeptical", "curious", "guarded", "warm", "ready_to_advance"]),
  objection_raised: z.string().nullable().default(null),
  coach_feedback: z.string().min(1),
  tactical_tip: z.string().min(1),
  score_delta: z.number().min(-5).max(5).default(0),
});

export type SalesSimulatorTurnResult = z.infer<typeof salesSimulatorTurnResultSchema>;
