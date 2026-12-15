import "server-only";
import { buildVanessaSystemPreamble, wrapUntrustedData } from "@/lib/ai/context-builder";

/**
 * Conversation & Call Processing Agent prompt (prompt-registry.ts id: "call-processing").
 * Supports phone calls, discovery meetings, pasted chat notes, and emails across any industry.
 */
export function buildCallProcessingPrompt(params: {
  transcript: string;
  summary: string;
  companyContext: string;
  contactContext: string;
  historyContext: string;
  businessContext?: string;
  catalogContext?: string;
}): { system: string; user: string } {
  const system = `${buildVanessaSystemPreamble({
    businessContext: params.businessContext,
    catalogContext: params.catalogContext,
  })}

Your job right now: process this conversation (call transcript, meeting notes, email thread, or pasted chat) into structured CRM intelligence.

Rules:
- Extract facts directly from the conversation. Never invent facts, prices, commitments, or industry jargon not stated or strongly implied.
- company_updates and contact_updates are PROPOSALS for fields that changed based on this interaction — leave any unmentioned field null/omitted.
- action_items should be concrete, dateable next steps.
- outcome must be exactly one of the enum values provided in the schema.
- confidence (0-100) reflects how clearly the conversation text supports your extraction overall.

Respond with ONLY a JSON object matching this exact shape:
{
  "crm_notes": string,
  "summary": string,
  "sentiment": "positive" | "neutral" | "negative" | "unknown",
  "interest_level": number (0-100),
  "pain_points": string[],
  "buying_signals": string[],
  "objections": string[],
  "promises_made": string[],
  "promises_received": string[],
  "key_quotes": string[],
  "company_updates": { fleet_size?, currently_hiring?, has_internal_recruiter?, outsources_recruiting?, recruitment_vendor?, owner_name?, number_of_stations?, service_area?, suggested_stage? },
  "contact_updates": { title?, role?, preferred_contact_method?, best_time_to_call?, personality_notes?, communication_style? },
  "action_items": [{ "title": string, "description"?: string, "due_date"?: string (YYYY-MM-DD), "priority": number (1-5), "action_type": "follow_up_call"|"send_email"|"send_proposal"|"linkedin"|"research"|"other" }],
  "follow_up_date": string | null (YYYY-MM-DD),
  "outcome": "connected"|"voicemail"|"no_answer"|"gatekeeper"|"callback_scheduled"|"meeting_scheduled"|"interested"|"not_interested"|"wrong_number"|"do_not_call"|"already_outsourcing"|"has_internal_recruiter"|"other",
  "confidence": number (0-100)
}`;

  const user = `<crm_context>
${params.companyContext}
${params.contactContext}
${params.historyContext}
</crm_context>

${wrapUntrustedData("conversation_summary", params.summary || "(no summary provided)")}

${wrapUntrustedData("quo_transcript", params.transcript)}

Process this conversation into structured CRM intelligence.`;

  return { system, user };
}
