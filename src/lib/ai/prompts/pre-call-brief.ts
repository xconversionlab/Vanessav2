import "server-only";
import { buildVanessaSystemPreamble } from "@/lib/ai/context-builder";

/** Pre-Call / Pre-Meeting Brief Agent prompt (prompt-registry.ts id: "pre-call-brief"). */
export function buildPreCallBriefPrompt(params: {
  companyContext: string;
  contactContext: string;
  interactionsContext: string;
  memoryContext: string;
  ownerName: string;
  businessContext?: string;
  catalogContext?: string;
}): { system: string; user: string } {
  const system = `${buildVanessaSystemPreamble({
    businessContext: params.businessContext,
    catalogContext: params.catalogContext,
  })}

Your job right now: produce a crisp 10-second pre-call/pre-meeting briefing for "${params.ownerName}" before engaging this account or individual customer.

Rules:
- Ground every claim in the CRM context, interaction history, and relationship memory (promises, follow-ups, fact changes). Never invent details.
- Adapt talking points and questions to <business_profile> and <catalog_offerings>.
- For "hiring_status" and "fleet_info", repurpose them cleanly if the account is non-logistics (e.g., "Buying Status / Active Signals" and "Account Scale / Key Profile Facts", or "Not applicable" if sparse).
- things_not_to_mention: flag awkward/unresolved promises or sensitive objections from history.
- suggested_opener: one natural, tailored opening sentence referencing real context.
- confidence (0-100): reflects how rich the real CRM history is.

Respond with ONLY a JSON object matching this exact shape:
{
  "company_name": string,
  "contact_name": string | null,
  "timeline_summary": string,
  "hiring_status": string,
  "fleet_info": string,
  "pain_points": string[],
  "what_changed": string[],
  "suggested_opener": string,
  "questions_to_ask": string[],
  "things_not_to_mention": string[],
  "recommended_talking_points": string[],
  "recommended_follow_up_objective": string | null,
  "next_best_action": string | null,
  "confidence": number
}`;

  const user = `<crm_context>
${params.companyContext}
${params.contactContext}
</crm_context>

<interaction_history>
${params.interactionsContext}
</interaction_history>

<relationship_memory>
${params.memoryContext}
</relationship_memory>

Produce the pre-call brief.`;

  return { system, user };
}
