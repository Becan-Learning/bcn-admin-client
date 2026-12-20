import Link from "next/link";
import { useTranslations } from "next-intl";
import { DateTimeWithZone } from "@/components/accounts/detail/date-time";
import { CopyButton } from "@/components/payments/copy-button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { couponHref } from "@/lib/coupons/query-state";
import type { AdminCoupon } from "@/lib/coupons/types";
import { formatSar } from "@/lib/plans/money";
import { CouponStateBadge } from "./coupon-state-badge";
import { DiscountText } from "./discount-text";

// Read-only; each code opens the Coupon's page. `planNames` maps a Plan id to its English name, and an
// id it does not know is shown as it is.
export function CouponsTable({
  coupons,
  planNames,
}: {
  coupons: AdminCoupon[];
  planNames: Readonly<Record<string, string>>;
}) {
  const t = useTranslations("Coupons");
  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("columns.code")}</TableHead>
            <TableHead>{t("columns.discount")}</TableHead>
            <TableHead>{t("columns.plans")}</TableHead>
            <TableHead>{t("columns.state")}</TableHead>
            <TableHead>{t("columns.uses")}</TableHead>
            <TableHead>{t("columns.collected")}</TableHead>
            <TableHead>{t("columns.dates")}</TableHead>
            <TableHead>{t("columns.link")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {coupons.map((coupon) => (
            <TableRow key={coupon.id}>
              <TableCell className="align-top">
                <Link
                  href={couponHref(coupon.id)}
                  className="font-mono text-sm font-medium underline-offset-4 hover:underline"
                >
                  {coupon.code}
                </Link>
                {coupon.note ? (
                  <div className="max-w-48 truncate text-xs text-muted-foreground">
                    <bdi>{coupon.note}</bdi>
                  </div>
                ) : null}
              </TableCell>
              <TableCell className="whitespace-nowrap align-top">
                <DiscountText coupon={coupon} />
              </TableCell>
              <TableCell className="align-top text-sm">
                {coupon.planIds.map((id) => planNames[id] ?? id).join(", ")}
              </TableCell>
              <TableCell className="align-top">
                <CouponStateBadge state={coupon.state} />
              </TableCell>
              <TableCell className="whitespace-nowrap align-top tabular-nums">
                {coupon.maxUses === null ? coupon.uses : t("usesOf", { uses: coupon.uses, max: coupon.maxUses })}
              </TableCell>
              <TableCell className="whitespace-nowrap align-top tabular-nums">
                {formatSar(coupon.collectedHalalas)}
              </TableCell>
              <TableCell className="whitespace-nowrap align-top text-xs">
                {coupon.startsAt ? (
                  <div>
                    {t("datesStarts")} <DateTimeWithZone iso={coupon.startsAt} />
                  </div>
                ) : null}
                {coupon.endsAt ? (
                  <div>
                    {t("datesEnds")} <DateTimeWithZone iso={coupon.endsAt} />
                  </div>
                ) : null}
                {!coupon.startsAt && !coupon.endsAt ? <span className="text-muted-foreground">{t("none")}</span> : null}
              </TableCell>
              <TableCell className="align-top">
                <CopyButton value={coupon.link} label={t("copyLinkFor", { code: coupon.code })} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
