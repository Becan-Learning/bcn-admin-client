import { Suspense } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { SectionError } from "@/components/accounts/detail/section-states";
import { PlanEditCard } from "@/components/plans/plan-edit-card";
import { PageHeader } from "@/components/shell/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { roleHasPermission } from "@/lib/auth/gate";
import { getSession } from "@/lib/auth/session";
import { fetchAdminPlans } from "@/lib/plans/fetch";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Pages.plans");
  return { title: t("title") };
}

export default function Page() {
  // The session and the backend read need the request, so everything sits inside Suspense (Cache Components).
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <PlansPage />
    </Suspense>
  );
}

async function PlansPage() {
  const [t, errors, incoming, session] = await Promise.all([
    getTranslations("Pages.plans"),
    getTranslations("Errors"),
    headers(),
    getSession(),
  ]);
  // Hidden by route from an Admin without `pricing: manage`, as in the sidebar. Only decides what to
  // render: the backend checks the permission on every call.
  if (!roleHasPermission(session?.user.role, { pricing: ["manage"] })) notFound();

  const result = await fetchAdminPlans(incoming);
  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")} />
      {result.ok ? (
        result.plans.map((plan) => <PlanEditCard key={plan.id} plan={plan} />)
      ) : (
        <SectionError title={t("loadFailed")} message={errors(result.errorKey)} />
      )}
    </div>
  );
}
