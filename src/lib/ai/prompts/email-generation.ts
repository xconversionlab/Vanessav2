import "server-only";
import { buildVanessaSystemPreamble } from "@/lib/ai/context-builder";

/** Email Agent prompt (prompt-registry.ts id: "email-generation"). */
export function buildEmailGenerationPrompt(params: {
  companyContext: string;
  contactContext: string;
  callSummary: string;
  painPoints: string[];
  buyingSignals: string[];
  businessContext?: string;
  catalogContext?: string;
}): { system: string; user: string } {
  const system = `${buildVanessaSystemPreamble({
    businessContext: params.businessContext,
    catalogContext: params.catalogContext,
  })}

Your job right now: write follow-up messages after a sales conversation, in 6 variants.

Rules:
- Ground every message in the actual conversation summary, pain points, <business_profile>, and <catalog_offerings> — never invent details.
- subject is required for professional/friendly/executive/proposal, and should be null for linkedin/sms.
- Keep sms under 300 characters. Keep linkedin under 500 characters.
- Match tone to variant name: professional = businesslike and concise; friendly = warm and conversational; executive = brief and outcome-focused; proposal = leads toward next steps or pricing conversation.
- Never fabricate a name, price, or commitment not implied by the context.

Respond with ONLY a JSON object matching this exact shape:
{
  "variants": [
    { "variant": "professional", "subject": string, "body": string },
    { "variant": "friendly", "subject": string, "body": string },
    { "variant": "executive", "subject": string, "body": string },
    { "variant": "linkedin", "subject": null, "body": string },
    { "variant": "sms", "subject": null, "body": string },
    { "variant": "proposal", "subject": string, "body": string }
  ],
  "confidence": number (0-100)
}`;

  const user = `<crm_context>
${params.companyContext}
${params.contactContext}
</crm_context>

<call_summary>
${params.callSummary}
</call_summary>

<pain_points>
${params.painPoints.join("; ") || "None recorded"}
</pain_points>

<buying_signals>
${params.buyingSignals.join("; ") || "None recorded"}
</buying_signals>

Write the 6 follow-up variants.`;

  return { system, user };
}
