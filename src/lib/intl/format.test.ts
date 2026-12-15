import { describe, expect, it } from "vitest";
import {
  aggregateAmountsByCurrency,
  buildSanitizedCsv,
  formatDateRegional,
  formatMoney,
  normalizeCurrencyCode,
  normalizeInternationalPhone,
  sanitizeCsvCell,
} from "./format";

describe("International formatting, multi-currency aggregation, and CSV sanitization", () => {
  it("never sums disparate ISO currencies together and computes per-currency totals + weighted forecasts", () => {
    const subtotals = aggregateAmountsByCurrency([
      { amount: 10000, currency: "USD", probability: 50 },
      { amount: 5000, currency: "usd", probability: 100 },
      { amount: 8000, currency: "EUR", probability: 25 },
      { amount: 150000, currency: "INR", probability: 50 },
    ]);

    expect(subtotals).toHaveLength(3);

    const inr = subtotals.find((s) => s.currency === "INR");
    const usd = subtotals.find((s) => s.currency === "USD");
    const eur = subtotals.find((s) => s.currency === "EUR");

    expect(inr?.total).toBe(150000);
    expect(inr?.weightedTotal).toBe(75000);
    expect(inr?.count).toBe(1);

    expect(usd?.total).toBe(15000);
    expect(usd?.weightedTotal).toBe(10000);
    expect(usd?.count).toBe(2);

    expect(eur?.total).toBe(8000);
    expect(eur?.weightedTotal).toBe(2000);
    expect(eur?.count).toBe(1);
  });

  it("formats global currencies cleanly including zero-decimal currencies like JPY", () => {
    expect(normalizeCurrencyCode("gbp")).toBe("GBP");
    expect(normalizeCurrencyCode("invalid", "EUR")).toBe("EUR");

    expect(formatMoney(12500, "USD")).toContain("$12,500");
    expect(formatMoney(4200.5, "EUR")).toContain("4,200.50");
    expect(formatMoney(95000, "JPY")).toBe("¥95,000");
  });

  it("formats dates regionally across supported preferences and timezones", () => {
    const iso = "2026-07-04T15:30:00.000Z";
    expect(formatDateRegional(iso, "YYYY-MM-DD", "UTC")).toBe("2026-07-04");
    expect(formatDateRegional(iso, "DD/MM/YYYY", "UTC")).toBe("04/07/2026");
    expect(formatDateRegional(iso, "MM/DD/YYYY", "UTC")).toBe("07/04/2026");
    expect(formatDateRegional("2026-07-04T23:30:00.000Z", "YYYY-MM-DD", "Asia/Tokyo")).toBe(
      "2026-07-05"
    );
  });

  it("preserves international E.164 phone formats cleanly", () => {
    expect(normalizeInternationalPhone("+44 20 7946 0958")).toBe("+44 20 7946 0958");
    expect(normalizeInternationalPhone("+91-98765-43210")).toBe("+91-98765-43210");
    expect(normalizeInternationalPhone("   ")).toBeNull();
  });

  it("neutralizes Excel and Google Sheets CSV formula injection vectors", () => {
    expect(sanitizeCsvCell("=CMD|'/C calc'!A0")).toBe("'=CMD|'/C calc'!A0");
    expect(sanitizeCsvCell("+SUM(A1:A5)")).toBe("'+SUM(A1:A5)");
    expect(sanitizeCsvCell("-100+20")).toBe("'-100+20");
    expect(sanitizeCsvCell("@IMPORTXML(url)")).toBe("'@IMPORTXML(url)");
    expect(sanitizeCsvCell("\t=1+1")).toBe("'\t=1+1");
    expect(sanitizeCsvCell('Acme "North", Inc.')).toBe('"Acme ""North"", Inc."');

    const csv = buildSanitizedCsv(
      ["Company", "Notes"],
      [
        ["Harbor Studio", "=HYPERLINK(\"http://evil\",\"Click\")"],
        ["Claire Dubois", "VIP client, Paris"],
      ]
    );
    expect(csv).toContain("\"'=HYPERLINK");
    expect(csv).toContain('"VIP client, Paris"');
  });
});
