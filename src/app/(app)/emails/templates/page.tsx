import type { Metadata } from "next";
import { getEmailTemplates } from "@/actions/email";
import { TemplateManager } from "@/components/email/template-manager";

export const metadata: Metadata = { title: "Email templates — Vanessa" };

export default async function EmailTemplatesPage() {
  const result = await getEmailTemplates();
  if (!result.success) {
    return (
      <div role="alert" className="mx-auto max-w-5xl px-4 py-8 text-sm text-danger">
        {result.error}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-6">
      <h1 className="mb-6 text-xl font-bold text-text-primary">Email templates</h1>
      <TemplateManager templates={result.data} />
    </div>
  );
}
