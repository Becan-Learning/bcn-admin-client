import { afterEach, describe, expect, it, vi } from "vitest";
import { endEnrollment, grantEnrollment } from "@/lib/accounts/enrollment-actions";

function reply(status: number, body?: unknown) {
  const fn = vi.fn<typeof fetch>(
    async () => new Response(body === undefined ? null : JSON.stringify(body), { status }),
  );
  vi.stubGlobal("fetch", fn);
  return fn;
}

afterEach(() => vi.unstubAllGlobals());

describe.each([
  ["grantEnrollment", grantEnrollment, "PUT", [201, 200], "COURSE_NOT_FOUND"],
  ["endEnrollment", endEnrollment, "DELETE", [204], "ENROLLMENT_NOT_FOUND"],
] as const)("%s", (_, act, method, statuses, code) => {
  it.each(statuses)("sends %s to the Enrollment's route and takes it as success", async (status) => {
    const fn = reply(status, status === 204 ? undefined : {});
    expect(await act("acc 1/?#", "phys 101/a")).toEqual({ ok: true });
    expect(fn).toHaveBeenCalledTimes(1);
    const [url, init] = fn.mock.calls[0]!;
    expect(url).toBe("/api/v1/admin/accounts/acc%201%2F%3F%23/enrollments/phys%20101%2Fa");
    expect(init!.method).toBe(method);
    expect(init!.body).toBeUndefined();
  });

  it("maps a refusal to its error key", async () => {
    reply(404, { error: { code, message: "backend text" } });
    expect(await act("acc-1", "phys101")).toEqual({ ok: false, errorKey: code });
  });

  it("reports a network failure", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("offline"))));
    expect(await act("acc-1", "phys101")).toEqual({ ok: false, errorKey: "NETWORK" });
  });
});
