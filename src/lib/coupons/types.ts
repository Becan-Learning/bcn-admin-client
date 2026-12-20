import { z } from "zod";
import { adminPaymentsResponseSchema } from "@/lib/payments/types";

// The Coupon object of the backend's staff routes (backend AGENTS.md, "Coupons"). Money is in halalas,
// dates are ISO 8601 instants, `uses` counts paid Payments not refunded in full, and `link` is the page
// to share.
export const COUPON_STATES = ["active", "scheduled", "used_up", "ended", "stopped"] as const;
export type CouponState = (typeof COUPON_STATES)[number];

// An address a Coupon is tied to: lowercase, with the time the code was last emailed to it (null: never,
// or only failed sends).
export const couponEmailSchema = z.object({
  email: z.string().min(1),
  lastSentAt: z.string().nullable(),
});
export type CouponEmail = z.infer<typeof couponEmailSchema>;

export const adminCouponSchema = z.object({
  id: z.string().min(1),
  code: z.string().min(1),
  // One of the two is set.
  percentOff: z.number().int().nullable(),
  amountOffHalalas: z.number().int().nullable(),
  planIds: z.array(z.string()),
  // The list the Coupon is tied to, sorted by address. Empty means anyone with the code.
  emails: z.array(couponEmailSchema),
  startsAt: z.string().nullable(),
  endsAt: z.string().nullable(),
  maxUses: z.number().int().nullable(),
  note: z.string().nullable(),
  stoppedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  uses: z.number().int().nonnegative(),
  collectedHalalas: z.number().int(),
  state: z.enum(COUPON_STATES),
  link: z.string().min(1),
});
export type AdminCoupon = z.infer<typeof adminCouponSchema>;

export const couponsResponseSchema = z.object({
  coupons: z.array(adminCouponSchema),
  total: z.number().int().nonnegative(),
  limit: z.number().int().positive(),
  offset: z.number().int().nonnegative(),
});
export type CouponsResponse = z.infer<typeof couponsResponseSchema>;

// `GET /admin/coupons/:couponId`: the Coupon and a page of its Payments, in the Payments list's shape.
export const couponDetailResponseSchema = adminPaymentsResponseSchema.extend({ coupon: adminCouponSchema });
export type CouponDetailResponse = z.infer<typeof couponDetailResponseSchema>;

// The reply of a create (201) and of an edit (200).
export const couponWriteResponseSchema = z.object({ coupon: adminCouponSchema });

// The reply of a send: the Coupon with its new send times, and how many addresses the email service accepted
// and how many it did not.
export const couponSendResponseSchema = z.object({
  coupon: adminCouponSchema,
  sent: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
});

// The fields of the form, by name: where a refusal is shown. `discount` stands for the percentage or the
// amount, whichever is chosen.
export const COUPON_FIELDS = ["code", "discount", "plans", "startsAt", "endsAt", "maxUses", "note"] as const;
export type CouponField = (typeof COUPON_FIELDS)[number];

// The body of a create. Money is whole halalas; exactly one of the two discounts is set.
export type CouponCreateBody = {
  code: string;
  percentOff?: number;
  amountOffHalalas?: number;
  planIds: string[];
  startsAt?: string;
  endsAt?: string;
  maxUses?: number;
  note?: string;
};

// The body of an edit: only what changed, so it never overwrites a field another Admin just set. `null`
// clears a date, the limit or the note. Setting one discount clears the other on the backend.
export type CouponPatch = {
  percentOff?: number;
  amountOffHalalas?: number;
  planIds?: string[];
  startsAt?: string | null;
  endsAt?: string | null;
  maxUses?: number | null;
  note?: string | null;
  stopped?: boolean;
};
