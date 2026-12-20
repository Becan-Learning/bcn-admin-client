import "server-only";

import { failureErrorKey } from "@/lib/accounts/errors";
import type { AuthErrorKey } from "@/lib/auth/errors";
import { readBackend } from "@/lib/backend/server";
import { toBackendQuery } from "@/lib/payments/query-state";
import { COUPONS_PAGE_SIZE, couponsBackendQuery } from "./query-state";
import { couponDetailResponseSchema, couponsResponseSchema, type CouponDetailResponse, type CouponsResponse } from "./types";

export type CouponsResult = { ok: true; data: CouponsResponse } | { ok: false; errorKey: AuthErrorKey };
export type CouponResult =
  | { ok: true; data: CouponDetailResponse }
  // The id names no Coupon (a 404, or a 400 for an id that is not a UUID).
  | { ok: false; notFound: true }
  | { ok: false; notFound: false; errorKey: AuthErrorKey };

// One page of the Coupons, newest first, with the visitor's cookie forwarded. Needs request headers, so
// call it from a component inside <Suspense>. Never throws.
export async function fetchCoupons(page: number, incoming: Pick<Headers, "get">): Promise<CouponsResult> {
  const result = await readBackend(
    `/api/v1/admin/coupons?${couponsBackendQuery(page)}`,
    couponsResponseSchema,
    incoming,
  );
  return result.ok ? result : { ok: false, errorKey: failureErrorKey(result) };
}

// One Coupon with a page of its Payments (every status, newest first).
export async function fetchCoupon(id: string, page: number, incoming: Pick<Headers, "get">): Promise<CouponResult> {
  const result = await readBackend(
    `/api/v1/admin/coupons/${encodeURIComponent(id)}?${toBackendQuery({ page }, COUPONS_PAGE_SIZE)}`,
    couponDetailResponseSchema,
    incoming,
  );
  if (result.ok) return result;
  if (result.kind === "http" && (result.code === "COUPON_NOT_FOUND" || result.status === 400)) {
    return { ok: false, notFound: true };
  }
  return { ok: false, notFound: false, errorKey: failureErrorKey(result) };
}
