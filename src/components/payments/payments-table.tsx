import Link from "next/link";
import { useTranslations } from "next-intl";
import { CourseName } from "@/components/accounts/detail/course-name";
import { DateTimeWithZone } from "@/components/accounts/detail/date-time";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { couponHref } from "@/lib/coupons/query-state";
import { methodKey, money, refundSummary, STATUS_TONE, upgradeSource } from "@/lib/payments/present";
import type { AdminPayment } from "@/lib/payments/types";
import { CopyButton } from "./copy-button";

// Read-only. `showStudent` is off on an Account's own list, where every row is that Account's.
// `linkCoupons` makes a Coupon's code a link to its page: on only for an Admin who may open it, and off
// on the Coupon's own page.
export function PaymentsTable({
  payments,
  showStudent,
  linkCoupons = false,
}: {
  payments: AdminPayment[];
  showStudent: boolean;
  linkCoupons?: boolean;
}) {
  const t = useTranslations("Payments");
  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("columns.date")}</TableHead>
            {showStudent ? <TableHead>{t("columns.student")}</TableHead> : null}
            <TableHead>{t("columns.purchase")}</TableHead>
            <TableHead>{t("columns.price")}</TableHead>
            <TableHead>{t("columns.coupon")}</TableHead>
            <TableHead>{t("columns.discount")}</TableHead>
            <TableHead>{t("columns.charged")}</TableHead>
            <TableHead>{t("columns.refund")}</TableHead>
            <TableHead>{t("columns.status")}</TableHead>
            <TableHead>{t("columns.moyasarId")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {payments.map((payment) => (
            <PaymentRow key={payment.id} payment={payment} showStudent={showStudent} linkCoupons={linkCoupons} />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function PaymentRow({
  payment,
  showStudent,
  linkCoupons,
}: {
  payment: AdminPayment;
  showStudent: boolean;
  linkCoupons: boolean;
}) {
  const t = useTranslations("Payments");
  const from = upgradeSource(payment);
  const refund = refundSummary(payment);
  const method = methodKey(payment.method);

  return (
    <TableRow>
      <TableCell className="whitespace-nowrap align-top">
        <DateTimeWithZone iso={payment.createdAt} />
        {payment.paidAt ? (
          <div className="text-xs text-muted-foreground">
            {t("paidAt")} <DateTimeWithZone iso={payment.paidAt} />
          </div>
        ) : null}
      </TableCell>

      {showStudent ? (
        <TableCell className="align-top">
          {payment.student ? (
            <div className="flex flex-col">
              <Link
                href={`/accounts/${encodeURIComponent(payment.student.id)}`}
                className="underline-offset-4 hover:underline"
              >
                <bdi>{payment.student.name}</bdi>
              </Link>
              <span className="text-xs text-muted-foreground">
                <bdi>{payment.student.email}</bdi>
              </span>
            </div>
          ) : (
            <span className="text-muted-foreground">{t("removedAccount")}</span>
          )}
        </TableCell>
      ) : null}

      <TableCell className="align-top">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span>
              <bdi>{payment.plan.name.en}</bdi>
            </span>
            <Badge variant={payment.kind === "upgrade" ? "default" : "outline"}>{t(`kinds.${payment.kind}`)}</Badge>
          </div>
          {payment.course ? <CourseName code={payment.course.code} name={payment.course.name} /> : null}
          {from ? (
            <span className="text-xs text-muted-foreground">
              {from.course
                ? t("upgradedFromCourse", { plan: from.plan, course: from.course })
                : t("upgradedFrom", { plan: from.plan })}
            </span>
          ) : null}
        </div>
      </TableCell>

      <TableCell className="whitespace-nowrap align-top tabular-nums">
        {money(payment.priceHalalas, payment.currency)}
      </TableCell>

      <TableCell className="align-top">
        {payment.coupon ? (
          linkCoupons ? (
            <Link
              href={couponHref(payment.coupon.id)}
              className="font-mono text-sm underline-offset-4 hover:underline"
            >
              {payment.coupon.code}
            </Link>
          ) : (
            <span className="font-mono text-sm">{payment.coupon.code}</span>
          )
        ) : (
          <span className="text-muted-foreground">{t("noCoupon")}</span>
        )}
      </TableCell>

      <TableCell className="whitespace-nowrap align-top tabular-nums">
        {payment.discountHalalas > 0 ? (
          t("discountOff", { amount: money(payment.discountHalalas, payment.currency) })
        ) : (
          <span className="text-muted-foreground">{t("noDiscount")}</span>
        )}
      </TableCell>

      <TableCell className="whitespace-nowrap align-top tabular-nums">
        {money(payment.amountHalalas, payment.currency)}
        {method ? <div className="text-xs text-muted-foreground">{t(`methods.${method}`)}</div> : null}
      </TableCell>

      <TableCell className="align-top">
        {refund.kind === "none" ? (
          <span className="text-muted-foreground">{t("noRefund")}</span>
        ) : (
          <div className="flex flex-col text-sm">
            <span className="whitespace-nowrap tabular-nums">
              {refund.partial ? t("refundedPartly", { amount: refund.amount }) : t("refundedFully", { amount: refund.amount })}
            </span>
            {refund.at ? (
              <span className="text-xs text-muted-foreground">
                <DateTimeWithZone iso={refund.at} />
              </span>
            ) : null}
            <span className="text-xs text-muted-foreground">
              {refund.effect ? t(`refundEffects.${refund.effect}`) : t("refundEffects.partial")}
            </span>
          </div>
        )}
      </TableCell>

      <TableCell className="align-top">
        <div className="flex max-w-64 flex-col items-start gap-1">
          <Badge variant={STATUS_TONE[payment.status]}>{t(`statuses.${payment.status}`)}</Badge>
          {payment.reviewReason ? (
            <span className="text-xs text-muted-foreground">{t(`reviewReasons.${payment.reviewReason}`)}</span>
          ) : null}
          {payment.failureReason ? (
            <span className="text-xs text-muted-foreground">
              {t("failureReason")} <bdi>{payment.failureReason}</bdi>
            </span>
          ) : null}
        </div>
      </TableCell>

      <TableCell className="align-top">
        {payment.moyasarPaymentId ? (
          <div className="flex items-center gap-1">
            <code className="text-xs break-all select-all">{payment.moyasarPaymentId}</code>
            <CopyButton value={payment.moyasarPaymentId} label={t("copyMoyasarId")} />
          </div>
        ) : (
          <span className="text-muted-foreground">{t("noMoyasarId")}</span>
        )}
      </TableCell>
    </TableRow>
  );
}
