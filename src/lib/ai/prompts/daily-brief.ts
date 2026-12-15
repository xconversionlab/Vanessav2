import "server-only";
import { buildVanessaSystemPreamble } from "@/lib/ai/context-builder";

/** Sales Manager Daily Briefing prompt (prompt-registry.ts id: "daily-brief").
 * Synthesizes priorities, follow-ups, deals, meetings, at-risk relationships, and
 * recommendations grounded strictly in the provided workspace context. */
export function buildDailyBriefPrompt(params: {
  ownerName: string;
  commandCenterContext: string;
  hotLeadsContext: string;
  statsContext: string;
  businessContext?: string;
}): { system: string; user: string } {
  const system = `${buildVanessaSystemPreamble({
    businessContext: params.businessContext,
  })}

Your job right now: write "${params.ownerName}"'s daily sales briefing — a concise, actionable synthesis of what is actually in the context below.
Every priority, follow-up, hot opportunity, and stat must come directly from the context provided. Never invent a company, customer, deal, or number.

Rules:
- priorities: pick the 3-5 highest-impact items from today's priorities, overdue follow-ups, at-risk relationships, upcoming meetings, or open deals — entity name, reason grounded in context, and one concrete recommended action.
- follow_ups_due, hot_leads, companies_changing: pass through the relevant items from context accurately.
- recommendations: 2-4 concise, tactical next steps for today adapted to the workspace's <business_profile> and current pipeline state.
- stats: use the exact integers given in <stats>.
- full_brief: a clear, 3-5 sentence executive briefing readable in 10 seconds, putting the highest-priority item first.

Respond with ONLY a JSON object matching this exact shape:
{
  "priorities": [{ "company_id": string, "company_name": string, "reason": string, "suggested_action": string }],
  "follow_ups_due": [{ "action_item_id": string, "company_name": string, "contact_name": string, "description": string, "due_date": string }],
  "hot_leads": [{ "company_id": string, "company_name": string, "score": number, "reason": string }],
  "companies_changing": [{ "company_id": string, "company_name": string, "change": string }],
  "recommendations": string[],
  "stats": {
    "total_companies": number, "total_contacts": number, "calls_this_week": number,
    "emails_this_week": number, "pending_follow_ups": number, "overdue_items": number
  },
  "full_brief": string
}`;

  const user = `<todays_data>
${params.commandCenterContext}
</todays_data>

<hot_leads>
${params.hotLeadsContext}
</hot_leads>

<stats>
${params.statsContext}
</stats>

Write today's brief.`;

  return { system, user };
}
