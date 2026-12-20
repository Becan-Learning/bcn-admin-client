import { useTranslations } from "next-intl";
import { DateTimeWithZone } from "@/components/accounts/detail/date-time";
import { CopyButton } from "@/components/payments/copy-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { AdminCoupon } from "@/lib/coupons/types";
import { formatSar } from "@/lib/plans/money";
import { CouponStateBadge } from "./coupon-state-badge";
import { CouponStopControl } from "./coupon-stop-control";

// How the Coupon is doing: uses, the money it brought after discount, its state and the link to share,
// with Stop (or Restart).
export function CouponResultsCard({ coupon }: { coupon: AdminCoupon }) {
  const t = useTranslations("Coupons.results");
  const common = useTranslations("Coupons");
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[auto_1fr]">
          <dt className="text-muted-foreground">{t("uses")}</dt>
          <dd className="tabular-nums">
            {coupon.maxUses === null ? coupon.uses : common("usesOf", { uses: coupon.uses, max: coupon.maxUses })}
          </dd>
          <dt className="text-muted-foreground">{t("collected")}</dt>
          <dd className="tabular-nums">{formatSar(coupon.collectedHalalas)}</dd>
          <dt className="text-muted-foreground">{t("state")}</dt>
          <dd>
            <CouponStateBadge state={coupon.state} />
          </dd>
          <dt className="text-muted-foreground">{t("link")}</dt>
          <dd className="flex items-center gap-1">
            <code className="text-xs break-all select-all">{coupon.link}</code>
            <CopyButton value={coupon.link} label={common("copyLink")} />
          </dd>
          <dt className="text-muted-foreground">{t("created")}</dt>
          <dd>
            <DateTimeWithZone iso={coupon.createdAt} />
          </dd>
          {coupon.stoppedAt ? (
            <>
              <dt className="text-muted-foreground">{t("stoppedAt")}</dt>
              <dd>
                <DateTimeWithZone iso={coupon.stoppedAt} />
              </dd>
            </>
          ) : null}
        </dl>
        <CouponStopControl couponId={coupon.id} code={coupon.code} stopped={coupon.stoppedAt !== null} />
      </CardContent>
    </Card>
  );
}
