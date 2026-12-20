import { Suspense } from "react";
import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { PaymentsPagination } from "@/components/payments/payments-pagination";
import { PaymentsTable } from "@/components/payments/payments-table";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { AccountProfile } from "@/lib/accounts/fetch-account";
import { roleHasPermission } from "@/lib/auth/gate";
import { getSession } from "@/lib/auth/session";
import { fetchAccountPayments } from "@/lib/payments/fetch";
import {
  ACCOUNT_PAGE_PARAM,
  ACCOUNT_PAGE_SIZE,
  accountPaymentsHref,
  pageCount,
  parsePage,
  type RawSearchParams,
} from "@/lib/payments/query-state";
import { SectionError, SectionSkeleton } from "./section-states";

// The Account's Payments: server-paged, ten a page, the page kept in the `paymentsPage` search param.
// Loads inside its own <Suspense> with the forwarded cookie, so a failure here leaves the other
// sections alone. Not rendered at all for an Admin without `payment: read`.
export async function PaymentsSection({
  account,
  searchParams,
}: {
  account: AccountProfile;
  searchParams?: Promise<RawSearchParams>;
}) {
  const t = await getTranslations("AccountDetail.payments");
  return (
    <Suspense fallback={<SectionSkeleton label={t("loading")} />}>
      <PaymentsData accountId={account.id} searchParams={searchParams} />
    </Suspense>
  );
}

async function PaymentsData({ accountId, searchParams }: { accountId: string; searchParams?: Promise<RawSearchParams> }) {
  const [t, errors, incoming, session, params] = await Promise.all([
    getTranslations("AccountDetail.payments"),
    getTranslations("Errors"),
    headers(),
    getSession(),
    searchParams ?? Promise.resolve<RawSearchParams>({}),
  ]);
  // Only decides what to render: the backend checks the permission on every call.
  if (!roleHasPermission(session?.user.role, { payment: ["read"] })) return null;

  const page = parsePage(params[ACCOUNT_PAGE_PARAM]);
  const result = await fetchAccountPayments(accountId, page, incoming);
  if (!result.ok) return <SectionError title={t("loadFailed")} message={errors(result.errorKey)} />;

  const { payments, total } = result.data;
  const href = (target: number) => accountPaymentsHref(`/accounts/${encodeURIComponent(accountId)}`, params, target);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {total === 0 ? (
          <div className="flex flex-col items-center gap-1 rounded-md border border-dashed px-6 py-8 text-center">
            <p className="font-medium">{t("emptyTitle")}</p>
            <p className="text-sm text-muted-foreground">{t("emptyDescription")}</p>
          </div>
        ) : payments.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("pastEnd")}</p>
        ) : (
          <PaymentsTable
            payments={payments}
            showStudent={false}
            linkCoupons={roleHasPermission(session?.user.role, { pricing: ["manage"] })}
          />
        )}
        {total > 0 ? (
          <PaymentsPagination
            page={page}
            pages={pageCount(total, ACCOUNT_PAGE_SIZE)}
            from={payments.length === 0 ? 0 : (page - 1) * ACCOUNT_PAGE_SIZE + 1}
            to={(page - 1) * ACCOUNT_PAGE_SIZE + payments.length}
            total={total}
            hrefFor={href}
          />
        ) : null}
      </CardContent>
    </Card>
  );
}
