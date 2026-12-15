"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { UploadCloud, ArrowRight, CheckCircle2, AlertTriangle, ShieldCheck } from "lucide-react";
import { parseImportFile, executeImport, previewImportValidation } from "@/actions/import";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import {
  ENTITY_IMPORTABLE_FIELDS,
  IMPORT_ENTITY_LABELS,
  type ImportEntityType,
  type ParseImportResult,
  type ExecuteImportResult,
  type ImportRowError,
} from "@/types/lead-import";

type Step = "upload" | "map" | "results";

export function ImportWizard() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("upload");
  const [entityType, setEntityType] = useState<ImportEntityType>("companies");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const [parseResult, setParseResult] = useState<ParseImportResult | null>(null);
  const [mapping, setMapping] = useState<Record<string, string | null>>({});
  const [validationPreview, setValidationPreview] = useState<{
    totalRows: number;
    validCount: number;
    invalidCount: number;
    errors: ImportRowError[];
  } | null>(null);
  const [executeResult, setExecuteResult] = useState<ExecuteImportResult | null>(null);

  const activeFields = ENTITY_IMPORTABLE_FIELDS[entityType];

  function handleUpload(formData: FormData) {
    setError(null);
    formData.set("entityType", entityType);
    startTransition(async () => {
      const result = await parseImportFile(formData);
      if (!result.success) {
        setError(result.error);
        return;
      }
      setParseResult(result.data);
      const targetEntity = result.data.entityType ?? entityType;
      const fields = ENTITY_IMPORTABLE_FIELDS[targetEntity];

      const autoMapping: Record<string, string | null> = {};
      for (const field of fields) {
        const match = result.data.headers.find(
          (h) =>
            h.toLowerCase().replace(/[\s_-]+/g, "") ===
            field.key.toLowerCase().replace(/[\s_-]+/g, "")
        );
        if (match) autoMapping[field.key] = match;
      }
      setMapping(autoMapping);
      setValidationPreview(null);
      setStep("map");
    });
  }

  function handleValidatePreview() {
    if (!parseResult) return;
    setError(null);
    startTransition(async () => {
      const res = await previewImportValidation(parseResult.importId, mapping, entityType);
      if (!res.success) {
        setError(res.error);
        return;
      }
      setValidationPreview(res.data);
    });
  }

  function handleExecute() {
    if (!parseResult) return;
    setError(null);
    startTransition(async () => {
      const result = await executeImport(parseResult.importId, mapping, entityType);
      if (!result.success) {
        setError(result.error);
        return;
      }
      setExecuteResult(result.data);
      setStep("results");
      router.refresh();
    });
  }

  const requiredKey = activeFields.find((f) => f.required)?.key ?? "name";

  if (step === "upload") {
    return (
      <form action={handleUpload} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="entityType" className="text-xs font-medium text-text-secondary">
            What are you importing?
          </label>
          <select
            id="entityType"
            value={entityType}
            onChange={(e) => setEntityType(e.target.value as ImportEntityType)}
            className="h-10 rounded-[8px] border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
          >
            {Object.entries(IMPORT_ENTITY_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <label
          htmlFor="file"
          className="flex cursor-pointer flex-col items-center gap-3 rounded-[8px] border-2 border-dashed border-border bg-surface p-10 text-center transition-colors hover:border-accent-primary/50"
        >
          <UploadCloud className="h-8 w-8 text-text-secondary" aria-hidden="true" />
          <div>
            <p className="text-sm font-medium text-text-primary">
              Click to choose a CSV file for {IMPORT_ENTITY_LABELS[entityType]}
            </p>
            <p className="mt-1 text-xs text-text-secondary">
              Up to 5 MB, up to 1,000 rows. UTF-8 encoded.
            </p>
          </div>
          <input id="file" name="file" type="file" accept=".csv,text/csv" required className="sr-only" />
        </label>

        <FormError message={error} />

        <Button type="submit" isLoading={isPending} className="self-start">
          Continue
        </Button>
      </form>
    );
  }

  if (step === "map" && parseResult) {
    return (
      <div className="flex flex-col gap-6">
        {parseResult.duplicateFileWarning && (
          <div className="flex items-start gap-3 rounded-[8px] border border-warning/30 bg-warning/5 p-4 text-sm text-warning">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>
              You already imported an identical file on{" "}
              {new Date(parseResult.duplicateFileWarning.importedAt).toLocaleDateString()}{" "}
              ({parseResult.duplicateFileWarning.importedCount} records). Matching rows will be skipped safely.
            </p>
          </div>
        )}

        <div>
          <h2 className="mb-1 text-sm font-semibold text-text-primary">
            Map columns for {IMPORT_ENTITY_LABELS[entityType]}
          </h2>
          <p className="mb-4 text-sm text-text-secondary">
            {parseResult.totalRows} rows found. Match each field to a column from your CSV, then validate or import.
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            {activeFields.map((field) => (
              <div key={field.key} className="flex flex-col gap-1.5">
                <label className="text-sm text-text-primary" htmlFor={`map-${field.key}`}>
                  {field.label}
                  {field.required && <span className="text-danger"> *</span>}
                </label>
                <select
                  id={`map-${field.key}`}
                  value={mapping[field.key] ?? ""}
                  onChange={(e) => {
                    setMapping((prev) => ({ ...prev, [field.key]: e.target.value || null }));
                    setValidationPreview(null);
                  }}
                  className="h-10 rounded-[8px] border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
                >
                  <option value="">Don&apos;t import</option>
                  {parseResult.headers.map((header) => (
                    <option key={header} value={header}>
                      {header}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>

        {validationPreview && (
          <div className="rounded-[8px] border border-border bg-background p-4 text-xs">
            <p className="flex items-center gap-2 font-semibold text-text-primary">
              <ShieldCheck className="h-4 w-4 text-[#246344]" aria-hidden="true" />
              Validation Check: {validationPreview.validCount} valid · {validationPreview.invalidCount} need attention
            </p>
            {validationPreview.errors.length > 0 && (
              <ul className="mt-2 max-h-40 list-disc space-y-1 overflow-y-auto pl-4 text-danger">
                {validationPreview.errors.map((err, i) => (
                  <li key={i}>
                    Row {err.row}: {err.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {parseResult.preview.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-semibold text-text-primary">Preview</h3>
            <div className="overflow-x-auto rounded-[8px] border border-border">
              <table className="w-full text-left text-sm">
                <thead className="bg-surface-elevated text-text-secondary">
                  <tr>
                    {parseResult.headers.map((h) => (
                      <th key={h} className="whitespace-nowrap px-3 py-2 font-medium">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {parseResult.preview.slice(0, 5).map((row, i) => (
                    <tr key={i} className="border-t border-border">
                      {parseResult.headers.map((h) => (
                        <td key={h} className="whitespace-nowrap px-3 py-2 text-text-primary">
                          {row[h] ?? ""}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <FormError message={error} />

        <div className="flex flex-wrap gap-3">
          <Button
            type="button"
            variant="secondary"
            onClick={handleValidatePreview}
            disabled={isPending || !mapping[requiredKey]}
          >
            Validate rows first
          </Button>
          <Button
            onClick={handleExecute}
            isLoading={isPending}
            disabled={!mapping[requiredKey]}
          >
            Import {parseResult.totalRows} rows
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button variant="secondary" onClick={() => setStep("upload")} disabled={isPending}>
            Start over
          </Button>
        </div>
      </div>
    );
  }

  if (step === "results" && executeResult) {
    const hasIssues = executeResult.errors.length > 0;
    const destMap: Record<ImportEntityType, string> = {
      companies: "/companies",
      individual_customers: "/customers",
      contacts: "/contacts",
      deals: "/deals",
      catalog_items: "/catalog",
    };

    return (
      <div className="flex flex-col gap-6">
        <div className="flex items-center gap-3 rounded-[8px] border border-success/30 bg-success/5 p-4">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-success" aria-hidden="true" />
          <div>
            <p className="text-sm font-medium text-text-primary">
              Imported {executeResult.imported} {IMPORT_ENTITY_LABELS[entityType].toLowerCase()}
            </p>
            <p className="text-sm text-text-secondary">
              {executeResult.skipped} skipped as duplicates ·{" "}
              {executeResult.errors.filter((e) => e.type !== "duplicate").length} failed
            </p>
          </div>
        </div>

        {hasIssues && (
          <div>
            <h3 className="mb-2 text-sm font-semibold text-text-primary">Row details</h3>
            <div className="max-h-80 overflow-y-auto rounded-[8px] border border-border">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-surface-elevated text-text-secondary">
                  <tr>
                    <th className="px-3 py-2 font-medium">Row</th>
                    <th className="px-3 py-2 font-medium">Type</th>
                    <th className="px-3 py-2 font-medium">Message</th>
                  </tr>
                </thead>
                <tbody>
                  {executeResult.errors.map((e, i) => (
                    <tr key={i} className="border-t border-border">
                      <td className="px-3 py-2 text-text-primary">{e.row}</td>
                      <td className="px-3 py-2 text-text-secondary">{e.type}</td>
                      <td className="px-3 py-2 text-text-primary">{e.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="flex gap-3">
          <Button onClick={() => router.push(destMap[entityType])}>
            View {IMPORT_ENTITY_LABELS[entityType]}
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              setStep("upload");
              setParseResult(null);
              setExecuteResult(null);
              setMapping({});
              setValidationPreview(null);
            }}
          >
            Import another file
          </Button>
        </div>
      </div>
    );
  }

  return null;
}
