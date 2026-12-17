import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  banAccount,
  changeEmail,
  listAccountSessions,
  markEmailVerified,
  removeAccount,
  revokeAccountSession,
  revokeAccountSessions,
  sendPasswordResetEmail,
  sendVerificationEmail,
  setAccountRole,
  unbanAccount,
  updateProfile,
} from "@/lib/accounts/account-actions";

// `authClient` keeps the `fetch` it finds when it is created, so the mock is in place before the
// imports run and stays for the whole file.
const fetchMock = vi.hoisted(() => {
  const fn = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", fn);
  return fn;
});

function reply(status: number, body?: unknown) {
  fetchMock.mockImplementation(
    async () =>
      new Response(body === undefined ? null : JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      }),
  );
}

// Better Auth answers `{ code }`, our `/api/v1` routes `{ error: { code } }`.
const refuseAuth = (status: number, code: string) => reply(status, { code, message: "backend text" });
const refuseRoute = (status: number, code: string) => reply(status, { error: { code, message: "backend text" } });
const offline = () => fetchMock.mockImplementation(async () => Promise.reject(new TypeError("offline")));

// The one request made, with its JSON body parsed.
function sent() {
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [url, init] = fetchMock.mock.calls[0]!;
  const body = init!.body as string | undefined;
  return { method: init!.method, path: String(url), body: body ? (JSON.parse(body) as unknown) : undefined };
}

const post = (path: string, body?: unknown) => ({ method: "POST", path, body });

// Braces matter: a function returned from `beforeEach` runs again as the test's cleanup.
beforeEach(() => {
  fetchMock.mockReset();
});

type Case = [name: string, call: () => Promise<unknown>, path: string, body: unknown];

// The actions that send one `admin/*` request and answer `{ ok }` or an error key.
const adminActions: Case[] = [
  [
    "banAccount with an end",
    () => banAccount("acc-1", "  spam  ", 86400),
    "ban-user",
    { userId: "acc-1", banReason: "spam", banExpiresIn: 86400 },
  ],
  ["banAccount without an end or a reason", () => banAccount("acc-1", "   ", undefined), "ban-user", { userId: "acc-1" }],
  ["unbanAccount", () => unbanAccount("acc-1"), "unban-user", { userId: "acc-1" }],
  ["setAccountRole", () => setAccountRole("acc-1", "admin"), "set-role", { userId: "acc-1", role: "admin" }],
  ["removeAccount", () => removeAccount("acc-1"), "remove-user", { userId: "acc-1" }],
  ["revokeAccountSession", () => revokeAccountSession("tok-1"), "revoke-user-session", { sessionToken: "tok-1" }],
  ["revokeAccountSessions", () => revokeAccountSessions("acc-1"), "revoke-user-sessions", { userId: "acc-1" }],
  ["markEmailVerified", () => markEmailVerified("acc-1"), "update-user", { userId: "acc-1", data: { emailVerified: true } }],
];

describe.each(adminActions)("%s", (_, call, route, body) => {
  it("sends its request and succeeds", async () => {
    reply(200, { success: true });
    expect(await call()).toEqual({ ok: true });
    expect(sent()).toEqual(post(`/api/auth/admin/${route}`, body));
  });

  it("maps a refusal to its error key", async () => {
    refuseAuth(403, "ADMIN_PERMISSION_REQUIRED");
    expect(await call()).toEqual({ ok: false, errorKey: "ADMIN_PERMISSION_REQUIRED" });
  });

  it("reports a network failure", async () => {
    offline();
    expect(await call()).toEqual({ ok: false, errorKey: "NETWORK" });
  });
});

describe("refusals that stop a risky action", () => {
  it.each<[string, () => Promise<unknown>]>([
    ["setAccountRole", () => setAccountRole("acc-1", "user")],
    ["removeAccount", () => removeAccount("acc-1")],
  ])("%s asks for a fresh Device session", async (_, call) => {
    refuseAuth(403, "FRESH_SESSION_REQUIRED");
    expect(await call()).toEqual({ ok: false, errorKey: "FRESH_SESSION_REQUIRED" });
  });

  it.each<[string, () => Promise<unknown>]>([
    ["banAccount", () => banAccount("me", "", undefined)],
    ["setAccountRole", () => setAccountRole("me", "user")],
    ["removeAccount", () => removeAccount("me")],
  ])("%s refuses the Admin's own Account", async (_, call) => {
    refuseAuth(403, "ADMIN_SELF_TARGET");
    expect(await call()).toEqual({ ok: false, errorKey: "ADMIN_SELF_TARGET" });
  });
});

