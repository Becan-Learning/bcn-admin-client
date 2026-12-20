import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { STATE_TONE } from "@/lib/coupons/present";
import type { CouponState } from "@/lib/coupons/types";

export function CouponStateBadge({ state }: { state: CouponState }) {
  const t = useTranslations("Coupons.states");
  return <Badge variant={STATE_TONE[state]}>{t(state)}</Badge>;
}
