import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";

// Marks an archived Institution or Course next to its name. Archived items are hidden from Students
// but stay in the dashboard, so the history reads the same as before.
export function ArchivedBadge({ archived }: { archived: boolean }) {
  const t = useTranslations("Common");
  return archived ? <Badge variant="outline">{t("archived")}</Badge> : null;
}
