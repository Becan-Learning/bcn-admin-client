// The Payments page's state, kept in the URL so a reload or the back button restores it. Pure
// functions only: parse the search params into a state, serialise it back, and build the query the
// backend takes (`GET /api/v1/admin/payments`).
import { PAYMENT_STATUSES, type PaymentStatus } from "./types";

export const PAGE_SIZE = 25;
// The Payments section on an Account shows fewer rows, like its Sessions section.
export const ACCOUNT_PAGE_SIZE = 10;
export const ACCOUNT_PAGE_PARAM = "paymentsPage";

export type PaymentsQueryState = {
  status?: PaymentStatus;
  // `true`: only the Payments staff must refund; `false`: all the others.
  needsReview?: boolean;
  // 1-based.
  page: number;
};

export const DEFAULT_STATE: PaymentsQueryState = { page: 1 };

export type RawSearchParams = Record<string, string | string[] | undefined>;

// A page this high is nonsense; capping keeps `offset` a safe integer.
const MAX_PAGE = 100_000;

function first(raw: string | string[] | undefined): string | undefined {
  return Array.isArray(raw) ? raw[0] : raw;
}

// A 1-based page number; a missing or bad value is page 1.
export function parsePage(raw: string | string[] | undefined): number {
  const value = first(raw) ?? "";
  return /^[1-9]\d{0,5}$/.test(value) ? Math.min(Number(value), MAX_PAGE) : 1;
}

// Never throws: a missing or bad value falls back to the default, so a hand-edited URL still renders.
export function parsePaymentsSearchParams(params: RawSearchParams): PaymentsQueryState {
  const status = PAYMENT_STATUSES.find((value) => value === first(params.status));
  const review = first(params.review);
  return {
    status,
    needsReview: review === "yes" ? true : review === "no" ? false : undefined,
    page: parsePage(params.page),
  };
}

// Defaults are left out, so the plain list has a clean URL.
export function serializePaymentsState(state: PaymentsQueryState): URLSearchParams {
  const params = new URLSearchParams();
  if (state.status) params.set("status", state.status);
  if (state.needsReview !== undefined) params.set("review", state.needsReview ? "yes" : "no");
  if (state.page > 1) params.set("page", String(state.page));
  return params;
}

export function paymentsHref(state: PaymentsQueryState): string {
  const query = serializePaymentsState(state).toString();
  return query ? `/payments?${query}` : "/payments";
}

// Changing a filter starts again from the first page.
export function withFilterChange(
  state: PaymentsQueryState,
  change: Partial<Omit<PaymentsQueryState, "page">>,
): PaymentsQueryState {
  return { ...state, ...change, page: 1 };
}

export function hasActiveFilters(state: PaymentsQueryState): boolean {
  return state.status !== undefined || state.needsReview !== undefined;
}

// The backend's query: same names as its zod schema in src/routes/admin-payment.routes.ts.
export function toBackendQuery(state: PaymentsQueryState, pageSize = PAGE_SIZE): URLSearchParams {
  const params = new URLSearchParams();
  if (state.status) params.set("status", state.status);
  if (state.needsReview !== undefined) params.set("needsReview", String(state.needsReview));
  params.set("limit", String(pageSize));
  params.set("offset", String((state.page - 1) * pageSize));
  return params;
}

export function pageCount(total: number, pageSize = PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

// The href of a page of the Account section, keeping the other search params. Page 1 drops the param.
export function accountPaymentsHref(
  pathname: string,
  params: RawSearchParams,
  page: number,
): string {
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (key === ACCOUNT_PAGE_PARAM) continue;
    const one = first(value);
    if (one !== undefined) next.set(key, one);
  }
  if (page > 1) next.set(ACCOUNT_PAGE_PARAM, String(page));
  const query = next.toString();
  return query ? `${pathname}?${query}` : pathname;
}
