import { z } from "zod";

// The body of `GET /api/v1/admin/payments` and `GET /api/v1/admin/accounts/:accountId/payments`
// (backend AGENTS.md, "Admin Payments"). Money is in halalas.
const localized = z.object({ ar: z.string(), en: z.string() });

export const PAYMENT_STATUSES = ["pending", "paid", "failed", "needs_review", "refunded"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const REVIEW_REASONS = ["already_covered", "plan_not_available", "account_removed", "plan_changed"] as const;
export type ReviewReason = (typeof REVIEW_REASONS)[number];

export const REFUND_EFFECTS = ["plan_taken_back", "plan_unchanged"] as const;
export type RefundEffect = (typeof REFUND_EFFECTS)[number];

const courseSchema = z.object({ id: z.string(), code: z.string(), name: localized });

export const adminPaymentSchema = z.object({
  id: z.string().min(1),
  createdAt: z.string(),
  paidAt: z.string().nullable(),
  // Null once the Account was removed.
  student: z.object({ id: z.string().min(1), name: z.string(), email: z.string() }).nullable(),
  kind: z.enum(["purchase", "upgrade"]),
  plan: z.object({ id: z.string(), name: localized }),
  course: courseSchema.nullable(),
  // Set for an Upgrade: the Plan (and Course) it moved from.
  upgradedFrom: z
    .object({ plan: z.object({ id: z.string(), name: localized }), course: courseSchema.nullable() })
    .nullable(),
  // The Price before any discount; `amountHalalas` is what Moyasar charged.
  priceHalalas: z.number().int().nonnegative(),
  // The Coupon applied and its code then, with what it took off (0 without one).
  coupon: z.object({ id: z.string().min(1), code: z.string().min(1) }).nullable(),
  discountHalalas: z.number().int().nonnegative(),
  amountHalalas: z.number().int().nonnegative(),
  currency: z.string(),
  refundedHalalas: z.number().int().nonnegative(),
  refundedAt: z.string().nullable(),
  refundEffect: z.enum(REFUND_EFFECTS).nullable(),
  status: z.enum(PAYMENT_STATUSES),
  reviewReason: z.enum(REVIEW_REASONS).nullable(),
  failureReason: z.string().nullable(),
  // Moyasar's `source.type`: `creditcard`, `applepay`, `stcpay`.
  method: z.string().nullable(),
  moyasarPaymentId: z.string().nullable(),
});
export type AdminPayment = z.infer<typeof adminPaymentSchema>;

export const adminPaymentsResponseSchema = z.object({
  payments: z.array(adminPaymentSchema),
  total: z.number().int().nonnegative(),
  limit: z.number().int().positive(),
  offset: z.number().int().nonnegative(),
});
export type AdminPaymentsResponse = z.infer<typeof adminPaymentsResponseSchema>;
