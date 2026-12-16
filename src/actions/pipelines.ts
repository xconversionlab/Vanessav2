"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import {
  dealCreateSchema,
  dealMoveStageSchema,
  pipelineCreateSchema,
  pipelineStageInputSchema,
} from "@/lib/validators/sales-os";
import {
  getWorkspaceEntitlements,
  parseDatabaseLimitError,
  requireFeatureEntitlement,
} from "@/lib/billing/entitlements";
import { hasFeature } from "@/lib/billing/plans";
import { ok, fail, type ActionResult } from "@/lib/utils/errors";
import type {
  Deal,
  DealAutopsy,
  DealItem,
  DealWithRelations,
  PipelineStage,
  PipelineWithStages,
  SalesPipeline,
} from "@/types/sales-os";
import type { Json } from "@/types/database";

const uuidSchema = z.string().uuid("Invalid identifier");

const DEFAULT_STAGES: ReadonlyArray<{
  name: string;
  sort_order: number;
  default_probability: number;
  qualification_criteria: string;
  color_token: string;
  is_won: boolean;
  is_lost: boolean;
}> = [
  {
    name: "New Inquiry",
    sort_order: 1,
    default_probability: 10,
    qualification_criteria: "Initial inquiry or lead identified.",
    color_token: "slate",
    is_won: false,
    is_lost: false,
  },
  {
    name: "Discovery",
    sort_order: 2,
    default_probability: 25,
    qualification_criteria: "Needs, context, and timeline clarified.",
    color_token: "indigo",
    is_won: false,
    is_lost: false,
  },
  {
    name: "Qualified",
    sort_order: 3,
    default_probability: 50,
    qualification_criteria: "Fit, budget range, and decision path verified.",
    color_token: "blue",
    is_won: false,
    is_lost: false,
  },
  {
    name: "Proposal / Quote",
    sort_order: 4,
    default_probability: 70,
    qualification_criteria: "Pricing or scope delivered for review.",
    color_token: "amber",
    is_won: false,
    is_lost: false,
  },
  {
    name: "Negotiation",
    sort_order: 5,
    default_probability: 85,
    qualification_criteria: "Commercial terms under final review.",
    color_token: "violet",
    is_won: false,
    is_lost: false,
  },
  {
    name: "Closed Won",
    sort_order: 6,
    default_probability: 100,
    qualification_criteria: "Order placed or agreement signed.",
    color_token: "emerald",
    is_won: true,
    is_lost: false,
  },
  {
    name: "Closed Lost",
    sort_order: 7,
    default_probability: 0,
    qualification_criteria: "Closed without purchase; capture lost reason.",
    color_token: "rose",
    is_won: false,
    is_lost: true,
  },
];

export async function getPipelines(): Promise<ActionResult<PipelineWithStages[]>> {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  let { data: pipelines, error } = await supabase
    .from("sales_pipelines")
    .select("*")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .order("is_default", { ascending: false })
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    return fail("Couldn't load sales pipelines. Try again.", "DATABASE_ERROR");
  }

  // Ensure every user has 1 default customizable pipeline on first visit (Free included!).
  if (!pipelines || pipelines.length === 0) {
    const provision = await supabase.rpc("provision_default_pipeline", { p_user_id: user.id });
    if (provision.error) return fail("Couldn’t initialize the default pipeline.", "DATABASE_ERROR");
    const retry = await supabase
      .from("sales_pipelines")
      .select("*")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("sort_order", { ascending: true });
    if (retry.error) return fail("Couldn’t reload pipelines.", "DATABASE_ERROR");
    pipelines = retry.data ?? [];
  }

  const pipelineIds = (pipelines ?? []).map((p) => p.id);
  const { data: stages, error: stageError } =
    pipelineIds.length > 0
      ? await supabase
          .from("pipeline_stages")
          .select("*")
          .eq("user_id", user.id)
          .in("pipeline_id", pipelineIds)
          .order("sort_order", { ascending: true })
      : { data: [] as PipelineStage[], error: null };
  if (stageError) return fail("Couldn’t load pipeline stages.", "DATABASE_ERROR");

  const stagesByPipeline = new Map<string, PipelineStage[]>();
  for (const s of stages ?? []) {
    const arr = stagesByPipeline.get(s.pipeline_id) ?? [];
    arr.push(s);
    stagesByPipeline.set(s.pipeline_id, arr);
  }

  const combined: PipelineWithStages[] = (pipelines ?? []).map((p) => ({
    ...p,
    stages: stagesByPipeline.get(p.id) ?? [],
  }));

  return ok(combined);
}

