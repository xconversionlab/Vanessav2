/**
 * International formatting, multi-currency aggregation, timezone,
 * phone sanitization, and CSV formula-injection utilities.
 * Never sums disparate currencies into a single misleading figure.
 */

export interface CurrencyDefinition {
  code: string;
  name: string;
  symbol: string;
}

export const SUPPORTED_CURRENCIES: readonly CurrencyDefinition[] = [
  { code: "USD", name: "US Dollar", symbol: "$" },
  { code: "EUR", name: "Euro", symbol: "€" },
  { code: "GBP", name: "British Pound", symbol: "£" },
  { code: "INR", name: "Indian Rupee", symbol: "₹" },
  { code: "CAD", name: "Canadian Dollar", symbol: "CA$" },
  { code: "AUD", name: "Australian Dollar", symbol: "A$" },
  { code: "SGD", name: "Singapore Dollar", symbol: "S$" },
  { code: "AED", name: "UAE Dirham", symbol: "AED" },
  { code: "SAR", name: "Saudi Riyal", symbol: "SAR" },
  { code: "JPY", name: "Japanese Yen", symbol: "¥" },
  { code: "CHF", name: "Swiss Franc", symbol: "CHF" },
  { code: "NZD", name: "New Zealand Dollar", symbol: "NZ$" },
  { code: "ZAR", name: "South African Rand", symbol: "R" },
  { code: "BRL", name: "Brazilian Real", symbol: "R$" },
  { code: "MXN", name: "Mexican Peso", symbol: "MX$" },
  { code: "SEK", name: "Swedish Krona", symbol: "kr" },
  { code: "NOK", name: "Norwegian Krone", symbol: "kr" },
  { code: "DKK", name: "Danish Krone", symbol: "kr" },
  { code: "PLN", name: "Polish Zloty", symbol: "zł" },
  { code: "HKD", name: "Hong Kong Dollar", symbol: "HK$" },
  { code: "MYR", name: "Malaysian Ringgit", symbol: "RM" },
  { code: "IDR", name: "Indonesian Rupiah", symbol: "Rp" },
  { code: "PHP", name: "Philippine Peso", symbol: "₱" },
  { code: "NGN", name: "Nigerian Naira", symbol: "₦" },
  { code: "KES", name: "Kenyan Shilling", symbol: "KSh" },
] as const;

export const COMMON_TIMEZONES: readonly string[] = [
  "UTC",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Toronto",
  "America/Sao_Paulo",
  "America/Mexico_City",
  "Europe/London",
  "Europe/Dublin",
  "Europe/Paris",
  "Europe/Berlin",
  "Europe/Amsterdam",
  "Europe/Zurich",
  "Europe/Madrid",
  "Europe/Stockholm",
  "Asia/Dubai",
  "Asia/Riyadh",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Asia/Hong_Kong",
  "Asia/Manila",
  "Asia/Jakarta",
  "Australia/Sydney",
  "Australia/Melbourne",
  "Pacific/Auckland",
  "Africa/Johannesburg",
  "Africa/Lagos",
  "Africa/Nairobi",
] as const;

export type DateFormatPreference =
  | "YYYY-MM-DD"
  | "DD/MM/YYYY"
  | "MM/DD/YYYY"
  | "DD MMM YYYY";

export function normalizeCurrencyCode(currency: string | null | undefined, fallback = "USD"): string {
  const clean = (currency ?? "").trim().toUpperCase();
  if (/^[A-Z]{3}$/.test(clean)) return clean;
  return fallback;
}

export function formatMoney(
  amount: number | null | undefined,
  currency: string = "USD",
  options?: { compact?: boolean; maximumFractionDigits?: number }
): string {
  const value = typeof amount === "number" && Number.isFinite(amount) ? amount : 0;
  const code = normalizeCurrencyCode(currency);
  const zeroDecimal = code === "JPY" || code === "KRW";
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
      notation: options?.compact ? "compact" : "standard",
      minimumFractionDigits: zeroDecimal ? 0 : value % 1 === 0 ? 0 : 2,
      maximumFractionDigits: options?.maximumFractionDigits ?? (zeroDecimal ? 0 : 2),
    }).format(value);
  } catch {
    return `${code} ${value.toLocaleString("en-US")}`;
  }
}

