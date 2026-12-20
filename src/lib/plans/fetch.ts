import "server-only";

import type { AuthErrorKey } from "@/lib/auth/errors";
import { failureErrorKey } from "@/lib/accounts/errors";
import { readBackend } from "@/lib/backend/server";
import { adminPlansResponseSchema, type AdminPlan } from "./types";

export type AdminPlansResult = { ok: true; plans: AdminPlan[] } | { ok: false; errorKey: AuthErrorKey };

// All three Plans, listed or not, with the visitor's cookie forwarded. Needs request headers, so call it
// from a component inside <Suspense>. Never throws.
export async function fetchAdminPlans(incoming: Pick<Headers, "get">): Promise<AdminPlansResult> {
  const result = await readBackend("/api/v1/admin/plans", adminPlansResponseSchema, incoming);
  return result.ok ? { ok: true, plans: result.data.plans } : { ok: false, errorKey: failureErrorKey(result) };
}
