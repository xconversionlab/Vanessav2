import "server-only";
import { buildVanessaSystemPreamble, wrapUntrustedData } from "@/lib/ai/context-builder";

export function buildSalesSimulatorPrompt(params: {
  scenario: string;
  buyerPersona: string;
  history: { role: "seller" | "buyer"; message: string }[];
  sellerMessage: string;
  businessContext: string;
  catalogContext: string;
}): { system: string; user: string } {
  const system = `${buildVanessaSystemPreamble({
    businessContext: params.businessContext,
    catalogContext: params.catalogContext,
  })}

Your job right now: act simultaneously as (1) a realistic prospect/buyer in a sales practice role-play AND (2) a silent sales coach evaluating the seller's latest response.

Rules:
- Keep the buyer persona authentic to <business_profile> and <catalog_offerings>. Raise realistic questions or objections about value, timing, trust, scope, or price without being cartoonish.
- Keep buyer_reply natural, conversational, and 2-4 sentences long.
- In coach_feedback and tactical_tip, give crisp, actionable coaching on what the seller just wrote (e.g., discovery depth, handling objections without discounting prematurely, confirming next steps).

Respond with ONLY a JSON object matching this exact shape:
{
  "buyer_reply": string,
  "buyer_mood": "skeptical" | "curious" | "guarded" | "warm" | "ready_to_advance",
  "objection_raised": string | null,
  "coach_feedback": string,
  "tactical_tip": string,
  "score_delta": number (-5 to 5)
}`;

  const transcript = params.history
    .slice(-12)
    .map((m) => `${m.role === "seller" ? "Seller" : "Buyer"}: ${m.message}`)
    .join("\n");

  const user = `<simulation_setup>
Scenario: ${params.scenario}
Buyer Persona: ${params.buyerPersona}
</simulation_setup>

${wrapUntrustedData("prior_turns", transcript || "(Opening turn)")}

${wrapUntrustedData("seller_latest_message", params.sellerMessage)}

Respond as the buyer and provide live coach feedback.`;

  return { system, user };
}
