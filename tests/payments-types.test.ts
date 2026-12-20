import { describe, expect, it } from "vitest";
import { adminPaymentsResponseSchema } from "@/lib/payments/types";

const name = (en: string) => ({ ar: `ar-${en}`, en });

const purchase = {
  id: "p1",
  createdAt: "2026-12-20T09:00:00.000Z",
  paidAt: "2026-12-20T09:01:00.000Z",
  student: { id: "u1", name: "Sara", email: "sara@example.com" },
  kind: "purchase",
  plan: { id: "single-course", name: name("Single course") },
  course: { id: "calc1", code: "MATH101", name: name("Calculus") },
  upgradedFrom: null,
  priceHalalas: 4900,
  coupon: null,
  discountHalalas: 0,
  amountHalalas: 4900,
  currency: "SAR",
  refundedHalalas: 0,
  refundedAt: null,
  refundEffect: null,
  status: "paid",
  reviewReason: null,
  failureReason: null,
  method: "creditcard",
  moyasarPaymentId: "mpay_1",
};

const reply = (payments: unknown[]) => ({ payments, total: payments.length, limit: 25, offset: 0 });

describe("the Payments reply", () => {
  it("reads a paid purchase", () => {
    const parsed = adminPaymentsResponseSchema.parse(reply([purchase]));
    expect(parsed.payments[0]).toEqual(purchase);
    expect(parsed.total).toBe(1);
  });

  it("reads an Upgrade that needs review, from a removed Account", () => {
    const upgrade = {
      ...purchase,
      id: "p2",
      student: null,
      kind: "upgrade",
      plan: { id: "all-courses", name: name("All courses") },
      course: null,
      upgradedFrom: { plan: { id: "single-course", name: name("Single course") }, course: purchase.course },
      status: "needs_review",
      reviewReason: "account_removed",
    };
    const [row] = adminPaymentsResponseSchema.parse(reply([upgrade])).payments;
    expect(row.student).toBeNull();
    expect(row.upgradedFrom?.course?.code).toBe("MATH101");
    expect(row.reviewReason).toBe("account_removed");
  });

  it("reads a refunded Payment that once needed review", () => {
    const refunded = {
      ...purchase,
      status: "refunded",
      refundedHalalas: 4900,
      refundedAt: "2026-12-21T10:00:00.000Z",
      refundEffect: "plan_unchanged",
      reviewReason: "already_covered",
    };
    expect(adminPaymentsResponseSchema.safeParse(reply([refunded])).success).toBe(true);
  });

  it("reads the Coupon a Payment used and what it took off", () => {
    const withCoupon = {
      ...purchase,
      coupon: { id: "c1", code: "eid25" },
      discountHalalas: 1225,
      amountHalalas: 3675,
    };
    const [row] = adminPaymentsResponseSchema.parse(reply([withCoupon])).payments;
    expect(row.coupon).toEqual({ id: "c1", code: "eid25" });
    expect(row.discountHalalas).toBe(1225);
  });

  it("drops fields it does not know", () => {
    const [row] = adminPaymentsResponseSchema.parse(reply([{ ...purchase, surprise: true }])).payments;
    expect(row).not.toHaveProperty("surprise");
  });

  it("refuses a row with no Coupon field, which the backend always sends", () => {
    const without: Record<string, unknown> = { ...purchase };
    delete without.coupon;
    expect(adminPaymentsResponseSchema.safeParse(reply([without])).success).toBe(false);
  });

  it("refuses a status, a reason or an effect it does not know", () => {
    expect(adminPaymentsResponseSchema.safeParse(reply([{ ...purchase, status: "disputed" }])).success).toBe(false);
    expect(adminPaymentsResponseSchema.safeParse(reply([{ ...purchase, reviewReason: "other" }])).success).toBe(false);
    expect(adminPaymentsResponseSchema.safeParse(reply([{ ...purchase, refundEffect: "gone" }])).success).toBe(false);
  });

  it("refuses a row with no Moyasar field at all", () => {
    const without: Record<string, unknown> = { ...purchase };
    delete without.moyasarPaymentId;
    expect(adminPaymentsResponseSchema.safeParse(reply([without])).success).toBe(false);
  });
});
