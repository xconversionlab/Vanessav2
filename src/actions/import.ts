"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { parseCsv, MAX_IMPORT_FILE_SIZE_BYTES } from "@/lib/csv/parse";
import {
  columnMappingSchema,
  importRowSchema,
  applyMapping,
  importIdSchema,
} from "@/lib/validators/lead-import";
import { ok, fail, type ActionResult } from "@/lib/utils/errors";
import { parseDatabaseLimitError, requireFeatureEntitlement } from "@/lib/billing/entitlements";
import { normalizeCurrencyCode, normalizeInternationalPhone } from "@/lib/intl/format";
import type {
  ParseImportResult,
  ExecuteImportResult,
  ImportRowError,
  LeadImport,
  ImportEntityType,
} from "@/types/lead-import";
import type { Json } from "@/types/database";

const ENTITY_TYPES: readonly ImportEntityType[] = [
  "companies",
  "individual_customers",
  "contacts",
  "deals",
  "catalog_items",
];

function parseEntityType(raw: unknown): ImportEntityType {
  if (typeof raw === "string" && (ENTITY_TYPES as readonly string[]).includes(raw)) {
    return raw as ImportEntityType;
  }
  return "companies";
}

export async function parseImportFile(formData: FormData): Promise<ActionResult<ParseImportResult>> {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const gate = await requireFeatureEntitlement(supabase, user.id, "bulk_csv_import");
  if (!gate.allowed) {
    return fail(gate.error, "PLAN_UPGRADE_REQUIRED");
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return fail("No file was uploaded", "VALIDATION_ERROR");
  }
  if (file.size === 0) {
    return fail("The file is empty", "VALIDATION_ERROR");
  }
  if (file.size > MAX_IMPORT_FILE_SIZE_BYTES) {
    return fail(
      `File is too large. The limit is ${MAX_IMPORT_FILE_SIZE_BYTES / (1024 * 1024)} MB.`,
      "VALIDATION_ERROR"
    );
  }

  const entityType = parseEntityType(formData.get("entityType"));

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const fileHash = createHash("sha256").update(bytes).digest("hex");
  const text = new TextDecoder("utf-8").decode(bytes);

  const parsed = parseCsv(text);
  if (!parsed.ok) {
    switch (parsed.error.code) {
      case "FILE_TOO_LARGE":
        return fail("File is too large.", "VALIDATION_ERROR");
      case "TOO_MANY_ROWS":
        return fail(
          `This file has ${parsed.error.actualRows} rows. Imports are capped at ${parsed.error.maxRows} rows — split the file and import in batches.`,
          "VALIDATION_ERROR"
        );
      case "EMPTY_FILE":
        return fail("The file has no data in it.", "VALIDATION_ERROR");
      case "NO_HEADERS":
        return fail("Couldn't find a header row. Make sure the first row has column names.", "VALIDATION_ERROR");
      case "PARSE_ERROR":
        return fail(`Couldn't read this file as CSV: ${parsed.error.message}`, "VALIDATION_ERROR");
    }
  }

  const { headers, rows } = parsed.data;

  const { data: priorImport } = await supabase
    .from("lead_imports")
    .select("completed_at, imported_count")
    .eq("user_id", user.id)
    .eq("file_hash", fileHash)
    .eq("status", "completed")
    .order("completed_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data: importRow, error: insertError } = await supabase
    .from("lead_imports")
    .insert({
      user_id: user.id,
      file_name: file.name,
      entity_type: entityType,
      total_rows: rows.length,
      parsed_rows: rows,
      file_hash: fileHash,
      status: "pending",
    })
    .select("id")
    .single();

  if (insertError || !importRow) {
    return fail("Couldn't start the import. Try again.", "DATABASE_ERROR");
  }

  return ok({
    importId: importRow.id,
    entityType,
    headers,
    preview: rows.slice(0, 10),
    totalRows: rows.length,
    duplicateFileWarning: priorImport?.completed_at
      ? { importedAt: priorImport.completed_at, importedCount: priorImport.imported_count }
      : null,
  });
}

export async function getPendingImports(): Promise<ActionResult<LeadImport[]>> {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const { data, error } = await supabase
    .from("lead_imports")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    return fail("Couldn't load import history. Try again.", "DATABASE_ERROR");
  }

  return ok(data ?? []);
}

