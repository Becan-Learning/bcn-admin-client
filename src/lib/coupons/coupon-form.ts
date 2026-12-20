import type { AuthErrorKey } from "@/lib/auth/errors";
import { fromRiyadhInput, toRiyadhInput } from "@/lib/datetime";
import { MAX_HALALAS, parseSar, toSarInput } from "@/lib/plans/money";
import { isValidCode } from "./code";
import type { AdminCoupon, CouponCreateBody, CouponField, CouponPatch } from "./types";

// The pure rules of the Coupon form (create and edit). The backend re-checks every one and decides the
// ones that need the database (a taken code, a Free Plan, a Coupon that already has a use).

export const NOTE_MAX = 500;
export const MAX_USES_LIMIT = 1_000_000;

export type DiscountKind = "percent" | "amount";

export type CouponFormValues = {
  // Lowercase English letters and digits; read-only once the Coupon exists.
  code: string;
  discountKind: DiscountKind;
  // A whole number, 1 to 100.
  percent: string;
  // SAR, like the Plans page's prices.
  amount: string;
  planIds: string[];
  // Riyadh wall-clock time for a `datetime-local` input, or "" for none.
  startsAt: string;
  endsAt: string;
  // A whole number, or "" for no limit.
  maxUses: string;
  note: string;
};

export const EMPTY_VALUES: CouponFormValues = {
  code: "",
  discountKind: "percent",
  percent: "",
  amount: "",
  planIds: [],
  startsAt: "",
  endsAt: "",
  maxUses: "",
  note: "",
};

export function formValuesOf(coupon: AdminCoupon): CouponFormValues {
  return {
    code: coupon.code,
    discountKind: coupon.percentOff !== null ? "percent" : "amount",
    percent: coupon.percentOff !== null ? String(coupon.percentOff) : "",
    amount: coupon.amountOffHalalas !== null ? toSarInput(coupon.amountOffHalalas) : "",
    planIds: [...coupon.planIds].sort(),
    startsAt: coupon.startsAt ? toRiyadhInput(new Date(coupon.startsAt)) : "",
    endsAt: coupon.endsAt ? toRiyadhInput(new Date(coupon.endsAt)) : "",
    maxUses: coupon.maxUses !== null ? String(coupon.maxUses) : "",
    note: coupon.note ?? "",
  };
}

// Error messages are keys under `Errors` in messages/en.json, the table the backend's refusals use too.
export type CouponFormErrors = Partial<Record<CouponField, AuthErrorKey>>;

type Discount = { percentOff: number } | { amountOffHalalas: number };

function checkDiscount(values: CouponFormValues): { discount: Discount } | { error: AuthErrorKey } {
  if (values.discountKind === "percent") {
    const text = values.percent.trim();
    const percent = /^\d{1,3}$/.test(text) ? Number(text) : 0;
    return percent >= 1 && percent <= 100 ? { discount: { percentOff: percent } } : { error: "COUPON_PERCENT_INVALID" };
  }
  const amount = parseSar(values.amount);
  if (!amount.ok) return { error: amount.reason === "tooHigh" ? "COUPON_AMOUNT_RANGE" : "PRICE_INVALID" };
  return amount.halalas >= 1 && amount.halalas <= MAX_HALALAS
    ? { discount: { amountOffHalalas: amount.halalas } }
    : { error: "COUPON_AMOUNT_RANGE" };
}

type Checked = {
  errors: CouponFormErrors;
  discount?: Discount;
  startsAt: string | null;
  endsAt: string | null;
  maxUses: number | null;
  note: string | null;
};

// Validates every field. `locked` is a Coupon that already has a use: its discount and Plans cannot
// change, so they are not checked (the form shows them read-only).
function check(values: CouponFormValues, locked: boolean): Checked {
  const errors: CouponFormErrors = {};

  let discount: Discount | undefined;
  if (!locked) {
    const result = checkDiscount(values);
    if ("error" in result) errors.discount = result.error;
    else discount = result.discount;
    if (values.planIds.length === 0) errors.plans = "COUPON_PLANS_REQUIRED";
  }

  let startsAt: string | null = null;
  let endsAt: string | null = null;
  if (values.startsAt !== "") {
    startsAt = fromRiyadhInput(values.startsAt);
    if (startsAt === null) errors.startsAt = "COUPON_DATE_INVALID";
  }
  if (values.endsAt !== "") {
    endsAt = fromRiyadhInput(values.endsAt);
    if (endsAt === null) errors.endsAt = "COUPON_DATE_INVALID";
  }
  if (startsAt !== null && endsAt !== null && Date.parse(endsAt) <= Date.parse(startsAt)) {
    errors.endsAt = "COUPON_DATES_INVALID";
  }

  let maxUses: number | null = null;
  const maxUsesText = values.maxUses.trim();
  if (maxUsesText !== "") {
    const parsed = /^\d{1,7}$/.test(maxUsesText) ? Number(maxUsesText) : 0;
    if (parsed >= 1 && parsed <= MAX_USES_LIMIT) maxUses = parsed;
    else errors.maxUses = "COUPON_MAX_USES_INVALID";
  }

  const note = values.note.trim();
  if (note.length > NOTE_MAX) errors.note = "NOTE_TOO_LONG";

  return { errors, discount, startsAt, endsAt, maxUses, note: note === "" ? null : note };
}

