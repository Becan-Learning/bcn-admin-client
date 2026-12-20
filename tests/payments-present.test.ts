import { describe, expect, it } from "vitest";
import { methodKey, money, refundSummary, STATUS_TONE, upgradeSource } from "@/lib/payments/present";
import { PAYMENT_STATUSES, type AdminPayment } from "@/lib/payments/types";

const name = (en: string) => ({ ar: `ar-${en}`, en });

const base: AdminPayment = {
  id: "p1",
  createdAt: "2026-12-20T09:00:00.000Z",
  paidAt: "2026-12-20T09:01:00.000Z",
  student: { id: "u1", name: "Sara", email: "sara@example.com" },
  kind: "purchase",
  plan: { id: "all-courses", name: name("All courses") },
  course: null,
  upgradedFrom: null,
  priceHalalas: 9900,
  coupon: null,
  discountHalalas: 0,
  amountHalalas: 9900,
  currency: "SAR",
  refundedHalalas: 0,
  refundedAt: null,
  refundEffect: null,
  status: "paid",
  reviewReason: null,
  failureReason: null,
  method: "applepay",
  moyasarPaymentId: "mpay_1",
};

describe("money", () => {
  it("shows SAR from halalas", () => {
    expect(money(4900, "SAR")).toBe("49.00 SAR");
    expect(money(1, "SAR")).toBe("0.01 SAR");
  });

  it("keeps another currency's code", () => {
    expect(money(250, "USD")).toBe("2.50 USD");
  });
});

describe("refundSummary", () => {
  it("says nothing for a Payment with no refund", () => {
    expect(refundSummary(base)).toEqual({ kind: "none" });
  });

  it("reads a full refund that took the Plan back", () => {
    expect(
      refundSummary({
        ...base,
        status: "refunded",
        refundedHalalas: 9900,
        refundedAt: "2026-12-21T10:00:00.000Z",
        refundEffect: "plan_taken_back",
      }),
    ).toEqual({
      kind: "refunded",
      amount: "99.00 SAR",
      at: "2026-12-21T10:00:00.000Z",
      partial: false,
      effect: "plan_taken_back",
    });
  });

  it("reads a full refund that left the Plan unchanged", () => {
    const summary = refundSummary({
      ...base,
      status: "refunded",
      refundedHalalas: 9900,
      refundedAt: "2026-12-21T10:00:00.000Z",
      refundEffect: "plan_unchanged",
    });
    expect(summary).toMatchObject({ kind: "refunded", partial: false, effect: "plan_unchanged" });
  });

  it("reads a partial refund, which has no effect recorded", () => {
    const summary = refundSummary({
      ...base,
      refundedHalalas: 2000,
      refundedAt: "2026-12-21T10:00:00.000Z",
    });
    expect(summary).toMatchObject({ kind: "refunded", amount: "20.00 SAR", partial: true, effect: null });
  });
});

describe("upgradeSource", () => {
  it("is null for a purchase", () => {
    expect(upgradeSource(base)).toBeNull();
  });

  it("names the Plan and the Course an Upgrade came from", () => {
    const from = { plan: { id: "single-course", name: name("Single course") }, course: { id: "c", code: "MATH101", name: name("Calculus") } };
    expect(upgradeSource({ ...base, kind: "upgrade", upgradedFrom: from })).toEqual({
      plan: "Single course",
      course: "MATH101",
    });
    expect(upgradeSource({ ...base, kind: "upgrade", upgradedFrom: { ...from, course: null } })).toEqual({
      plan: "Single course",
      course: null,
    });
  });
});

describe("statuses and methods", () => {
  it("gives every status a tone, and marks the ones staff must look at", () => {
    for (const status of PAYMENT_STATUSES) expect(STATUS_TONE[status]).toBeDefined();
    expect(STATUS_TONE.needs_review).toBe("destructive");
  });

  it("knows Moyasar's three sources and shows none for anything else", () => {
    expect(methodKey("creditcard")).toBe("creditcard");
    expect(methodKey("applepay")).toBe("applepay");
    expect(methodKey("stcpay")).toBe("stcpay");
    expect(methodKey("sadad")).toBeNull();
    expect(methodKey(null)).toBeNull();
  });
});
