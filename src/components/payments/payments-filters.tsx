"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { hasActiveFilters, paymentsHref, withFilterChange, type PaymentsQueryState } from "@/lib/payments/query-state";
import { PAYMENT_STATUSES } from "@/lib/payments/types";

// Radix Select cannot hold an empty string, so "no filter" is this value.
const ALL = "all";

// The URL is the only state: a change navigates to the same page with new search params and the server
// component re-fetches.
export function PaymentsFilters({ state }: { state: PaymentsQueryState }) {
  const t = useTranslations("Payments");
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const go = (next: PaymentsQueryState) => startTransition(() => router.push(paymentsHref(next), { scroll: false }));

  return (
    <div role="search" aria-busy={pending} className="flex flex-wrap items-center gap-2">
      <Select
        value={state.status ?? ALL}
        onValueChange={(value) => go(withFilterChange(state, { status: PAYMENT_STATUSES.find((s) => s === value) }))}
      >
        <SelectTrigger aria-label={t("filters.statusLabel")} className="w-44">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{t("filters.allStatuses")}</SelectItem>
          {PAYMENT_STATUSES.map((status) => (
            <SelectItem key={status} value={status}>
              {t(`statuses.${status}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={state.needsReview === undefined ? ALL : state.needsReview ? "yes" : "no"}
        onValueChange={(value) =>
          go(withFilterChange(state, { needsReview: value === "yes" ? true : value === "no" ? false : undefined }))
        }
      >
        <SelectTrigger aria-label={t("filters.reviewLabel")} className="w-56">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{t("filters.allReview")}</SelectItem>
          <SelectItem value="yes">{t("filters.needsReview")}</SelectItem>
          <SelectItem value="no">{t("filters.notNeedsReview")}</SelectItem>
        </SelectContent>
      </Select>

      {hasActiveFilters(state) ? (
        <Button variant="ghost" size="sm" onClick={() => go({ page: 1 })}>
          {t("filters.clear")}
        </Button>
      ) : null}
    </div>
  );
}
