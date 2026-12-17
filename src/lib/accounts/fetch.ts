import "server-only";

import type { AuthErrorKey } from "@/lib/auth/errors";
import { readBackend } from "@/lib/backend/server";
import { failureErrorKey } from "./errors";
import { toBackendQuery, type AccountsQueryState } from "./query-state";
import {
  accountsResponseSchema,
  institutionsResponseSchema,
  type AccountsResponse,
  type Institution,
} from "./types";

export type AccountsResult =
  | { ok: true; data: AccountsResponse }
  | { ok: false; errorKey: AuthErrorKey };

// Fetches one page of Accounts from the backend, forwarding the visitor's cookie. Expected failures
// come back as an `errorKey`, never as a throw, so the page can show them next to the filters.
// Call it from a component inside <Suspense>: it reads request headers.
export async function fetchAccounts(
  state: AccountsQueryState,
  incoming: Pick<Headers, "get">,
): Promise<AccountsResult> {
  const result = await readBackend(
    `/api/v1/admin/accounts?${toBackendQuery(state)}`,
    accountsResponseSchema,
    incoming,
  );
  return result.ok ? result : { ok: false, errorKey: failureErrorKey(result) };
}

// The Institutions and their Majors for the filter and Profile selects, archived ones included
// (`archivedAt`), so Accounts at an archived Institution stay readable. Admin-only, so the cookie is
// forwarded. A failure is not fatal: the table still works, only the Institution and Major selects
// have no options. Call it from a component inside <Suspense>: it reads request headers.
export async function fetchInstitutions(incoming: Pick<Headers, "get">): Promise<Institution[]> {
  const result = await readBackend("/api/v1/admin/institutions", institutionsResponseSchema, incoming);
  return result.ok ? result.data : [];
}
