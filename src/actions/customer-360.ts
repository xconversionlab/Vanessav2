"use server";

import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { getWorkspaceEntitlements } from "@/lib/billing/entitlements";
import { hasFeature } from "@/lib/billing/plans";
import { aggregateAmountsByCurrency, type CurrencySubtotal } from "@/lib/intl/format";
import { ok, fail, type ActionResult } from "@/lib/utils/errors";
import type { Company } from "@/types/company";
import type { Contact } from "@/types/contact";
import type { DealWithRelations, Meeting } from "@/types/sales-os";

const idSchema = z.string().uuid("Invalid record id");

export interface Customer360View {
  entityType: "company" | "contact";
  company: Company | null;
  contact: Contact | null;
  linkedContacts: Contact[];
  deals: DealWithRelations[];
  openDealSubtotals: CurrencySubtotal[];
  wonDealSubtotals: CurrencySubtotal[];
  interactions: {
    id: string;
    channel: string;
    direction: string;
    occurred_at: string;
    outcome: string | null;
    ai_summary: string | null;
    ai_sentiment: string | null;
    ai_pain_points: unknown;
    ai_buying_signals: unknown;
    ai_objections: unknown;
  }[];
  promises: {
    id: string;
    direction: string;
    text: string;
    status: string;
    due_date: string | null;
  }[];
  tasks: {
    id: string;
    title: string;
    status: string;
    priority: number;
    due_date: string | null;
    action_type: string | null;
  }[];
  meetings: Meeting[];
  emails: {
    id: string;
    subject: string | null;
    status: string;
    sent_at: string | null;
    opened_at: string | null;
    replied_at: string | null;
  }[];
  canUseMatchmaker: boolean;
}

export async function getCustomer360(
  entityType: "company" | "contact",
  id: string
): Promise<ActionResult<Customer360View>> {
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) {
    return fail("Invalid record id", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;
  const entitlements = await getWorkspaceEntitlements(supabase, user.id);

  let company: Company | null = null;
  let contact: Contact | null = null;

  if (entityType === "company") {
    const { data } = await supabase
      .from("companies")
      .select("*")
      .eq("id", parsedId.data)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!data) return fail("Company not found", "NOT_FOUND");
    company = data;
  } else {
    const { data } = await supabase
      .from("contacts")
      .select("*")
      .eq("id", parsedId.data)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!data) return fail("Customer/contact not found", "NOT_FOUND");
    contact = data;
    if (data.primary_company_id) {
      const { data: comp } = await supabase
        .from("companies")
        .select("*")
        .eq("id", data.primary_company_id)
        .eq("user_id", user.id)
        .maybeSingle();
      company = comp ?? null;
    }
  }

  const filterCol = entityType === "company" ? "company_id" : "contact_id";

  const [
    linkedContactsRes,
    dealsRes,
    interactionsRes,
    promisesRes,
    tasksRes,
    meetingsRes,
    emailsRes,
  ] = await Promise.all([
    entityType === "company"
      ? supabase
          .from("contacts")
          .select("*")
          .eq("user_id", user.id)
          .eq("primary_company_id", parsedId.data)
          .eq("is_active", true)
          .order("updated_at", { ascending: false })
      : Promise.resolve({ data: [] as Contact[] }),
    supabase
      .from("deals")
      .select("*")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .eq(filterCol, parsedId.data)
      .order("updated_at", { ascending: false }),
    supabase
      .from("interactions")
      .select("id, channel, direction, occurred_at, outcome, ai_summary, ai_sentiment, ai_pain_points, ai_buying_signals, ai_objections")
      .eq("user_id", user.id)
      .eq(filterCol, parsedId.data)
      .order("occurred_at", { ascending: false })
      .limit(30),
    supabase
      .from("promises")
      .select("id, direction, text, status, due_date")
      .eq("user_id", user.id)
      .eq(filterCol, parsedId.data)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase
      .from("action_items")
      .select("id, title, status, priority, due_date, action_type")
      .eq("user_id", user.id)
      .eq(filterCol, parsedId.data)
      .order("due_date", { ascending: true })
      .limit(30),
    supabase
      .from("meetings")
      .select("*")
      .eq("user_id", user.id)
      .eq(filterCol, parsedId.data)
      .order("starts_at", { ascending: false })
      .limit(20),
    supabase
      .from("emails")
      .select("id, subject, status, sent_at, opened_at, replied_at")
      .eq("user_id", user.id)
      .eq(filterCol, parsedId.data)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  const rawDeals = dealsRes.data ?? [];
  const stageIds = Array.from(new Set(rawDeals.map((d) => d.stage_id)));
  const pipelineIds = Array.from(new Set(rawDeals.map((d) => d.pipeline_id)));

  const [{ data: stages }, { data: pipelines }] = await Promise.all([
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

  const stageMap = new Map((stages ?? []).map((s) => [s.id, s]));
  const pipelineMap = new Map((pipelines ?? []).map((p) => [p.id, p]));

  const deals: DealWithRelations[] = rawDeals.map((d) => ({
    ...d,
    company: company
      ? { id: company.id, name: company.name, industry_label: company.industry_label }
      : null,
    contact: contact
      ? {
          id: contact.id,
          first_name: contact.first_name,
          last_name: contact.last_name,
          email: contact.email,
          customer_kind: contact.customer_kind,
        }
      : null,
    stage: stageMap.get(d.stage_id) ?? null,
    pipeline: pipelineMap.get(d.pipeline_id) ?? null,
  }));

  return ok({
    entityType,
    company,
    contact,
    linkedContacts: linkedContactsRes.data ?? [],
    deals,
    openDealSubtotals: aggregateAmountsByCurrency(deals.filter((d) => d.status === "open")),
    wonDealSubtotals: aggregateAmountsByCurrency(deals.filter((d) => d.status === "won")),
    interactions: interactionsRes.data ?? [],
    promises: promisesRes.data ?? [],
    tasks: tasksRes.data ?? [],
    meetings: meetingsRes.data ?? [],
    emails: emailsRes.data ?? [],
    canUseMatchmaker: hasFeature(entitlements, "ai_matchmaker"),
  });
}
