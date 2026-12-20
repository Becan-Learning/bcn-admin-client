import { describe, expect, it } from "vitest";
import {
  ACCOUNT_PAGE_SIZE,
  accountPaymentsHref,
  hasActiveFilters,
  pageCount,
  PAGE_SIZE,
  parsePage,
  parsePaymentsSearchParams,
  paymentsHref,
  serializePaymentsState,
  toBackendQuery,
  withFilterChange,
} from "@/lib/payments/query-state";

describe("parsePaymentsSearchParams", () => {
  it("returns the defaults for an empty URL", () => {
    expect(parsePaymentsSearchParams({})).toEqual({ status: undefined, needsReview: undefined, page: 1 });
  });

  it("reads every parameter", () => {
    expect(parsePaymentsSearchParams({ status: "refunded", review: "yes", page: "4" })).toEqual({
      status: "refunded",
      needsReview: true,
      page: 4,
    });
    expect(parsePaymentsSearchParams({ review: "no" }).needsReview).toBe(false);
  });

  it("ignores values it does not know instead of failing", () => {
    expect(parsePaymentsSearchParams({ status: "paidish", review: "maybe", page: "0" })).toEqual({
      status: undefined,
      needsReview: undefined,
      page: 1,
    });
  });

  it("takes the first of a repeated parameter", () => {
    expect(parsePaymentsSearchParams({ status: ["failed", "paid"], page: ["2", "3"] })).toMatchObject({
      status: "failed",
      page: 2,
    });
  });
});

describe("parsePage", () => {
  it.each([
    [undefined, 1],
    ["", 1],
    ["abc", 1],
    ["-2", 1],
    ["1.5", 1],
    ["07", 1],
    ["3", 3],
    ["999999", 100_000],
  ])("reads %j as page %i", (raw, page) => {
    expect(parsePage(raw)).toBe(page);
  });
});

describe("serialising the state", () => {
  it("leaves defaults out", () => {
    expect(paymentsHref({ page: 1 })).toBe("/payments");
  });

  it("round-trips a full state", () => {
    const state = { status: "needs_review" as const, needsReview: false, page: 2 };
    expect(serializePaymentsState(state).toString()).toBe("status=needs_review&review=no&page=2");
    expect(parsePaymentsSearchParams(Object.fromEntries(serializePaymentsState(state)))).toEqual(state);
    expect(paymentsHref(state)).toBe("/payments?status=needs_review&review=no&page=2");
  });

  it("goes back to the first page when a filter changes", () => {
    expect(withFilterChange({ status: "paid", page: 5 }, { needsReview: true })).toEqual({
      status: "paid",
      needsReview: true,
      page: 1,
    });
  });

  it("knows when a filter is on", () => {
    expect(hasActiveFilters({ page: 3 })).toBe(false);
    expect(hasActiveFilters({ status: "paid", page: 1 })).toBe(true);
    expect(hasActiveFilters({ needsReview: false, page: 1 })).toBe(true);
  });
});

describe("toBackendQuery", () => {
  it("sends only the page for the plain list", () => {
    expect(toBackendQuery({ page: 1 }).toString()).toBe(`limit=${PAGE_SIZE}&offset=0`);
  });

  it("uses the backend's names and a row offset", () => {
    expect(toBackendQuery({ status: "needs_review", needsReview: true, page: 3 }).toString()).toBe(
      "status=needs_review&needsReview=true&limit=25&offset=50",
    );
    expect(toBackendQuery({ needsReview: false, page: 1 }).get("needsReview")).toBe("false");
  });

  it("takes the page size of the Account section", () => {
    expect(toBackendQuery({ page: 3 }, ACCOUNT_PAGE_SIZE).toString()).toBe("limit=10&offset=20");
  });
});

describe("paging", () => {
  it("counts at least one page", () => {
    expect(pageCount(0)).toBe(1);
    expect(pageCount(25)).toBe(1);
    expect(pageCount(26)).toBe(2);
    expect(pageCount(21, ACCOUNT_PAGE_SIZE)).toBe(3);
  });

  it("keeps the other search params on the Account page, and drops the param on page 1", () => {
    const params = { sessionsPage: "2", paymentsPage: "4" };
    expect(accountPaymentsHref("/accounts/u1", params, 3)).toBe("/accounts/u1?sessionsPage=2&paymentsPage=3");
    expect(accountPaymentsHref("/accounts/u1", params, 1)).toBe("/accounts/u1?sessionsPage=2");
    expect(accountPaymentsHref("/accounts/u1", {}, 1)).toBe("/accounts/u1");
  });
});