export interface CurrencySubtotal {
  currency: string;
  total: number;
  weightedTotal: number;
  count: number;
  formattedTotal: string;
  formattedWeightedTotal: string;
}

/**
 * Aggregates monetary amounts strictly per ISO currency code.
 * Never sums USD + EUR + INR into one misleading number.
 */
export function aggregateAmountsByCurrency<
  T extends { amount?: number | null; currency?: string | null; probability?: number | null }
>(items: readonly T[]): CurrencySubtotal[] {
  const map = new Map<string, { total: number; weightedTotal: number; count: number }>();

  for (const item of items) {
    const code = normalizeCurrencyCode(item.currency);
    const amount = typeof item.amount === "number" && Number.isFinite(item.amount) ? item.amount : 0;
    const prob =
      typeof item.probability === "number" && Number.isFinite(item.probability)
        ? Math.min(100, Math.max(0, item.probability)) / 100
        : 1;

    const existing = map.get(code) ?? { total: 0, weightedTotal: 0, count: 0 };
    existing.total += amount;
    existing.weightedTotal += amount * prob;
    existing.count += 1;
    map.set(code, existing);
  }

  return Array.from(map.entries())
    .sort((a, b) => b[1].total - a[1].total || a[0].localeCompare(b[0]))
    .map(([currency, bucket]) => ({
      currency,
      total: Math.round(bucket.total * 100) / 100,
      weightedTotal: Math.round(bucket.weightedTotal * 100) / 100,
      count: bucket.count,
      formattedTotal: formatMoney(bucket.total, currency),
      formattedWeightedTotal: formatMoney(bucket.weightedTotal, currency),
    }));
}

export function formatDateRegional(
  value: string | Date | null | undefined,
  preference: DateFormatPreference = "DD MMM YYYY",
  timezone: string = "UTC"
): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";

  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone || "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);

    const day = parts.find((p) => p.type === "day")?.value ?? "01";
    const month = parts.find((p) => p.type === "month")?.value ?? "01";
    const year = parts.find((p) => p.type === "year")?.value ?? "2026";

    if (preference === "YYYY-MM-DD") return `${year}-${month}-${day}`;
    if (preference === "DD/MM/YYYY") return `${day}/${month}/${year}`;
    if (preference === "MM/DD/YYYY") return `${month}/${day}/${year}`;

    return new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone || "UTC",
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function formatDateTimeRegional(
  value: string | Date | null | undefined,
  timezone: string = "UTC"
): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone || "UTC",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 16).replace("T", " ");
  }
}

/** Validates and cleans international phone numbers (+E.164 or local digits/punctuation). */
export function normalizeInternationalPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const hasPlus = trimmed.startsWith("+");
  const digitsAndSpace = trimmed.replace(/[^0-9\s\-().extEXT+]/g, "").trim();
  if (!digitsAndSpace) return null;
  return hasPlus && !digitsAndSpace.startsWith("+") ? `+${digitsAndSpace}` : digitsAndSpace;
}

/**
 * Neutralizes Excel / Google Sheets CSV formula injection (=, +, -, @, tab, CR)
 * and properly quotes RFC 4180 cells.
 */
export function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let str = typeof value === "string" ? value : Array.isArray(value) ? value.join("; ") : String(value);
  if (/^[\t\r ]*[=+\-@]/.test(str) || str.startsWith("\t") || str.startsWith("\r")) {
    str = `'${str}`;
  }
  const escaped = str.replace(/"/g, '""');
  if (/[",\n\r]/.test(escaped)) {
    return `"${escaped}"`;
  }
  return escaped;
}

export function buildSanitizedCsv(headers: readonly string[], rows: readonly unknown[][]): string {
  const headerLine = headers.map((h) => sanitizeCsvCell(h)).join(",");
  const bodyLines = rows.map((row) => row.map((cell) => sanitizeCsvCell(cell)).join(","));
  return [headerLine, ...bodyLines].join("\r\n");
}
