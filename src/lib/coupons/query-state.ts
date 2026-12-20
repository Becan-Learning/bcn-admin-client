// The Coupons list and the Coupon page's Payments are paged in the URL (`?page=`). Pure.
import { pageCount, parsePage, type RawSearchParams } from "@/lib/payments/query-state";

export { pageCount, parsePage, type RawSearchParams };

export const COUPONS_PAGE_SIZE = 25;

export function couponsHref(page: number): string {
  return page > 1 ? `/coupons?page=${page}` : "/coupons";
}

export function couponHref(id: string, page = 1): string {
  const base = `/coupons/${encodeURIComponent(id)}`;
  return page > 1 ? `${base}?page=${page}` : base;
}

// The backend's list query (`limit`, `offset`).
export function couponsBackendQuery(page: number): URLSearchParams {
  return new URLSearchParams({
    limit: String(COUPONS_PAGE_SIZE),
    offset: String((page - 1) * COUPONS_PAGE_SIZE),
  });
}
