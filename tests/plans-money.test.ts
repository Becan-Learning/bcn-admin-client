import { describe, expect, it } from "vitest";
import { formatSar, MAX_HALALAS, parseSar, toSarInput } from "@/lib/plans/money";

describe("parseSar", () => {
  it.each([
    ["49", 4900],
    ["49.5", 4950],
    ["49.50", 4950],
    ["0.99", 99],
    ["1", 100],
    [" 79 ", 7900],
    ["10000", MAX_HALALAS],
    ["0", 0],
  ])("reads %j as %i halalas", (text, halalas) => {
    expect(parseSar(text)).toEqual({ ok: true, halalas });
  });

  it("converts on the digits, so a binary fraction never leaks in", () => {
    // 19.99 * 100 is 1998.9999999999998 in floating point.
    expect(parseSar("19.99")).toEqual({ ok: true, halalas: 1999 });
    expect(parseSar("0.29")).toEqual({ ok: true, halalas: 29 });
  });

  it.each(["", " ", "abc", "-5", "+5", "1e2", "4,9", "49.", ".5", "49.999", "49.5.1", "٤٩"])(
    "refuses %j as not an amount",
    (text) => {
      expect(parseSar(text)).toEqual({ ok: false, reason: "format" });
    },
  );

  it("refuses more than 10,000 SAR", () => {
    expect(parseSar("10000.01")).toEqual({ ok: false, reason: "tooHigh" });
    expect(parseSar("99999")).toEqual({ ok: false, reason: "tooHigh" });
  });
});

describe("showing money", () => {
  it("writes halalas as the text of an input", () => {
    expect(toSarInput(7900)).toBe("79");
    expect(toSarInput(7950)).toBe("79.50");
    expect(toSarInput(105)).toBe("1.05");
    expect(toSarInput(0)).toBe("0");
  });

  it("round-trips through the input text", () => {
    for (const halalas of [0, 1, 99, 100, 105, 7950, 14900, MAX_HALALAS]) {
      expect(parseSar(toSarInput(halalas))).toEqual({ ok: true, halalas });
    }
  });

  it("writes a price with two decimals and the currency", () => {
    expect(formatSar(7900)).toBe("79.00 SAR");
    expect(formatSar(4950)).toBe("49.50 SAR");
    expect(formatSar(0)).toBe("0.00 SAR");
  });
});
