import "server-only";
import { buildVanessaSystemPreamble, wrapUntrustedData } from "@/lib/ai/context-builder";

export function buildPlaybookGeneratorPrompt(params: {
  objective: string;
  targetSegment: string;
  businessModel: string;
  offeringName?: string | null;
  businessContext: string;
  catalogContext: string;
}): { system: string; user: string } {
  const system = `${buildVanessaSystemPreamble({
    businessContext: params.businessContext,
    catalogContext: params.catalogContext,
  })}

Your job right now: generate a practical, ready-to-use Sales Playbook tailored to <business_profile> and <catalog_offerings>.

Rules:
- Adapt language cleanly to the requested business model (${params.businessModel}) and target segment.
- Do not fabricate unverified product specs or case studies. Keep questions and objection responses crisp and conversational.

Respond with ONLY a JSON object matching this exact shape:
{
  "title": string,
  "target_segment": string,
  "objective": string,
  "opening_script": string,
  "discovery_questions": string[],
  "value_points": string[],
  "objection_handlers": [{ "objection": string, "response": string }],
  "qualification_checklist": string[]
}`;

  const user = `${wrapUntrustedData(
    "playbook_request",
    `Objective: ${params.objective}\nTarget Segment: ${params.targetSegment}\nBusiness Model: ${params.businessModel}\nOffering Focus: ${params.offeringName ?? "General portfolio"}`
  )}

Generate the sales playbook.`;

  return { system, user };
}
