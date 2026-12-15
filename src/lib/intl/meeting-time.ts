// Convert a wall-clock date in an IANA zone, independently of the browser zone.
export function meetingLocalTime(instant: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(instant);
  const part = (name: string) => parts.find((p) => p.type === name)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

export function meetingInstant(local: string, timezone: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) throw new Error("Enter a valid meeting date and time.");
  const target = Date.parse(local + ":00Z");
  if (!Number.isFinite(target)) throw new Error("Enter a valid meeting date and time.");
  let candidate = target;
  for (let i = 0; i < 4; i++) {
    const actual = meetingLocalTime(new Date(candidate), timezone);
    if (actual === local) return new Date(candidate).toISOString();
    candidate += target - Date.parse(actual + ":00Z");
  }
  throw new Error("That local time does not exist in the selected timezone. Choose another time.");
}