export async function createPipeline(input: unknown): Promise<ActionResult<PipelineWithStages>> {
  const parsed = pipelineCreateSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid pipeline input", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const { count: existingCount, error: countError } = await supabase
    .from("sales_pipelines")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("is_active", true);

  if (countError) return fail("Couldn’t check pipeline limit.", "DATABASE_ERROR");
  if ((existingCount ?? 0) >= 1) {
    const gate = await requireFeatureEntitlement(supabase, user.id, "multi_pipeline");
    if (!gate.allowed) {
      return fail(gate.error, "PLAN_UPGRADE_REQUIRED");
    }
  }

  const d = parsed.data;
  const { data: pipeline, error } = await supabase
    .from("sales_pipelines")
    .insert({
      user_id: user.id,
      name: d.name,
      description: d.description ?? null,
      sales_objective: d.sales_objective ?? null,
      default_currency: d.default_currency,
      lost_reasons:
        d.lost_reasons && d.lost_reasons.length > 0
          ? d.lost_reasons
          : [
              "Budget or pricing mismatch",
              "Timing or priority shift",
              "Chosen competitor or alternative",
              "No decision / went unresponsive",
              "Requirements or scope mismatch",
            ],
      is_default: (existingCount ?? 0) === 0,
      is_active: true,
      sort_order: (existingCount ?? 0) + 1,
    })
    .select("*")
    .single();

  if (error || !pipeline) {
    const limitErr = parseDatabaseLimitError(error?.message);
    if (limitErr) return fail(limitErr, "PLAN_LIMIT_EXCEEDED");
    return fail("Couldn't create pipeline. Try again.", "DATABASE_ERROR");
  }

  const stageTemplates = d.stages && d.stages.length > 0 ? d.stages : DEFAULT_STAGES;
  const stageRows = stageTemplates.map((s, idx) => ({
    pipeline_id: pipeline.id,
    user_id: user.id,
    name: s.name,
    sort_order: s.sort_order ?? idx + 1,
    default_probability: s.default_probability,
    qualification_criteria: s.qualification_criteria ?? null,
    color_token: s.color_token ?? "slate",
    is_won: s.is_won ?? false,
    is_lost: s.is_lost ?? false,
  }));

  const { data: insertedStages, error: stageErr } = await supabase
    .from("pipeline_stages")
    .insert(stageRows)
    .select("*")
    .order("sort_order", { ascending: true });

  if (stageErr) {
    await supabase.from("sales_pipelines").update({ is_active: false }).eq("id", pipeline.id).eq("user_id", user.id);
    return fail("Couldn’t initialize pipeline stages. Please try again.", "DATABASE_ERROR");
  }

  revalidatePath("/pipelines");
  revalidatePath("/deals");
  return ok({ ...pipeline, stages: insertedStages ?? [] });
}

export async function updatePipelineSettings(
  pipelineId: string,
  input: unknown
): Promise<ActionResult<SalesPipeline>> {
  const parsedId = uuidSchema.safeParse(pipelineId);
  if (!parsedId.success) {
    return fail("Invalid pipeline id", "VALIDATION_ERROR");
  }
  const parsed = pipelineCreateSchema.partial().safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid pipeline update", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const { stages: _ignoredStages, ...fields } = parsed.data;
  const { data, error } = await supabase
    .from("sales_pipelines")
    .update(fields)
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .select("*")
    .maybeSingle();

  if (error || !data) {
    return fail("Couldn't update pipeline settings.", "DATABASE_ERROR");
  }

  revalidatePath("/pipelines");
  revalidatePath("/deals");
  return ok(data);
}

