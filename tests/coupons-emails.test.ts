import { describe, expect, it } from "vitest";
import { createTranslator } from "next-intl";
import messages from "../messages/en.json";
import {
  changesWhoCanUse,
  checkList,
  EMAILS_MAX,
  isEmailAddress,
  listMode,
  namedInvalid,
  parsePastedEmails,
  planSend,
  sameEmails,
  sendCount,
  splitPasted,
  type SendPlan,
} from "@/lib/coupons/coupon-emails";

describe("reading a pasted list", () => {
  it("splits on lines, commas, semicolons, spaces and tabs, mixed", () => {
    expect(splitPasted("a@b.co\nc@d.co, e@f.co;g@h.co  i@j.co\tk@l.co\r\n")).toEqual([
      "a@b.co",
      "c@d.co",
      "e@f.co",
      "g@h.co",
      "i@j.co",
      "k@l.co",
    ]);
  });

  it("splits on the Arabic comma and semicolon and ignores invisible direction marks", () => {
    expect(splitPasted("a@b.co، c@d.co؛ ‏e@f.co‎")).toEqual(["a@b.co", "c@d.co", "e@f.co"]);
  });

  it("takes an address out of brackets and quotes", () => {
    expect(splitPasted('<a@b.co> "c@d.co" (e@f.co)')).toEqual(["a@b.co", "c@d.co", "e@f.co"]);
  });

  it("gives nothing for an empty or blank text", () => {
    expect(splitPasted("")).toEqual([]);
    expect(splitPasted(" \n ,; \n")).toEqual([]);
  });

  it("lowercases and drops repeats, keeping the order pasted", () => {
    expect(parsePastedEmails("Sara@Example.com\nomar@example.com, SARA@example.com")).toEqual({
      emails: ["sara@example.com", "omar@example.com"],
      invalid: [],
    });
  });

  it("points out what is not an email, as typed, and keeps the rest", () => {
    expect(parsePastedEmails("sara@example.com, omar@example, Noura\nsara@@example.com Noura")).toEqual({
      emails: ["sara@example.com"],
      invalid: ["omar@example", "Noura", "sara@@example.com"],
    });
  });

  it("accepts what the backend accepts and refuses what it refuses", () => {
    expect(isEmailAddress("a.b+c@sub.example.co")).toBe(true);
    expect(isEmailAddress("a@b")).toBe(false);
    expect(isEmailAddress("@b.co")).toBe(false);
    expect(isEmailAddress(`${"a".repeat(250)}@b.co`)).toBe(false);
  });
});

describe("checking the list before it is saved", () => {
  it("adds the pasted addresses to the list, sorted, each once", () => {
    expect(checkList(["omar@example.com"], "Sara@example.com omar@example.com")).toEqual({
      ok: true,
      emails: ["omar@example.com", "sara@example.com"],
    });
  });

  it("with nothing pasted gives the list as it is", () => {
    expect(checkList(["b@x.co", "a@x.co"], "  ")).toEqual({ ok: true, emails: ["a@x.co", "b@x.co"] });
    expect(checkList([], "")).toEqual({ ok: true, emails: [] });
  });

  it("adds nothing when any piece is not an email, and names every such piece", () => {
    expect(checkList(["a@x.co"], "b@x.co oops, c@x.co nope")).toEqual({
      ok: false,
      kind: "invalid",
      invalid: ["oops", "nope"],
    });
  });

  it("refuses a list over the limit and accepts one at it", () => {
    const at = Array.from({ length: EMAILS_MAX }, (_, index) => `p${index}@x.co`);
    expect(checkList(at, "p0@x.co")).toMatchObject({ ok: true });
    expect(checkList(at, "extra@x.co")).toEqual({ ok: false, kind: "too-many", count: EMAILS_MAX + 1 });
  });

  it("compares lists as sets", () => {
    expect(sameEmails(["a@x.co", "b@x.co"], ["b@x.co", "a@x.co"])).toBe(true);
    expect(sameEmails(["a@x.co"], ["a@x.co", "b@x.co"])).toBe(false);
    expect(sameEmails([], [])).toBe(true);
  });

  it("names at most ten bad pieces and counts the rest", () => {
    const pieces = Array.from({ length: 13 }, (_, index) => `bad${index}`);
    expect(namedInvalid(pieces)).toEqual({ shown: pieces.slice(0, 10), more: 3 });
    expect(namedInvalid(["x"])).toEqual({ shown: ["x"], more: 0 });
  });
});

