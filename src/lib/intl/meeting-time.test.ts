import { describe, expect, it } from "vitest";
import { meetingInstant, meetingLocalTime } from "./meeting-time";
describe("meeting timezone conversion", () => {
  it("respects the selected zone rather than the browser zone", () => {
    expect(meetingInstant("2026-12-16T10:00", "Asia/Kolkata")).toBe("2026-12-16T04:30:00.000Z");
    expect(meetingInstant("2026-12-16T10:00", "Asia/Dubai")).toBe("2026-12-16T06:00:00.000Z");
    expect(meetingLocalTime(new Date("2026-12-16T04:30:00Z"), "Asia/Kolkata")).toBe("2026-12-16T10:00");
  });
  it("rejects a skipped daylight-saving time", () => {
    expect(() => meetingInstant("2026-03-08T02:30", "America/New_York")).toThrow();
  });
});