export async function upsertPipelineStage(
  pipelineId: string,
  input: unknown
): Promise<ActionResult<PipelineStage>> {
  const parsedPipeline = uuidSchema.safeParse(pipelineId);
  const parsed = pipelineStageInputSchema.safeParse(input);
  if (!parsedPipeline.success || !parsed.success) {
    return fail(parsed.success ? "Invalid pipeline id" : parsed.error.issues[0]?.message ?? "Invalid stage", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const { data: ownerPipeline } = await supabase
    .from("sales_pipelines")
    .select("id")
    .eq("id", parsedPipeline.data)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!ownerPipeline) {
    return fail("Pipeline not found", "NOT_FOUND");
  }

  const s = parsed.data;
  if (s.id) {
    const { data, error } = await supabase
      .from("pipeline_stages")
      .update({
        name: s.name,
        sort_order: s.sort_order,
        default_probability: s.default_probability,
        qualification_criteria: s.qualification_criteria ?? null,
        color_token: s.color_token,
        is_won: s.is_won,
        is_lost: s.is_lost,
      })
      .eq("id", s.id)
      .eq("pipeline_id", parsedPipeline.data)
      .eq("user_id", user.id)
      .select("*")
      .single();

    if (error || !data) {
      return fail("Couldn't update stage.", "DATABASE_ERROR");
    }
    revalidatePath("/pipelines");
    revalidatePath("/deals");
    return ok(data);
  }

  const { data, error } = await supabase
    .from("pipeline_stages")
    .insert({
      pipeline_id: parsedPipeline.data,
      user_id: user.id,
      name: s.name,
      sort_order: s.sort_order,
      default_probability: s.default_probability,
      qualification_criteria: s.qualification_criteria ?? null,
      color_token: s.color_token,
      is_won: s.is_won,
      is_lost: s.is_lost,
    })
    .select("*")
    .single();

  if (error || !data) {
    return fail("Couldn't add pipeline stage.", "DATABASE_ERROR");
  }

  revalidatePath("/pipelines");
  revalidatePath("/deals");
  return ok(data);
}

export async function getDeals(filters?: {
  pipelineId?: string;
  status?: "open" | "won" | "lost" | "all";
  currency?: string;
  companyId?: string;
  contactId?: string;
  search?: string;
}): Promise<ActionResult<DealWithRelations[]>> {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  let query = supabase
    .from("deals")
    .select("*")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .order("updated_at", { ascending: false })
    .limit(300);

  if (filters?.pipelineId) query = query.eq("pipeline_id", filters.pipelineId);
  if (filters?.status && filters.status !== "all") query = query.eq("status", filters.status);
  if (filters?.currency && filters.currency !== "ALL") {
    query = query.eq("currency", filters.currency.toUpperCase());
  }
  if (filters?.companyId) query = query.eq("company_id", filters.companyId);
  if (filters?.contactId) query = query.eq("contact_id", filters.contactId);
  if (filters?.search?.trim()) {
    const safe = filters.search.trim().replace(/[.,()]/g, "");
    query = query.or(`title.ilike.%${safe}%,next_step.ilike.%${safe}%`);
  }

  const { data: deals, error } = await query;
  if (error) {
    return fail("Couldn't load deals. Try again.", "DATABASE_ERROR");
  }
  if (!deals || deals.length === 0) {
    return ok([]);
  }

  const companyIds = Array.from(new Set(deals.map((d) => d.company_id).filter((v): v is string => !!v)));
  const contactIds = Array.from(new Set(deals.map((d) => d.contact_id).filter((v): v is string => !!v)));
  const stageIds = Array.from(new Set(deals.map((d) => d.stage_id)));
  const pipelineIds = Array.from(new Set(deals.map((d) => d.pipeline_id)));

  const [{ data: companies }, { data: contacts }, { data: stages }, { data: pipelines }] =
    await Promise.all([
      companyIds.length > 0
        ? supabase.from("companies").select("id, name, industry_label").in("id", companyIds)
        : Promise.resolve({ data: [] }),
      contactIds.length > 0
        ? supabase
            .from("contacts")
            .select("id, first_name, last_name, email, customer_kind")
            .in("id", contactIds)
        : Promise.resolve({ data: [] }),
      stageIds.length > 0
        ? supabase.from("pipeline_stages").select("*").in("id", stageIds)
        : Promise.resolve({ data: [] }),
      pipelineIds.length > 0
        ? supabase
            .from("sales_pipelines")
            .select("id, name, default_currency")
            .in("id", pipelineIds)
        : Promise.resolve({ data: [] }),
    ]);

  const companyMap = new Map((companies ?? []).map((c) => [c.id, c]));
  const contactMap = new Map((contacts ?? []).map((c) => [c.id, c]));
  const stageMap = new Map((stages ?? []).map((s) => [s.id, s]));
  const pipelineMap = new Map((pipelines ?? []).map((p) => [p.id, p]));

  const enriched: DealWithRelations[] = deals.map((d) => ({
    ...d,
    company: d.company_id ? (companyMap.get(d.company_id) ?? null) : null,
    contact: d.contact_id ? (contactMap.get(d.contact_id) ?? null) : null,
    stage: stageMap.get(d.stage_id) ?? null,
    pipeline: pipelineMap.get(d.pipeline_id) ?? null,
  }));

  return ok(enriched);
}

export async function getDealsPaged(
  filters?: {
    pipelineId?: string;
    status?: "open" | "won" | "lost" | "all";
    currency?: string;
    companyId?: string;
    contactId?: string;
    search?: string;
  },
  page: number = 1,
  pageSize: number = 60
): Promise<
  ActionResult<{
    items: DealWithRelations[];
    totalCount: number;
    page: number;
    pageSize: number;
  }>
> {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase } = auth;

  const safePage = Math.max(1, Math.floor(page));
  const safeSize = Math.min(120, Math.max(10, Math.floor(pageSize)));
  const from = (safePage - 1) * safeSize;
  const to = from + safeSize - 1;

  let query = supabase
    .from("deals")
    .select("*", { count: "exact" })
    .eq("is_active", true);

  if (filters?.pipelineId) query = query.eq("pipeline_id", filters.pipelineId);
  if (filters?.status && filters.status !== "all") query = query.eq("status", filters.status);
  if (filters?.currency && filters.currency !== "ALL") {
    query = query.eq("currency", filters.currency.toUpperCase());
  }
  if (filters?.companyId) query = query.eq("company_id", filters.companyId);
  if (filters?.contactId) query = query.eq("contact_id", filters.contactId);
  if (filters?.search?.trim()) {
    const safe = filters.search.trim().replace(/[.,()]/g, "");
    query = query.or(`title.ilike.%${safe}%,next_step.ilike.%${safe}%`);
  }

  const { data: deals, count, error } = await query
    .order("updated_at", { ascending: false })
    .range(from, to);

  if (error) {
    return fail("Couldn't load deals. Try again.", "DATABASE_ERROR");
  }
  if (!deals || deals.length === 0) {
    return ok({
      items: [],
      totalCount: count ?? 0,
      page: safePage,
      pageSize: safeSize,
    });
  }

  const companyIds = Array.from(new Set(deals.map((d) => d.company_id).filter((v): v is string => !!v)));
  const contactIds = Array.from(new Set(deals.map((d) => d.contact_id).filter((v): v is string => !!v)));
  const stageIds = Array.from(new Set(deals.map((d) => d.stage_id)));
  const pipelineIds = Array.from(new Set(deals.map((d) => d.pipeline_id)));

  const [{ data: companies }, { data: contacts }, { data: stages }, { data: pipelines }] =
    await Promise.all([
      companyIds.length > 0
        ? supabase.from("companies").select("id, name, industry_label").in("id", companyIds)
        : Promise.resolve({ data: [] }),
      contactIds.length > 0
        ? supabase
            .from("contacts")
            .select("id, first_name, last_name, email, customer_kind")
            .in("id", contactIds)
        : Promise.resolve({ data: [] }),
      stageIds.length > 0
        ? supabase.from("pipeline_stages").select("*").in("id", stageIds)
        : Promise.resolve({ data: [] }),
      pipelineIds.length > 0
        ? supabase
            .from("sales_pipelines")
            .select("id, name, default_currency")
            .in("id", pipelineIds)
        : Promise.resolve({ data: [] }),
    ]);

  const companyMap = new Map((companies ?? []).map((c) => [c.id, c]));
  const contactMap = new Map((contacts ?? []).map((c) => [c.id, c]));
  const stageMap = new Map((stages ?? []).map((s) => [s.id, s]));
  const pipelineMap = new Map((pipelines ?? []).map((p) => [p.id, p]));

  const enriched: DealWithRelations[] = deals.map((d) => ({
    ...d,
    company: d.company_id ? (companyMap.get(d.company_id) ?? null) : null,
    contact: d.contact_id ? (contactMap.get(d.contact_id) ?? null) : null,
    stage: stageMap.get(d.stage_id) ?? null,
    pipeline: pipelineMap.get(d.pipeline_id) ?? null,
  }));

  return ok({
    items: enriched,
    totalCount: count ?? enriched.length,
    page: safePage,
    pageSize: safeSize,
  });
}

