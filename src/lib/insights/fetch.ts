import "server-only";

import { failureErrorKey } from "@/lib/accounts/errors";
import type { AuthErrorKey } from "@/lib/auth/errors";
import { readBackend } from "@/lib/backend/server";
import type { InsightsRange } from "./range";
import { insightsSchema, type Insights } from "./types";

export type InsightsResult =
  | { ok: true; data: Insights }
  | { ok: false; errorKey: AuthErrorKey };

// Fetches every Insights section in one call, forwarding the visitor's cookie. Expected failures come
// back as an `errorKey`, never as a throw. Call it from a component inside <Suspense>: it reads
// request headers.
export async function fetchInsights(
  range: InsightsRange,
  incoming: Pick<Headers, "get">,
): Promise<InsightsResult> {
  const result = await readBackend(`/api/v1/admin/insights?range=${range}`, insightsSchema, incoming);
  return result.ok ? result : { ok: false, errorKey: failureErrorKey(result) };
}
