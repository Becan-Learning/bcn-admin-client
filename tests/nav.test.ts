import { describe, expect, it } from "vitest";
import { navKeysFor } from "@/lib/nav";

describe("the sidebar", () => {
  it("lists Payments and Plans, between Accounts and the Audit log, for an Admin", () => {
    expect(navKeysFor("admin")).toEqual(["insights", "accounts", "payments", "plans", "auditLog", "myAccount"]);
  });

  it("hides Payments from a Role without the payment permission", () => {
    expect(navKeysFor("user")).not.toContain("payments");
    expect(navKeysFor(null)).not.toContain("payments");
    expect(navKeysFor(undefined)).not.toContain("payments");
    expect(navKeysFor("somebody-else")).not.toContain("payments");
    expect(navKeysFor("user, admin")).toContain("payments");
  });

  it("hides Plans from a Role without it", () => {
    expect(navKeysFor("user")).not.toContain("plans");
    expect(navKeysFor(null)).not.toContain("plans");
    expect(navKeysFor(undefined)).not.toContain("plans");
    expect(navKeysFor("somebody-else")).not.toContain("plans");
  });

  it("reads a list of Roles", () => {
    expect(navKeysFor("user, admin")).toContain("plans");
  });
});