export async function createDeal(input: unknown): Promise<ActionResult<Deal>> {
  const parsed = dealCreateSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid deal fields", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const d = parsed.data;
  const { data: stage } = await supabase
    .from("pipeline_stages")
    .select("*")
    .eq("id", d.stage_id)
    .eq("pipeline_id", d.pipeline_id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!stage) {
    return fail("Selected pipeline stage not found.", "NOT_FOUND");
  }

  const status = stage.is_won ? "won" : stage.is_lost ? "lost" : "open";
  const nowIso = new Date().toISOString();
  if (d.catalog_items?.some((item) => item.currency !== d.currency)) {
    return fail("All line items must use the deal currency.", "VALIDATION_ERROR");
  }
  const computedAmount =
    d.catalog_items && d.catalog_items.length > 0 && d.amount === 0
      ? d.catalog_items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0)
      : d.amount;

  const { data: deal, error } = await supabase
    .from("deals")
    .insert({
      user_id: user.id,
      pipeline_id: d.pipeline_id,
      stage_id: d.stage_id,
      company_id: d.company_id ?? null,
      contact_id: d.contact_id ?? null,
      title: d.title,
      amount: computedAmount,
      currency: d.currency,
      probability: d.probability ?? stage.default_probability,
      expected_close_date: d.expected_close_date ?? null,
      status,
      won_at: status === "won" ? nowIso : null,
      lost_at: status === "lost" ? nowIso : null,
      stage_changed_at: nowIso,
      next_step: d.next_step ?? null,
      qualification_notes: d.qualification_notes ?? null,
      sales_objective: d.sales_objective ?? null,
      owner_name: d.owner_name ?? null,
      custom_fields: (d.custom_fields ?? {}) as Json,
    })
    .select("*")
    .single();

  if (error || !deal) {
    return fail("Couldn't create deal. Try again.", "DATABASE_ERROR");
  }

  if (d.catalog_items && d.catalog_items.length > 0) {
    const { error: itemError } = await supabase.from("deal_items").insert(
      d.catalog_items.map((item) => ({
        user_id: user.id,
        deal_id: deal.id,
        catalog_item_id: item.catalog_item_id ?? null,
        item_name: item.item_name,
        quantity: item.quantity,
        unit_price: item.unit_price,
        currency: item.currency,
      }))
    );
    if (itemError) {
      await supabase.from("deals").update({ is_active: false }).eq("id", deal.id).eq("user_id", user.id);
      return fail("Couldn’t save deal line items. Please try again.", "DATABASE_ERROR");
    }
  }

  revalidatePath("/reports");
  revalidatePath("/deals");
  revalidatePath("/pipelines");
  revalidatePath("/dashboard");
  if (deal.company_id) revalidatePath(`/companies/${deal.company_id}`);
  if (deal.contact_id) revalidatePath(`/customers/${deal.contact_id}`);
  return ok(deal);
}

