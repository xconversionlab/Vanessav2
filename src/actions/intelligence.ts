"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { executeAgent } from "@/lib/ai/agent";
import { loadWorkspaceAiContext } from "@/lib/ai/workspace-context";
import {
  buildCompanyContext,
  buildContactContext,
  buildDealContext,
  buildInteractionsContext,
} from "@/lib/ai/context-builder";
import { buildAskVanessaPrompt } from "@/lib/ai/prompts/ask-vanessa";
import { buildDealAutopsyPrompt } from "@/lib/ai/prompts/deal-autopsy";
import { buildOpportunityMatchmakerPrompt } from "@/lib/ai/prompts/opportunity-matchmaker";
import { buildSalesSimulatorPrompt } from "@/lib/ai/prompts/sales-simulator";
import { buildPlaybookGeneratorPrompt } from "@/lib/ai/prompts/playbook-generator";
import { askVanessaResultSchema, type AskVanessaResult } from "@/lib/ai/schemas/ask-vanessa";
import { dealAutopsyResultSchema } from "@/lib/ai/schemas/deal-autopsy";
import {
  opportunityMatchmakerResultSchema,
  type OpportunityMatchmakerResult,
} from "@/lib/ai/schemas/opportunity-matchmaker";
import {
  salesSimulatorTurnResultSchema,
  type SalesSimulatorTurnResult,
} from "@/lib/ai/schemas/sales-simulator";
import { playbookGeneratorResultSchema } from "@/lib/ai/schemas/playbook-generator";
import { playbookCreateSchema } from "@/lib/validators/sales-os";
import { requireFeatureEntitlement } from "@/lib/billing/entitlements";
import {
  aggregateAmountsByCurrency,
  formatMoney,
  type CurrencySubtotal,
} from "@/lib/intl/format";
import { ok, fail, type ActionResult } from "@/lib/utils/errors";
import type { DealAutopsy, SalesPlaybook } from "@/types/sales-os";
import type { Json } from "@/types/database";

const uuidSchema = z.string().uuid("Invalid identifier");

