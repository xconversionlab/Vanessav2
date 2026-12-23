export interface PdfQuoteLine {
  description: string;
  quantity: number;
  unitPriceCents: number;
  lineCents: number;
}

export interface PdfQuote {
  sellerName: string;
  number: string;
  title: string;
  status: string;
  currency: string;
  validUntil: string | null;
  clientName: string | null;
  notes: string | null;
  lines: PdfQuoteLine[];
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  taxRate: number;
  totalCents: number;
}

function ascii(value: string): string {
  return value.replace(/[^\x20-\x7E]/g, "?");
}

function pdfEscape(value: string): string {
  return ascii(value).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function money(cents: number, currency: string): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.round(cents));
  return `${sign}${currency} ${(abs / 100).toFixed(2)}`;
}

function wrap(value: string, width: number): string[] {
  const clean = ascii(value).replace(/\s+/g, " ").trim();
  if (!clean) return [""];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > width && current) {
      lines.push(current);
      current = word.slice(0, width);
    } else {
      current = next.slice(0, width);
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function buildProposalPdf(quote: PdfQuote): Uint8Array {
  const rows = [
    quote.sellerName || "Quotation",
    `${quote.number} — ${quote.title}`,
    `Status: ${quote.status}`,
    quote.validUntil ? `Valid until: ${quote.validUntil}` : "No expiry date set",
    quote.clientName ? `Client name on file: ${quote.clientName}` : "",
    "",
    "Description | Qty | Unit | Amount",
    ...quote.lines.flatMap((line) =>
      wrap(
        `${line.description} | ${line.quantity} | ${money(line.unitPriceCents, quote.currency)} | ${money(line.lineCents, quote.currency)}`,
        90
      )
    ),
    "",
    `Subtotal: ${money(quote.subtotalCents, quote.currency)}`,
    `Discount: ${money(quote.discountCents, quote.currency)}`,
    `Tax (${quote.taxRate}%): ${money(quote.taxCents, quote.currency)}`,
    `Total: ${money(quote.totalCents, quote.currency)}`,
    "",
    "Accepting this quotation in Vanessa records the client's decision on the linked deal.",
    "It does not mark the deal won and it is not a certified electronic signature.",
    quote.notes ? `Notes: ${quote.notes}` : "",
  ];
  const wrapped = rows.flatMap((row) => (row === "" ? [""] : wrap(row, 90))).slice(0, 48);
  const commands = ["BT", "/F1 11 Tf", "40 760 Td"];
  wrapped.forEach((line, index) => {
    if (index > 0) commands.push("0 -14 Td");
    commands.push(`(${pdfEscape(line)}) Tj`);
  });
  commands.push("ET");
  const content = commands.join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 5 0 R /Resources << /Font << /F1 4 0 R >> >> >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(content)} >> stream\n${content}\nendstream`,
  ];
  let body = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(body));
    body += `${index + 1} 0 obj ${object} endobj\n`;
  });
  const xrefAt = Buffer.byteLength(body);
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) xref += `${String(offset).padStart(10, "0")} 00000 n \n`;
  body += xref;
  body += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF`;
  return new Uint8Array(Buffer.from(body, "utf8"));
}
