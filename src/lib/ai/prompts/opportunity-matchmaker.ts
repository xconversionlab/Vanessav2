import "server-only";
import { buildVanessaSystemPreamble } from "@/lib/ai/context-builder";

export function buildOpportunityMatchmakerPrompt(params: {
  accountContext: string;
  interactionsContext: string;
  businessContext: string;
  catalogContext: string;
}): { system: string; user: string } {
  const system = `${buildVanessaSystemPreamble({
    businessContext: params.businessContext,
    catalogContext: params.catalogContext,
  })}

Your job right now: match this buyer/account's real needs, pain points, and profile against the exact offerings in <catalog_offerings>.

Rules:
- Only match items that exist in <catalog_offerings> and copy their exact catalog_item_id and item_name. If no offerings exist yet, return an empty matches array and explain what data is needed in buyer_need_summary.
- Never invent prices, SKUs, or product tiers not present in <catalog_offerings>.
- Give clear rationale and a tailored pitch grounded in the account's context and <business_profile>.

Respond with ONLY a JSON object matching this exact shape:
{
  "buyer_need_summary": string,
  "matches": [{
    "catalog_item_id": string | null,
    "item_name": string,
    "fit_score": number (0-100),
    "rationale": string,
    "suggested_pitch": string,
    "likely_objections": string[]
  }],
  "cross_sell_ideas": string[],
  "confidence": number (0-100)
}`;

  const user = `<account_context>
${params.accountContext}
</account_context>

<interaction_history>
${params.interactionsContext}
</interaction_history>

Match the best-fit offerings from <catalog_offerings>.`;

  return { system, user };
}