describe("who the Coupon works for", () => {
  it("is anyone when the list is empty", () => {
    expect(listMode([])).toBe("anyone");
    expect(listMode(["a@x.co"])).toBe("listed");
  });

  it("changes when the list goes from empty to not empty or back, and not otherwise", () => {
    expect(changesWhoCanUse([], ["a@x.co"])).toBe(true);
    expect(changesWhoCanUse(["a@x.co"], [])).toBe(true);
    expect(changesWhoCanUse(["a@x.co"], ["b@x.co", "c@x.co"])).toBe(false);
    expect(changesWhoCanUse([], [])).toBe(false);
  });
});

describe("what a send will do", () => {
  const sent = { email: "a@x.co", lastSentAt: "2026-12-20T10:00:00.000Z" };
  const unsent = { email: "b@x.co", lastSentAt: null };
  const active = (emails = [sent, unsent, { email: "c@x.co", lastSentAt: null }]) => ({
    state: "active" as const,
    emails,
  });

  it("counts everyone, those not yet sent to, and those a full send reaches again", () => {
    const plan = planSend(active(), false);
    expect(plan).toEqual({ offered: true, all: 3, unsent: 2, resent: 1 });
    const offered = plan as Extract<SendPlan, { offered: true }>;
    expect(sendCount(offered, "all")).toBe(3);
    expect(sendCount(offered, "unsent")).toBe(2);
  });

  it("finds nothing to send to those not yet sent to once all were reached", () => {
    expect(planSend(active([sent]), false)).toEqual({ offered: true, all: 1, unsent: 0, resent: 1 });
  });

  it("is not offered for a stopped or ended Coupon", () => {
    expect(planSend({ ...active(), state: "stopped" }, false)).toEqual({ offered: false, reason: "stopped" });
    expect(planSend({ ...active(), state: "ended" }, false)).toEqual({ offered: false, reason: "ended" });
  });

  it("is offered for a Coupon that has not started, or is used up (the backend sends them)", () => {
    expect(planSend({ ...active(), state: "scheduled" }, false)).toMatchObject({ offered: true });
    expect(planSend({ ...active(), state: "used_up" }, false)).toMatchObject({ offered: true });
  });

  it("is not offered with unsaved changes, or with an empty saved list", () => {
    expect(planSend(active(), true)).toEqual({ offered: false, reason: "unsaved" });
    expect(planSend(active([]), false)).toEqual({ offered: false, reason: "empty" });
  });

  it("says a stopped Coupon is stopped before it says the list is unsaved", () => {
    expect(planSend({ ...active(), state: "stopped" }, true)).toEqual({ offered: false, reason: "stopped" });
  });
});

describe("the messages that say it", () => {
  const t = createTranslator({ locale: "en", messages, namespace: "Coupons.emails" });

  it("names the bad addresses and says how many more", () => {
    expect(t("invalid", { count: 1, names: "Noura", more: 0 })).toBe(
      "This is not an email address: Noura. Nothing was added. Fix it and try again.",
    );
    expect(t("invalid", { count: 12, names: "a, b", more: 2 })).toBe(
      "These are not email addresses: a, b and 2 more. Nothing was added. Fix them and try again.",
    );
  });

  it("says how many emails will go out, and how many are sent again", () => {
    expect(t("send.confirmDescription", { count: 1, code: "eid25" })).toBe("1 email will go out now with the code eid25.");
    expect(t("send.confirmDescription", { count: 40, code: "eid25" })).toBe(
      "40 emails will go out now with the code eid25.",
    );
    expect(t("send.confirm", { count: 40 })).toBe("Send 40 emails");
    expect(t("send.confirmResent", { resent: 3 })).toBe("3 addresses were sent to before and will get the code again.");
    expect(t("send.result", { sent: 38, failed: 2 })).toBe("38 emails sent, 2 failed.");
  });
});
