"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { catalogItemSchema } from "@/lib/validators/sales-os";
import { ok, fail, type ActionResult } from "@/lib/utils/errors";
import type { CatalogItem } from "@/types/sales-os";
import type { Database, Json } from "@/types/database";

const idSchema = z.string().uuid("Invalid offering id");

export async function getCatalogItems(options?: {
  includeInactive?: boolean;
  search?: string;
}): Promise<ActionResult<CatalogItem[]>> {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  let query = supabase
    .from("catalog_items")
    .select("*")
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false })
    .limit(250);

  if (!options?.includeInactive) {
    query = query.eq("is_active", true);
  }
  if (options?.search?.trim()) {
    const safe = options.search.trim().replace(/[.,()]/g, "");
    query = query.or(`name.ilike.%${safe}%,category.ilike.%${safe}%,sku.ilike.%${safe}%`);
  }

  const { data, error } = await query;
  if (error) {
    return fail("Couldn't load catalogue items. Try again.", "DATABASE_ERROR");
  }
  return ok(data ?? []);
}

export async function getCatalogItemsPaged(
  options?: {
    includeInactive?: boolean;
    search?: string;
  },
  page: number = 1,
  pageSize: number = 48
): Promise<ActionResult<{ items: CatalogItem[]; totalCount: number; page: number; pageSize: number }>> {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase } = auth;

  const safePage = Math.max(1, Math.floor(page));
  const safeSize = Math.min(120, Math.max(10, Math.floor(pageSize)));
  const from = (safePage - 1) * safeSize;
  const to = from + safeSize - 1;

  let query = supabase.from("catalog_items").select("*", { count: "exact" });

  if (!options?.includeInactive) {
    query = query.eq("is_active", true);
  }
  if (options?.search?.trim()) {
    const safe = options.search.trim().replace(/[.,()]/g, "");
    query = query.or(`name.ilike.%${safe}%,category.ilike.%${safe}%,sku.ilike.%${safe}%`);
  }

  const { data, count, error } = await query
    .order("updated_at", { ascending: false })
    .range(from, to);

  if (error) {
    return fail("Couldn't load catalogue items. Try again.", "DATABASE_ERROR");
  }
  return ok({
    items: data ?? [],
    totalCount: count ?? (data?.length ?? 0),
    page: safePage,
    pageSize: safeSize,
  });
}

export async function createCatalogItem(input: unknown): Promise<ActionResult<CatalogItem>> {
  const parsed = catalogItemSchema.safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid offering details", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const d = parsed.data;
  const { data, error } = await supabase
    .from("catalog_items")
    .insert({
      user_id: user.id,
      name: d.name,
      sku: d.sku ?? null,
      item_type: d.item_type,
      category: d.category ?? null,
      description: d.description ?? null,
      unit_price: d.unit_price,
      currency: d.currency,
      billing_interval: d.billing_interval,
      target_segments: d.target_segments,
      key_benefits: d.key_benefits,
      objection_responses: d.objection_responses as unknown as Json,
      is_active: d.is_active,
    })
    .select("*")
    .single();

  if (error || !data) {
    return fail("Couldn't create catalogue offering. Try again.", "DATABASE_ERROR");
  }

  revalidatePath("/catalog");
  revalidatePath("/deals");
  revalidatePath("/intelligence");
  return ok(data);
}

export async function updateCatalogItem(
  id: string,
  input: unknown
): Promise<ActionResult<CatalogItem>> {
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) {
    return fail("Invalid offering id", "VALIDATION_ERROR");
  }
  const parsed = catalogItemSchema.partial().safeParse(input);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? "Invalid offering fields", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const d = parsed.data;
  const updatePayload: Database["public"]["Tables"]["catalog_items"]["Update"] = {
    ...(d.name !== undefined ? { name: d.name } : {}),
    ...(d.sku !== undefined ? { sku: d.sku } : {}),
    ...(d.item_type !== undefined ? { item_type: d.item_type } : {}),
    ...(d.category !== undefined ? { category: d.category } : {}),
    ...(d.description !== undefined ? { description: d.description } : {}),
    ...(d.unit_price !== undefined ? { unit_price: d.unit_price } : {}),
    ...(d.currency !== undefined ? { currency: d.currency } : {}),
    ...(d.billing_interval !== undefined ? { billing_interval: d.billing_interval } : {}),
    ...(d.target_segments !== undefined ? { target_segments: d.target_segments } : {}),
    ...(d.key_benefits !== undefined ? { key_benefits: d.key_benefits } : {}),
    ...(d.objection_responses !== undefined
      ? { objection_responses: d.objection_responses as unknown as Json }
      : {}),
    ...(d.is_active !== undefined ? { is_active: d.is_active } : {}),
  };

  const { data, error } = await supabase
    .from("catalog_items")
    .update(updatePayload)
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .select("*")
    .maybeSingle();

  if (error || !data) {
    return fail("Couldn't update catalogue offering.", "DATABASE_ERROR");
  }

  revalidatePath("/catalog");
  revalidatePath("/deals");
  return ok(data);
}

export async function deleteCatalogItem(id: string): Promise<ActionResult<CatalogItem>> {
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) {
    return fail("Invalid offering id", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const { data, error } = await supabase
    .from("catalog_items")
    .update({ is_active: false })
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .select("*")
    .maybeSingle();

  if (error || !data) {
    return fail("Couldn't archive catalogue offering.", "DATABASE_ERROR");
  }

  revalidatePath("/catalog");
  return ok(data);
}
