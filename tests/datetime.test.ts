import { describe, expect, it } from "vitest";
import {
  formatCalendarDay,
  formatDate,
  formatDateTime,
  formatDateTime12h,
  formatDateTimeSeconds,
  formatShortCalendarDay,
  fromRiyadhInput,
  readInstant,
  toRiyadhInput,
  toRiyadhIso,
} from "@/lib/datetime";
import { timeValues } from "@/components/accounts/detail/date-time";

// 21:30 UTC on 16 December is 00:30 on 17 December in Riyadh.
const lateEvening = new Date("2026-12-16T21:30:05.000Z");
// ICU puts a narrow no-break space before AM and PM.
const spaces = (text: string) => text.replace(/\s/g, " ");

describe("instants", () => {
  it("shows the Riyadh day and time, whatever the process's zone", () => {
    expect(formatDate(lateEvening)).toBe("17 Dec 2026");
    expect(formatDateTime(lateEvening)).toBe("17 Dec 2026, 00:30");
    expect(spaces(formatDateTime12h(lateEvening))).toBe("Dec 17, 2026, 12:30 AM");
    expect(spaces(formatDateTimeSeconds(lateEvening))).toBe("Dec 17, 2026, 12:30:05 AM");
    expect(toRiyadhIso(lateEvening)).toBe("2026-12-17T00:30:05.000+03:00");
  });

  it("gives a ban card or a Device session the same Riyadh time", () => {
    expect(spaces(timeValues("2026-12-16T21:30:00.000Z").date)).toBe("Dec 17, 2026, 12:30 AM");
    expect(timeValues("not a date").date).toBe("");
  });

  it("reads nothing from an unreadable value", () => {
    expect(readInstant("not a date")).toBeNull();
  });
});

describe("calendar days", () => {
  it("shows a Term end and an Insights bucket as the same day", () => {
    expect(formatCalendarDay("2026-12-31")).toBe("31 Dec 2026");
    expect(formatCalendarDay("2027-01-01")).toBe("1 Jan 2027");
    expect(formatShortCalendarDay("2026-09-27")).toBe("Sep 27");
    expect(formatShortCalendarDay("2026-12-31")).toBe("Dec 31");
  });

  it("shows an unreadable day as it came", () => {
    expect(formatCalendarDay("soon")).toBe("soon");
  });
});

describe("Riyadh time in a datetime-local input", () => {
  it("shows an instant as the Riyadh wall clock, minutes only", () => {
    expect(toRiyadhInput(lateEvening)).toBe("2026-12-17T00:30");
    expect(toRiyadhInput(new Date("2026-12-31T21:00:00.000Z"))).toBe("2027-01-01T00:00");
  });

  it("reads what was typed as Riyadh time, whatever the process's zone", () => {
    expect(fromRiyadhInput("2026-12-17T00:30")).toBe("2026-12-16T21:30:00.000Z");
    expect(fromRiyadhInput("2027-01-01T00:00")).toBe("2026-12-31T21:00:00.000Z");
  });

  it("round-trips", () => {
    expect(fromRiyadhInput(toRiyadhInput(new Date("2026-12-25T13:45:00.000Z")))).toBe("2026-12-25T13:45:00.000Z");
  });

  it("reads nothing from text that is not a date and time", () => {
    expect(fromRiyadhInput("")).toBeNull();
    expect(fromRiyadhInput("2026-12-17")).toBeNull();
    expect(fromRiyadhInput("2026-13-40T99:99")).toBeNull();
    expect(fromRiyadhInput("soon")).toBeNull();
  });
});
