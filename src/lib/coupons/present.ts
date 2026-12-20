// What a Coupon says in words: the discount and the state's badge tone.
import { formatSar } from "@/lib/plans/money";
import type { BadgeTone } from "@/lib/payments/present";
import type { AdminCoupon, CouponState } from "./types";

export const STATE_TONE: Record<CouponState, BadgeTone> = {
  active: "default",
  scheduled: "outline",
  used_up: "secondary",
  ended: "secondary",
  stopped: "destructive",
};

export type DiscountLabel = { kind: "percent"; percent: number } | { kind: "amount"; amount: string };

// "10" per cent, or the fixed amount in SAR.
export function discountLabel(coupon: Pick<AdminCoupon, "percentOff" | "amountOffHalalas">): DiscountLabel {
  if (coupon.percentOff !== null) return { kind: "percent", percent: coupon.percentOff };
  return { kind: "amount", amount: formatSar(coupon.amountOffHalalas ?? 0) };
}
