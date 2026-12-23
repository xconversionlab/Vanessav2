"use server";

import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { fail, ok, type ActionResult } from "@/lib/utils/errors";
import { findDataHealthIssues, type DataHealthIssue } from "@/lib/revenue/priorities";

export type { DataHealthIssue };

export interface DataHealthReport {
  issues: DataHealthIssue[];
  companiesScanned: number;
  contactsScanned: number;
  capped: boolean;
}

const SCAN_LIMIT = 400;

/** Read-only. Reports duplicates and records with no way to reach the person. Never merges or deletes. */
export async function getDataHealth(): Promise<ActionResult<DataHealthReport>> {
  const auth = await requireAuthenticatedUser();
  if (!auth) return fail("Workspace session unavailable", "UNAUTHORIZED");
  const { supabase, user } = auth;

  const [companies, contacts] = await Promise.all([
    supabase
      .from("companies")
      .select("id,name,email,phone")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("name", { ascending: true })
      .limit(SCAN_LIMIT),
    supabase
      .from("contacts")
      .select("id,first_name,last_name,email,phone")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("first_name", { ascending: true })
      .limit(SCAN_LIMIT),
  ]);

  if (companies.error || contacts.error) {
    return fail("Data health is temporarily unavailable", "DATABASE_ERROR");
  }

  const companyRows = companies.data ?? [];
  const contactRows = contacts.data ?? [];
  const issues = findDataHealthIssues(
    companyRows.map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      phone: row.phone,
    })),
    contactRows.map((row) => ({
      id: row.id,
      name: [row.first_name, row.last_name].filter(Boolean).join(" "),
      email: row.email,
      phone: row.phone,
    })),
  );

  return ok({
    issues: issues.slice(0, 40),
    companiesScanned: companyRows.length,
    contactsScanned: contactRows.length,
    capped: companyRows.length >= SCAN_LIMIT || contactRows.length >= SCAN_LIMIT,
  });
}
