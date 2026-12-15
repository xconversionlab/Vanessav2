import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { requireFeatureEntitlement } from "@/lib/billing/entitlements";
import { buildSanitizedCsv } from "@/lib/intl/format";

const EXPORT_ENTITIES = [
  "companies",
  "individual_customers",
  "contacts",
  "deals",
  "catalog_items",
] as const;

type ExportEntity = (typeof EXPORT_ENTITIES)[number];

export async function GET(request: NextRequest) {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  const { supabase, user } = auth;

  const gate = await requireFeatureEntitlement(supabase, user.id, "csv_export");
  if (!gate.allowed) {
    return NextResponse.json(
      { error: gate.error, code: "PLAN_UPGRADE_REQUIRED" },
      { status: 403 }
    );
  }

  const rawEntity = request.nextUrl.searchParams.get("entity") ?? "companies";
  if (!(EXPORT_ENTITIES as readonly string[]).includes(rawEntity)) {
    return NextResponse.json({ error: "Unsupported export entity" }, { status: 400 });
  }
  const entity = rawEntity as ExportEntity;

  let csvBody = "";

  if (entity === "companies") {
    const { data, error } = await supabase
      .from("companies")
      .select(
        "name, industry_label, company_type, lead_stage, owner_name, email, phone, website, city, state, country, preferred_currency, ai_opportunity_score, created_at"
      )
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("name", { ascending: true })
      .limit(5000);
    if (error) {
      return NextResponse.json({ error: "Export failed" }, { status: 500 });
    }
    csvBody = buildSanitizedCsv(
      [
        "Name",
        "Industry",
        "Category",
        "Stage",
        "Owner",
        "Email",
        "Phone",
        "Website",
        "City",
        "State/Region",
        "Country",
        "Currency",
        "Fit Score",
        "Created At",
      ],
      (data ?? []).map((r) => [
        r.name,
        r.industry_label ?? "",
        r.company_type,
        r.lead_stage,
        r.owner_name ?? "",
        r.email ?? "",
        r.phone ?? "",
        r.website ?? "",
        r.city ?? "",
        r.state ?? "",
        r.country ?? "",
        r.preferred_currency ?? "USD",
        r.ai_opportunity_score ?? "",
        r.created_at,
      ])
    );
  } else if (entity === "individual_customers" || entity === "contacts") {
    let query = supabase
      .from("contacts")
      .select(
        "first_name, last_name, customer_kind, title, role, email, phone, city, country, preferred_currency, timezone, created_at"
      )
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("first_name", { ascending: true })
      .limit(5000);
    if (entity === "individual_customers") {
      query = query.in("customer_kind", ["individual_customer", "both"]);
    }
    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: "Export failed" }, { status: 500 });
    }
    csvBody = buildSanitizedCsv(
      [
        "First Name",
        "Last Name",
        "Kind",
        "Title",
        "Role",
        "Email",
        "Phone",
        "City",
        "Country",
        "Currency",
        "Timezone",
        "Created At",
      ],
      (data ?? []).map((r) => [
        r.first_name,
        r.last_name ?? "",
        r.customer_kind,
        r.title ?? "",
        r.role ?? "",
        r.email ?? "",
        r.phone ?? "",
        r.city ?? "",
        r.country ?? "",
        r.preferred_currency ?? "USD",
        r.timezone ?? "",
        r.created_at,
      ])
    );
  } else if (entity === "deals") {
    const { data, error } = await supabase
      .from("deals")
      .select(
        "title, amount, currency, probability, status, expected_close_date, next_step, lost_reason, created_at"
      )
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("updated_at", { ascending: false })
      .limit(5000);
    if (error) {
      return NextResponse.json({ error: "Export failed" }, { status: 500 });
    }
    csvBody = buildSanitizedCsv(
      [
        "Title",
        "Amount",
        "Currency",
        "Probability %",
        "Status",
        "Expected Close Date",
        "Next Step",
        "Lost Reason",
        "Created At",
      ],
      (data ?? []).map((r) => [
        r.title,
        r.amount,
        r.currency,
        r.probability,
        r.status,
        r.expected_close_date ?? "",
        r.next_step ?? "",
        r.lost_reason ?? "",
        r.created_at,
      ])
    );
  } else {
    const { data, error } = await supabase
      .from("catalog_items")
      .select(
        "name, item_type, category, sku, unit_price, currency, billing_interval, description, created_at"
      )
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("name", { ascending: true })
      .limit(5000);
    if (error) {
      return NextResponse.json({ error: "Export failed" }, { status: 500 });
    }
    csvBody = buildSanitizedCsv(
      [
        "Name",
        "Type",
        "Category",
        "SKU",
        "Unit Price",
        "Currency",
        "Billing Interval",
        "Description",
        "Created At",
      ],
      (data ?? []).map((r) => [
        r.name,
        r.item_type,
        r.category ?? "",
        r.sku ?? "",
        r.unit_price,
        r.currency,
        r.billing_interval,
        r.description ?? "",
        r.created_at,
      ])
    );
  }

  const dateStamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(csvBody, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="vanessa-${entity}-${dateStamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
