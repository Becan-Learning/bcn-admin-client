import type { AdminCoupon } from "@/lib/coupons/types";

// The slot for a Coupon's email list and sending its code by email (bcn-admin-client#58, over backend
// #117). Not built yet: the Coupon page already renders it, so that ticket fills in this file and never
// edits the page.
export function CouponEmailsSection({ coupon }: { coupon: AdminCoupon }) {
  void coupon;
  return null;
}
