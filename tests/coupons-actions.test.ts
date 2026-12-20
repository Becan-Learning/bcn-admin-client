import { afterEach, describe, expect, it, vi } from "vitest";
import { createCoupon, editCoupon } from "@/lib/coupons/coupon-actions";

const coupon = {
  id: "5b0f8d3e-2d9c-4d56-9d6a-0a8e3a5a1c11",
  code: "eid25",
  percentOff: 25,
  amountOffHalalas: null,
  planIds: ["all-courses"],
  emails: [],
  startsAt: null,
  endsAt: null,
  maxUses: null,
  note: null,
  stoppedAt: null,
  createdAt: "2026-12-20T10:00:00.000Z",
  updatedAt: "2026-12-20T10:00:00.000Z",
  uses: 0,
  collectedHalalas: 0,
  state: "active",
  link: "https://becan.example/plans?code=eid25",
};

function mockFetch(status: number, body: unknown) {
  const fn = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fn);
  return fn;
}

const refusal = (status: number, code: string, extra: object = {}) => ({ error: { code, message: "backend text", ...extra } });

afterEach(() => vi.unstubAllGlobals());

describe("createCoupon", () => {
  it("posts the body, with the code lowercase as given, and returns the Coupon", async () => {
    const fn = mockFetch(201, { coupon });
    const body = { code: "eid25", percentOff: 25, planIds: ["all-courses"] };
    expect(await createCoupon(body)).toEqual({ ok: true, coupon });
    expect(fn).toHaveBeenCalledWith(
      "/api/v1/admin/coupons",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify(body),
        headers: { "content-type": "application/json" },
      }),
    );
  });

  it("still succeeds when the reply cannot be read", async () => {
    mockFetch(201, { unexpected: true });
    expect(await createCoupon({ code: "eid25", percentOff: 25, planIds: ["all-courses"] })).toEqual({ ok: true, coupon: null });
  });

  it("shows a taken code on the code field", async () => {
    mockFetch(409, refusal(409, "COUPON_CODE_TAKEN"));
    expect(await createCoupon({ code: "eid25", percentOff: 25, planIds: ["all-courses"] })).toEqual({
      ok: false,
      kind: "field",
      field: "code",
      errorKey: "COUPON_CODE_TAKEN",
    });
  });

  it("shows an end before the start on the end field", async () => {
    mockFetch(400, refusal(400, "COUPON_DATES_INVALID"));
    expect(await createCoupon({ code: "eid25", percentOff: 25, planIds: ["all-courses"] })).toEqual({
      ok: false,
      kind: "field",
      field: "endsAt",
      errorKey: "COUPON_DATES_INVALID",
    });
  });

  it("shows an unknown or Free Plan on the Plans field, with a Coupon's own words for Free", async () => {
    mockFetch(404, refusal(404, "PLAN_NOT_FOUND"));
    expect(await createCoupon({ code: "eid25", percentOff: 25, planIds: ["gone"] })).toEqual({
      ok: false,
      kind: "field",
      field: "plans",
      errorKey: "PLAN_NOT_FOUND",
    });
    mockFetch(409, refusal(409, "PLAN_NOT_PAID"));
    expect(await createCoupon({ code: "eid25", percentOff: 25, planIds: ["free"] })).toEqual({
      ok: false,
      kind: "field",
      field: "plans",
      errorKey: "COUPON_PLAN_NOT_PAID",
    });
  });

  it("shows other refusals, a lost network and a rate limit on the form", async () => {
    mockFetch(400, refusal(400, "INVALID_REQUEST"));
    expect(await createCoupon({ code: "eid25", percentOff: 25, planIds: ["all-courses"] })).toEqual({
      ok: false,
      kind: "form",
      errorKey: "INVALID_REQUEST",
    });
    mockFetch(403, refusal(403, "ADMIN_PERMISSION_REQUIRED"));
    expect(await createCoupon({ code: "eid25", percentOff: 25, planIds: ["all-courses"] })).toMatchObject({
      kind: "form",
      errorKey: "ADMIN_PERMISSION_REQUIRED",
    });
    mockFetch(429, refusal(429, "RATE_LIMITED"));
    expect(await createCoupon({ code: "eid25", percentOff: 25, planIds: ["all-courses"] })).toMatchObject({
      kind: "form",
      errorKey: "RATE_LIMITED",
    });
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("offline"))));
    expect(await createCoupon({ code: "eid25", percentOff: 25, planIds: ["all-courses"] })).toEqual({
      ok: false,
      kind: "form",
      errorKey: "NETWORK",
    });
  });
});

describe("editCoupon", () => {
  it("patches the Coupon with the changed fields only", async () => {
    const fn = mockFetch(200, { coupon });
    expect(await editCoupon(coupon.id, { maxUses: 75, note: null })).toEqual({ ok: true, coupon });
    expect(fn).toHaveBeenCalledWith(
      `/api/v1/admin/coupons/${coupon.id}`,
      expect.objectContaining({ method: "PATCH", body: JSON.stringify({ maxUses: 75, note: null }) }),
    );
  });

  it("stops and restarts through the same route", async () => {
    const fn = mockFetch(200, { coupon: { ...coupon, stoppedAt: "2026-12-21T10:00:00.000Z", state: "stopped" } });
    expect(await editCoupon(coupon.id, { stopped: true })).toMatchObject({ ok: true, coupon: { state: "stopped" } });
    expect(fn).toHaveBeenLastCalledWith(expect.any(String), expect.objectContaining({ body: JSON.stringify({ stopped: true }) }));
    await editCoupon(coupon.id, { stopped: false });
    expect(fn).toHaveBeenLastCalledWith(expect.any(String), expect.objectContaining({ body: JSON.stringify({ stopped: false }) }));
  });

  it("shows a refusal to change a used Coupon's discount on the discount field", async () => {
    mockFetch(409, refusal(409, "COUPON_IN_USE", { uses: 4 }));
    expect(await editCoupon(coupon.id, { percentOff: 40 })).toEqual({
      ok: false,
      kind: "field",
      field: "discount",
      errorKey: "COUPON_IN_USE",
    });
    expect(await editCoupon(coupon.id, { amountOffHalalas: 500, note: "x" })).toMatchObject({ field: "discount" });
  });

  it("shows a refusal to change a used Coupon's Plans on the Plans field", async () => {
    mockFetch(409, refusal(409, "COUPON_IN_USE", { uses: 4 }));
    expect(await editCoupon(coupon.id, { planIds: ["all-courses"] })).toEqual({
      ok: false,
      kind: "field",
      field: "plans",
      errorKey: "COUPON_IN_USE",
    });
  });

  it("shows dates the backend refuses on the end field and a vanished Coupon on the form", async () => {
    mockFetch(400, refusal(400, "COUPON_DATES_INVALID"));
    expect(await editCoupon(coupon.id, { endsAt: "2020-01-01T00:00:00.000Z" })).toMatchObject({ field: "endsAt" });
    mockFetch(404, refusal(404, "COUPON_NOT_FOUND"));
    expect(await editCoupon(coupon.id, { stopped: true })).toEqual({
      ok: false,
      kind: "form",
      errorKey: "COUPON_NOT_FOUND",
    });
  });
});
