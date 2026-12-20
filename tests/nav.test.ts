import { describe, expect, it } from "vitest";
import { navKeysFor } from "@/lib/nav";

describe("the sidebar", () => {
  it("lists Plans, between Accounts and the Audit log, for an Admin with the pricing permission", () => {
    expect(navKeysFor("admin")).toEqual(["insights", "accounts", "plans", "auditLog", "myAccount"]);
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
