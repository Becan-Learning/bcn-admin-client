import { describe, expect, it } from "vitest";
import { couponCreateBody, couponPatch, EMPTY_VALUES, formValuesOf, type CouponFormValues } from "@/lib/coupons/coupon-form";
import type { AdminCoupon } from "@/lib/coupons/types";

const coupon: AdminCoupon = {
  id: "c1",
  code: "eid25",
  percentOff: 25,
  amountOffHalalas: null,
  planIds: ["all-courses", "single-course"],
  emails: [],
  startsAt: "2026-12-20T21:00:00.000Z",
  endsAt: "2026-12-31T21:00:00.000Z",
  maxUses: 50,
  note: "Sara, Instagram",
  stoppedAt: null,
  createdAt: "2026-12-20T10:00:00.000Z",
  updatedAt: "2026-12-20T10:00:00.000Z",
  uses: 0,
  collectedHalalas: 0,
  state: "active",
  link: "https://becan.example/plans?code=eid25",
};

const valid: CouponFormValues = { ...EMPTY_VALUES, code: "eid25", percent: "25", planIds: ["all-courses"] };
const create = (values: Partial<CouponFormValues>) => couponCreateBody({ ...valid, ...values });
const patch = (against: AdminCoupon, values: Partial<CouponFormValues>) =>
  couponPatch(against, { ...formValuesOf(against), ...values });

describe("a new Coupon", () => {
  it("sends the code as it stands, a percentage and the Plans, and nothing left empty", () => {
    expect(create({})).toEqual({ ok: true, body: { code: "eid25", percentOff: 25, planIds: ["all-courses"] } });
  });

  it("sends a fixed amount as whole halalas, converted on the digits", () => {
    expect(create({ discountKind: "amount", amount: "12.5" })).toEqual({
      ok: true,
      body: { code: "eid25", amountOffHalalas: 1250, planIds: ["all-courses"] },
    });
    expect(create({ discountKind: "amount", amount: "0.01" })).toMatchObject({ ok: true, body: { amountOffHalalas: 1 } });
    // Never both discounts: the unused field is ignored.
    expect(create({ discountKind: "amount", amount: "10", percent: "30" })).toMatchObject({
      body: { amountOffHalalas: 1000 },
    });
  });

  it("sends the dates as instants read in Riyadh time, the limit and the note", () => {
    const result = create({ startsAt: "2026-12-21T00:00", endsAt: "2027-01-01T00:00", maxUses: "100", note: "  Sara  " });
    expect(result).toEqual({
      ok: true,
      body: {
        code: "eid25",
        percentOff: 25,
        planIds: ["all-courses"],
        startsAt: "2026-12-20T21:00:00.000Z",
        endsAt: "2026-12-31T21:00:00.000Z",
        maxUses: 100,
        note: "Sara",
      },
    });
  });

  it("sorts the Plans and keeps the code lowercase as given", () => {
    expect(create({ planIds: ["single-course", "all-courses"] })).toMatchObject({
      body: { planIds: ["all-courses", "single-course"] },
    });
  });

  it("refuses a code that is not 3 to 32 English letters and digits", () => {
    for (const code of ["", "ab", "EID25", "eid-25", "عيد25", "a".repeat(33)]) {
      expect(create({ code }), code).toEqual({ ok: false, errors: { code: "COUPON_CODE_INVALID" } });
    }
  });

  it("refuses a percentage outside 1 to 100 or not whole", () => {
    for (const percent of ["", "0", "101", "12.5", "-5", "abc", "1e1"]) {
      expect(create({ percent }), percent).toEqual({ ok: false, errors: { discount: "COUPON_PERCENT_INVALID" } });
    }
    expect(create({ percent: "100" }).ok).toBe(true);
    expect(create({ percent: "1" }).ok).toBe(true);
  });

  it("refuses an amount that is not SAR, is zero or is over 10,000 SAR", () => {
    const amount = (text: string) => create({ discountKind: "amount", amount: text });
    expect(amount("")).toEqual({ ok: false, errors: { discount: "PRICE_INVALID" } });
    expect(amount("1.999")).toEqual({ ok: false, errors: { discount: "PRICE_INVALID" } });
    expect(amount("0")).toEqual({ ok: false, errors: { discount: "COUPON_AMOUNT_RANGE" } });
    expect(amount("0.00")).toEqual({ ok: false, errors: { discount: "COUPON_AMOUNT_RANGE" } });
    expect(amount("10000.01")).toEqual({ ok: false, errors: { discount: "COUPON_AMOUNT_RANGE" } });
    expect(amount("10000").ok).toBe(true);
  });

  it("needs at least one Plan", () => {
    expect(create({ planIds: [] })).toEqual({ ok: false, errors: { plans: "COUPON_PLANS_REQUIRED" } });
  });

  it("refuses an end that is not after the start, on the end field", () => {
    const refused = { ok: false, errors: { endsAt: "COUPON_DATES_INVALID" } };
    expect(create({ startsAt: "2026-12-21T00:00", endsAt: "2026-12-21T00:00" })).toEqual(refused);
    expect(create({ startsAt: "2026-12-22T00:00", endsAt: "2026-12-21T00:00" })).toEqual(refused);
    expect(create({ endsAt: "2026-12-21T00:00" }).ok).toBe(true);
  });

  it("refuses a limit that is not a whole number from 1 to 1,000,000", () => {
    for (const maxUses of ["0", "1.5", "1000001", "many"]) {
      expect(create({ maxUses }), maxUses).toEqual({ ok: false, errors: { maxUses: "COUPON_MAX_USES_INVALID" } });
    }
    expect(create({ maxUses: "1000000" }).ok).toBe(true);
  });

  it("refuses a note over 500 characters", () => {
    expect(create({ note: "x".repeat(501) })).toEqual({ ok: false, errors: { note: "NOTE_TOO_LONG" } });
    expect(create({ note: "x".repeat(500) }).ok).toBe(true);
  });

  it("reports every refusal at once", () => {
    const result = create({ code: "a", percent: "", planIds: [] });
    expect(result).toEqual({
      ok: false,
      errors: { code: "COUPON_CODE_INVALID", discount: "COUPON_PERCENT_INVALID", plans: "COUPON_PLANS_REQUIRED" },
    });
  });
});