export type CouponCreateOutcome =
  | { ok: true; body: CouponCreateBody }
  | { ok: false; errors: CouponFormErrors };

// The body of a create, or what is wrong with the form. The code is sent as it stands: it was lowercased
// and cleaned as it was typed.
export function couponCreateBody(values: CouponFormValues): CouponCreateOutcome {
  const checked = check(values, false);
  const errors = { ...checked.errors };
  if (!isValidCode(values.code)) errors.code = "COUPON_CODE_INVALID";
  if (Object.keys(errors).length > 0 || !checked.discount) return { ok: false, errors };

  const body: CouponCreateBody = {
    code: values.code,
    ...checked.discount,
    planIds: [...values.planIds].sort(),
  };
  if (checked.startsAt !== null) body.startsAt = checked.startsAt;
  if (checked.endsAt !== null) body.endsAt = checked.endsAt;
  if (checked.maxUses !== null) body.maxUses = checked.maxUses;
  if (checked.note !== null) body.note = checked.note;
  return { ok: true, body };
}

export type CouponPatchOutcome =
  | { ok: true; patch: CouponPatch }
  // Nothing differs from the saved Coupon: there is nothing to send.
  | { ok: false; kind: "unchanged" }
  | { ok: false; kind: "invalid"; errors: CouponFormErrors };

// The Coupon's dates, limit, note, and (until it has a use) discount and Plans can change. Only the
// fields that differ from the saved Coupon are sent, so an edit never overwrites what another Admin just
// set, and a date saved with seconds is left alone unless it was touched.
export function couponPatch(coupon: AdminCoupon, values: CouponFormValues): CouponPatchOutcome {
  const locked = coupon.uses > 0;
  const saved = formValuesOf(coupon);
  const checked = check(values, locked);
  // Dates are compared as they were typed; when only one is edited, the other is read from the Coupon.
  const startsAt = values.startsAt === saved.startsAt ? coupon.startsAt : checked.startsAt;
  const endsAt = values.endsAt === saved.endsAt ? coupon.endsAt : checked.endsAt;
  // The order of the two dates is judged on the effective instants, not on the typed text.
  const errors = { ...checked.errors };
  if (errors.endsAt === "COUPON_DATES_INVALID") delete errors.endsAt;
  if (!errors.startsAt && !errors.endsAt && startsAt !== null && endsAt !== null) {
    if (Date.parse(endsAt) <= Date.parse(startsAt)) errors.endsAt = "COUPON_DATES_INVALID";
  }
  if (Object.keys(errors).length > 0) return { ok: false, kind: "invalid", errors };

  const patch: CouponPatch = {};
  if (!locked) {
    const { discount } = checked;
    if (discount && "percentOff" in discount && discount.percentOff !== coupon.percentOff) {
      patch.percentOff = discount.percentOff;
    }
    if (discount && "amountOffHalalas" in discount && discount.amountOffHalalas !== coupon.amountOffHalalas) {
      patch.amountOffHalalas = discount.amountOffHalalas;
    }
    const planIds = [...values.planIds].sort();
    if (JSON.stringify(planIds) !== JSON.stringify(saved.planIds)) patch.planIds = planIds;
  }
  if (values.startsAt !== saved.startsAt) patch.startsAt = checked.startsAt;
  if (values.endsAt !== saved.endsAt) patch.endsAt = checked.endsAt;
  if (checked.maxUses !== coupon.maxUses) patch.maxUses = checked.maxUses;
  if (checked.note !== coupon.note) patch.note = checked.note;

  return Object.keys(patch).length === 0 ? { ok: false, kind: "unchanged" } : { ok: true, patch };
}
