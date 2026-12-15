import { describe, expect, it } from "vitest";
import { formatDuration } from "@/lib/accounts/format";

describe("formatDuration", () => {
  it("shows mm:ss under an hour", () => {
    expect(formatDuration(0)).toBe("00:00");
    expect(formatDuration(59)).toBe("00:59");
    expect(formatDuration(61)).toBe("01:01");
    expect(formatDuration(3599)).toBe("59:59");
  });

  it("shows h:mm:ss from one hour", () => {
    expect(formatDuration(3600)).toBe("1:00:00");
    expect(formatDuration(3725)).toBe("1:02:05");
    expect(formatDuration(36000)).toBe("10:00:00");
  });

  it("drops fractions and treats bad input as zero", () => {
    expect(formatDuration(59.9)).toBe("00:59");
    expect(formatDuration(-5)).toBe("00:00");
    expect(formatDuration(Number.NaN)).toBe("00:00");
  });
});
