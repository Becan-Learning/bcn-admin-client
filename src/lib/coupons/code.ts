// A Coupon code is lowercase English letters and digits, 3 to 32 of them (the backend's
// `^[a-z0-9]{3,32}$`). The backend never lowers or cleans a code: the form does, as the Admin types.
export const CODE_MIN = 3;
export const CODE_MAX = 32;

// What the code field holds after a keystroke or a paste: lowercased, with anything but English letters
// and digits (Arabic letters and digits, spaces, dashes) dropped, cut at 32.
export function normalizeCodeInput(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, CODE_MAX);
}

export function isValidCode(code: string): boolean {
  return /^[a-z0-9]{3,32}$/.test(code);
}
