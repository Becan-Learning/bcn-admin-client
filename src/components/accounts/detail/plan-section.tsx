import { Suspense } from "react";
import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { fetchAccountAllowance, fetchCatalogCourses, fetchPaidPlans } from "@/lib/accounts/fetch-detail";
import type { AccountProfile } from "@/lib/accounts/fetch-account";
import { roleHasPermission } from "@/lib/auth/gate";
import { getSession } from "@/lib/auth/session";
import { PlanCard } from "./plan-card";
import { SectionError, SectionSkeleton } from "./section-states";

// The Plan card: the Account's Plan and Live answers (the backend computes them exactly as for the
// Student's own /me/allowance), and the staff actions when the viewer holds `plan: manage`. Loads inside
// its own <Suspense> with the forwarded cookie, so a failure here leaves the other sections alone. The
// Plans on sale and the Catalog are public reads; if either fails the card still shows the Plan and the
// affected form says so.
export async function PlanSection({ account }: { account: AccountProfile }) {
  const t = await getTranslations("AccountDetail.plan");
  return (
    <Suspense fallback={<SectionSkeleton label={t("loading")} />}>
      <PlanData account={account} />
    </Suspense>
  );
}

async function PlanData({ account }: { account: AccountProfile }) {
  const [t, errors, incoming, session] = await Promise.all([
    getTranslations("AccountDetail.plan"),
    getTranslations("Errors"),
    headers(),
    getSession(),
  ]);
  const [allowance, plans, catalog] = await Promise.all([
    fetchAccountAllowance(account.id, incoming),
    fetchPaidPlans(),
    fetchCatalogCourses(),
  ]);
  if (!allowance.ok) return <SectionError title={t("loadFailed")} message={errors(allowance.errorKey)} />;

  // Only decides what to render: the backend checks the permission on every call.
  const canManage = roleHasPermission(session?.user.role, { plan: ["manage"] });

  return (
    <PlanCard
      accountId={account.id}
      studentName={account.name}
      allowance={allowance.data}
      plans={plans.ok ? plans.data : null}
      catalog={catalog.ok ? catalog.data : null}
      canManage={canManage}
    />
  );
}
