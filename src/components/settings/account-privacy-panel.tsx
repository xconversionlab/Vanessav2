"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Download, ShieldCheck, Trash2 } from "lucide-react";
import { deleteMyAccount } from "@/actions/account";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormError } from "@/components/ui/form-error";

export function AccountPrivacyPanel({
  userEmail,
  workspaceName,
  planName,
}: {
  userEmail: string;
  workspaceName: string;
  planName: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function handleExport() {
    setExportError(null);
    setIsExporting(true);
    try {
      const response = await fetch("/api/account/export", {
        method: "GET",
        credentials: "same-origin",
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        setExportError(body?.error ?? "Unable to export workspace archive right now.");
        return;
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `vanessa-workspace-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      setExportError("Network error while exporting your workspace archive.");
    } finally {
      setIsExporting(false);
    }
  }

  function handleDeleteAccount(e: React.FormEvent) {
    e.preventDefault();
    setDeleteError(null);
    startTransition(async () => {
      const res = await deleteMyAccount(confirmation);
      if (!res.success) {
        setDeleteError(res.error);
        return;
      }
      router.replace("/login");
      router.refresh();
    });
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 md:px-6">
      <header className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent-primary">
          Privacy &amp; Data Rights
        </p>
        <h1 className="font-serif text-3xl font-semibold text-text-primary">
          Account Export &amp; Deletion
        </h1>
        <p className="text-sm text-text-secondary">
          Signed in as <span className="font-medium text-text-primary">{userEmail}</span> ·{" "}
          <span>{workspaceName}</span> · <span>{planName} plan</span>
        </p>
      </header>

      <section className="rounded-[20px] border border-border bg-surface p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E1ECFF] text-[#1B438F]">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-serif text-xl font-semibold text-text-primary">
              Export all workspace records
            </h2>
            <p className="mt-1 text-sm text-text-secondary">
              Download a sanitized JSON archive of your companies, contacts, deals, tasks,
              interactions, emails, playbooks, and business profile. Included free on every plan.
            </p>
          </div>
        </div>

        {exportError && <FormError message={exportError} />}

        <div className="flex justify-end">
          <Button
            type="button"
            variant="secondary"
            disabled={isExporting}
            onClick={handleExport}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {isExporting ? "Preparing archive..." : "Download JSON archive"}
          </Button>
        </div>
      </section>

      <section className="rounded-[20px] border border-[#DC4545]/30 bg-surface p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEECEC] text-[#DC4545]">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-serif text-xl font-semibold text-[#DC4545]">
              Permanently delete account
            </h2>
            <p className="mt-1 text-sm text-text-secondary">
              This permanently removes your login credentials and deletes CRM records owned solely by
              your account. Download an export archive above before continuing.
            </p>
          </div>
        </div>

        <form onSubmit={handleDeleteAccount} className="space-y-4 border-t border-border pt-4">
          <div>
            <Label htmlFor="deleteConfirm">
              Type <span className="font-mono font-semibold text-[#DC4545]">DELETE</span> to confirm
            </Label>
            <Input
              id="deleteConfirm"
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
              placeholder="DELETE"
              autoComplete="off"
              className="mt-1.5 max-w-xs font-mono"
            />
          </div>

          {deleteError && <FormError message={deleteError} />}

          <div className="flex justify-end">
            <Button
              type="submit"
              disabled={isPending || confirmation.trim() !== "DELETE"}
              className="bg-[#DC4545] text-white hover:bg-[#B83232]"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {isPending ? "Deleting account..." : "Delete my account"}
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}