// ── 1. Ask Vanessa (Natural-Language CRM Assistant) ──────────────
export async function askVanessa(question: string): Promise<ActionResult<AskVanessaResult>> {
  const cleanQuestion = question.trim();
  if (cleanQuestion.length < 3 || cleanQuestion.length > 500) {
    return fail("Enter a question between 3 and 500 characters.", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) return fail("Workspace session unavailable", "UNAUTHORIZED");
  const { supabase, user } = auth;

  const gate = await requireFeatureEntitlement(supabase, user.id, "ask_vanessa_ai");
  if (!gate.allowed) return fail(gate.error, "PLAN_UPGRADE_REQUIRED");

  const [
    wsAiContext,
    { data: searchMatches },
    { data: topDeals },
    { data: pendingTasks },
    { data: openPromises },
    { data: upcomingMeetings },
  ] = await Promise.all([
    loadWorkspaceAiContext(supabase, user.id),
    supabase.rpc("universal_search", {
      search_query: cleanQuestion,
      search_user_id: user.id,
      result_limit: 12,
    }),
    supabase
      .from("deals")
      .select("id, title, amount, currency, status, probability, expected_close_date, next_step")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("updated_at", { ascending: false })
      .limit(12),
    supabase
      .from("action_items")
      .select("id, title, due_date, priority, status")
      .eq("user_id", user.id)
      .eq("status", "pending")
      .order("due_date", { ascending: true })
      .limit(10),
    supabase
      .from("promises")
      .select("id, direction, text, due_date, status")
      .eq("user_id", user.id)
      .eq("status", "outstanding")
      .limit(10),
    supabase
      .from("meetings")
      .select("id, title, meeting_type, starts_at, status")
      .eq("user_id", user.id)
      .eq("status", "scheduled")
      .order("starts_at", { ascending: true })
      .limit(8),
  ]);

  const hrefMap: Record<string, (id: string) => string> = {
    company: (id) => `/companies/${id}`,
    contact: (id) => `/contacts/${id}`,
    deal: (id) => `/deals/${id}`,
    catalog_item: () => "/catalog",
    meeting: () => "/activities?tab=meetings",
    playbook: () => "/playbooks",
    interaction: () => "/process",
    promise: () => "/activities?tab=promises",
    follow_up: () => "/activities?tab=tasks",
    coaching: (id) => `/coaching/${id}`,
    email: () => "/emails",
    fact_change: () => "/search",
  };

  const searchLines = (searchMatches ?? []).map((m) => {
    const href = (hrefMap[m.result_type] ?? (() => "/search"))(m.result_id);
    return `- [${m.result_type}] id=${m.result_id} href="${href}" title="${m.result_title}" subtitle="${m.result_subtitle ?? ""}" snippet="${m.result_snippet ?? ""}"`;
  });

  const dealLines = (topDeals ?? []).map(
    (d) =>
      `- [deal] id=${d.id} href="/deals/${d.id}" title="${d.title}" amount="${d.currency} ${d.amount}" status=${d.status} prob=${d.probability}% close=${d.expected_close_date ?? "unset"} next="${d.next_step ?? ""}"`
  );
  const taskLines = (pendingTasks ?? []).map(
    (t) => `- [action_item] id=${t.id} href="/activities?tab=tasks" title="${t.title}" due=${t.due_date ?? "unset"} priority=${t.priority}`
  );
  const promiseLines = (openPromises ?? []).map(
    (p) => `- [promise] id=${p.id} href="/activities?tab=promises" direction=${p.direction} text="${p.text}" due=${p.due_date ?? "unset"}`
  );
  const meetingLines = (upcomingMeetings ?? []).map(
    (m) => `- [meeting] id=${m.id} href="/activities?tab=meetings" title="${m.title}" type=${m.meeting_type} starts=${m.starts_at}`
  );

  const crmRecordsContext = [
    "Search matches:",
    searchLines.length > 0 ? searchLines.join("\n") : "(none)",
    "\nActive / Recent Deals:",
    dealLines.length > 0 ? dealLines.join("\n") : "(none)",
    "\nPending Tasks:",
    taskLines.length > 0 ? taskLines.join("\n") : "(none)",
    "\nOutstanding Promises:",
    promiseLines.length > 0 ? promiseLines.join("\n") : "(none)",
    "\nScheduled Meetings:",
    meetingLines.length > 0 ? meetingLines.join("\n") : "(none)",
  ].join("\n");

  const prompt = buildAskVanessaPrompt({
    question: cleanQuestion,
    businessContext: wsAiContext.businessContext,
    catalogContext: wsAiContext.catalogContext,
    crmRecordsContext,
  });

  const result = await executeAgent({
    promptId: "ask-vanessa",
    systemPrompt: prompt.system,
    userMessage: prompt.user,
    outputSchema: askVanessaResultSchema,
    userId: user.id,
  });

  if (!result.data) {
    return fail(result.audit.errorMessage ?? "Vanessa couldn't answer right now. Try again.", "AI_ERROR");
  }

  return ok(askVanessaResultSchema.parse(result.data));
}

// ── 2. AI Deal Autopsy ───────────────────────────────────────────
export async function runDealAutopsy(dealId: string): Promise<ActionResult<DealAutopsy>> {
  const parsedId = uuidSchema.safeParse(dealId);
  if (!parsedId.success) return fail("Invalid deal id", "VALIDATION_ERROR");

  const auth = await requireAuthenticatedUser();
  if (!auth) return fail("Workspace session unavailable", "UNAUTHORIZED");
  const { supabase, user } = auth;

  const gate = await requireFeatureEntitlement(supabase, user.id, "ai_deal_autopsy");
  if (!gate.allowed) return fail(gate.error, "PLAN_UPGRADE_REQUIRED");

  const { data: deal } = await supabase
    .from("deals")
    .select("*")
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!deal) return fail("Deal not found", "NOT_FOUND");

  const [wsAiContext, companyRes, contactRes, interactionsRes, promisesRes] = await Promise.all([
    loadWorkspaceAiContext(supabase, user.id),
    deal.company_id
      ? supabase.from("companies").select("*").eq("id", deal.company_id).maybeSingle()
      : Promise.resolve({ data: null }),
    deal.contact_id
      ? supabase.from("contacts").select("*").eq("id", deal.contact_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("interactions")
      .select("channel, direction, occurred_at, outcome, ai_summary, ai_crm_notes, ai_pain_points, ai_buying_signals, ai_objections, ai_promises_made, ai_promises_received")
      .eq("user_id", user.id)
      .or(
        [
          `deal_id.eq.${deal.id}`,
          deal.company_id ? `company_id.eq.${deal.company_id}` : null,
          deal.contact_id ? `contact_id.eq.${deal.contact_id}` : null,
        ]
          .filter(Boolean)
          .join(",")
      )
      .order("occurred_at", { ascending: false })
      .limit(12),
    supabase
      .from("promises")
      .select("direction, text, status, due_date")
      .eq("user_id", user.id)
      .or(
        [
          `deal_id.eq.${deal.id}`,
          deal.company_id ? `company_id.eq.${deal.company_id}` : null,
          deal.contact_id ? `contact_id.eq.${deal.contact_id}` : null,
        ]
          .filter(Boolean)
          .join(",")
      )
      .limit(12),
  ]);

  const accountParts: string[] = [];
  if (companyRes.data) accountParts.push(buildCompanyContext(companyRes.data));
  if (contactRes.data) accountParts.push(buildContactContext(contactRes.data));

  const promisesContext =
    (promisesRes.data ?? [])
      .map((p) => `- ${p.direction} (${p.status}${p.due_date ? `, due ${p.due_date}` : ""}): ${p.text}`)
      .join("\n") || "None recorded.";

  const prompt = buildDealAutopsyPrompt({
    dealContext: buildDealContext(deal),
    accountContext: accountParts.join("\n") || "<account>None linked</account>",
    interactionsContext: buildInteractionsContext(interactionsRes.data ?? []),
    promisesContext,
    businessContext: wsAiContext.businessContext,
    catalogContext: wsAiContext.catalogContext,
  });

  const aiResult = await executeAgent({
    promptId: "deal-autopsy",
    systemPrompt: prompt.system,
    userMessage: prompt.user,
    outputSchema: dealAutopsyResultSchema,
    userId: user.id,
    refs: { companyId: deal.company_id ?? undefined, contactId: deal.contact_id ?? undefined },
  });

  if (!aiResult.data) {
    return fail(aiResult.audit.errorMessage ?? "Couldn't generate Deal Autopsy.", "AI_ERROR");
  }

  const parsed = dealAutopsyResultSchema.parse(aiResult.data);

  const { data: saved, error } = await supabase
    .from("deal_autopsies")
    .upsert(
      {
        user_id: user.id,
        deal_id: deal.id,
        summary: parsed.summary,
        primary_cause: parsed.primary_cause,
        contributing_factors: parsed.contributing_factors as unknown as Json,
        missed_signals: parsed.missed_signals as unknown as Json,
        lessons_learned: parsed.lessons_learned,
        reopen_strategy: parsed.reopen_strategy,
        confidence: parsed.confidence,
      },
      { onConflict: "deal_id" }
    )
    .select("*")
    .single();

  if (error || !saved) {
    return fail("Generated autopsy, but failed to save it.", "DATABASE_ERROR");
  }

  revalidatePath(`/deals/${deal.id}`);
  revalidatePath("/intelligence");
  return ok(saved);
}

// ── 3. Revenue Radar & Relationship Pulse (Deterministic + Actionable) ──
export interface RevenueRadarSignal {
  kind: "quiet_high_fit" | "repeat_buyer" | "stalled_deal" | "cooling_relationship" | "overdue_promise";
  title: string;
  subtitle: string;
  recommendedAction: string;
  href: string;
  severity: "high" | "medium";
}

export interface RelationshipPulseItem {
  entityType: "company" | "contact";
  id: string;
  name: string;
  subtitle: string;
  relationshipScore: number | null;
  momentum: "rising" | "steady" | "cooling" | "quiet";
  openPromises: number;
  href: string;
}

export async function getRevenueRadarAndPulse(): Promise<
  ActionResult<{
    radarSignals: RevenueRadarSignal[];
    pulseItems: RelationshipPulseItem[];
    recentAutopsies: DealAutopsy[];
    locked: boolean;
  }>
> {
  const auth = await requireAuthenticatedUser();
  if (!auth) return fail("Workspace session unavailable", "UNAUTHORIZED");
  const { supabase, user } = auth;

  const gate = await requireFeatureEntitlement(supabase, user.id, "ai_revenue_radar");
  if (!gate.allowed) {
    return ok({ radarSignals: [], pulseItems: [], recentAutopsies: [], locked: true });
  }

  const fourteenDaysAgo = new Date(Date.now() - 14 * 86_400_000).toISOString();
  const twentyOneDaysAgo = new Date(Date.now() - 21 * 86_400_000).toISOString();

  const [companiesRes, contactsRes, dealsRes, promisesRes, autopsiesRes] = await Promise.all([
    supabase
      .from("companies")
      .select("id, name, industry_label, ai_opportunity_score, ai_relationship_score, updated_at, lead_stage")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("updated_at", { ascending: true })
      .limit(80),
    supabase
      .from("contacts")
      .select("id, first_name, last_name, customer_kind, ai_relationship_score, updated_at, city, country")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("updated_at", { ascending: true })
      .limit(80),
    supabase
      .from("deals")
      .select("id, title, amount, currency, status, stage_changed_at, company_id, contact_id")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .limit(150),
    supabase
      .from("promises")
      .select("id, company_id, contact_id, text, due_date, status")
      .eq("user_id", user.id)
      .eq("status", "outstanding")
      .limit(50),
    supabase
      .from("deal_autopsies")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(8),
  ]);

  const radarSignals: RevenueRadarSignal[] = [];
  const deals = dealsRes.data ?? [];
  const openDealsByCompany = new Set(deals.filter((d) => d.status === "open" && d.company_id).map((d) => d.company_id!));
  const wonCompanies = new Set(deals.filter((d) => d.status === "won" && d.company_id).map((d) => d.company_id!));

  for (const d of deals) {
    if (d.status === "open" && d.stage_changed_at < fourteenDaysAgo) {
      radarSignals.push({
        kind: "stalled_deal",
        title: `Stalled deal: ${d.title}`,
        subtitle: `${d.currency} ${Number(d.amount).toLocaleString("en-US")} unchanged for 14+ days`,
        recommendedAction: "Send a low-friction check-in or qualify next milestone.",
        href: `/deals/${d.id}`,
        severity: "high",
      });
    }
  }

  for (const c of companiesRes.data ?? []) {
    if ((c.ai_opportunity_score ?? 0) >= 65 && !openDealsByCompany.has(c.id)) {
      radarSignals.push({
        kind: "quiet_high_fit",
        title: `High-fit company without an open deal: ${c.name}`,
        subtitle: `Fit score ${c.ai_opportunity_score}/100 · ${c.industry_label ?? "Active prospect"}`,
        recommendedAction: "Run Opportunity Matchmaker and open a scoped deal.",
        href: `/companies/${c.id}`,
        severity: "high",
      });
    } else if (wonCompanies.has(c.id) && !openDealsByCompany.has(c.id)) {
      radarSignals.push({
        kind: "repeat_buyer",
        title: `Expansion / renewal opportunity: ${c.name}`,
        subtitle: "Previously won customer with no active expansion deal",
        recommendedAction: "Schedule a relationship check-in or propose complementary offering.",
        href: `/companies/${c.id}`,
        severity: "medium",
      });
    }
  }

  const today = new Date().toISOString().slice(0, 10);
  for (const p of promisesRes.data ?? []) {
    if (p.due_date && p.due_date < today) {
      radarSignals.push({
        kind: "overdue_promise",
        title: `Overdue commitment: ${p.text.slice(0, 80)}`,
        subtitle: `Due ${p.due_date}`,
        recommendedAction: "Fulfill promise immediately to protect buyer trust.",
        href: p.company_id ? `/companies/${p.company_id}` : p.contact_id ? `/customers/${p.contact_id}` : "/activities?tab=promises",
        severity: "high",
      });
    }
  }

  const promiseCounts = new Map<string, number>();
  for (const p of promisesRes.data ?? []) {
    if (p.company_id) promiseCounts.set(`company:${p.company_id}`, (promiseCounts.get(`company:${p.company_id}`) ?? 0) + 1);
    if (p.contact_id) promiseCounts.set(`contact:${p.contact_id}`, (promiseCounts.get(`contact:${p.contact_id}`) ?? 0) + 1);
  }

  const pulseItems: RelationshipPulseItem[] = [];
  for (const c of (companiesRes.data ?? []).slice(0, 12)) {
    const score = c.ai_relationship_score;
    const isOld = c.updated_at < twentyOneDaysAgo;
    const momentum = isOld ? "quiet" : score != null && score >= 70 ? "rising" : score != null && score < 45 ? "cooling" : "steady";
    pulseItems.push({
      entityType: "company",
      id: c.id,
      name: c.name,
      subtitle: c.industry_label ?? "Company",
      relationshipScore: score,
      momentum,
      openPromises: promiseCounts.get(`company:${c.id}`) ?? 0,
      href: `/companies/${c.id}`,
    });
  }

  for (const ct of (contactsRes.data ?? []).filter((x) => x.customer_kind !== "contact").slice(0, 12)) {
    const score = ct.ai_relationship_score;
    const isOld = ct.updated_at < twentyOneDaysAgo;
    const momentum = isOld ? "quiet" : score != null && score >= 70 ? "rising" : score != null && score < 45 ? "cooling" : "steady";
    pulseItems.push({
      entityType: "contact",
      id: ct.id,
      name: [ct.first_name, ct.last_name].filter(Boolean).join(" "),
      subtitle: [ct.city, ct.country].filter(Boolean).join(", ") || "Individual Customer",
      relationshipScore: score,
      momentum,
      openPromises: promiseCounts.get(`contact:${ct.id}`) ?? 0,
      href: `/customers/${ct.id}`,
    });
  }

  return ok({
    radarSignals: radarSignals.slice(0, 18),
    pulseItems: pulseItems.slice(0, 20),
    recentAutopsies: autopsiesRes.data ?? [],
    locked: false,
  });
}

// ── 4. Opportunity Matchmaker ────────────────────────────────────
export async function runOpportunityMatchmaker(params: {
  entityType: "company" | "contact";
  id: string;
}): Promise<ActionResult<OpportunityMatchmakerResult>> {
  const parsedId = uuidSchema.safeParse(params.id);
  if (!parsedId.success) return fail("Invalid account id", "VALIDATION_ERROR");

  const auth = await requireAuthenticatedUser();
  if (!auth) return fail("Workspace session unavailable", "UNAUTHORIZED");
  const { supabase, user } = auth;

  const gate = await requireFeatureEntitlement(supabase, user.id, "ai_matchmaker");
  if (!gate.allowed) return fail(gate.error, "PLAN_UPGRADE_REQUIRED");

  const wsAiContext = await loadWorkspaceAiContext(supabase, user.id);
  if (wsAiContext.catalogItems.length === 0) {
    return fail("Add at least one active product or service in your Catalogue before running Matchmaker.", "VALIDATION_ERROR");
  }

  let accountContext = "";
  const filterCol = params.entityType === "company" ? "company_id" : "contact_id";
  if (params.entityType === "company") {
    const { data: company } = await supabase
      .from("companies")
      .select("*")
      .eq("id", parsedId.data)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!company) return fail("Company not found", "NOT_FOUND");
    accountContext = buildCompanyContext(company);
  } else {
    const { data: contact } = await supabase
      .from("contacts")
      .select("*")
      .eq("id", parsedId.data)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!contact) return fail("Customer not found", "NOT_FOUND");
    accountContext = buildContactContext(contact);
  }

  const { data: interactions } = await supabase
    .from("interactions")
    .select("channel, direction, occurred_at, outcome, ai_summary, ai_crm_notes, ai_pain_points, ai_buying_signals, ai_objections, ai_promises_made, ai_promises_received")
    .eq("user_id", user.id)
    .eq(filterCol, parsedId.data)
    .order("occurred_at", { ascending: false })
    .limit(8);

  const prompt = buildOpportunityMatchmakerPrompt({
    accountContext,
    interactionsContext: buildInteractionsContext(interactions ?? []),
    businessContext: wsAiContext.businessContext,
    catalogContext: wsAiContext.catalogContext,
  });

  const aiResult = await executeAgent({
    promptId: "opportunity-matchmaker",
    systemPrompt: prompt.system,
    userMessage: prompt.user,
    outputSchema: opportunityMatchmakerResultSchema,
    userId: user.id,
    refs: params.entityType === "company" ? { companyId: parsedId.data } : { contactId: parsedId.data },
  });

  if (!aiResult.data) {
    return fail(aiResult.audit.errorMessage ?? "Matchmaker failed. Try again.", "AI_ERROR");
  }

  return ok(opportunityMatchmakerResultSchema.parse(aiResult.data));
}

