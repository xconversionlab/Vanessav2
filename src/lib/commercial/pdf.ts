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
  country?: string | null;
  preparedOn?: string | null;
  timeZone?: string | null;
}

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 40;
const CONTENT_BOTTOM = 72;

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

function formatQty(value: number): string {
  if (!Number.isFinite(value)) return "0";
  const rounded = Math.round(value * 1000) / 1000;
  return String(rounded);
}

function wrap(value: string, width: number): string[] {
  const clean = ascii(value).replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const piece = word.length > width ? word.slice(0, width) : word;
    const next = current ? `${current} ${piece}` : piece;
    if (next.length > width && current) {
      lines.push(current);
      current = piece;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function fill(r: number, g: number, b: number, x: number, y: number, w: number, h: number): string {
  return `${r} ${g} ${b} rg\n${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re\nf\n`;
}

function text(
  font: "F1" | "F2",
  size: number,
  x: number,
  y: number,
  value: string,
  color = "0.11 0.13 0.16"
): string {
  const safe = pdfEscape(value);
  if (!safe) return "";
  return `${color} rg\nBT\n/${font} ${size} Tf\n1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm\n(${safe}) Tj\nET\n`;
}

function baseline(top: number, size: number): number {
  return PAGE_H - top - size;
}

interface PageBuf {
  cmds: string[];
}

export function buildProposalPdf(quote: PdfQuote): Uint8Array {
  const pages: PageBuf[] = [];
  let page: PageBuf = { cmds: [] };
  let top = 0;

  function startPage() {
    page = { cmds: [] };
    pages.push(page);
    const seller = (quote.sellerName || "Quotation").slice(0, 64);
    page.cmds.push(fill(0.07, 0.15, 0.24, 0, PAGE_H - 58, PAGE_W, 58));
    page.cmds.push(text("F2", 16, MARGIN, baseline(22, 16), seller, "1 1 1"));
    page.cmds.push(text("F1", 9, MARGIN, baseline(42, 9), "Quotation", "0.78 0.84 0.9"));
    page.cmds.push(text("F2", 10, PAGE_W - MARGIN - 120, baseline(28, 10), quote.number.slice(0, 24), "1 1 1"));
    top = 78;
  }

  function ensure(height: number) {
    if (pages.length === 0) startPage();
    if (top + height > PAGE_H - CONTENT_BOTTOM) startPage();
  }

  function write(font: "F1" | "F2", size: number, x: number, value: string, color?: string) {
    page.cmds.push(text(font, size, x, baseline(top, size), value, color));
  }

  startPage();
  ensure(78);
  write("F2", 18, MARGIN, quote.title.slice(0, 80));
  top += 26;
  const meta = [
    `Status: ${quote.status}`,
    quote.validUntil ? `Valid until: ${quote.validUntil}` : "No valid-until date saved",
    quote.clientName ? `Client: ${quote.clientName}` : "Client name not saved",
    quote.country ? `Seller country on file: ${quote.country}` : "",
    quote.preparedOn ? `Prepared: ${quote.preparedOn}${quote.timeZone ? ` (${quote.timeZone})` : ""}` : "",
  ].filter(Boolean);
  for (const line of meta) {
    ensure(14);
    write("F1", 10, MARGIN, line.slice(0, 110), "0.28 0.32 0.38");
    top += 14;
  }
  top += 10;

  const lineSum = quote.lines.reduce((sum, line) => sum + Math.round(line.lineCents), 0);
  const totalsMatch = lineSum === Math.round(quote.subtotalCents);

  function tableHeader() {
    ensure(22);
    page.cmds.push(fill(0.93, 0.94, 0.96, MARGIN, baseline(top, 16) - 4, PAGE_W - MARGIN * 2, 18));
    page.cmds.push(text("F2", 8, MARGIN + 4, baseline(top, 8), "Description", "0.2 0.24 0.3"));
    page.cmds.push(text("F2", 8, 330, baseline(top, 8), "Qty", "0.2 0.24 0.3"));
    page.cmds.push(text("F2", 8, 390, baseline(top, 8), "Unit", "0.2 0.24 0.3"));
    page.cmds.push(text("F2", 8, 480, baseline(top, 8), "Amount", "0.2 0.24 0.3"));
    top += 22;
  }

  tableHeader();
  if (quote.lines.length === 0) {
    ensure(16);
    write("F1", 10, MARGIN, "No lines saved on this quotation.", "0.4 0.2 0.2");
    top += 16;
  }
  for (const line of quote.lines) {
    const wrapped = wrap(line.description, 42);
    const rowLines = wrapped.length > 0 ? wrapped : ["Item"];
    const rowHeight = rowLines.length * 12 + 8;
    if (top + rowHeight > PAGE_H - CONTENT_BOTTOM) {
      startPage();
      tableHeader();
    }
    rowLines.forEach((part, index) => {
      page.cmds.push(text("F1", 9, MARGIN + 4, baseline(top, 9), part));
      if (index === 0) {
        page.cmds.push(text("F1", 9, 330, baseline(top, 9), formatQty(line.quantity)));
        page.cmds.push(text("F1", 9, 390, baseline(top, 9), money(line.unitPriceCents, quote.currency)));
        page.cmds.push(text("F1", 9, 480, baseline(top, 9), money(line.lineCents, quote.currency)));
      }
      top += 12;
    });
    top += 6;
    page.cmds.push(`0.82 0.84 0.88 RG\n0.4 w\n${MARGIN} ${(PAGE_H - top).toFixed(2)} m ${(PAGE_W - MARGIN).toFixed(2)} ${(PAGE_H - top).toFixed(2)} l S\n`);
  }

  top += 8;
  const totals = [
    `Subtotal: ${money(quote.subtotalCents, quote.currency)}`,
    `Discount: ${money(quote.discountCents, quote.currency)}`,
    `Tax (${quote.taxRate}%): ${money(quote.taxCents, quote.currency)}`,
    `Total: ${money(quote.totalCents, quote.currency)}`,
  ];
  ensure(totals.length * 14 + 8);
  page.cmds.push(fill(0.96, 0.97, 0.98, 320, baseline(top, totals.length * 14) - 8, PAGE_W - MARGIN - 320, totals.length * 14 + 12));
  for (const row of totals) {
    const font = row.startsWith("Total") ? "F2" : "F1";
    page.cmds.push(text(font, 10, 332, baseline(top, 10), row));
    top += 14;
  }
  if (!totalsMatch) {
    ensure(28);
    write("F1", 8, MARGIN, "Saved line amounts do not add up to the saved subtotal. The totals above are the stored quotation totals.", "0.45 0.2 0.15");
    top += 14;
  }

  const noteLines = wrap(quote.notes ? `Notes: ${quote.notes}` : "", 100);
  for (const line of noteLines) {
    ensure(14);
    write("F1", 9, MARGIN, line, "0.28 0.32 0.38");
    top += 12;
  }

  startPage();
  ensure(24);
  write("F2", 16, MARGIN, "Terms");
  top += 28;
  const terms = [
    "This document is the quotation record stored in Vanessa, laid out for sending.",
    "Accepting it on the client link records that decision on the quotation.",
    "Acceptance does not mark the linked deal as won.",
    "It is not a certified electronic signature.",
    "Vanessa does not collect payment on this document.",
    `Amounts are in ${quote.currency}. They are not converted from another currency.`,
    quote.validUntil
      ? `The saved valid-until date is ${quote.validUntil}, read in the workspace timezone when the client responds.`
      : "No valid-until date is saved, so the client link does not expire on a date.",
    "Characters outside basic Latin are replaced with a question mark in this PDF.",
    "The on-screen client link is the accessible copy. This PDF is not a tagged accessible file.",
  ];
  for (const paragraph of terms) {
    for (const line of wrap(paragraph, 96)) {
      ensure(14);
      write("F1", 10, MARGIN, line);
      top += 13;
    }
    top += 6;
  }

  const pageCount = pages.length;
  pages.forEach((item, index) => {
    const footerY = 36;
    item.cmds.push(fill(0.07, 0.15, 0.24, 0, 0, PAGE_W, 28));
    item.cmds.push(
      text("F1", 8, MARGIN, footerY - 18, `${quote.sellerName || "Quotation"} · ${quote.number}`.slice(0, 80), "1 1 1")
    );
    item.cmds.push(text("F1", 8, PAGE_W - MARGIN - 70, footerY - 18, `Page ${index + 1} of ${pageCount}`, "1 1 1"));
  });

  const fonts = [
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
  ];
  const objects: string[] = [];
  const pageObjectIds: number[] = [];
  let nextId = 5;
  const pagePairs = pages.map((item) => {
    const content = item.cmds.join("");
    const contentId = nextId;
    const pageId = nextId + 1;
    nextId += 2;
    pageObjectIds.push(pageId);
    return { contentId, pageId, content };
  });
  objects.push("<< /Type /Catalog /Pages 2 0 R >>");
  objects.push(
    `<< /Type /Pages /Count ${pagePairs.length} /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(" ")}] >>`
  );
  objects.push(fonts[0]!);
  objects.push(fonts[1]!);
  for (const pair of pagePairs) {
    objects.push(`<< /Length ${Buffer.byteLength(pair.content)} >>\nstream\n${pair.content}\nendstream`);
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Contents ${pair.contentId} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> >>`
    );
  }

  let body = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(body));
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefAt = Buffer.byteLength(body);
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) xref += `${String(offset).padStart(10, "0")} 00000 n \n`;
  body += xref;
  body += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF`;
  return new Uint8Array(Buffer.from(body, "utf8"));
}
