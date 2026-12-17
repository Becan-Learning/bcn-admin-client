import "server-only";

import type { ZodType } from "zod";
import type { AuthErrorKey } from "@/lib/auth/errors";
import { readBackend } from "@/lib/backend/server";
import {
  allowanceSchema,
  catalogResponseSchema,
  enrollmentsResponseSchema,
  plansResponseSchema,
  sessionsResponseSchema,
  type AccountAllowance,
  type AdminEnrollment,
  type CatalogCourse,
  type ListedPlan,
  type SessionsResponse,
} from "./detail-types";
import { failureErrorKey } from "./errors";

export type DetailResult<T> = { ok: true; data: T } | { ok: false; errorKey: AuthErrorKey };

// One read of an Account detail route with the visitor's cookie forwarded. Expected failures come
// back as an `errorKey`, never as a throw, so each section can show its own error and the rest of
// the page still renders. Call it from a component inside <Suspense>: it needs request headers.
async function read<T>(
  path: string,
  schema: ZodType<T>,
  incoming: Pick<Headers, "get"> | null,
): Promise<DetailResult<T>> {
  const result = await readBackend(path, schema, incoming);
  return result.ok ? result : { ok: false, errorKey: failureErrorKey(result) };
}

const accountPath = (id: string) => `/api/v1/admin/accounts/${encodeURIComponent(id)}`;

export function fetchEnrollments(
  accountId: string,
  incoming: Pick<Headers, "get">,
): Promise<DetailResult<AdminEnrollment[]>> {
  return read(`${accountPath(accountId)}/enrollments`, enrollmentsResponseSchema, incoming);
}

export function fetchAccountAllowance(
  accountId: string,
  incoming: Pick<Headers, "get">,
): Promise<DetailResult<AccountAllowance>> {
  return read(`${accountPath(accountId)}/allowance`, allowanceSchema, incoming);
}

export function fetchAccountSessions(
  accountId: string,
  page: { limit: number; offset: number },
  incoming: Pick<Headers, "get">,
): Promise<DetailResult<SessionsResponse>> {
  return read(
    `${accountPath(accountId)}/sessions?limit=${page.limit}&offset=${page.offset}`,
    sessionsResponseSchema,
    incoming,
  );
}

// The public Catalog, for the Course picker. No cookie.
export function fetchCatalogCourses(): Promise<DetailResult<CatalogCourse[]>> {
  return read("/api/v1/courses", catalogResponseSchema, null);
}

// The Plans on sale, for the Plan picker. No cookie. Free is left out: it is never activated.
export async function fetchPaidPlans(): Promise<DetailResult<ListedPlan[]>> {
  const result = await read("/api/v1/plans", plansResponseSchema, null);
  if (!result.ok) return result;
  return { ok: true, data: result.data.plans.filter((plan) => plan.scope !== "free-chapter") };
}
