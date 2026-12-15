import { describe, expect, it } from "vitest";
import { accountSchema, institutionsResponseSchema } from "@/lib/accounts/types";
import { isArchived } from "@/lib/archived";
import { offeredInstitutions } from "@/lib/accounts/profile-form";
import { insightsSchema } from "@/lib/insights/types";
import { insightsFixture } from "./fixtures/insights";

const name = { ar: "اسم", en: "Name" };
const ARCHIVED_AT = "2026-12-01T10:00:00.000Z";

function account(institution: Record<string, unknown>) {
  return {
    id: "u1",
    name: "A",
    email: "a@example.com",
    emailVerified: true,
    phoneNumber: "+966500000000",
    role: "user",
    banned: false,
    banExpires: null,
    twoFactorEnabled: null,
    createdAt: "2026-10-01T00:00:00.000Z",
    institution: { id: "kau", name, ...institution },
    major: { id: "cs", name },
  };
}

describe("archivedAt in Account responses", () => {
  it("reads an ISO string", () => {
    const parsed = accountSchema.parse(account({ archivedAt: ARCHIVED_AT }));
    expect(parsed.institution.archivedAt).toBe(ARCHIVED_AT);
    expect(isArchived(parsed.institution)).toBe(true);
  });

  it("reads null, and a missing field as null", () => {
    expect(accountSchema.parse(account({ archivedAt: null })).institution.archivedAt).toBeNull();
    const missing = accountSchema.parse(account({}));
    expect(missing.institution.archivedAt).toBeNull();
    expect(isArchived(missing.institution)).toBe(false);
  });

  it("rejects a value that is not a string or null", () => {
    expect(accountSchema.safeParse(account({ archivedAt: 5 })).success).toBe(false);
  });
});

describe("archivedAt in the Institutions list", () => {
  it("is read with and without the field", () => {
    const parsed = institutionsResponseSchema.parse([
      { id: "kau", name, majors: [] },
      { id: "old", name, archivedAt: ARCHIVED_AT, majors: [{ id: "m", name }] },
    ]);
    expect(parsed.map(isArchived)).toEqual([false, true]);
  });
});

describe("archivedAt in Insights", () => {
  it("is read on Institutions and Courses, missing meaning not archived", () => {
    const base = insightsFixture();
    const plain = insightsSchema.parse(base);
    expect(plain.institutions.map(isArchived)).toEqual([false, false]);
    expect(plain.courses.map(isArchived)).toEqual(plain.courses.map(() => false));

    const parsed = insightsSchema.parse({
      ...base,
      institutions: [{ ...base.institutions[0], archivedAt: ARCHIVED_AT }, base.institutions[1]],
      courses: [{ ...base.courses[0], archivedAt: ARCHIVED_AT }, ...base.courses.slice(1)],
    });
    expect(parsed.institutions.map(isArchived)).toEqual([true, false]);
    expect(isArchived(parsed.courses[0])).toBe(true);
  });
});

describe("offeredInstitutions", () => {
  const live = { id: "live", name, archivedAt: null, majors: [] };
  const old = { id: "old", name, archivedAt: ARCHIVED_AT, majors: [{ id: "m", name }] };
  const older = { id: "older", name, archivedAt: ARCHIVED_AT, majors: [] };

  it("keeps live Institutions and drops archived ones for an Account elsewhere", () => {
    expect(offeredInstitutions([live, old, older], "live").map((item) => item.id)).toEqual(["live"]);
  });

  it("keeps the Account's own archived Institution, with its Majors, and no other archived one", () => {
    const offered = offeredInstitutions([live, old, older], "old");
    expect(offered.map((item) => item.id)).toEqual(["live", "old"]);
    expect(offered[1].majors).toHaveLength(1);
  });
});