export async function moveDealStage(input: unknown): Promise<ActionResult<Deal>> {
  const parsed = dealMoveStageSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid move request", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const { dealId, stageId, lostReason, lostNotes } = parsed.data;
  const [{ data: deal }, { data: stage }] = await Promise.all([
    supabase.from("deals").select("*").eq("id", dealId).eq("user_id", user.id).maybeSingle(),
    supabase.from("pipeline_stages").select("*").eq("id", stageId).eq("user_id", user.id).maybeSingle(),
  ]);

  if (!deal) return fail("Deal not found", "NOT_FOUND");
  if (!stage || stage.pipeline_id !== deal.pipeline_id) {
    return fail("Target stage does not belong to this deal's pipeline.", "VALIDATION_ERROR");
  }

  const nowIso = new Date().toISOString();
  const nextStatus = stage.is_won ? "won" : stage.is_lost ? "lost" : "open";

  const { data: updated, error } = await supabase
    .from("deals")
    .update({
      stage_id: stage.id,
      probability: stage.default_probability,
      status: nextStatus,
      stage_changed_at: nowIso,
      won_at: nextStatus === "won" ? nowIso : null,
      lost_at: nextStatus === "lost" ? nowIso : null,
      lost_reason: nextStatus === "lost" ? (lostReason ?? deal.lost_reason) : null,
      lost_notes: nextStatus === "lost" ? (lostNotes ?? deal.lost_notes) : null,
    })
    .eq("id", deal.id)
    .eq("user_id", user.id)
    .select("*")
    .single();

  if (error || !updated) {
    return fail("Couldn't move deal stage. Try again.", "DATABASE_ERROR");
  }

  revalidatePath("/deals");
  revalidatePath("/pipelines");
  revalidatePath("/dashboard");
  revalidatePath("/reports");
  revalidatePath(`/deals/${deal.id}`);
  return ok(updated);
}

