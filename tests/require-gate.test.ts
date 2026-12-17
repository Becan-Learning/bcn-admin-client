import { beforeEach, describe, expect, it, vi } from "vitest";
import { requireGate } from "@/lib/auth/guard";
import type { AdminSession } from "@/lib/auth/session";

const { getSession, redirect } = vi.hoisted(() => ({
  getSession: vi.fn<() => Promise<AdminSession | null>>(),
  // Next's `redirect` throws to stop the render: the mock must too, so nothing after it runs.
  redirect: vi.fn((path: string): never => {
    throw new Error(`redirect:${path}`);
  }),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("@/lib/auth/session", () => ({ getSession }));

type Expected = Parameters<typeof requireGate>[0];

const sessionOf = (role: string, twoFactorEnabled: boolean): AdminSession => ({
  user: { id: "u1", name: "Ann", email: "ann@example.com", emailVerified: true, role, twoFactorEnabled },
  session: { id: "s1", userId: "u1", expiresAt: new Date("2026-12-30T00:00:00.000Z") },
});

// One visitor for each gate outcome, with the page that outcome belongs to.
const signedOut = { name: "a visitor without a session", session: null, page: "/sign-in" };
const student = { name: "a Student", session: sessionOf("user", true), page: "/no-access" };
const unsecured = { name: "an Admin without two-factor", session: sessionOf("admin", false), page: "/setup-two-factor" };
const admin = { name: "an Admin with two-factor", session: sessionOf("admin", true), page: "/" };

beforeEach(() => {
  vi.clearAllMocks();
});

describe("requireGate", () => {
  it.each([
    { ...student, expected: "no-access" as const },
    { ...unsecured, expected: "setup-two-factor" as const },
    { ...admin, expected: "ok" as const },
  ])("returns the session to $name on the $expected page", async ({ session, expected }) => {
    getSession.mockResolvedValue(session);
    await expect(requireGate(expected)).resolves.toBe(session);
    expect(redirect).not.toHaveBeenCalled();
  });

  const refused: [typeof signedOut | typeof student, Expected][] = [
    [signedOut, "ok"],
    [signedOut, "no-access"],
    [signedOut, "setup-two-factor"],
    [student, "ok"],
    [student, "setup-two-factor"],
    [unsecured, "ok"],
    [unsecured, "no-access"],
    [admin, "no-access"],
    [admin, "setup-two-factor"],
  ];

  it.each(refused.map(([visitor, expected]) => ({ ...visitor, expected })))(
    "sends $name from the $expected page to $page",
    async ({ session, expected, page }) => {
      getSession.mockResolvedValue(session);
      // A rejection means no session came back: the caller's code after `requireGate` never runs.
      await expect(requireGate(expected)).rejects.toThrow(new Error(`redirect:${page}`));
      expect(redirect).toHaveBeenCalledExactlyOnceWith(page);
    },
  );
});
