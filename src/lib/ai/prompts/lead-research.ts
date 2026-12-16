import "server-only";
import { buildVanessaSystemPreamble } from "@/lib/ai/context-builder";

/** Lead Research & Customer Qualification Agent (prompt-registry.ts id: "lead-research").
 * Industry-independent: adapts qualification and suitability scoring to the
 * workspace's Business Profile and Catalogue. */
export function buildLeadResearchPrompt(params: {
  companyContext: string;
  existingResearchSummary: string | null;
  businessContext?: string;
  catalogContext?: string;
}): { system: string; user: string } {
  const system = `${buildVanessaSystemPreamble({
    businessContext: params.businessContext,
    catalogContext: params.catalogContext,
  })}

Your job right now: analyze this prospect/account (company or individual buyer) and produce a CRM-based lead qualification assessment — fit, opportunity score, suggested opening line, and possible objections. You have no web-search access and cannot verify external information.

Rules:
- Treat every output as an unverified AI inference from supplied CRM records, never as external research. Do not produce people, LinkedIn URLs, sources, fleet estimates, owner names, or DOT information. Return empty arrays and nulls for those fields. Explicitly identify hypotheses as hypotheses.
- Ground every claim in the context provided. If you do not have enough information to determine a fact confidently, set it to null rather than guessing.
- Adapt strictly to <business_profile> and <catalog_offerings>. Never assume logistics, recruiting, or any unconfigured vertical.
- opportunity_score and recruitment_likelihood (representing overall fit/buy-readiness score 0-100) must reflect how well this prospect fits the workspace's offerings and ICP.
- confidence (0-100) reflects how reliable and rich the underlying context is.
- suggested_opener should be one natural, specific sentence tailored to this prospect and the workspace's brand tone.
- likely_objections should be specific to this prospect's context.

Respond with ONLY a JSON object matching this exact shape:
{
  "fleet_size": number | null,
  "owner_name": string | null,
  "dot_info": object,
  "decision_makers": [{ "name": string, "title": string, "linkedin_url": string | null }],
  "hiring_signals": string[],
  "recruitment_likelihood": number,
  "opportunity_score": number,
  "suggested_opener": string,
  "likely_objections": string[],
  "confidence": number,
  "research_summary": string,
  "sources": string[]
}`;

  const user = `<crm_context>
${params.companyContext}
</crm_context>

${params.existingResearchSummary ? `<previous_research>\n${params.existingResearchSummary}\n</previous_research>\n\n` : ""}Produce structured lead intelligence and qualification for this prospect.`;

  return { system, user };
}