export async function previewImportValidation(
  importId: string,
  mappingInput: Record<string, string | null | undefined>,
  entityTypeInput?: ImportEntityType
): Promise<
  ActionResult<{
    totalRows: number;
    validCount: number;
    invalidCount: number;
    errors: ImportRowError[];
  }>
> {
  const parsedId = importIdSchema.safeParse(importId);
  if (!parsedId.success) return fail("Invalid import id", "VALIDATION_ERROR");

  const auth = await requireAuthenticatedUser();
  if (!auth) return fail("Workspace session unavailable", "UNAUTHORIZED");
  const { supabase, user } = auth;

  const { data: importRow } = await supabase
    .from("lead_imports")
    .select("parsed_rows, entity_type")
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!importRow || !Array.isArray(importRow.parsed_rows)) {
    return fail("Import not found", "NOT_FOUND");
  }

  const entityType = entityTypeInput ?? parseEntityType(importRow.entity_type);
  const rows = importRow.parsed_rows as Record<string, string>[];
  const errors: ImportRowError[] = [];
  let validCount = 0;

  for (let i = 0; i < rows.length; i++) {
    const raw = rows[i] ?? {};
    const rowNumber = i + 2;
    const cell = (k: string) => {
      const col = mappingInput[k];
      return col ? (raw[col] ?? "").trim() : "";
    };

    if (entityType === "companies") {
      const parsedMap = columnMappingSchema.safeParse(mappingInput);
      if (!parsedMap.success) {
        return fail(parsedMap.error.issues[0]?.message ?? "Map Company name first", "VALIDATION_ERROR");
      }
      const res = importRowSchema.safeParse(applyMapping(raw, parsedMap.data));
      if (!res.success) {
        errors.push({ row: rowNumber, type: "validation", message: res.error.issues[0]?.message ?? "Invalid row" });
      } else {
        validCount++;
      }
    } else if (entityType === "individual_customers" || entityType === "contacts") {
      const fn = cell("first_name");
      const em = cell("email");
      if (!fn) {
        errors.push({ row: rowNumber, type: "validation", message: "First name is required" });
      } else if (em && !z.string().email().safeParse(em).success) {
        errors.push({ row: rowNumber, type: "validation", message: "Invalid email address" });
      } else {
        validCount++;
      }
    } else if (entityType === "deals") {
      const title = cell("title");
      const amt = cell("amount");
      if (!title) {
        errors.push({ row: rowNumber, type: "validation", message: "Deal title is required" });
      } else if (amt && Number.isNaN(Number(amt.replace(/,/g, "")))) {
        errors.push({ row: rowNumber, type: "validation", message: "Amount must be numeric" });
      } else {
        validCount++;
      }
    } else {
      const name = cell("name");
      const price = cell("unit_price");
      if (!name) {
        errors.push({ row: rowNumber, type: "validation", message: "Product/service name is required" });
      } else if (price && Number.isNaN(Number(price.replace(/,/g, "")))) {
        errors.push({ row: rowNumber, type: "validation", message: "Unit price must be numeric" });
      } else {
        validCount++;
      }
    }
  }

  return ok({
    totalRows: rows.length,
    validCount,
    invalidCount: errors.length,
    errors: errors.slice(0, 50),
  });
}

