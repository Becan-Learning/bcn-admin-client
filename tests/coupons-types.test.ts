import { describe, expect, it } from "vitest";
import { couponDetailResponseSchema, couponsResponseSchema } from "@/lib/coupons/types";
import { couponHref, couponsBackendQuery, couponsHref, COUPONS_PAGE_SIZE } from "@/lib/coupons/query-state";
import { discountLabel } from "@/lib/coupons/present";

const coupon = {
  id: "c1",
  code: "eid25",
  percentOff: 25,
  amountOffHalalas: null,
  planIds: ["all-courses"],
  emails: [],
  startsAt: null,
  endsAt: "2026-12-31T21:00:00.000Z",
  maxUses: 50,
  note: null,
  stoppedAt: null,
  createdAt: "2026-12-20T10:00:00.000Z",
  updatedAt: "2026-12-20T10:00:00.000Z",
  uses: 3,
  collectedHalalas: 14700,
  state: "active",
  link: "https://becan.example/plans?code=eid25",
};

describe("the Coupons replies", () => {
  it("reads the list", () => {
    const parsed = couponsResponseSchema.parse({ coupons: [coupon], total: 1, limit: 25, offset: 0 });
    expect(parsed.coupons[0]).toEqual(coupon);
  });

  it("reads a Coupon with its Payments in the Payments list's shape", () => {
    const parsed = couponDetailResponseSchema.parse({ coupon, payments: [], total: 0, limit: 25, offset: 0 });
    expect(parsed.coupon.collectedHalalas).toBe(14700);
    expect(parsed.payments).toEqual([]);
  });

  it("refuses a state it does not know", () => {
    expect(couponsResponseSchema.safeParse({ coupons: [{ ...coupon, state: "paused" }], total: 1, limit: 25, offset: 0 }).success).toBe(false);
  });

  it("reads the email list with each address's send time", () => {
    const emails = [
      { email: "a@b.co", lastSentAt: "2026-12-20T10:00:00.000Z" },
      { email: "c@d.co", lastSentAt: null },
    ];
    const parsed = couponsResponseSchema.parse({ coupons: [{ ...coupon, emails }], total: 1, limit: 25, offset: 0 });
    expect(parsed.coupons[0]!.emails).toEqual(emails);
  });

  it("refuses a Coupon with no email list, which the backend always sends", () => {
    const without: Partial<typeof coupon> = { ...coupon };
    delete without.emails;
    expect(couponsResponseSchema.safeParse({ coupons: [without], total: 1, limit: 25, offset: 0 }).success).toBe(false);
  });

  it("drops fields it does not know", () => {
    const parsed = couponsResponseSchema.parse({ coupons: [{ ...coupon, extra: 1 }], total: 1, limit: 25, offset: 0 });
    expect(parsed.coupons[0]).not.toHaveProperty("extra");
  });
});

describe("the Coupons paging", () => {
  it("builds the backend's limit and offset", () => {
    expect(COUPONS_PAGE_SIZE).toBe(25);
    expect(couponsBackendQuery(1).toString()).toBe("limit=25&offset=0");
    expect(couponsBackendQuery(3).toString()).toBe("limit=25&offset=50");
  });

  it("keeps a clean URL on the first page", () => {
    expect(couponsHref(1)).toBe("/coupons");
    expect(couponsHref(2)).toBe("/coupons?page=2");
    expect(couponHref("a b")).toBe("/coupons/a%20b");
    expect(couponHref("c1", 2)).toBe("/coupons/c1?page=2");
  });
});

describe("the discount in words", () => {
  it("tells a percentage from a fixed amount", () => {
    expect(discountLabel({ percentOff: 25, amountOffHalalas: null })).toEqual({ kind: "percent", percent: 25 });
    expect(discountLabel({ percentOff: null, amountOffHalalas: 1250 })).toEqual({ kind: "amount", amount: "12.50 SAR" });
  });
});
