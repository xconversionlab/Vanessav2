/** Calendar dates and workflow retry rules. No database access. */

export const WORKFLOW_MAX_ATTEMPTS = 3;
export const SCHEDULED_WORKSPACE_CAP = 100;

export function calendarDateInTimeZone(
  now: Date,
  timeZone: string
): { date: string; timeZone: string; fellBack: boolean } {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    const year = parts.find((part) => part.type === "year")?.value;
    const month = parts.find((part) => part.type === "month")?.value;
    const day = parts.find((part) => part.type === "day")?.value;
    if (!year || !month || !day) throw new Error("incomplete date");
    const date = `${year}-${month}-${day}`;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("unexpected date");
    return { date, timeZone, fellBack: false };
  } catch {
    return { date: now.toISOString().slice(0, 10), timeZone: "UTC", fellBack: true };
  }
}

/** A workspace is evaluated once per local calendar date. */
export function scheduleTickDecision(existingLocalDate: string | null, localDate: string): "run" | "skip" {
  return existingLocalDate === localDate ? "skip" : "run";
}

export function failedRunDecision(status: string, attempts: number, max = WORKFLOW_MAX_ATTEMPTS): "retry" | "skip" {
  if (status === "failed" && attempts < max) return "retry";
  return "skip";
}