describe("the form of a saved Coupon", () => {
  it("shows the dates in Riyadh time and the amount in SAR", () => {
    expect(formValuesOf(coupon)).toEqual({
      code: "eid25",
      discountKind: "percent",
      percent: "25",
      amount: "",
      planIds: ["all-courses", "single-course"],
      startsAt: "2026-12-21T00:00",
      endsAt: "2027-01-01T00:00",
      maxUses: "50",
      note: "Sara, Instagram",
    });
    expect(formValuesOf({ ...coupon, percentOff: null, amountOffHalalas: 1250, maxUses: null, startsAt: null, note: null })).toMatchObject({
      discountKind: "amount",
      amount: "12.50",
      maxUses: "",
      startsAt: "",
      note: "",
    });
  });
});

describe("editing a Coupon", () => {
  it("sends nothing when nothing changed", () => {
    expect(patch(coupon, {})).toEqual({ ok: false, kind: "unchanged" });
  });

  it("sends only the fields that changed", () => {
    expect(patch(coupon, { percent: "30" })).toEqual({ ok: true, patch: { percentOff: 30 } });
    expect(patch(coupon, { maxUses: "75", note: "Sara" })).toEqual({ ok: true, patch: { maxUses: 75, note: "Sara" } });
    expect(patch(coupon, { planIds: ["all-courses"] })).toEqual({ ok: true, patch: { planIds: ["all-courses"] } });
    expect(patch(coupon, { endsAt: "2027-01-02T00:00" })).toEqual({
      ok: true,
      patch: { endsAt: "2027-01-01T21:00:00.000Z" },
    });
  });

  it("does not see a reordered Plan list as a change", () => {
    expect(patch(coupon, { planIds: ["single-course", "all-courses"] })).toEqual({ ok: false, kind: "unchanged" });
  });

  it("switches to a fixed amount, which the backend takes as clearing the percentage", () => {
    expect(patch(coupon, { discountKind: "amount", amount: "15" })).toEqual({
      ok: true,
      patch: { amountOffHalalas: 1500 },
    });
    const fixed = { ...coupon, percentOff: null, amountOffHalalas: 1500 };
    expect(patch(fixed, { discountKind: "percent", percent: "10" })).toEqual({ ok: true, patch: { percentOff: 10 } });
  });

  it("clears a date, the limit and the note with null", () => {
    expect(patch(coupon, { startsAt: "", endsAt: "", maxUses: "", note: "" })).toEqual({
      ok: true,
      patch: { startsAt: null, endsAt: null, maxUses: null, note: null },
    });
  });

  it("leaves a date saved with seconds alone unless it is touched", () => {
    const precise = { ...coupon, startsAt: "2026-12-20T21:00:30.000Z" };
    expect(patch(precise, { note: "x" })).toEqual({ ok: true, patch: { note: "x" } });
  });

  it("judges the order of the dates on the saved ones too", () => {
    expect(patch(coupon, { startsAt: "2027-02-01T00:00" })).toEqual({
      ok: false,
      kind: "invalid",
      errors: { endsAt: "COUPON_DATES_INVALID" },
    });
    expect(patch(coupon, { endsAt: "2026-12-20T00:00" })).toEqual({
      ok: false,
      kind: "invalid",
      errors: { endsAt: "COUPON_DATES_INVALID" },
    });
  });

  it("refuses the same bad values as a new Coupon", () => {
    expect(patch(coupon, { percent: "0" })).toEqual({ ok: false, kind: "invalid", errors: { discount: "COUPON_PERCENT_INVALID" } });
    expect(patch(coupon, { planIds: [] })).toEqual({ ok: false, kind: "invalid", errors: { plans: "COUPON_PLANS_REQUIRED" } });
    expect(patch(coupon, { maxUses: "0" })).toEqual({ ok: false, kind: "invalid", errors: { maxUses: "COUPON_MAX_USES_INVALID" } });
  });

  describe("once it has a use", () => {
    const used = { ...coupon, uses: 3 };

    it("never sends the discount or the Plans, even if the form held other values", () => {
      expect(patch(used, { percent: "99", planIds: [], note: "kept" })).toEqual({ ok: true, patch: { note: "kept" } });
      expect(patch(used, { discountKind: "amount", amount: "bad" })).toEqual({ ok: false, kind: "unchanged" });
    });

    it("still changes the dates, the limit (even below the uses) and the note", () => {
      expect(patch(used, { maxUses: "2", endsAt: "2027-02-01T00:00", note: "" })).toEqual({
        ok: true,
        patch: { maxUses: 2, endsAt: "2027-01-31T21:00:00.000Z", note: null },
      });
    });
  });
});
