import { useTranslations } from "next-intl";
import { discountLabel } from "@/lib/coupons/present";
import type { AdminCoupon } from "@/lib/coupons/types";

// "10% off" or "5.00 SAR off".
export function DiscountText({ coupon }: { coupon: Pick<AdminCoupon, "percentOff" | "amountOffHalalas"> }) {
  const t = useTranslations("Coupons");
  const label = discountLabel(coupon);
  return label.kind === "percent" ? t("percentOff", { percent: label.percent }) : t("amountOff", { amount: label.amount });
}
