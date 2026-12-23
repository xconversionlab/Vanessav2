"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getBusinessProfile } from "@/actions/business-profile";
import { createPipeline } from "@/actions/pipelines";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { requireFeatureEntitlement } from "@/lib/billing/entitlements";
import { asRows, commercialFrom, isMissingRelation } from "@/lib/commercial/db";
import { industryTemplateById, mergeFieldDefinitions } from "@/lib/commercial/industries";
import type { Json } from "@/types/database";
import type { CustomFieldDefinition } from "@/types/sales-os";
import { fail, ok, type ActionResult } from "@/lib/utils/errors";

export interface IndustryApplyResult {
  pipeline: "created" | "reused" | "blocked";
  pipelineMessage: string;
  fieldsAdded: string[];
  fieldsNote: string;
  workflowsCreated: string[];
  workflowsNote: string;
}

export async function applyIndustryTemplate(id: unknown): Promise<ActionResult<IndustryApplyResult>> {
  const parsed = z.string().trim().min(1).max(40).safeParse(id);
  if (!parsed.success) return fail("Choose an industry template.", "VALIDATION_ERROR");
  const template = industryTemplateById(parsed.data);
  if (!template) return fail("That industry template does not exist.", "NOT_FOUND");

  const auth = await requireAuthenticatedUser();
  if (!auth) return fail("Workspace session unavailable", "UNAUTHORIZED");
  const { supabase, user } = auth;

  const profile = await getBusinessProfile();
  let fieldsAdded: string[] = [];
  let fieldsNote = "Custom fields were not changed.";
  if (!profile.success) {
    fieldsNote = profile.error;
  } else if (!profile.data) {
    fieldsNote = "Save a business profile first. Custom fields were not stored.";
  } else {
    const raw = profile.data.custom_field_definitions;
    const existing = Array.isArray(raw) ? (raw as unknown as CustomFieldDefinition[]) : [];
    const merged = mergeFieldDefinitions(existing, template.fields);
    const updated = await supabase
      .from("business_profiles")
      .update({
        custom_field_definitions: merged.merged as unknown as Json,
        industry_category: template.industryCategory,
      })
      .eq("user_id", user.id);
    if (updated.error) {
      fieldsNote = "Couldn't update custom fields on the business profile.";
    } else {
      fieldsAdded = merged.added;
      fieldsNote = fieldsAdded.length
        ? `Added ${fieldsAdded.length} custom field${fieldsAdded.length === 1 ? "" : "s"} without replacing fields you already saved.`
        : "Those custom fields were already on the business profile.";
    }
  }

  const pipelines = await supabase
    .from("sales_pipelines")
    .select("id,name")
    .eq("user_id", user.id)
    .eq("is_active", true);
  let pipeline: IndustryApplyResult["pipeline"] = "blocked";
  let pipelineMessage = "Couldn't check pipelines.";
  if (pipelines.error) {
    pipelineMessage = "Couldn't check existing pipelines.";
  } else {
    const match = (pipelines.data ?? []).find(
      (row) => row.name.trim().toLowerCase() === template.pipelineName.toLowerCase()
    );
    if (match) {
      pipeline = "reused";
      pipelineMessage = `Pipeline “${match.name}” is already in this workspace.`;
    } else {
      const currency =
        profile.success && profile.data?.default_currency ? profile.data.default_currency : "USD";
      const created = await createPipeline({
        name: template.pipelineName,
        description: template.pipelineDescription,
        default_currency: currency,
        stages: template.stages,
      });
      if (created.success) {
        pipeline = "created";
        pipelineMessage = `Created pipeline “${template.pipelineName}” with ${template.stages.length} stages.`;
      } else {
        pipelineMessage = created.error;
      }
    }
  }

  const gate = await requireFeatureEntitlement(supabase, user.id, "workflow_automation");
  const workflowsCreated: string[] = [];
  let workflowsNote = gate.allowed
    ? "No extra workflows were needed."
    : `${gate.error} The pipeline and fields do not require that plan.`;
  if (gate.allowed) {
    const existing = await commercialFrom(supabase, "workflows").select("name").eq("user_id", user.id).limit(50);
    if (existing.error) {
      workflowsNote = isMissingRelation(existing.error)
        ? "Apply the commercial migration before recommended workflows can be saved."
        : "Couldn't read existing workflows.";
    } else {
      const names = new Set(asRows<{ name: string }>(existing.data).map((row) => row.name));
      for (const workflow of template.workflows) {
        if (names.has(workflow.name)) continue;
        const inserted = await commercialFrom(supabase, "workflows")
          .insert({
            user_id: user.id,
            name: workflow.name,
            trigger_kind: workflow.trigger,
            action_kind: workflow.action,
            threshold_days: workflow.thresholdDays,
            requires_approval: true,
            is_active: true,
          })
          .select("id")
          .single();
        if (!inserted.error) {
          workflowsCreated.push(workflow.name);
          names.add(workflow.name);
        }
      }
      workflowsNote = workflowsCreated.length
        ? `Created ${workflowsCreated.length} workflow${workflowsCreated.length === 1 ? "" : "s"}. Each one waits for approval before it creates a task.`
        : "Recommended workflows were already present.";
    }
  }

  revalidatePath("/settings/industry");
  revalidatePath("/pipelines");
  revalidatePath("/settings/business");
  revalidatePath("/automations");
  return ok({ pipeline, pipelineMessage, fieldsAdded, fieldsNote, workflowsCreated, workflowsNote });
}
