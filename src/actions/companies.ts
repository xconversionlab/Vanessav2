"use server";

import { revalidatePath } from "next/cache";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import {
  companyCreateSchema,
  companyUpdateSchema,
  companyFiltersSchema,
  companyIdSchema,
} from "@/lib/validators/company";
import { ok, fail, type ActionResult } from "@/lib/utils/errors";
import { checkWorkspaceResourceLimit, parseDatabaseLimitError } from "@/lib/billing/entitlements";
import type { Company, CompanyFilters, CompanyUpdate } from "@/types/company";
import type { Json } from "@/types/database";

/**
 * Company Server Actions (Module 3). Follows the Server Action Rules in
 * docs/Development-Guide.md: Zod-validate first, createClient() re-derives
 * the session from cookies (never trust a client-supplied user_id), rely
 * on RLS as the enforcement boundary, return ActionResult<T> always.
 */

export async function getCompanies(
  filters: CompanyFilters = {}
): Promise<ActionResult<Company[]>> {
  const parsed = companyFiltersSchema.safeParse(filters);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid filters", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase } = auth;

  let query = supabase
    .from("companies")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(200);

  const { search, companyType, leadStage, state, isActive } = parsed.data;

  // isActive defaults to true (only show active companies) unless the
  // caller explicitly asks for inactive/deactivated ones — matches the
  // "deleteCompany is a soft delete" contract below.
  query = query.eq("is_active", isActive ?? true);

  if (companyType) query = query.eq("company_type", companyType);
  if (leadStage) query = query.eq("lead_stage", leadStage);
  if (state) query = query.eq("state", state);
  if (search) {
    // ilike over name/city/owner_name — a lighter-weight companion to
    // Sanitize PostgREST filter-syntax characters (.,()) to prevent
    // filter injection via .or() string interpolation. RLS is the real
    // enforcement boundary; this is defense in depth. Module 11's
    // universal_search() replaces this with a parameterized RPC.
    const safe = search.replace(/[.,()]/g, "");
    query = query.or(
      `name.ilike.%${safe}%,city.ilike.%${safe}%,owner_name.ilike.%${safe}%,industry_label.ilike.%${safe}%`
    );
  }

  const { data, error } = await query;

  if (error) {
    return fail("Couldn't load companies. Try again.", "DATABASE_ERROR");
  }

  return ok(data ?? []);
}

export async function getCompaniesPaged(
  filters: CompanyFilters = {},
  page: number = 1,
  pageSize: number = 40
): Promise<ActionResult<{ items: Company[]; totalCount: number; page: number; pageSize: number }>> {
  const parsed = companyFiltersSchema.safeParse(filters);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid filters", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase } = auth;

  const safePage = Math.max(1, Math.floor(page));
  const safeSize = Math.min(100, Math.max(10, Math.floor(pageSize)));
  const from = (safePage - 1) * safeSize;
  const to = from + safeSize - 1;

  let query = supabase
    .from("companies")
    .select("*", { count: "exact" })
    .eq("is_active", parsed.data.isActive ?? true);

  if (parsed.data.companyType) query = query.eq("company_type", parsed.data.companyType);
  if (parsed.data.leadStage) query = query.eq("lead_stage", parsed.data.leadStage);
  if (parsed.data.state) query = query.eq("state", parsed.data.state);
  if (parsed.data.search) {
    const safe = parsed.data.search.replace(/[.,()]/g, "");
    query = query.or(
      `name.ilike.%${safe}%,city.ilike.%${safe}%,owner_name.ilike.%${safe}%,industry_label.ilike.%${safe}%`
    );
  }

  const { data, count, error } = await query
    .order("updated_at", { ascending: false })
    .range(from, to);

  if (error) {
    return fail("Couldn't load companies. Try again.", "DATABASE_ERROR");
  }

  return ok({
    items: data ?? [],
    totalCount: count ?? (data?.length ?? 0),
    page: safePage,
    pageSize: safeSize,
  });
}

