import { afterEach, describe, expect, it, vi } from "vitest";
import { activatePlan, changePlan, endPlan, grantLiveAnswers } from "@/lib/accounts/plan-actions";

const allowance = {
  unlimited: false,
  plan: { id: "all-courses", name: { ar: "الكل", en: "All courses" }, scope: "all-courses", courseId: null, termEndsOn: "2027-06-30" },
  period: { start: "2026-12-15T00:00:00.000Z", end: "2027-01-15T00:00:00.000Z" },
  liveAnswers: { cap: 150, used: 0, left: 150, countShown: false, warnAt: 15, granted: 0, resetsAt: null },
};

function mockFetch(status: number, body: unknown) {
  const fn = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fn);
  return fn;
}

afterEach(() => vi.unstubAllGlobals());

describe("plan actions", () => {
  it("posts each action to its own route with a JSON body and returns the Allowance", async () => {
    const fn = mockFetch(200, allowance);
    const calls = [
      [() => activatePlan("acc 1", { planId: "all-courses", note: "TRF" }), "plan/activate", { planId: "all-courses", note: "TRF" }],
      [() => changePlan("acc 1", { planId: "single-course", courseId: "phys101" }), "plan/change", { planId: "single-course", courseId: "phys101" }],
      [() => endPlan("acc 1", {}), "plan/end", {}],
      [() => grantLiveAnswers("acc 1", { amount: 20 }), "live-answer-grants", { amount: 20 }],
    ] as const;
    for (const [call, route, body] of calls) {
      fn.mockClear();
      const result = await call();
      expect(result).toMatchObject({ ok: true, allowance: { plan: { id: "all-courses" } } });
      expect(fn).toHaveBeenCalledWith(
        `/api/v1/admin/accounts/acc%201/${route}`,
        expect.objectContaining({ method: "POST", body: JSON.stringify(body) }),
      );
    }
  });

  it("still succeeds when the reply cannot be read", async () => {
    mockFetch(201, { unexpected: true });
    expect(await grantLiveAnswers("a", { amount: 5 })).toEqual({ ok: true, allowance: null });
  });

  it("maps the backend's refusals to error keys, never to its text", async () => {
    const refusals: [number, string, string][] = [
      [404, "PLAN_NOT_FOUND", "PLAN_NOT_FOUND"],
      [409, "PLAN_NOT_PAID", "PLAN_NOT_PAID"],
      [409, "PLAN_NOT_AVAILABLE", "PLAN_NOT_AVAILABLE"],
      [400, "COURSE_REQUIRED", "COURSE_REQUIRED"],
      [404, "COURSE_NOT_FOUND", "COURSE_NOT_FOUND"],
      [400, "COURSE_NOT_ALLOWED", "COURSE_NOT_ALLOWED"],
      [409, "NOT_ON_PAID_PLAN", "NOT_ON_PAID_PLAN"],
      [409, "PLAN_UNCHANGED", "PLAN_UNCHANGED"],
      [409, "ACCOUNT_UNLIMITED", "ACCOUNT_UNLIMITED"],
      [409, "LIVE_ANSWERS_UNLIMITED", "LIVE_ANSWERS_UNLIMITED"],
      [400, "INVALID_REQUEST", "INVALID_REQUEST"],
      [403, "ADMIN_PERMISSION_REQUIRED", "ADMIN_PERMISSION_REQUIRED"],
      [401, "UNAUTHENTICATED", "UNAUTHENTICATED"],
      [429, "RATE_LIMITED", "RATE_LIMITED"],
      [500, "SOMETHING_NEW", "UNKNOWN"],
    ];
    for (const [status, code, errorKey] of refusals) {
      mockFetch(status, { error: { code, message: "backend text" } });
      expect(await endPlan("a", {}), code).toEqual({ ok: false, errorKey });
    }
  });

  it("reports a network failure", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("offline"))));
    expect(await endPlan("a", {})).toEqual({ ok: false, errorKey: "NETWORK" });
  });
});
