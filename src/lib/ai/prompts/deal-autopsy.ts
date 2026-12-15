import "server-only";
import { buildVanessaSystemPreamble } from "@/lib/ai/context-builder";

export function buildDealAutopsyPrompt(params: {
  dealContext: string;
  accountContext: string;
  interactionsContext: string;
  promisesContext: string;
  businessContext: string;
  catalogContext: string;
}): { system: string; user: string } {
  const system = `${buildVanessaSystemPreamble({
    businessContext: params.businessContext,
    catalogContext: params.catalogContext,
  })}

Your job right now: perform a forensic Deal Autopsy on this lost or stalled opportunity.

Rules:
- Base every cause, factor, and missed signal strictly on <deal>, <account_context>, <interaction_history>, and <promises>.
- Never invent calls, objections, or competitor claims that are not in the records.
- Suggest a realistic, concrete reopen_strategy (or null if reopening is clearly inappropriate, such as do-not-contact or permanent disqualification).
- confidence (0-100) reflects how complete the recorded history is.

Respond with ONLY a JSON object matching this exact shape:
{
  "summary": string,
  "primary_cause": string,
  "contributing_factors": [{ "factor": string, "impact": "high"|"medium"|"low", "evidence": string }],
  "missed_signals": [{ "signal": string, "when": string, "what_to_do_differently": string }],
  "lessons_learned": string[],
  "reopen_strategy": string | null,
  "confidence": number (0-100)
}`;

  const user = `<crm_context>
${params.dealContext}
${params.accountContext}
</crm_context>

<interaction_history>
${params.interactionsContext}
</interaction_history>

<promises>
${params.promisesContext}
</promises>

Produce the forensic Deal Autopsy.`;

  return { system, user };
}