export async function getCompany(id: string): Promise<ActionResult<Company>> {
  const parsedId = companyIdSchema.safeParse(id);
  if (!parsedId.success) {
    return fail("Invalid company id", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase } = auth;

  const { data, error } = await supabase
    .from("companies")
    .select("*")
    .eq("id", parsedId.data)
    .maybeSingle();

  if (error) {
    return fail("Couldn't load that company. Try again.", "DATABASE_ERROR");
  }
  if (!data) {
    return fail("Company not found", "NOT_FOUND");
  }

  return ok(data);
}

export async function createCompany(input: unknown): Promise<ActionResult<Company>> {
  const parsed = companyCreateSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid input", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const limitCheck = await checkWorkspaceResourceLimit(supabase, user.id, "companies", 1);
  if (!limitCheck.allowed) {
    return fail(limitCheck.error, "PLAN_LIMIT_EXCEEDED");
  }

  const { custom_fields, ...rest } = parsed.data;
  const { data, error } = await supabase
    .from("companies")
    .insert({
      ...rest,
      ...(custom_fields ? { custom_fields: custom_fields as Json } : {}),
      user_id: user.id,
      stage_changed_at: new Date().toISOString(),
    })
    .select("*")
    .single();

  if (error) {
    const limitMessage = parseDatabaseLimitError(error.message);
    if (limitMessage) {
      return fail(limitMessage, "PLAN_LIMIT_EXCEEDED");
    }
    return fail("Couldn't create the company. Try again.", "DATABASE_ERROR");
  }

  revalidatePath("/companies");
  return ok(data);
}

export async function updateCompany(
  id: string,
  input: unknown
): Promise<ActionResult<Company>> {
  const parsedId = companyIdSchema.safeParse(id);
  if (!parsedId.success) {
    return fail("Invalid company id", "VALIDATION_ERROR");
  }

  const parsed = companyUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid input", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase } = auth;

  // Track a stage change timestamp whenever lead_stage actually moves —
  // the company timeline (Module 7+) relies on stage_changed_at to show
  // "moved to Qualified 3 days ago" style entries.
  const { custom_fields, ...rest } = parsed.data;
  const updatePayload: CompanyUpdate = {
    ...rest,
    ...(custom_fields ? { custom_fields: custom_fields as Json } : {}),
  };
  if (parsed.data.lead_stage) {
    const { data: existingCompany } = await supabase
      .from("companies")
      .select("lead_stage")
      .eq("id", parsedId.data)
      .maybeSingle();
    if (existingCompany && existingCompany.lead_stage !== parsed.data.lead_stage) {
      updatePayload.stage_changed_at = new Date().toISOString();
    }
  }

  const { data, error } = await supabase
    .from("companies")
    .update(updatePayload)
    .eq("id", parsedId.data)
    .select("*")
    .maybeSingle();

  if (error) {
    const limitMessage = parseDatabaseLimitError(error.message);
    if (limitMessage) {
      return fail(limitMessage, "PLAN_LIMIT_EXCEEDED");
    }
    return fail("Couldn't update the company. Try again.", "DATABASE_ERROR");
  }
  if (!data) {
    return fail("Company not found", "NOT_FOUND");
  }

  revalidatePath("/companies");
  revalidatePath(`/companies/${parsedId.data}`);
  return ok(data);
}

/**
 * Soft delete only — sets is_active = false rather than removing the row.
 * A company is the anchor for interactions/contacts/action_items/emails
 * (docs/Database.md's "memory that outlives its parent" relationships);
 * a hard delete here would still preserve those via ON DELETE SET NULL,
 * but soft-deleting keeps the company's own facts (DOT, fleet size,
 * research) available for "why did we stop pursuing this one" review,
 * which a hard delete would destroy. Matches Section 17.8's caution
 * against destructive operations on tables that hold user data.
 */
export async function deleteCompany(id: string): Promise<ActionResult<null>> {
  const parsedId = companyIdSchema.safeParse(id);
  if (!parsedId.success) {
    return fail("Invalid company id", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase } = auth;

  const { error } = await supabase
    .from("companies")
    .update({ is_active: false })
    .eq("id", parsedId.data);

  if (error) {
    return fail("Couldn't remove the company. Try again.", "DATABASE_ERROR");
  }

  revalidatePath("/companies");
  return ok(null);
}