export async function executeImport(
  importId: string,
  mappingInput: unknown,
  entityTypeInput?: ImportEntityType
): Promise<ActionResult<ExecuteImportResult>> {
  const parsedId = importIdSchema.safeParse(importId);
  if (!parsedId.success) {
    return fail("Invalid import id", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const gate = await requireFeatureEntitlement(supabase, user.id, "bulk_csv_import");
  if (!gate.allowed) {
    return fail(gate.error, "PLAN_UPGRADE_REQUIRED");
  }

  const { data: importRow, error: fetchError } = await supabase
    .from("lead_imports")
    .select("*")
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .maybeSingle();

  if (fetchError) {
    return fail("Couldn't load the import. Try again.", "DATABASE_ERROR");
  }
  if (!importRow) {
    return fail("Import not found", "NOT_FOUND");
  }
  if (!Array.isArray(importRow.parsed_rows)) {
    return fail("This import has no data to process. Start a new import.", "VALIDATION_ERROR");
  }

  const entityType = entityTypeInput ?? parseEntityType(importRow.entity_type);
  const rawRows = importRow.parsed_rows as Record<string, string>[];

  if (entityType === "companies" && !columnMappingSchema.safeParse(mappingInput).success) return fail("Invalid column mapping.", "VALIDATION_ERROR");
  const claim = await supabase.from("lead_imports")
    .update({ status: "processing", entity_type: entityType })
    .eq("id", parsedId.data).eq("user_id", user.id).eq("status", "pending").select("id").maybeSingle();
  if (claim.error) return fail("Couldn’t start this import.", "DATABASE_ERROR");
  if (!claim.data) return fail("This import has already started or completed.", "VALIDATION_ERROR");
  const claimedId = parsedId.data;
  async function releaseImport() {
    await supabase.from("lead_imports").update({ status: "pending" }).eq("id", claimedId).eq("user_id", user.id).eq("status", "processing");
  }

  const errors: ImportRowError[] = [];
  let imported = 0;
  let skipped = 0;
  const insertedIds: string[] = [];

  if (entityType === "companies") {
    const parsedMapping = columnMappingSchema.safeParse(mappingInput);
    if (!parsedMapping.success) {
      return fail(parsedMapping.error.issues[0]?.message ?? "Invalid column mapping", "VALIDATION_ERROR");
    }
    const mapping = parsedMapping.data;

    const { data: existingCompanies } = await supabase
      .from("companies")
      .select("dot_number, name, state")
      .eq("user_id", user.id);

    const dotSeen = new Set<string>();
    const nameStateSeen = new Set<string>();
    for (const c of existingCompanies ?? []) {
      if (c.dot_number) dotSeen.add(c.dot_number.trim());
      if (c.name && c.state) {
        nameStateSeen.add(`${c.name.trim().toLowerCase()}|${c.state.trim().toLowerCase()}`);
      }
    }

    for (let i = 0; i < rawRows.length; i++) {
      const rowNumber = i + 2;
      const rawRow = rawRows[i];
      if (!rawRow) continue;

      const mapped = applyMapping(rawRow, mapping);
      const validated = importRowSchema.safeParse(mapped);

      if (!validated.success) {
        errors.push({
          row: rowNumber,
          type: "validation",
          message: validated.error.issues[0]?.message ?? "Invalid row",
        });
        continue;
      }

      const row = validated.data;
      const dotKey = row.dot_number?.trim();
      const nameStateKey =
        row.name && row.state
          ? `${row.name.trim().toLowerCase()}|${row.state.trim().toLowerCase()}`
          : null;

      const isDuplicate =
        (dotKey && dotSeen.has(dotKey)) || (nameStateKey && nameStateSeen.has(nameStateKey));

      if (isDuplicate) {
        skipped++;
        errors.push({
          row: rowNumber,
          type: "duplicate",
          message: `"${row.name}" already exists in your companies`,
        });
        continue;
      }

      const { data: ins, error: insertError } = await supabase
        .from("companies")
        .insert({
          user_id: user.id,
          name: row.name,
          company_type: row.company_type,
          industry_label: row.industry_label ?? null,
          country: row.country ?? undefined,
          preferred_currency: row.preferred_currency ?? "USD",
          dot_number: row.dot_number,
          mc_number: row.mc_number,
          fleet_size: row.fleet_size,
          phone: normalizeInternationalPhone(row.phone) ?? row.phone,
          email: row.email,
          website: row.website,
          address_line1: row.address_line1,
          city: row.city,
          state: row.state,
          zip: row.zip,
          owner_name: row.owner_name,
          currently_hiring: row.currently_hiring,
          has_internal_recruiter: row.has_internal_recruiter,
          outsources_recruiting: row.outsources_recruiting,
          notes: row.notes,
          source: "import",
          lead_import_id: parsedId.data,
        })
        .select("id")
        .single();

      if (insertError) {
        const limitMessage = parseDatabaseLimitError(insertError.message);
        errors.push({
          row: rowNumber,
          type: "database",
          message: limitMessage ?? "Couldn't save this row.",
        });
        continue;
      }

      imported++;
      if (ins?.id) insertedIds.push(ins.id);
      if (dotKey) dotSeen.add(dotKey);
      if (nameStateKey) nameStateSeen.add(nameStateKey);
    }
  } else {
    const mapRec = (mappingInput ?? {}) as Record<string, string | null | undefined>;
    const cell = (raw: Record<string, string>, key: string): string | null => {
      const col = mapRec[key];
      if (!col) return null;
      const v = raw[col]?.trim();
      return v ? v : null;
    };

    if (entityType === "individual_customers" || entityType === "contacts") {
      const [{ data: existingContacts }, { data: companies }] = await Promise.all([
        supabase
          .from("contacts")
          .select("email, first_name, last_name")
          .eq("user_id", user.id)
          .eq("is_active", true),
        supabase
          .from("companies")
          .select("id, name")
          .eq("user_id", user.id)
          .eq("is_active", true),
      ]);

      const emailSeen = new Set(
        (existingContacts ?? []).map((c) => c.email?.trim().toLowerCase()).filter(Boolean)
      );
      const nameSeen = new Set(
        (existingContacts ?? []).map((c) =>
          `${c.first_name.trim().toLowerCase()}|${(c.last_name ?? "").trim().toLowerCase()}`
        )
      );
      const companyByName = new Map(
        (companies ?? []).map((c) => [c.name.trim().toLowerCase(), c.id])
      );

      for (let i = 0; i < rawRows.length; i++) {
        const rowNumber = i + 2;
        const raw = rawRows[i];
        if (!raw) continue;

        const firstName = cell(raw, "first_name");
        const lastName = cell(raw, "last_name");
        const email = cell(raw, "email");
        if (!firstName) {
          errors.push({ row: rowNumber, type: "validation", message: "First name is required" });
          continue;
        }
        if (email && !z.string().email().safeParse(email).success) {
          errors.push({ row: rowNumber, type: "validation", message: "Invalid email address" });
          continue;
        }

        const emKey = email?.toLowerCase();
        const nmKey = `${firstName.toLowerCase()}|${(lastName ?? "").toLowerCase()}`;
        if ((emKey && emailSeen.has(emKey)) || nameSeen.has(nmKey)) {
          skipped++;
          errors.push({
            row: rowNumber,
            type: "duplicate",
            message: `${firstName} ${lastName ?? ""} already exists`,
          });
          continue;
        }

        const compName = cell(raw, "company_name");
        const primaryCompanyId = compName ? (companyByName.get(compName.toLowerCase()) ?? null) : null;

        const { data: ins, error: insertError } = await supabase
          .from("contacts")
          .insert({
            user_id: user.id,
            first_name: firstName,
            last_name: lastName,
            title: cell(raw, "title"),
            email,
            phone: normalizeInternationalPhone(cell(raw, "phone")),
            city: cell(raw, "city"),
            country: cell(raw, "country"),
            preferred_currency: normalizeCurrencyCode(cell(raw, "preferred_currency"), "USD"),
            notes: cell(raw, "notes"),
            customer_kind:
              entityType === "individual_customers" ? "individual_customer" : "contact",
            primary_company_id: primaryCompanyId,
            source: "import",
          })
          .select("id")
          .single();

        if (insertError) {
          const limitMessage = parseDatabaseLimitError(insertError.message);
          errors.push({
            row: rowNumber,
            type: "database",
            message: limitMessage ?? "Couldn't save this row.",
          });
          continue;
        }

        imported++;
        if (ins?.id) insertedIds.push(ins.id);
        if (emKey) emailSeen.add(emKey);
        nameSeen.add(nmKey);
      }
    } else if (entityType === "catalog_items") {
      const { data: existingItems } = await supabase
        .from("catalog_items")
        .select("name, sku")
        .eq("user_id", user.id)
        .eq("is_active", true);

      const namesSeen = new Set((existingItems ?? []).map((x) => x.name.trim().toLowerCase()));
      const skuSeen = new Set(
        (existingItems ?? []).map((x) => x.sku?.trim().toLowerCase()).filter(Boolean)
      );

      for (let i = 0; i < rawRows.length; i++) {
        const rowNumber = i + 2;
        const raw = rawRows[i];
        if (!raw) continue;

        const name = cell(raw, "name");
        if (!name) {
          errors.push({ row: rowNumber, type: "validation", message: "Item name is required" });
          continue;
        }
        const sku = cell(raw, "sku");
        if (namesSeen.has(name.toLowerCase()) || (sku && skuSeen.has(sku.toLowerCase()))) {
          skipped++;
          errors.push({ row: rowNumber, type: "duplicate", message: `"${name}" already exists` });
          continue;
        }

        const priceRaw = cell(raw, "unit_price")?.replace(/,/g, "") ?? "0";
        const priceNum = Number(priceRaw);
        if (Number.isNaN(priceNum) || priceNum < 0) {
          errors.push({ row: rowNumber, type: "validation", message: "Unit price must be a non-negative number" });
          continue;
        }

        const rawType = (cell(raw, "item_type") ?? "service").toLowerCase();
        const itemType = ["product", "service", "subscription", "retainer", "bundle"].includes(rawType)
          ? rawType
          : "service";
        const rawInterval = (cell(raw, "billing_interval") ?? "one_time").toLowerCase();
        const billingInterval = ["one_time", "monthly", "quarterly", "annual", "custom"].includes(rawInterval)
          ? rawInterval
          : "one_time";

        const { data: ins, error: insertError } = await supabase
          .from("catalog_items")
          .insert({
            user_id: user.id,
            name,
            item_type: itemType,
            category: cell(raw, "category"),
            sku,
            unit_price: priceNum,
            currency: normalizeCurrencyCode(cell(raw, "currency"), "USD"),
            billing_interval: billingInterval,
            description: cell(raw, "description"),
          })
          .select("id")
          .single();

        if (insertError) {
          errors.push({ row: rowNumber, type: "database", message: "Couldn't save catalog item." });
          continue;
        }
        imported++;
        if (ins?.id) insertedIds.push(ins.id);
        namesSeen.add(name.toLowerCase());
        if (sku) skuSeen.add(sku.toLowerCase());
      }
    } else if (entityType === "deals") {
      await supabase.rpc("provision_default_pipeline", { p_user_id: user.id });
      const [{ data: pipelines }, { data: companies }] = await Promise.all([
        supabase
          .from("sales_pipelines")
          .select("id, default_currency")
          .eq("user_id", user.id)
          .eq("is_active", true)
          .order("sort_order", { ascending: true }),
        supabase
          .from("companies")
          .select("id, name")
          .eq("user_id", user.id)
          .eq("is_active", true),
      ]);

      const defaultPipeline = pipelines?.[0];
      if (!defaultPipeline) {
        await releaseImport();
        return fail("Create a pipeline before importing deals.", "VALIDATION_ERROR");
      }

      const { data: stages } = await supabase
        .from("pipeline_stages")
        .select("id, name, default_probability, is_won, is_lost")
        .eq("pipeline_id", defaultPipeline.id)
        .order("sort_order", { ascending: true });

      const firstStage = stages?.[0];
      if (!firstStage) {
        await releaseImport();
        return fail("Pipeline has no stages.", "VALIDATION_ERROR");
      }

      const stageByName = new Map(
        (stages ?? []).map((s) => [s.name.trim().toLowerCase(), s])
      );
      const companyByName = new Map(
        (companies ?? []).map((c) => [c.name.trim().toLowerCase(), c.id])
      );

      for (let i = 0; i < rawRows.length; i++) {
        const rowNumber = i + 2;
        const raw = rawRows[i];
        if (!raw) continue;

        const title = cell(raw, "title");
        if (!title) {
          errors.push({ row: rowNumber, type: "validation", message: "Deal title is required" });
          continue;
        }

        const amtRaw = cell(raw, "amount")?.replace(/,/g, "") ?? "0";
        const amtNum = Number(amtRaw);
        if (Number.isNaN(amtNum) || amtNum < 0) {
          errors.push({ row: rowNumber, type: "validation", message: "Deal amount must be numeric" });
          continue;
        }

        const stName = cell(raw, "stage_name")?.toLowerCase();
        const targetStage = (stName ? stageByName.get(stName) : undefined) ?? firstStage;
        const compName = cell(raw, "company_name")?.toLowerCase();
        const companyId = compName ? (companyByName.get(compName) ?? null) : null;

        const status = targetStage.is_won ? "won" : targetStage.is_lost ? "lost" : "open";
        const { data: ins, error: insertError } = await supabase
          .from("deals")
          .insert({
            user_id: user.id,
            pipeline_id: defaultPipeline.id,
            stage_id: targetStage.id,
            company_id: companyId,
            title,
            amount: amtNum,
            currency: normalizeCurrencyCode(
              cell(raw, "currency"),
              defaultPipeline.default_currency
            ),
            probability: targetStage.default_probability,
            status,
            expected_close_date: cell(raw, "expected_close_date"),
            next_step: cell(raw, "next_step"),
          })
          .select("id")
          .single();

        if (insertError) {
          errors.push({ row: rowNumber, type: "database", message: "Couldn't save deal." });
          continue;
        }
        imported++;
        if (ins?.id) insertedIds.push(ins.id);
      }
    }
  }

  const errorCount = errors.filter((e) => e.type !== "duplicate").length;

  await supabase
    .from("lead_imports")
    .update({
      status: "completed",
      imported_count: imported,
      skipped_count: skipped,
      error_count: errorCount,
      errors,
      column_mapping: {
        ...(typeof mappingInput === "object" && mappingInput ? (mappingInput as Record<string, Json>) : {}),
        _importedIds: insertedIds,
      } as Json,
      completed_at: new Date().toISOString(),
    })
    .eq("id", parsedId.data)
    .eq("user_id", user.id);

  revalidatePath("/companies");
  revalidatePath("/companies/import");
  revalidatePath("/customers");
  revalidatePath("/deals");
  revalidatePath("/catalog");
  revalidatePath("/dashboard");
  revalidatePath("/leads");
  revalidatePath("/contacts");
  revalidatePath("/relationships");
  revalidatePath("/search");

  return ok({ imported, skipped, errors });
}

export async function rollbackImport(importId: string): Promise<ActionResult<{ reverted: number }>> {
  const parsedId = importIdSchema.safeParse(importId);
  if (!parsedId.success) {
    return fail("Invalid import id", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const gate = await requireFeatureEntitlement(supabase, user.id, "bulk_csv_import");
  if (!gate.allowed) {
    return fail(gate.error, "PLAN_UPGRADE_REQUIRED");
  }

  const { data: importRec } = await supabase
    .from("lead_imports")
    .select("entity_type, column_mapping")
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .maybeSingle();

  const entityType = parseEntityType(importRec?.entity_type);
  const metaMap =
    importRec?.column_mapping && typeof importRec.column_mapping === "object"
      ? (importRec.column_mapping as Record<string, unknown>)
      : null;
  const trackedIds = Array.isArray(metaMap?._importedIds)
    ? (metaMap!._importedIds as string[])
    : [];

  let reverted = 0;
  if (entityType === "companies") {
    const { data, error } = await supabase
      .from("companies")
      .update({ is_active: false })
      .eq("lead_import_id", parsedId.data)
      .eq("user_id", user.id)
      .eq("is_active", true)
      .select("id");
    if (error) return fail("Couldn't roll back the import. Try again.", "DATABASE_ERROR");
    reverted = data?.length ?? 0;
  } else if (trackedIds.length > 0) {
    const table =
      entityType === "deals"
        ? "deals"
        : entityType === "catalog_items"
          ? "catalog_items"
          : "contacts";
    const { data, error } = await supabase
      .from(table)
      .update({ is_active: false })
      .eq("user_id", user.id)
      .in("id", trackedIds)
      .select("id");
    if (error) return fail("Couldn't roll back the import. Try again.", "DATABASE_ERROR");
    reverted = data?.length ?? 0;
  }

  revalidatePath("/companies");
  revalidatePath("/companies/import");
  revalidatePath("/customers");
  revalidatePath("/deals");
  revalidatePath("/catalog");
  revalidatePath("/dashboard");
  revalidatePath("/leads");
  revalidatePath("/contacts");
  revalidatePath("/relationships");
  revalidatePath("/search");

  return ok({ reverted });
}
