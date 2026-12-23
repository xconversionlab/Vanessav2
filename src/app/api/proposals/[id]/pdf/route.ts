import { NextResponse } from "next/server";
import { getProposal } from "@/actions/proposals";
import { buildProposalPdf } from "@/lib/commercial/pdf";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { commercialFrom, asRow } from "@/lib/commercial/db";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const result = await getProposal(id);
  if (!result.success) {
    return NextResponse.json({ error: result.error }, { status: result.code === "NOT_FOUND" ? 404 : 400 });
  }
  const auth = await requireAuthenticatedUser();
  let sellerName = "Quotation";
  if (auth) {
    const profile = await commercialFrom(auth.supabase, "business_profiles")
      .select("business_name")
      .eq("user_id", auth.user.id)
      .maybeSingle();
    const name = asRow<Record<string, unknown>>(profile.data)?.business_name;
    if (typeof name === "string" && name.trim()) sellerName = name.trim();
  }
  const { proposal, lines } = result.data;
  const bytes = buildProposalPdf({
    sellerName,
    number: proposal.number,
    title: proposal.title,
    status: proposal.status,
    currency: proposal.currency,
    validUntil: proposal.valid_until,
    clientName: proposal.client_name,
    notes: proposal.notes,
    lines: lines.map((line) => ({
      description: line.description,
      quantity: line.quantity,
      unitPriceCents: line.unit_price_cents,
      lineCents: line.line_cents,
    })),
    subtotalCents: proposal.subtotal_cents,
    discountCents: proposal.discount_cents,
    taxCents: proposal.tax_cents,
    taxRate: proposal.tax_rate,
    totalCents: proposal.total_cents,
  });
  const body = new Uint8Array(bytes.byteLength);
  body.set(bytes);
  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${proposal.number}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
