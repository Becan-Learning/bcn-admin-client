import { Suspense } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArrowLeftIcon } from "lucide-react";
import { SectionError } from "@/components/accounts/detail/section-states";
import { CouponForm } from "@/components/coupons/coupon-form";
import { PageHeader } from "@/components/shell/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { roleHasPermission } from "@/lib/auth/gate";
import { getSession } from "@/lib/auth/session";
import { fetchAdminPlans } from "@/lib/plans/fetch";
import { isPaidPlan } from "@/lib/plans/types";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Pages.couponNew");
  return { title: t("title") };
}

export default async function Page() {
  const [t, coupons] = await Promise.all([getTranslations("Pages.couponNew"), getTranslations("Coupons")]);
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <Link
        href="/coupons"
        className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon aria-hidden className="size-4" />
        {coupons("backToList")}
      </Link>
      <PageHeader title={t("title")} description={t("description")} />
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <NewCoupon />
      </Suspense>
    </div>
  );
}

async function NewCoupon() {
  const [t, errors, incoming, session] = await Promise.all([
    getTranslations("Coupons.form.plans"),
    getTranslations("Errors"),
    headers(),
    getSession(),
  ]);
  if (!roleHasPermission(session?.user.role, { pricing: ["manage"] })) notFound();

  // A Coupon applies to the paid Plans, which the backend lists with the Plans page's route.
  const result = await fetchAdminPlans(incoming);
  if (!result.ok) return <SectionError title={t("loadFailed")} message={errors(result.errorKey)} />;
  return <CouponForm plans={result.plans.filter(isPaidPlan)} />;
}
