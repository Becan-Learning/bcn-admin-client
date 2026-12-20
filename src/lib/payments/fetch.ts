import "server-only";

import { failureErrorKey } from "@/lib/accounts/errors";
import type { AuthErrorKey } from "@/lib/auth/errors";
import { readBackend } from "@/lib/backend/server";
import { ACCOUNT_PAGE_SIZE, toBackendQuery, type PaymentsQueryState } from "./query-state";
import { adminPaymentsResponseSchema, type AdminPaymentsResponse } from "./types";

export type PaymentsResult = { ok: true; data: AdminPaymentsResponse } | { ok: false; errorKey: AuthErrorKey };

// One page of every Payment, with the visitor's cookie forwarded. Expected failures come back as an
// `errorKey`, never as a throw. Call it from a component inside <Suspense>: it reads request headers.
export async function fetchPayments(
  state: PaymentsQueryState,
  incoming: Pick<Headers, "get">,
): Promise<PaymentsResult> {
  const result = await readBackend(
    `/api/v1/admin/payments?${toBackendQuery(state)}`,
    adminPaymentsResponseSchema,
    incoming,
  );
  return result.ok ? result : { ok: false, errorKey: failureErrorKey(result) };
}

// One page of one Account's Payments (404 `ACCOUNT_NOT_FOUND` for an unknown Account).
export async function fetchAccountPayments(
  accountId: string,
  page: number,
  incoming: Pick<Headers, "get">,
): Promise<PaymentsResult> {
  const result = await readBackend(
    `/api/v1/admin/accounts/${encodeURIComponent(accountId)}/payments?${toBackendQuery({ page }, ACCOUNT_PAGE_SIZE)}`,
    adminPaymentsResponseSchema,
    incoming,
  );
  return result.ok ? result : { ok: false, errorKey: failureErrorKey(result) };
}
