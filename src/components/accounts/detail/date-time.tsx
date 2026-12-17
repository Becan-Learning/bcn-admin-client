import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { formatDateTime, formatDateTime12h, readInstant } from "@/lib/datetime";

// "17 Dec 2026, 00:30 Riyadh". An unreadable date is shown as it came.
export function DateTimeWithZone({ iso }: { iso: string }) {
  const t = useTranslations("Common");
  const instant = readInstant(iso);
  return instant ? t("riyadhDateTime", { date: formatDateTime(instant) }) : iso;
}

// Values for a `t.rich` message that holds `<time>{date}</time>`: the date inside a <time> element.
// An unreadable date renders as nothing.
export function timeValues(value: Date | string): {
  date: string;
  time: (chunks: ReactNode) => ReactNode;
} {
  const instant = readInstant(value);
  return {
    date: instant ? formatDateTime12h(instant) : "",
    time: (chunks) =>
      instant ? <time dateTime={instant.toISOString()}>{chunks}</time> : null,
  };
}
