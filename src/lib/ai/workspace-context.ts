import "server-only";
import { createClient } from "@/lib/supabase/server";
import {
  buildBusinessProfileContext,
  buildCatalogContext,
} from "./context-builder";
import type { BusinessProfile, CatalogItem } from "@/types/sales-os";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

export interface WorkspaceAiContext {
  businessProfile: BusinessProfile | null;
  catalogItems: CatalogItem[];
  businessContext: string;
  catalogContext: string;
}

/**
 * Loads the workspace Business Profile + active Catalogue once so every
 * AI agent dynamically adapts to the user's actual business model,
 * offerings, ICPs, tone, and currency.
 */
export async function loadWorkspaceAiContext(
  supabase: SupabaseClient,
  userId: string
): Promise<WorkspaceAiContext> {
  const [{ data: profile }, { data: items }] = await Promise.all([
    supabase
      .from("business_profiles")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("catalog_items")
      .select("*")
      .eq("user_id", userId)
      .eq("is_active", true)
      .order("updated_at", { ascending: false })
      .limit(25),
  ]);

  const businessProfile = (profile as BusinessProfile | null) ?? null;
  const catalogItems = (items as CatalogItem[] | null) ?? [];

  return {
    businessProfile,
    catalogItems,
    businessContext: buildBusinessProfileContext(businessProfile),
    catalogContext: buildCatalogContext(catalogItems),
  };
}
