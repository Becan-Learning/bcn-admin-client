import { afterEach, describe, expect, it, vi } from "vitest";
import { saveCouponEmails, sendCouponEmails } from "@/lib/coupons/coupon-email-actions";
import { TIMEOUT_MS } from "@/lib/backend/request";

const coupon = {
  id: "5b0f8d3e-2d9c-4d56-9d6a-0a8e3a5a1c11",
  code: "eid25",
  percentOff: 25,
  amountOffHalalas: null,
  planIds: ["all-courses"],
  emails: [
    { email: "a@x.co", lastSentAt: "2026-12-20T10:00:00.000Z" },
    { email: "b@x.co", lastSentAt: null },
  ],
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

const refusal = (code: string) => ({ error: { code, message: "backend text" } });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("saveCouponEmails", () => {
  it("puts the whole list and returns the Coupon with its send times", async () => {
    const fn = mockFetch(200, { coupon });
    expect(await saveCouponEmails(coupon.id, ["a@x.co", "b@x.co"])).toEqual({ ok: true, coupon });
    expect(fn).toHaveBeenCalledWith(
      `/api/v1/admin/coupons/${coupon.id}/emails`,
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({ emails: ["a@x.co", "b@x.co"] }),
        headers: { "content-type": "application/json" },
      }),
    );
  });

  it("clears the list with an empty one", async () => {
    const fn = mockFetch(200, { coupon: { ...coupon, emails: [] } });
    expect(await saveCouponEmails(coupon.id, [])).toMatchObject({ ok: true, coupon: { emails: [] } });
    expect(fn).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ body: JSON.stringify({ emails: [] }) }));
  });

  it("still succeeds when the reply cannot be read", async () => {
    mockFetch(200, { unexpected: true });
    expect(await saveCouponEmails(coupon.id, ["a@x.co"])).toEqual({ ok: true, coupon: null });
  });

  it("maps refusals to keys, never to the backend's text", async () => {
    mockFetch(404, refusal("COUPON_NOT_FOUND"));
    expect(await saveCouponEmails(coupon.id, [])).toEqual({ ok: false, errorKey: "COUPON_NOT_FOUND" });
    mockFetch(400, refusal("INVALID_REQUEST"));
    expect(await saveCouponEmails(coupon.id, ["nope"])).toEqual({ ok: false, errorKey: "INVALID_REQUEST" });
    mockFetch(403, refusal("ADMIN_PERMISSION_REQUIRED"));
    expect(await saveCouponEmails(coupon.id, [])).toEqual({ ok: false, errorKey: "ADMIN_PERMISSION_REQUIRED" });
    mockFetch(429, refusal("RATE_LIMITED"));
    expect(await saveCouponEmails(coupon.id, [])).toEqual({ ok: false, errorKey: "RATE_LIMITED" });
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("offline"))));
    expect(await saveCouponEmails(coupon.id, [])).toEqual({ ok: false, errorKey: "NETWORK" });
  });
});

describe("sendCouponEmails", () => {
  const reply = { coupon, sent: 1, failed: 1 };

  it("posts onlyUnsent and returns how many were sent and failed, with the Coupon's new send times", async () => {
    const fn = mockFetch(200, reply);
    expect(await sendCouponEmails(coupon.id, true)).toEqual({ ok: true, outcome: reply });
    expect(fn).toHaveBeenCalledWith(
      `/api/v1/admin/coupons/${coupon.id}/send`,
      expect.objectContaining({ method: "POST", body: JSON.stringify({ onlyUnsent: true }) }),
    );
    await sendCouponEmails(coupon.id, false);
    expect(fn).toHaveBeenLastCalledWith(
      expect.any(String),
      expect.objectContaining({ body: JSON.stringify({ onlyUnsent: false }) }),
    );
  });

  it("reports a send that reached nobody", async () => {
    mockFetch(200, { coupon, sent: 0, failed: 0 });
    expect(await sendCouponEmails(coupon.id, true)).toMatchObject({ ok: true, outcome: { sent: 0, failed: 0 } });
  });

  it("still succeeds when the reply cannot be read, without counts", async () => {
    mockFetch(200, { unexpected: true });
    expect(await sendCouponEmails(coupon.id, false)).toEqual({ ok: true, outcome: null });
  });

  it("shows the refusals of an empty list and of a stopped or ended Coupon", async () => {
    mockFetch(409, refusal("COUPON_HAS_NO_EMAILS"));
    expect(await sendCouponEmails(coupon.id, false)).toEqual({ ok: false, errorKey: "COUPON_HAS_NO_EMAILS" });
    mockFetch(409, refusal("COUPON_NOT_SENDABLE"));
    expect(await sendCouponEmails(coupon.id, false)).toEqual({ ok: false, errorKey: "COUPON_NOT_SENDABLE" });
    mockFetch(429, refusal("RATE_LIMITED"));
    expect(await sendCouponEmails(coupon.id, false)).toEqual({ ok: false, errorKey: "RATE_LIMITED" });
  });

  it("says nothing is known when the connection drops, because some emails may have gone out", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("dropped"))));
    expect(await sendCouponEmails(coupon.id, false)).toEqual({ ok: false, errorKey: "COUPON_SEND_UNCONFIRMED" });
  });

  it("waits longer than an ordinary write, and says nothing is known when that time runs out", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
          }),
      ),
    );
    const result = sendCouponEmails(coupon.id, false);
    let settled = false;
    void result.then(() => (settled = true));
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS.write + 1_000);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS.send);
    expect(await result).toEqual({ ok: false, errorKey: "COUPON_SEND_UNCONFIRMED" });
  });

  it("allows a send of 200 addresses to take at least two minutes", () => {
    expect(TIMEOUT_MS.send).toBeGreaterThanOrEqual(120_000);
  });
});