export async function updateDeal(id: string, input: unknown): Promise<ActionResult<Deal>> {
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) return fail("Invalid deal id", "VALIDATION_ERROR");
  const parsed = dealCreateSchema.partial().safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid deal update", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) return fail("Workspace session unavailable", "UNAUTHORIZED");
  const { supabase, user } = auth;

  const { catalog_items, pipeline_id, stage_id, custom_fields, ...rest } = parsed.data;
  if (catalog_items !== undefined || pipeline_id !== undefined || stage_id !== undefined) return fail("Use the pipeline stage action to move deals; line items cannot be changed here.", "VALIDATION_ERROR");
  if (rest.currency) {
    const { data: items, error: itemError } = await supabase.from("deal_items").select("currency").eq("deal_id", parsedId.data).eq("user_id", user.id);
    if (itemError) return fail("Couldn’t verify line item currencies.", "DATABASE_ERROR");
    if (items?.some((item) => item.currency !== rest.currency)) return fail("The deal currency must match its existing line items.", "VALIDATION_ERROR");
  }
  const { data, error } = await supabase
    .from("deals")
    .update({
      ...rest,
      ...(custom_fields ? { custom_fields: custom_fields as Json } : {}),
    })
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .select("*")
    .maybeSingle();

  if (error || !data) return fail("Couldn't update deal.", "DATABASE_ERROR");

  revalidatePath("/deals");
  revalidatePath(`/deals/${parsedId.data}`);
  revalidatePath("/pipelines");
  revalidatePath("/reports");
  revalidatePath("/dashboard");
  return ok(data);
}

export async function getDealDetail(id: string): Promise<
  ActionResult<{
    deal: DealWithRelations;
    items: DealItem[];
    autopsy: DealAutopsy | null;
    stages: PipelineStage[];
    lostReasons: string[];
    canAutopsy: boolean;
    canMatchmaker: boolean;
  }>
> {
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) return fail("Invalid deal id", "VALIDATION_ERROR");

  const auth = await requireAuthenticatedUser();
  if (!auth) return fail("Workspace session unavailable", "UNAUTHORIZED");
  const { supabase, user } = auth;

  const { data: deal, error } = await supabase
    .from("deals")
    .select("*")
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !deal) return fail("Deal not found", "NOT_FOUND");

  const [
    { data: company },
    { data: contact },
    { data: pipeline },
    { data: stages },
    { data: items },
    { data: autopsy },
    entitlements,
  ] = await Promise.all([
    deal.company_id
      ? supabase.from("companies").select("id, name, industry_label").eq("id", deal.company_id).maybeSingle()
      : Promise.resolve({ data: null }),
    deal.contact_id
      ? supabase
          .from("contacts")
          .select("id, first_name, last_name, email, customer_kind")
          .eq("id", deal.contact_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("sales_pipelines").select("*").eq("id", deal.pipeline_id).maybeSingle(),
    supabase
      .from("pipeline_stages")
      .select("*")
      .eq("pipeline_id", deal.pipeline_id)
      .order("sort_order", { ascending: true }),
    supabase.from("deal_items").select("*").eq("deal_id", deal.id).eq("user_id", user.id),
    supabase.from("deal_autopsies").select("*").eq("deal_id", deal.id).eq("user_id", user.id).maybeSingle(),
    getWorkspaceEntitlements(supabase, user.id),
  ]);

  const currentStage = (stages ?? []).find((s) => s.id === deal.stage_id) ?? null;

  return ok({
    deal: {
      ...deal,
      company: company ?? null,
      contact: contact ?? null,
      stage: currentStage,
      pipeline: pipeline
        ? { id: pipeline.id, name: pipeline.name, default_currency: pipeline.default_currency }
        : null,
      items: items ?? [],
    },
    items: items ?? [],
    autopsy: autopsy ?? null,
    stages: stages ?? [],
    lostReasons: pipeline?.lost_reasons ?? [],
    canAutopsy: hasFeature(entitlements, "ai_deal_autopsy"),
    canMatchmaker: hasFeature(entitlements, "ai_matchmaker"),
  });
}

export async function archiveDeal(id: string): Promise<ActionResult<{ id: string }>> {
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) return fail("Invalid deal id", "VALIDATION_ERROR");

  const auth = await requireAuthenticatedUser();
  if (!auth) return fail("Workspace session unavailable", "UNAUTHORIZED");
  const { supabase, user } = auth;

  const { error } = await supabase
    .from("deals")
    .update({ is_active: false })
    .eq("id", parsedId.data)
    .eq("user_id", user.id);

  if (error) return fail("Couldn't archive deal.", "DATABASE_ERROR");

  revalidatePath("/deals");
  revalidatePath("/pipelines");
  return ok({ id: parsedId.data });
}
