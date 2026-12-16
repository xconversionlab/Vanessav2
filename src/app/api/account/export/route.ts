import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { getWorkspaceEntitlements } from "@/lib/billing/entitlements";

export async function GET() {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  const { supabase, user } = auth;

  const entitlements = await getWorkspaceEntitlements(
    supabase,
    user.id,
    user.email ?? null
  );
  const wsId = entitlements.workspaceId;

  const [
    businessProfile,
    catalogItems,
    pipelines,
    stages,
    companies,
    contacts,
    deals,
    dealItems,
    meetings,
    tasks,
    promises,
    playbooks,
    interactions,
    emails,
    emailTemplates,
  ] = await Promise.all([
    supabase
      .from("business_profiles")
      .select(
        "business_name, business_model, org_size, industry_category, custom_industry, products_summary, ideal_customer_profiles, target_markets, value_propositions, typical_deal_min, typical_deal_max, typical_deal_currency, sales_objectives, brand_tone, brand_guidelines, default_currency, operating_currencies, timezone, date_format, default_country, custom_field_definitions, updated_at"
      )
      .or(`workspace_id.eq.${wsId},user_id.eq.${user.id}`)
      .maybeSingle(),
    supabase
      .from("catalog_items")
      .select("id, name, sku, item_type, category, description, unit_price, currency, billing_interval, target_segments, key_benefits, is_active, created_at, updated_at")
      .order("created_at", { ascending: true })
      .limit(5000),
    supabase
      .from("sales_pipelines")
      .select("id, name, description, sales_objective, default_currency, lost_reasons, is_default, is_active, sort_order, created_at")
      .order("sort_order", { ascending: true })
      .limit(500),
    supabase
      .from("pipeline_stages")
      .select("id, pipeline_id, name, sort_order, default_probability, qualification_criteria, is_won, is_lost")
      .order("sort_order", { ascending: true })
      .limit(2000),
    supabase
      .from("companies")
      .select("id, name, legal_name, industry_label, company_type, lead_stage, owner_name, phone, email, website, address_line1, city, state, zip, country, preferred_currency, tags, notes, custom_fields, is_active, created_at, updated_at")
      .order("created_at", { ascending: true })
      .limit(10000),
    supabase
      .from("contacts")
      .select("id, first_name, last_name, customer_kind, title, role, phone, email, linkedin_url, primary_company_id, company_name_override, timezone, preferred_contact_method, best_time_to_call, city, state_region, postal_code, country, preferred_currency, notes, tags, custom_fields, is_active, created_at, updated_at")
      .order("created_at", { ascending: true })
      .limit(10000),
    supabase
      .from("deals")
      .select("id, pipeline_id, stage_id, company_id, contact_id, title, amount, currency, probability, status, expected_close_date, won_at, lost_at, lost_reason, lost_notes, next_step, qualification_notes, owner_name, sales_objective, custom_fields, is_active, created_at, updated_at")
      .order("created_at", { ascending: true })
      .limit(10000),
    supabase
      .from("deal_items")
      .select("id, deal_id, catalog_item_id, item_name, quantity, unit_price, currency, notes, created_at")
      .limit(10000),
    supabase
      .from("meetings")
      .select("id, title, meeting_type, starts_at, ends_at, timezone, location_or_link, status, agenda, notes, outcome, company_id, contact_id, deal_id, created_at")
      .order("starts_at", { ascending: false })
      .limit(5000),
    supabase
      .from("action_items")
      .select("id, title, description, due_date, due_time, status, priority, action_type, company_id, contact_id, deal_id, completed_at, created_at")
      .order("created_at", { ascending: false })
      .limit(5000),
    supabase
      .from("promises")
      .select("id, direction, text, status, due_date, fulfilled_at, company_id, contact_id, deal_id, created_at")
      .order("created_at", { ascending: false })
      .limit(5000),
    supabase
      .from("sales_playbooks")
      .select("id, title, target_segment, business_model, objective, opening_script, discovery_questions, value_points, objection_handlers, qualification_checklist, is_active, created_at")
      .limit(1000),
    supabase
      .from("interactions")
      .select("id, channel, direction, occurred_at, duration_seconds, outcome, ai_summary, ai_crm_notes, ai_sentiment, ai_interest_level, company_id, contact_id, deal_id, created_at")
      .order("occurred_at", { ascending: false })
      .limit(5000),
    supabase
      .from("emails")
      .select("id, company_id, contact_id, deal_id, to_email, to_name, subject, status, sent_at, delivered_at, opened_at, clicked_at, replied_at, created_at")
      .order("created_at", { ascending: false })
      .limit(5000),
    supabase
      .from("email_templates")
      .select("id, name, category, folder, subject, body, is_favorite, is_active, created_at")
      .limit(1000),
  ]);

  const errors = [
    businessProfile,
    catalogItems,
    pipelines,
    stages,
    companies,
    contacts,
    deals,
    dealItems,
    meetings,
    tasks,
    promises,
    playbooks,
    interactions,
    emails,
    emailTemplates,
  ].filter((res) => res.error);

  if (errors.length > 0) {
    return NextResponse.json(
      { error: "Unable to export complete workspace data. Please try again." },
      { status: 500 }
    );
  }

  const payload = {
    exportedAt: new Date().toISOString(),
    formatVersion: "1.0",
    account: {
      userId: user.id,
      email: user.email ?? null,
      workspaceId: entitlements.workspaceId,
      workspaceName: entitlements.workspaceName,
      planId: entitlements.planId,
      planName: entitlements.planName,
    },
    businessProfile: businessProfile.data ?? null,
    catalogItems: catalogItems.data ?? [],
    pipelines: pipelines.data ?? [],
    pipelineStages: stages.data ?? [],
    companies: companies.data ?? [],
    contacts: contacts.data ?? [],
    deals: deals.data ?? [],
    dealItems: dealItems.data ?? [],
    meetings: meetings.data ?? [],
    tasks: tasks.data ?? [],
    promises: promises.data ?? [],
    playbooks: playbooks.data ?? [],
    interactions: interactions.data ?? [],
    emails: emails.data ?? [],
    emailTemplates: emailTemplates.data ?? [],
  };

  const dateStamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="vanessa-workspace-export-${dateStamp}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
