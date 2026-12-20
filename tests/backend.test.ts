import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { z } from "zod";
import { changeFromBrowser, readFromBrowser } from "@/lib/backend/browser";
import { TIMEOUT_MS } from "@/lib/backend/request";
import { readBackend } from "@/lib/backend/server";

vi.mock("server-only", () => ({}));

const schema = z.object({ name: z.string() });
const incoming = new Headers({ cookie: "session=secret", "x-forwarded-for": "203.0.113.7", authorization: "nope" });
const query = "search=ann%40example.com";

let log: MockInstance<typeof console.error>;

function respond(status: number, body: string | null) {
  const fn = vi.fn<typeof fetch>(async () => new Response(body, { status }));
  vi.stubGlobal("fetch", fn);
  return fn;
}

const json = (status: number, body: unknown) => respond(status, JSON.stringify(body));

// A backend that never answers: only the request's signal ends the wait.
const untilAborted = (signal: AbortSignal) =>
  new Promise<never>((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));

function hang() {
  vi.stubGlobal("fetch", vi.fn<typeof fetch>((_, init) => untilAborted(init!.signal!)));
}

beforeEach(() => {
  log = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("readBackend", () => {
  const read = () => readBackend(`/api/v1/admin/accounts?${query}`, schema, incoming);

  it("returns the parsed data, forwarding only the cookie and the client address, and logs nothing", async () => {
    const fn = json(200, { name: "Ann", extra: true });
    expect(await read()).toEqual({ ok: true, data: { name: "Ann" } });
    const [url, init] = fn.mock.calls[0]!;
    expect(url).toBe(`http://localhost:3000/api/v1/admin/accounts?${query}`);
    expect(Object.fromEntries(new Headers(init!.headers))).toEqual({
      cookie: "session=secret",
      "x-forwarded-for": "203.0.113.7",
    });
    expect(init!.cache).toBe("no-store");
    expect(log).not.toHaveBeenCalled();
  });

  it("sends no header on a public read", async () => {
    const fn = json(200, { name: "Ann" });
    await readBackend("/api/v1/courses", schema, null);
    expect([...new Headers(fn.mock.calls[0]![1]!.headers)]).toEqual([]);
  });

  it("gives up after the read timeout", async () => {
    vi.useFakeTimers();
    hang();
    const result = read();
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS.read);
    expect(await result).toEqual({ ok: false, kind: "network", code: "TIMEOUT" });
    expect(log).toHaveBeenCalledExactlyOnceWith(
      "Backend call failed: /api/v1/admin/accounts status=none code=TIMEOUT",
    );
  });

  it("counts a body that does not arrive in time as a timeout", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async (_, init) => {
        const response = new Response(null, { status: 200 });
        response.json = () => untilAborted(init!.signal!);
        return response;
      }),
    );
    const result = read();
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS.read);
    expect(await result).toEqual({ ok: false, kind: "network", code: "TIMEOUT" });
  });

  it("reports a network failure", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError(`fetch failed: ?${query}`))));
    expect(await read()).toEqual({ ok: false, kind: "network", code: "NETWORK" });
    expect(log).toHaveBeenCalledExactlyOnceWith(
      "Backend call failed: /api/v1/admin/accounts status=none code=NETWORK",
    );
  });

  it("lets the status decide when a refusal is not JSON", async () => {
    respond(502, "<html>Bad gateway</html>");
    expect(await read()).toEqual({ ok: false, kind: "http", status: 502 });
    expect(log).toHaveBeenCalledExactlyOnceWith(
      "Backend call failed: /api/v1/admin/accounts status=502 code=none",
    );
  });

  it("does not accept a success that is not JSON", async () => {
    respond(200, "<html></html>");
    expect(await read()).toEqual({ ok: false, kind: "invalid", status: 200 });
  });

  it.each([
    ["our routes'", { error: { code: "ADMIN_PERMISSION_REQUIRED", message: "text" } }],
    ["Better Auth's", { code: "ADMIN_PERMISSION_REQUIRED", message: "text" }],
  ])("reads the code from %s error shape", async (_, body) => {
    json(403, body);
    expect(await read()).toEqual({ ok: false, kind: "http", status: 403, code: "ADMIN_PERMISSION_REQUIRED" });
    expect(log).toHaveBeenCalledExactlyOnceWith(
      "Backend call failed: /api/v1/admin/accounts status=403 code=ADMIN_PERMISSION_REQUIRED",
    );
  });

  it("keeps the other fields of a refusal, never its message or code", async () => {
    json(409, { error: { code: "TERM_END_SHORTENS_PLANS", message: "text", shortenedStudents: 12 } });
    expect(await read()).toEqual({
      ok: false,
      kind: "http",
      status: 409,
      code: "TERM_END_SHORTENS_PLANS",
      fields: { shortenedStudents: 12 },
    });
  });

  it("does not trust a body that does not match the schema", async () => {
    json(200, { name: 1 });
    expect(await read()).toEqual({ ok: false, kind: "invalid", status: 200 });
    expect(log).toHaveBeenCalledExactlyOnceWith(
      "Backend call failed: /api/v1/admin/accounts status=200 code=INVALID_RESPONSE",
    );
  });

  it("keeps query values, the cookie and the body out of the log", async () => {
    json(500, { error: { code: "INTERNAL", message: "ann@example.com" } });
    await read();
    const logged = JSON.stringify(log.mock.calls);
    for (const secret of ["search", "example.com", "secret", "203.0.113.7"]) {
      expect(logged).not.toContain(secret);
    }
  });
});

describe("browser calls", () => {
  it("reads and parses a same-origin reply without logging", async () => {
    const fn = json(200, { name: "Ann" });
    expect(await readFromBrowser("/api/v1/x", schema)).toEqual({ ok: true, data: { name: "Ann" } });
    expect(fn.mock.calls[0]![0]).toBe("/api/v1/x");

    json(500, {});
    await readFromBrowser("/api/v1/x", schema);
    expect(log).not.toHaveBeenCalled();
  });

  it("aborts with the caller's signal, before or during the call", async () => {
    hang();
    const controller = new AbortController();
    const during = readFromBrowser("/api/v1/x", schema, controller.signal);
    controller.abort();
    expect(await during).toEqual({ ok: false, kind: "network", code: "NETWORK" });

    vi.stubGlobal("fetch", vi.fn<typeof fetch>(async (_, init) => {
      init!.signal!.throwIfAborted();
      return new Response("{}");
    }));
    expect(await readFromBrowser("/api/v1/x", schema, controller.signal)).toMatchObject({ kind: "network" });
  });

  it("gives a change longer than a read, and does not send it again", async () => {
    vi.useFakeTimers();
    hang();
    const settled = vi.fn();
    void changeFromBrowser("/api/v1/x", "DELETE").then(settled);
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS.read);
    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS.write - TIMEOUT_MS.read);
    expect(settled).toHaveBeenCalledWith({ ok: false, kind: "network", code: "TIMEOUT" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("counts a change the backend accepted as done even when its body is cut off", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async (_, init) => {
        const response = new Response(null, { status: 200 });
        response.json = () => untilAborted(init!.signal!);
        return response;
      }),
    );
    const result = changeFromBrowser("/api/v1/x", "POST", {});
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS.write);
    expect(await result).toMatchObject({ ok: true, status: 200, bodyTimedOut: true });
  });
});
