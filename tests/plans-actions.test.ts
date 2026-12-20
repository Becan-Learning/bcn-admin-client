import { afterEach, describe, expect, it, vi } from "vitest";
import { editPlan } from "@/lib/plans/plan-actions";

const plan = {
  id: "single-course",
  name: { ar: "مادة واحدة", en: "Single course" },
  scope: "one-course",
  priceHalalas: 6900,
  comparePriceHalalas: 14900,
  isListed: true,
  termEndsOn: "2027-01-01",
  badge: { ar: "الأفضل", en: "Best" },
  featured: true,
  sortOrder: 1,
  liveAnswers: { cap: 100, resetsEachPeriod: false, countShown: false, warnAt: 10 },
};

function mockFetch(status: number, body: unknown) {
  const fn = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fn);
  return fn;
}

afterEach(() => vi.unstubAllGlobals());

describe("editPlan", () => {
  it("patches the Plan with the changed fields only and returns the Plan after the edit", async () => {
    const fn = mockFetch(200, { plan });
    const result = await editPlan("single course", { priceHalalas: 6900, note: "finals" });
    expect(result).toEqual({ ok: true, plan });
    expect(fn).toHaveBeenCalledWith(
      "/api/v1/admin/plans/single%20course",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ priceHalalas: 6900, note: "finals" }),
        headers: { "content-type": "application/json" },
      }),
    );
  });

  it("still succeeds when the reply cannot be read", async () => {
    mockFetch(200, { unexpected: true });
    expect(await editPlan("free", { featured: true })).toEqual({ ok: true, plan: null });
  });

  it("asks for confirmation, with the count, when the Term end is earlier", async () => {
    mockFetch(409, {
      error: {
        code: "TERM_END_SHORTENS_PLANS",
        message: "backend text",
        shortenedStudents: 37,
        currentTermEndsOn: "2027-01-01",
      },
    });
    expect(await editPlan("all-courses", { termEndsOn: "2026-12-25" })).toEqual({
      ok: false,
      kind: "confirm",
      shortenedStudents: 37,
      currentTermEndsOn: "2027-01-01",
    });
  });

  it("sends the confirmation with the same edit", async () => {
    const fn = mockFetch(200, { plan });
    await editPlan("all-courses", { termEndsOn: "2026-12-25", confirmShorterTermEnd: true });
    expect(fn).toHaveBeenCalledWith(
      "/api/v1/admin/plans/all-courses",
      expect.objectContaining({ body: JSON.stringify({ termEndsOn: "2026-12-25", confirmShorterTermEnd: true }) }),
    );
  });

  it("treats a Term end that had none as shortening too, with no current date", async () => {
    mockFetch(409, { error: { code: "TERM_END_SHORTENS_PLANS", message: "x", shortenedStudents: 2, currentTermEndsOn: null } });
    expect(await editPlan("all-courses", { termEndsOn: "2027-02-01" })).toMatchObject({
      kind: "confirm",
      shortenedStudents: 2,
      currentTermEndsOn: null,
    });
  });

  it("shows a refusal about a value on its own field, as a message of ours and never the backend's text", async () => {
    const refusals: [number, string, string, string][] = [
      [400, "PRICE_TOO_LOW", "price", "PRICE_TOO_LOW"],
      [400, "COMPARE_PRICE_NOT_ABOVE_PRICE", "comparePrice", "COMPARE_PRICE_NOT_ABOVE_PRICE"],
      [400, "TERM_END_IN_THE_PAST", "termEndsOn", "TERM_END_IN_THE_PAST"],
    ];
    for (const [status, code, field, errorKey] of refusals) {
      mockFetch(status, { error: { code, message: "backend text" } });
      expect(await editPlan("single-course", { priceHalalas: 50 }), code).toEqual({
        ok: false,
        kind: "field",
        field,
        errorKey,
      });
    }
  });

  it("shows every other refusal on the form", async () => {
    const refusals: [number, string, string][] = [
      [409, "PLAN_NOT_PAID", "PLAN_NOT_PAID"],
      [404, "PLAN_NOT_FOUND", "PLAN_NOT_FOUND"],
      [400, "INVALID_REQUEST", "INVALID_REQUEST"],
      [403, "ADMIN_PERMISSION_REQUIRED", "ADMIN_PERMISSION_REQUIRED"],
      [401, "UNAUTHENTICATED", "UNAUTHENTICATED"],
      [429, "RATE_LIMITED", "RATE_LIMITED"],
      [500, "SOMETHING_NEW", "UNKNOWN"],
    ];
    for (const [status, code, errorKey] of refusals) {
      mockFetch(status, { error: { code, message: "backend text" } });
      expect(await editPlan("free", { priceHalalas: 100 }), code).toEqual({ ok: false, kind: "form", errorKey });
    }
  });

  it("does not ask for confirmation on a refusal that carries no count", async () => {
    mockFetch(409, { error: { code: "TERM_END_SHORTENS_PLANS", message: "x" } });
    expect(await editPlan("all-courses", { termEndsOn: "2026-12-25" })).toEqual({
      ok: false,
      kind: "form",
      errorKey: "TERM_END_SHORTENS_PLANS",
    });
  });

  it("reports a network failure", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("offline"))));
    expect(await editPlan("free", { featured: true })).toEqual({ ok: false, kind: "form", errorKey: "NETWORK" });
  });
});
