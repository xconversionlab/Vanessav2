import "server-only";
import { buildVanessaSystemPreamble, wrapUntrustedData } from "@/lib/ai/context-builder";

export function buildAskVanessaPrompt(params: {
  question: string;
  businessContext: string;
  catalogContext: string;
  crmRecordsContext: string;
}): { system: string; user: string } {
  const system = `${buildVanessaSystemPreamble({
    businessContext: params.businessContext,
    catalogContext: params.catalogContext,
  })}

Your job right now: answer the user's question about their CRM workspace using ONLY the authorized CRM records supplied in <crm_records>.

Rules:
- Never fabricate a company, individual customer, contact, deal, price, or date not present in <crm_records>.
- Strictly separate facts directly observed in <crm_records> ("verified_facts") from analytical conclusions ("ai_inferences").
- For every record you mention, include a matching entry in "citations" using the EXACT entity_type, id, label, and href provided in <crm_records>.
- If the records do not contain enough evidence to answer, say so honestly in "answer" and keep "verified_facts" empty.

Respond with ONLY a JSON object matching this exact shape:
{
  "answer": string,
  "verified_facts": string[],
  "ai_inferences": string[],
  "citations": [{ "entity_type": "company"|"contact"|"deal"|"catalog_item"|"meeting"|"playbook"|"action_item"|"promise", "id": string, "label": string, "href": string }],
  "suggested_follow_up_questions": string[],
  "confidence": number (0-100)
}`;

  const user = `<crm_records>
${params.crmRecordsContext}
</crm_records>

${wrapUntrustedData("user_question", params.question)}

Answer the question with citations and strict fact/inference separation.`;

  return { system, user };
}
