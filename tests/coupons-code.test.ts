import { describe, expect, it } from "vitest";
import { isValidCode, normalizeCodeInput } from "@/lib/coupons/code";

describe("the code field", () => {
  it("lowercases what is typed", () => {
    expect(normalizeCodeInput("EID25")).toBe("eid25");
    expect(normalizeCodeInput("Finals2026")).toBe("finals2026");
  });

  it("drops everything but English letters and digits", () => {
    expect(normalizeCodeInput("eid-25 off!")).toBe("eid25off");
    expect(normalizeCodeInput("عيد25")).toBe("25");
    expect(normalizeCodeInput("٢٥eid")).toBe("eid");
    expect(normalizeCodeInput("ﬁnals")).toBe("nals");
    expect(normalizeCodeInput("İstanbul")).toBe("istanbul");
  });

  it("stops at 32 characters", () => {
    expect(normalizeCodeInput("a".repeat(40))).toBe("a".repeat(32));
  });

  it("accepts 3 to 32 lowercase English letters and digits", () => {
    expect(isValidCode("abc")).toBe(true);
    expect(isValidCode("a1".repeat(16))).toBe(true);
    expect(isValidCode("ab")).toBe(false);
    expect(isValidCode("a".repeat(33))).toBe(false);
    expect(isValidCode("ABC")).toBe(false);
    expect(isValidCode("ab-c")).toBe(false);
    expect(isValidCode("")).toBe(false);
  });
});
