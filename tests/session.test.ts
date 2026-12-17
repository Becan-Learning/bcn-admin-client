import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TIMEOUT_MS } from "@/lib/backend/request";
import { getSessionFromHeaders } from "@/lib/auth/session";

vi.mock("server-only", () => ({}));

const session = {
  user: { id: "u1", name: "Ann", email: "ann@example.com", emailVerified: true, role: "admin", secret: "dropped" },
  session: { id: "s1", userId: "u1", expiresAt: "2026-12-30T00:00:00.000Z" },
};

const respond = (status: number, body: string) =>
  vi.stubGlobal("fetch", vi.fn(async () => new Response(body, { status })));

const check = () => getSessionFromHeaders(new Headers({ cookie: "session=1" }));

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("getSessionFromHeaders", () => {
  it("returns a valid session without unknown fields", async () => {
    respond(200, JSON.stringify(session));
    const result = await check();
    expect(result).toMatchObject({ user: { id: "u1", role: "admin" }, session: { expiresAt: expect.any(Date) } });
    expect(result?.user).not.toHaveProperty("secret");
  });

  it.each([401, 403])("is signed out on %i", async (status) => {
    respond(status, "{}");
    expect(await check()).toBeNull();
  });

  it("is signed out on a `null` body", async () => {
    respond(200, "null");
    expect(await check()).toBeNull();
  });

  it.each([500, 503, 429])("throws on %i", async (status) => {
    respond(status, "{}");
    await expect(check()).rejects.toThrow(`Session check failed (${status})`);
  });

  it.each(["<html></html>", "", "{}", JSON.stringify({ user: session.user })])(
    "throws on the unreadable body %j",
    async (body) => {
      respond(200, body);
      await expect(check()).rejects.toThrow("Session check failed (unreadable reply)");
    },
  );

  it("throws when the backend cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("fetch failed"))));
    await expect(check()).rejects.toThrow("Session check failed (NETWORK)");
  });

  it("throws when the backend does not answer in time", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(
        (_, init) =>
          new Promise((__, reject) => init!.signal!.addEventListener("abort", () => reject(new Error("aborted")))),
      ),
    );
    const outcome = expect(check()).rejects.toThrow("Session check failed (TIMEOUT)");
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS.read);
    await outcome;
  });
});
