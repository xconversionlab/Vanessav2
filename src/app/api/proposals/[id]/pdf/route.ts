import { NextResponse } from "next/server";
import { getProposal } from "@/actions/proposals";
import { buildProposalPdf } from "@/lib/commercial/pdf";
import { calendarDateInTimeZone } from "@/lib/commercial/schedule";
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
  let country: string | null = null;
  let preparedOn: string | null = null;
  let timeZone: string | null = null;
  if (auth) {
    const profile = await commercialFrom(auth.supabase, "business_profiles")
      .select("business_name,default_country,timezone")
      .eq("user_id", auth.user.id)
      .maybeSingle();
    const row = asRow<Record<string, unknown>>(profile.data);
    const name = row?.business_name;
    if (typeof name === "string" && name.trim()) sellerName = name.trim();
    if (typeof row?.default_country === "string" && row.default_country.trim()) country = row.default_country.trim();
    const zone = typeof row?.timezone === "string" && row.timezone.trim() ? row.timezone.trim() : "UTC";
    const calendar = calendarDateInTimeZone(new Date(), zone);
    preparedOn = calendar.date;
    timeZone = calendar.timeZone;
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
    country,
    preparedOn,
    timeZone,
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
  const filename = proposal.number.replace(/[^A-Za-z0-9._-]/g, "") || "quotation";
  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}