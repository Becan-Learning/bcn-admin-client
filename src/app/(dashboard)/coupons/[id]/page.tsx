import { Suspense } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArrowLeftIcon } from "lucide-react";
import { SectionError } from "@/components/accounts/detail/section-states";
import { CouponEmailsSection } from "@/components/coupons/coupon-emails-section";
import { CouponForm } from "@/components/coupons/coupon-form";
import { CouponResultsCard } from "@/components/coupons/coupon-results-card";
import { CouponStateBadge } from "@/components/coupons/coupon-state-badge";
import { PaymentsPagination } from "@/components/payments/payments-pagination";
import { PaymentsTable } from "@/components/payments/payments-table";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { roleHasPermission } from "@/lib/auth/gate";
import { getSession } from "@/lib/auth/session";
import { fetchCoupon } from "@/lib/coupons/fetch";
import {
  COUPONS_PAGE_SIZE,
  couponHref,
  pageCount,
  parsePage,
  type RawSearchParams,
} from "@/lib/coupons/query-state";
import { fetchAdminPlans } from "@/lib/plans/fetch";
import { isPaidPlan } from "@/lib/plans/types";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Pages.coupons");
  return { title: t("title") };
}

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  const t = await getTranslations("Coupons");
  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <Link
        href="/coupons"
        className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon aria-hidden className="size-4" />
        {t("backToList")}
      </Link>
      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
        <CouponPage params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

// Reads the cookie, so it sits inside <Suspense>. Results, the edit form, the email-list slot and the
// Coupon's Payments, in that order.
async function CouponPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  const [{ id }, query, t, errors, incoming, session] = await Promise.all([
    params,
    searchParams,
    getTranslations("Coupons"),
    getTranslations("Errors"),
    headers(),
    getSession(),
  ]);
  // Hidden by route from an Admin without `pricing: manage`. Only decides what to render: the backend
  // checks the permission on every call.
  if (!roleHasPermission(session?.user.role, { pricing: ["manage"] })) notFound();

  const page = parsePage(query.page);
  const [result, plans] = await Promise.all([fetchCoupon(id, page, incoming), fetchAdminPlans(incoming)]);
  if (!result.ok && result.notFound) notFound();
  if (!result.ok) return <SectionError title={t("loadFailed")} message={errors(result.errorKey)} />;

  const { coupon, payments, total } = result.data;
  return (
    <>
      <PageHeader title={coupon.code} description={coupon.note ?? undefined}>
        <div className="pt-1">
          <CouponStateBadge state={coupon.state} />
        </div>
      </PageHeader>

      <CouponResultsCard coupon={coupon} />

      {plans.ok ? (
        <CouponForm coupon={coupon} plans={plans.plans.filter(isPaidPlan)} />
      ) : (
        <SectionError title={t("form.plans.loadFailed")} message={errors(plans.errorKey)} />
      )}

      <CouponEmailsSection coupon={coupon} />

      <Card>
        <CardHeader>
          <CardTitle>{t("payments.title")}</CardTitle>
          <CardDescription>{t("payments.description")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {total === 0 ? (
            <div className="flex flex-col items-center gap-1 rounded-md border border-dashed px-6 py-8 text-center">
              <p className="font-medium">{t("payments.emptyTitle")}</p>
              <p className="text-sm text-muted-foreground">{t("payments.emptyDescription")}</p>
            </div>
          ) : payments.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("payments.pastEnd")}</p>
          ) : (
            <PaymentsTable payments={payments} showStudent />
          )}
          {total > 0 ? (
            <PaymentsPagination
              page={page}
              pages={pageCount(total, COUPONS_PAGE_SIZE)}
              from={payments.length === 0 ? 0 : (page - 1) * COUPONS_PAGE_SIZE + 1}
              to={(page - 1) * COUPONS_PAGE_SIZE + payments.length}
              total={total}
              hrefFor={(target) => couponHref(coupon.id, target)}
            />
          ) : null}
        </CardContent>
      </Card>
    </>
  );
}
