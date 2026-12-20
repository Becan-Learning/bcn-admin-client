import { Suspense } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PlusIcon } from "lucide-react";
import { SectionError } from "@/components/accounts/detail/section-states";
import { CouponsTable } from "@/components/coupons/coupons-table";
import { PaymentsPagination } from "@/components/payments/payments-pagination";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { roleHasPermission } from "@/lib/auth/gate";
import { getSession } from "@/lib/auth/session";
import { fetchCoupons } from "@/lib/coupons/fetch";
import { COUPONS_PAGE_SIZE, couponsHref, pageCount, parsePage, type RawSearchParams } from "@/lib/coupons/query-state";
import { fetchAdminPlans } from "@/lib/plans/fetch";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Pages.coupons");
  return { title: t("title") };
}

export default async function Page({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const t = await getTranslations("Pages.coupons");
  const coupons = await getTranslations("Coupons");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")}>
        <div className="pt-2">
          <Button asChild size="sm">
            <Link href="/coupons/new">
              <PlusIcon aria-hidden />
              {coupons("create")}
            </Link>
          </Button>
        </div>
      </PageHeader>
      {/* The session, the search params and the backend read need the request: Suspense (Cache Components). */}
      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
        <Coupons searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Coupons({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const [t, errors, incoming, session, params] = await Promise.all([
    getTranslations("Coupons"),
    getTranslations("Errors"),
    headers(),
    getSession(),
    searchParams,
  ]);
  // Hidden by route from an Admin without `pricing: manage`, as in the sidebar. Only decides what to
  // render: the backend checks the permission on every call.
  if (!roleHasPermission(session?.user.role, { pricing: ["manage"] })) notFound();

  const page = parsePage(params.page);
  // The Plans only give the table their names: without them it shows the ids.
  const [result, plans] = await Promise.all([fetchCoupons(page, incoming), fetchAdminPlans(incoming)]);
  if (!result.ok) return <SectionError title={t("loadFailed")} message={errors(result.errorKey)} />;

  const { coupons, total } = result.data;
  const planNames = plans.ok ? Object.fromEntries(plans.plans.map((plan) => [plan.id, plan.name.en])) : {};

  if (coupons.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-md border border-dashed px-6 py-12 text-center">
        <p className="font-medium">{total > 0 ? t("pastEndTitle") : t("emptyTitle")}</p>
        <p className="text-sm text-muted-foreground">{total > 0 ? t("pastEndDescription") : t("emptyDescription")}</p>
        {total > 0 ? (
          <Button asChild variant="outline" size="sm">
            <Link href={couponsHref(1)}>{t("pagination.first")}</Link>
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <CouponsTable coupons={coupons} planNames={planNames} />
      <PaymentsPagination
        page={page}
        pages={pageCount(total, COUPONS_PAGE_SIZE)}
        from={(page - 1) * COUPONS_PAGE_SIZE + 1}
        to={(page - 1) * COUPONS_PAGE_SIZE + coupons.length}
        total={total}
        hrefFor={couponsHref}
        ariaLabel={t("pagination.label")}
      />
    </div>
  );
}
