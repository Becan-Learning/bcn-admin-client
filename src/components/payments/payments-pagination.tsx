import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

// Server-rendered links, so a page is a plain navigation. `from` and `to` are the 1-based rows shown.
export function PaymentsPagination({
  page,
  pages,
  from,
  to,
  total,
  hrefFor,
  ariaLabel,
}: {
  page: number;
  pages: number;
  from: number;
  to: number;
  total: number;
  hrefFor: (page: number) => string;
  // Names the pager for another list that reuses it; the Payments' own label otherwise.
  ariaLabel?: string;
}) {
  const t = useTranslations("Payments.pagination");
  return (
    <nav
      aria-label={ariaLabel ?? t("label")}
      className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground"
    >
      <span>{t("summary", { from, to, total })}</span>
      <div className="flex items-center gap-2">
        <span>{t("page", { page, pages })}</span>
        {page > 1 ? (
          <Button asChild variant="outline" size="sm">
            <Link href={hrefFor(page - 1)} scroll={false}>
              {t("previous")}
            </Link>
          </Button>
        ) : (
          <Button variant="outline" size="sm" disabled>
            {t("previous")}
          </Button>
        )}
        {page < pages ? (
          <Button asChild variant="outline" size="sm">
            <Link href={hrefFor(page + 1)} scroll={false}>
              {t("next")}
            </Link>
          </Button>
        ) : (
          <Button variant="outline" size="sm" disabled>
            {t("next")}
          </Button>
        )}
      </div>
    </nav>
  );
}