// ── 5. Interactive AI Sales Simulator ────────────────────────────
export async function runSalesSimulatorTurn(input: {
  scenario: string;
  buyerPersona: string;
  history: { role: "seller" | "buyer"; message: string }[];
  sellerMessage: string;
}): Promise<ActionResult<SalesSimulatorTurnResult>> {
  const sellerMsg = input.sellerMessage.trim();
  if (!sellerMsg || sellerMsg.length > 1500) {
    return fail("Enter a seller response under 1500 characters.", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) return fail("Workspace session unavailable", "UNAUTHORIZED");
  const { supabase, user } = auth;

  const gate = await requireFeatureEntitlement(supabase, user.id, "ai_sales_simulator");
  if (!gate.allowed) return fail(gate.error, "PLAN_UPGRADE_REQUIRED");

  const wsAiContext = await loadWorkspaceAiContext(supabase, user.id);
  const prompt = buildSalesSimulatorPrompt({
    scenario: input.scenario.trim().slice(0, 300) || "Discovery & qualification conversation",
    buyerPersona: input.buyerPersona.trim().slice(0, 300) || "Busy prospective buyer evaluating alternatives",
    history: input.history.slice(-12),
    sellerMessage: sellerMsg,
    businessContext: wsAiContext.businessContext,
    catalogContext: wsAiContext.catalogContext,
  });

  const aiResult = await executeAgent({
    promptId: "sales-simulator",
    systemPrompt: prompt.system,
    userMessage: prompt.user,
    outputSchema: salesSimulatorTurnResultSchema,
    userId: user.id,
  });

  if (!aiResult.data) {
    return fail(aiResult.audit.errorMessage ?? "Simulator response unavailable.", "AI_ERROR");
  }

  return ok(salesSimulatorTurnResultSchema.parse(aiResult.data));
}

// ── 6. Dynamic Sales Playbooks ───────────────────────────────────
export async function getPlaybooks(): Promise<ActionResult<SalesPlaybook[]>> {
  const auth = await requireAuthenticatedUser();
  if (!auth) return fail("Workspace session unavailable", "UNAUTHORIZED");
  const { supabase, user } = auth;

  const { data, error } = await supabase
    .from("sales_playbooks")
    .select("*")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .order("updated_at", { ascending: false });

  if (error) return fail("Couldn't load playbooks.", "DATABASE_ERROR");
  return ok(data ?? []);
}

export async function createPlaybook(input: unknown): Promise<ActionResult<SalesPlaybook>> {
  const parsed = playbookCreateSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid playbook fields", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) return fail("Workspace session unavailable", "UNAUTHORIZED");
  const { supabase, user } = auth;

  const gate = await requireFeatureEntitlement(supabase, user.id, "sales_playbooks");
  if (!gate.allowed) return fail(gate.error, "PLAN_UPGRADE_REQUIRED");

  const d = parsed.data;
  const { data, error } = await supabase
    .from("sales_playbooks")
    .insert({
      user_id: user.id,
      title: d.title,
      catalog_item_id: d.catalog_item_id ?? null,
      target_segment: d.target_segment ?? null,
      business_model: d.business_model,
      objective: d.objective ?? null,
      opening_script: d.opening_script ?? null,
      discovery_questions: d.discovery_questions,
      value_points: d.value_points,
      objection_handlers: d.objection_handlers as unknown as Json,
      qualification_checklist: d.qualification_checklist,
    })
    .select("*")
    .single();

  if (error || !data) return fail("Couldn't save playbook.", "DATABASE_ERROR");

  revalidatePath("/playbooks");
  return ok(data);
}

export async function generateAiPlaybook(input: {
  objective: string;
  targetSegment: string;
  businessModel: "any" | "b2b" | "b2c" | "d2c" | "hybrid";
  catalogItemId?: string | null;
}): Promise<ActionResult<SalesPlaybook>> {
  const auth = await requireAuthenticatedUser();
  if (!auth) return fail("Workspace session unavailable", "UNAUTHORIZED");
  const { supabase, user } = auth;

  const gate = await requireFeatureEntitlement(supabase, user.id, "sales_playbooks");
  if (!gate.allowed) return fail(gate.error, "PLAN_UPGRADE_REQUIRED");

  const wsAiContext = await loadWorkspaceAiContext(supabase, user.id);
  const catalogItem = input.catalogItemId
    ? wsAiContext.catalogItems.find((c) => c.id === input.catalogItemId)
    : undefined;

  const prompt = buildPlaybookGeneratorPrompt({
    objective: input.objective.trim() || "Convert discovery conversations into qualified opportunities",
    targetSegment: input.targetSegment.trim() || "Ideal target customers",
    businessModel: input.businessModel,
    offeringName: catalogItem?.name ?? null,
    businessContext: wsAiContext.businessContext,
    catalogContext: wsAiContext.catalogContext,
  });

  const aiResult = await executeAgent({
    promptId: "playbook-generator",
    systemPrompt: prompt.system,
    userMessage: prompt.user,
    outputSchema: playbookGeneratorResultSchema,
    userId: user.id,
  });

  if (!aiResult.data) {
    return fail(aiResult.audit.errorMessage ?? "Couldn't generate playbook.", "AI_ERROR");
  }

  const gen = playbookGeneratorResultSchema.parse(aiResult.data);
  const { data: saved, error } = await supabase
    .from("sales_playbooks")
    .insert({
      user_id: user.id,
      catalog_item_id: catalogItem?.id ?? null,
      title: gen.title,
      target_segment: gen.target_segment,
      business_model: input.businessModel,
      objective: gen.objective,
      opening_script: gen.opening_script,
      discovery_questions: gen.discovery_questions,
      value_points: gen.value_points,
      objection_handlers: gen.objection_handlers as unknown as Json,
      qualification_checklist: gen.qualification_checklist,
    })
    .select("*")
    .single();

  if (error || !saved) return fail("Generated playbook, but couldn't save it.", "DATABASE_ERROR");

  revalidatePath("/playbooks");
  return ok(saved);
}

export async function archivePlaybook(id: string): Promise<ActionResult<{ id: string }>> {
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) return fail("Invalid playbook id", "VALIDATION_ERROR");

  const auth = await requireAuthenticatedUser();
  if (!auth) return fail("Workspace session unavailable", "UNAUTHORIZED");
  const { supabase, user } = auth;

  const { error } = await supabase
    .from("sales_playbooks")
    .update({ is_active: false })
    .eq("id", parsedId.data)
    .eq("user_id", user.id);

  if (error) return fail("Couldn't archive playbook.", "DATABASE_ERROR");
  revalidatePath("/playbooks");
  return ok({ id: parsedId.data });
}

