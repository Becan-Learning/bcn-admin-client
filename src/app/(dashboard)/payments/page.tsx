import { Suspense } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { SectionError } from "@/components/accounts/detail/section-states";
import { PaymentsFilters } from "@/components/payments/payments-filters";
import { PaymentsPagination } from "@/components/payments/payments-pagination";
import { PaymentsTable } from "@/components/payments/payments-table";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { roleHasPermission } from "@/lib/auth/gate";
import { getSession } from "@/lib/auth/session";
import { fetchPayments } from "@/lib/payments/fetch";
import {
  hasActiveFilters,
  PAGE_SIZE,
  pageCount,
  parsePaymentsSearchParams,
  paymentsHref,
  type RawSearchParams,
} from "@/lib/payments/query-state";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Pages.payments");
  return { title: t("title") };
}

export default async function Page({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const t = await getTranslations("Pages.payments");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")} />
      {/* The session, the search params and the backend read need the request: Suspense (Cache Components). */}
      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
        <Payments searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Payments({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const [t, errors, incoming, session, params] = await Promise.all([
    getTranslations("Payments"),
    getTranslations("Errors"),
    headers(),
    getSession(),
    searchParams,
  ]);
  // Hidden by route from an Admin without `payment: read`, as in the sidebar. Only decides what to
  // render: the backend checks the permission on every call.
  if (!roleHasPermission(session?.user.role, { payment: ["read"] })) notFound();

  const state = parsePaymentsSearchParams(params);
  const result = await fetchPayments(state, incoming);

  return (
    <div className="flex flex-col gap-4">
      <PaymentsFilters state={state} />
      {!result.ok ? (
        <SectionError title={t("loadFailed")} message={errors(result.errorKey)} />
      ) : result.data.payments.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-md border border-dashed px-6 py-12 text-center">
          <p className="font-medium">
            {result.data.total > 0 ? t("pastEndTitle") : hasActiveFilters(state) ? t("noMatchesTitle") : t("emptyTitle")}
          </p>
          <p className="text-sm text-muted-foreground">
            {result.data.total > 0
              ? t("pastEndDescription")
              : hasActiveFilters(state)
                ? t("noMatchesDescription")
                : t("emptyDescription")}
          </p>
          {result.data.total > 0 ? (
            <Button asChild variant="outline" size="sm">
              <Link href={paymentsHref({ ...state, page: 1 })}>{t("pagination.first")}</Link>
            </Button>
          ) : null}
        </div>
      ) : (
        <>
          <PaymentsTable
            payments={result.data.payments}
            showStudent
            linkCoupons={roleHasPermission(session?.user.role, { pricing: ["manage"] })}
          />
          <PaymentsPagination
            page={state.page}
            pages={pageCount(result.data.total)}
            from={(state.page - 1) * PAGE_SIZE + 1}
            to={(state.page - 1) * PAGE_SIZE + result.data.payments.length}
            total={result.data.total}
            hrefFor={(page) => paymentsHref({ ...state, page })}
          />
        </>
      )}
    </div>
  );
}