describe("listAccountSessions", () => {
  it("asks for the Account's Device sessions and keeps only what the list shows", async () => {
    const shown = {
      id: "s1",
      token: "tok-1",
      userAgent: "Firefox",
      ipAddress: "203.0.113.7",
      createdAt: "2026-12-01T00:00:00.000Z",
      expiresAt: "2026-12-30T00:00:00.000Z",
    };
    reply(200, {
      sessions: [
        { ...shown, userId: "acc-1" },
        { id: "s2", token: "tok-2", createdAt: shown.createdAt, expiresAt: shown.expiresAt },
      ],
    });
    // The client turns ISO strings into dates.
    const dates = { createdAt: new Date(shown.createdAt), expiresAt: new Date(shown.expiresAt) };
    expect(await listAccountSessions("acc-1")).toStrictEqual({
      ok: true,
      sessions: [
        { ...shown, ...dates },
        { id: "s2", token: "tok-2", userAgent: null, ipAddress: null, ...dates },
      ],
    });
    expect(sent()).toEqual(post("/api/auth/admin/list-user-sessions", { userId: "acc-1" }));
  });

  it("maps a refusal to its error key", async () => {
    refuseAuth(403, "YOU_ARE_NOT_ALLOWED_TO_LIST_USERS_SESSIONS");
    expect(await listAccountSessions("acc-1")).toEqual({ ok: false, errorKey: "ADMIN_PERMISSION_REQUIRED" });
  });

  it("reports a network failure", async () => {
    offline();
    expect(await listAccountSessions("acc-1")).toEqual({ ok: false, errorKey: "NETWORK" });
  });
});

describe("updateProfile", () => {
  const changes = { name: "Ann", phoneNumber: "+966500000000", institutionId: "ksu", majorId: "cs" };

  it("sends only the changes it is given", async () => {
    reply(200, {});
    expect(await updateProfile("acc-1", { name: "Ann" })).toEqual({ ok: true });
    expect(sent()).toEqual(post("/api/auth/admin/update-user", { userId: "acc-1", data: { name: "Ann" } }));
  });

  it.each([
    ["INVALID_PHONE_NUMBER", "phoneNumber"],
    ["PHONE_NUMBER_TAKEN", "phoneNumber"],
    ["INVALID_INSTITUTION", "institutionId"],
    ["INVALID_MAJOR", "majorId"],
    ["ADMIN_UPDATE_FIELD_NOT_ALLOWED", null],
  ])("puts %s on the field %s", async (code, field) => {
    refuseAuth(400, code);
    expect(await updateProfile("acc-1", changes)).toEqual({ ok: false, field, errorKey: code });
  });

  it("reports a network failure", async () => {
    offline();
    expect(await updateProfile("acc-1", changes)).toEqual({ ok: false, field: null, errorKey: "NETWORK" });
  });
});

describe("changeEmail", () => {
  it("sends the trimmed address", async () => {
    reply(200, {});
    expect(await changeEmail("acc-1", "  new@example.com ")).toEqual({ ok: true });
    expect(sent()).toEqual(
      post("/api/auth/admin/update-user", { userId: "acc-1", data: { email: "new@example.com" } }),
    );
  });

  it.each([
    ["INVALID_EMAIL", "email"],
    ["USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL", "email"],
    ["ADMIN_PERMISSION_REQUIRED", null],
  ])("puts %s on the field %s", async (code, field) => {
    refuseAuth(400, code);
    expect(await changeEmail("acc-1", "new@example.com")).toEqual({ ok: false, field, errorKey: code });
  });

  it("reports a network failure", async () => {
    offline();
    expect(await changeEmail("acc-1", "new@example.com")).toEqual({ ok: false, field: null, errorKey: "NETWORK" });
  });
});

describe.each([
  ["sendVerificationEmail", sendVerificationEmail, "verification-email", "EMAIL_ALREADY_VERIFIED"],
  ["sendPasswordResetEmail", sendPasswordResetEmail, "password-reset", "ACCOUNT_NOT_FOUND"],
])("%s", (_, send, route, code) => {
  it("posts to the Account's route with no body", async () => {
    reply(204);
    expect(await send("acc 1/?#")).toEqual({ ok: true });
    expect(sent()).toEqual(post(`/api/v1/admin/accounts/acc%201%2F%3F%23/${route}`));
  });

  it("maps a refusal to its error key", async () => {
    refuseRoute(409, code);
    expect(await send("acc-1")).toEqual({ ok: false, errorKey: code });
  });

  it("reports a network failure", async () => {
    offline();
    expect(await send("acc-1")).toEqual({ ok: false, errorKey: "NETWORK" });
  });
});
