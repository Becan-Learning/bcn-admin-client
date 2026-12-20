// The browser's Coupon calls. Same origin: next.config.ts rewrites /api/v1/* to the backend, so the
// Admin's cookie goes along. The routes need `pricing: manage` and two-factor, and write an Audit log
// entry. Backend text is never shown: each refusal becomes a key under `Errors`.
import type { AuthErrorKey } from "@/lib/auth/errors";
import { failureErrorKey } from "@/lib/accounts/errors";
import { changeFromBrowser } from "@/lib/backend/browser";
import {
  couponWriteResponseSchema,
  type AdminCoupon,
  type CouponCreateBody,
  type CouponField,
  type CouponPatch,
} from "./types";

export type CouponWriteResult =
  // `coupon` is null when the reply could not be read: the change is done, and a page refresh shows it.
  | { ok: true; coupon: AdminCoupon | null }
  // A refusal about one field, shown on it.
  | { ok: false; kind: "field"; field: CouponField; errorKey: AuthErrorKey }
  | { ok: false; kind: "form"; errorKey: AuthErrorKey };

// Which field each refusal about a value belongs to.
const FIELD_OF_CODE: Partial<Record<string, CouponField>> = {
  COUPON_CODE_TAKEN: "code",
  COUPON_DATES_INVALID: "endsAt",
  PLAN_NOT_FOUND: "plans",
  PLAN_NOT_PAID: "plans",
};

// `PLAN_NOT_PAID`'s own text is about the Plans page's Free Plan; a Coupon has its own.
const KEY_OF_CODE: Partial<Record<string, AuthErrorKey>> = { PLAN_NOT_PAID: "COUPON_PLAN_NOT_PAID" };

// `patch` is what the edit tried to change: a `COUPON_IN_USE` belongs to the discount when it holds one
// (the Plans otherwise).
function refusal(
  reply: Extract<Awaited<ReturnType<typeof changeFromBrowser>>, { ok: false }>,
  patch?: CouponPatch,
): CouponWriteResult & { ok: false } {
  const errorKey = (reply.kind === "http" && reply.code && KEY_OF_CODE[reply.code]) || failureErrorKey(reply);
  if (reply.kind !== "http" || !reply.code) return { ok: false, kind: "form", errorKey };

  if (reply.code === "COUPON_IN_USE") {
    const field: CouponField =
      patch && (patch.percentOff !== undefined || patch.amountOffHalalas !== undefined) ? "discount" : "plans";
    return { ok: false, kind: "field", field, errorKey };
  }
  const field = FIELD_OF_CODE[reply.code];
  return field ? { ok: false, kind: "field", field, errorKey } : { ok: false, kind: "form", errorKey };
}

function succeeded(body: unknown): CouponWriteResult {
  const parsed = couponWriteResponseSchema.safeParse(body);
  return { ok: true, coupon: parsed.success ? parsed.data.coupon : null };
}

export async function createCoupon(body: CouponCreateBody): Promise<CouponWriteResult> {
  const reply = await changeFromBrowser("/api/v1/admin/coupons", "POST", body);
  return reply.ok ? succeeded(reply.body) : refusal(reply);
}

// Also stops (`{ stopped: true }`) and restarts (`{ stopped: false }`) a Coupon.
export async function editCoupon(couponId: string, patch: CouponPatch): Promise<CouponWriteResult> {
  const reply = await changeFromBrowser(`/api/v1/admin/coupons/${encodeURIComponent(couponId)}`, "PATCH", patch);
  return reply.ok ? succeeded(reply.body) : refusal(reply, patch);
}