// ── 7. Multi-Currency Reports & Analytics ────────────────────────
export interface MultiCurrencyReportsData {
  openByCurrency: CurrencySubtotal[];
  wonByCurrency: CurrencySubtotal[];
  lostByCurrency: CurrencySubtotal[];
  stageBreakdown: {
    stageName: string;
    dealCount: number;
    subtotals: CurrencySubtotal[];
  }[];
  lostReasons: { reason: string; count: number }[];
  activityTotals: {
    companiesCount: number;
    individualCustomersCount: number;
    contactsCount: number;
    dealsCount: number;
    winRatePercent: number;
    meetingsCompleted: number;
    emailsSent: number;
    emailsReplied: number;
    tasksCompleted: number;
    promisesFulfilled: number;
  };
}

export async function getMultiCurrencyReports(
  currencyFilter?: string
): Promise<ActionResult<MultiCurrencyReportsData>> {
  const auth = await requireAuthenticatedUser();
  if (!auth) return fail("Workspace session unavailable", "UNAUTHORIZED");
  const { supabase, user } = auth;

  const [
    currencyRpcRes,
    dealsRes,
    stagesRes,
    companiesCountRes,
    customersCountRes,
    contactsCountRes,
    meetingsCountRes,
    emailsSentCountRes,
    emailsRepliedCountRes,
    tasksCountRes,
    promisesCountRes,
  ] = await Promise.all([
    supabase.rpc("get_workspace_currency_summary", { p_user_id: user.id }),
    supabase
      .from("deals")
      .select("id, stage_id, amount, currency, probability, status, lost_reason")
      .eq("is_active", true)
      .limit(2000),
    supabase
      .from("pipeline_stages")
      .select("id, name, sort_order")
      .order("sort_order", { ascending: true }),
    supabase
      .from("companies")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true),
    supabase
      .from("contacts")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true)
      .in("customer_kind", ["individual_customer", "both"]),
    supabase
      .from("contacts")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true),
    supabase
      .from("meetings")
      .select("id", { count: "exact", head: true })
      .eq("status", "completed"),
    supabase
      .from("emails")
      .select("id", { count: "exact", head: true })
      .eq("is_sent", true),
    supabase
      .from("emails")
      .select("id", { count: "exact", head: true })
      .eq("is_sent", true)
      .not("replied_at", "is", null),
    supabase
      .from("action_items")
      .select("id", { count: "exact", head: true })
      .eq("status", "completed"),
    supabase
      .from("promises")
      .select("id", { count: "exact", head: true })
      .eq("status", "fulfilled"),
  ]);

  if (
    [
      dealsRes,
      stagesRes,
      companiesCountRes,
      customersCountRes,
      contactsCountRes,
      meetingsCountRes,
      emailsSentCountRes,
      emailsRepliedCountRes,
      tasksCountRes,
      promisesCountRes,
    ].some((result) => result.error)
  ) {
    return fail("Couldn’t load complete report data. Please try again.", "DATABASE_ERROR");
  }

  const allDeals = dealsRes.data ?? [];
  const normFilter =
    currencyFilter && currencyFilter !== "ALL" ? currencyFilter.toUpperCase() : null;
  const filteredDeals = normFilter
    ? allDeals.filter((d) => d.currency.toUpperCase() === normFilter)
    : allDeals;

  const wonDeals = filteredDeals.filter((d) => d.status === "won");
  const lostDeals = filteredDeals.filter((d) => d.status === "lost");

  let openByCurrency: CurrencySubtotal[];
  let wonByCurrency: CurrencySubtotal[];
  let lostByCurrency: CurrencySubtotal[];
  let totalDealsCount = filteredDeals.length;
  let winRatePercent =
    wonDeals.length + lostDeals.length > 0
      ? Math.round((wonDeals.length / (wonDeals.length + lostDeals.length)) * 100)
      : 0;

  if (!currencyRpcRes.error && currencyRpcRes.data && currencyRpcRes.data.length > 0) {
    const rpcRows = normFilter
      ? currencyRpcRes.data.filter((r) => r.currency.toUpperCase() === normFilter)
      : currencyRpcRes.data;

    const mapByStatus = (status: string): CurrencySubtotal[] =>
      rpcRows
        .filter((r) => r.status === status)
        .map((r) => {
          const currency = r.currency.toUpperCase();
          const total = Math.round(Number(r.total_amount ?? 0) * 100) / 100;
          const weightedTotal = Math.round(Number(r.weighted_amount ?? 0) * 100) / 100;
          return {
            currency,
            total,
            weightedTotal,
            count: Number(r.deal_count ?? 0),
            formattedTotal: formatMoney(total, currency),
            formattedWeightedTotal: formatMoney(weightedTotal, currency),
          };
        })
        .sort((a, b) => b.total - a.total || a.currency.localeCompare(b.currency));

    openByCurrency = mapByStatus("open");
    wonByCurrency = mapByStatus("won");
    lostByCurrency = mapByStatus("lost");
    totalDealsCount = rpcRows.reduce((sum, r) => sum + Number(r.deal_count ?? 0), 0);
    const wonCount = wonByCurrency.reduce((sum, r) => sum + r.count, 0);
    const lostCount = lostByCurrency.reduce((sum, r) => sum + r.count, 0);
    winRatePercent =
      wonCount + lostCount > 0 ? Math.round((wonCount / (wonCount + lostCount)) * 100) : 0;
  } else {
    const openDeals = filteredDeals.filter((d) => d.status === "open");
    openByCurrency = aggregateAmountsByCurrency(openDeals);
    wonByCurrency = aggregateAmountsByCurrency(wonDeals);
    lostByCurrency = aggregateAmountsByCurrency(lostDeals);
  }

  const stageNames = new Map((stagesRes.data ?? []).map((s) => [s.id, s.name]));
  const byStage = new Map<string, typeof filteredDeals>();
  for (const d of filteredDeals) {
    const stageName = stageNames.get(d.stage_id) ?? "Stage";
    const arr = byStage.get(stageName) ?? [];
    arr.push(d);
    byStage.set(stageName, arr);
  }

  const lostMap = new Map<string, number>();
  for (const d of lostDeals) {
    const r = d.lost_reason?.trim() || "Unspecified";
    lostMap.set(r, (lostMap.get(r) ?? 0) + 1);
  }

  return ok({
    openByCurrency,
    wonByCurrency,
    lostByCurrency,
    stageBreakdown: Array.from(byStage.entries()).map(([stageName, list]) => ({
      stageName,
      dealCount: list.length,
      subtotals: aggregateAmountsByCurrency(list),
    })),
    lostReasons: Array.from(lostMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([reason, count]) => ({ reason, count })),
    activityTotals: {
      companiesCount: companiesCountRes.count ?? 0,
      individualCustomersCount: customersCountRes.count ?? 0,
      contactsCount: contactsCountRes.count ?? 0,
      dealsCount: totalDealsCount,
      winRatePercent,
      meetingsCompleted: meetingsCountRes.count ?? 0,
      emailsSent: emailsSentCountRes.count ?? 0,
      emailsReplied: emailsRepliedCountRes.count ?? 0,
      tasksCompleted: tasksCountRes.count ?? 0,
      promisesFulfilled: promisesCountRes.count ?? 0,
    },
  });
}
