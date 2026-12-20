// Staff type money in SAR (VAT included); the backend stores whole halalas (1 SAR = 100 halalas). The
// conversion is done on the digits, never through floating point, so no fraction of a halala can be sent.

// The backend's ceiling for a Price or a struck-through price: 10,000 SAR.
export const MAX_HALALAS = 1_000_000;
// The lowest Price of a paid Plan: 1 SAR, the payment gateway's minimum charge.
export const MIN_PAID_HALALAS = 100;

export type SarParse =
  | { ok: true; halalas: number }
  | { ok: false; reason: "format" | "tooHigh" };

// "49", "49.5" and "49.50" are amounts; "", "49.999", "-5", "1e2" and "4,9" are not. At most two decimals.
export function parseSar(text: string): SarParse {
  const match = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return { ok: false, reason: "format" };
  const halalas = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return halalas > MAX_HALALAS ? { ok: false, reason: "tooHigh" } : { ok: true, halalas };
}

// Halalas as the text of an input: "49" or "49.50".
export function toSarInput(halalas: number): string {
  const riyals = Math.floor(halalas / 100);
  const rest = halalas % 100;
  return rest === 0 ? String(riyals) : `${riyals}.${String(rest).padStart(2, "0")}`;
}

// Halalas as a price in text: "49.00 SAR". Digits stay ASCII whatever the browser's locale.
export function formatSar(halalas: number): string {
  return `${(halalas / 100).toFixed(2)} SAR`;
}
