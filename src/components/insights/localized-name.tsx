import type { ReactNode } from "react";
import { ArchivedBadge } from "@/components/archived-badge";
import type { Localized } from "@/lib/insights/types";

// A Catalog name as the Admin reads it: the English name with an optional prefix (a code, a number),
// the Arabic name beneath. The blocks stay LTR so both lines align left; each name is isolated in a
// `<bdi>` because it is Catalog content.
export function LocalizedName({
  prefix,
  name,
  archived = false,
}: {
  prefix?: ReactNode;
  name: Localized;
  archived?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col">
      <span>
        {prefix ? <span className="font-medium">{prefix}</span> : null}
        {prefix ? " " : null}
        <bdi>{name.en}</bdi>
        {archived ? " " : null}
        <ArchivedBadge archived={archived} />
      </span>
      <span lang="ar" className="text-xs text-muted-foreground">
        <bdi>{name.ar}</bdi>
      </span>
    </div>
  );
}
