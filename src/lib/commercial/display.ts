import { formatMoney } from "@/lib/intl/format";

export function formatCents(cents: number, currency: string): string {
  return formatMoney(cents / 100, currency);
}

export function shareUrl(path: string): { href: string; absolute: boolean } {
  const base = process.env.VANESSA_APP_URL?.replace(/\/$/, "") ?? "";
  if (!base) return { href: path, absolute: false };
  return { href: `${base}${path}`, absolute: true };
}
