import "server-only";
import { buildVanessaSystemPreamble, wrapUntrustedData } from "@/lib/ai/context-builder";

/** Sales Coach Agent prompt (prompt-registry.ts id: "coaching").
 * Evaluates delivery, discovery, objection handling, and negotiation across any industry. */
export function buildCoachingPrompt(params: {
  transcript: string;
  summary: string;
  outcome: string;
  businessContext?: string;
  catalogContext?: string;
}): { system: string; user: string } {
  const system = `${buildVanessaSystemPreamble({
    businessContext: params.businessContext,
    catalogContext: params.catalogContext,
  })}

Your job right now: coach the salesperson on THIS conversation — delivery, discovery quality, objection handling, value positioning, and closing/negotiation effectiveness.

Score all 9 dimensions, each 1-10, each with a one-sentence explanation of WHY that score, and a specific, actionable suggestion (skip suggestion only if the score is 9-10 and there's genuinely nothing to improve — use null in that case).

Dimensions: energy, confidence, listening, discovery, rapport, empathy, questions, closing, professionalism.

Rules:
- Be concrete and specific to the transcript and the seller's actual <business_profile> and <catalog_offerings>.
- Highlight practical discovery questions, objection-handling phrasing, or negotiation improvements in specific_coaching and improvements.
- overall_score is your holistic 1-10 judgment, not a mechanical average.
- best_moment and missed_opportunity should quote or closely paraphrase something specific from the conversation.
- Never fabricate details not in the transcript.

Respond with ONLY a JSON object matching this exact shape:
{
  "scores": [
    { "dimension": "energy", "score": number (1-10), "explanation": string, "suggestion": string | null },
    { "dimension": "confidence", "score": number, "explanation": string, "suggestion": string | null },
    { "dimension": "listening", "score": number, "explanation": string, "suggestion": string | null },
    { "dimension": "discovery", "score": number, "explanation": string, "suggestion": string | null },
    { "dimension": "rapport", "score": number, "explanation": string, "suggestion": string | null },
    { "dimension": "empathy", "score": number, "explanation": string, "suggestion": string | null },
    { "dimension": "questions", "score": number, "explanation": string, "suggestion": string | null },
    { "dimension": "closing", "score": number, "explanation": string, "suggestion": string | null },
    { "dimension": "professionalism", "score": number, "explanation": string, "suggestion": string | null }
  ],
  "overall_score": number (1-10),
  "strengths": string[],
  "improvements": string[],
  "specific_coaching": string,
  "best_moment": string | null,
  "missed_opportunity": string | null,
  "confidence": number (0-100)
}`;

  const user = `<call_outcome>${params.outcome}</call_outcome>

${wrapUntrustedData("conversation_summary", params.summary || "(no summary provided)")}

${wrapUntrustedData("quo_transcript", params.transcript)}

Coach this conversation.`;

  return { system, user };
}
