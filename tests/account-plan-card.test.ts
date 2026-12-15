import { describe, expect, it } from "vitest";
import { allowanceSchema, plansResponseSchema, type ListedPlan } from "@/lib/accounts/detail-types";
import {
  canGrantLiveAnswers,
  choiceComplete,
  choiceUnchanged,
  isPaid,
  liveAnswersFigures,
  needsCourse,
  parseGrantAmount,
  planBody,
} from "@/lib/accounts/plan-card";

const liveAnswers = { cap: 100, used: 40, left: 60, countShown: true, warnAt: 10, granted: 0, resetsAt: null };
const allowance = (override: { plan?: object; liveAnswers?: object; unlimited?: boolean } = {}) =>
  allowanceSchema.parse({
    unlimited: override.unlimited ?? false,
    plan: {
      id: "free",
      name: { ar: "مجاني", en: "Free" },
      scope: "free-chapter",
      courseId: null,
      termEndsOn: null,
      ...override.plan,
    },
    period: { start: "2026-12-01T00:00:00.000Z", end: "2027-01-01T00:00:00.000Z" },
    liveAnswers: { ...liveAnswers, ...override.liveAnswers },
  });

const plans: ListedPlan[] = [
  { id: "single-course", name: { ar: "مقرر", en: "Single course" }, scope: "one-course", termEndsOn: "2027-06-30" },
  { id: "all-courses", name: { ar: "الكل", en: "All courses" }, scope: "all-courses", termEndsOn: "2027-06-30" },
];

describe("allowanceSchema", () => {
  it("reads the Plan, Course, Term end and Live answers", () => {
    const parsed = allowance({
      plan: { id: "single-course", scope: "one-course", courseId: "phys101", termEndsOn: "2027-06-30" },
      liveAnswers: { cap: 120, used: 104, granted: 20, left: 16, resetsAt: null },
    });
    expect(parsed.plan).toMatchObject({ scope: "one-course", courseId: "phys101", termEndsOn: "2027-06-30" });
    expect(parsed.liveAnswers).toMatchObject({ cap: 120, used: 104, granted: 20, resetsAt: null });
  });

  it("drops the removed limits and usage", () => {
    const parsed = allowanceSchema.parse({
      ...allowance(),
      limits: { sessions: 1 },
      usage: { sessions: 1 },
    });
    expect(parsed).not.toHaveProperty("limits");
    expect(parsed).not.toHaveProperty("usage");
  });

  it("accepts an unlimited Account, whose cap and left are null", () => {
    const parsed = allowance({ unlimited: true, liveAnswers: { cap: null, left: null } });
    expect(parsed.liveAnswers).toMatchObject({ cap: null, left: null });
  });

  it("rejects the old shape", () => {
    expect(
      allowanceSchema.safeParse({
        unlimited: false,
        plan: { id: "free", name: { ar: "a", en: "Free" } },
        period: { start: "a", end: "b" },
        limits: {},
        usage: {},
      }).success,
    ).toBe(false);
  });
});

describe("plansResponseSchema", () => {
  it("reads the Plans on sale", () => {
    const parsed = plansResponseSchema.parse({
      plans: [{ ...plans[0], priceHalalas: 7900, featured: false, badge: null, liveAnswers: null }],
    });
    expect(parsed.plans[0]).toEqual(plans[0]);
  });
});

describe("liveAnswersFigures", () => {
  it("shows the cap with the extra granted apart", () => {
    expect(liveAnswersFigures({ ...liveAnswers, cap: 120, used: 104, granted: 20 })).toEqual({
      kind: "capped",
      used: 104,
      planCap: 100,
      granted: 20,
      percent: 87,
    });
  });

  it("caps the bar at 100 when over the cap", () => {
    expect(liveAnswersFigures({ ...liveAnswers, cap: 100, used: 130 })).toMatchObject({ percent: 100 });
  });

  it("is unlimited without a cap", () => {
    expect(liveAnswersFigures({ ...liveAnswers, cap: null, left: null, used: 7 })).toEqual({
      kind: "unlimited",
      used: 7,
    });
  });
});

describe("what the card offers", () => {
  it("tells paid from Free by scope", () => {
    expect(isPaid(allowance())).toBe(false);
    expect(isPaid(allowance({ plan: { scope: "all-courses" } }))).toBe(true);
  });

  it("offers a grant for every Account but an unlimited one", () => {
    expect(canGrantLiveAnswers(allowance())).toBe(true);
    expect(canGrantLiveAnswers(allowance({ unlimited: true, liveAnswers: { cap: null, left: null } }))).toBe(false);
  });
});

describe("the Plan choice", () => {
  it("asks for a Course only for Single course", () => {
    expect(needsCourse(plans, "single-course")).toBe(true);
    expect(needsCourse(plans, "all-courses")).toBe(false);
    expect(needsCourse(plans, "")).toBe(false);
  });

  it("is complete with a Plan, and a Course when the Plan takes one", () => {
    expect(choiceComplete(plans, { planId: "", courseId: "" })).toBe(false);
    expect(choiceComplete(plans, { planId: "single-course", courseId: "" })).toBe(false);
    expect(choiceComplete(plans, { planId: "single-course", courseId: "phys101" })).toBe(true);
    expect(choiceComplete(plans, { planId: "all-courses", courseId: "" })).toBe(true);
    expect(choiceComplete(plans, { planId: "unlisted", courseId: "" })).toBe(false);
  });

  it("sends no Course for a Plan that takes none, and no empty note", () => {
    expect(planBody(plans, { planId: "all-courses", courseId: "stale" }, "  ")).toEqual({ planId: "all-courses" });
    expect(planBody(plans, { planId: "single-course", courseId: "phys101" }, " TRF-123 ")).toEqual({
      planId: "single-course",
      courseId: "phys101",
      note: "TRF-123",
    });
  });

  it("spots a change to the Plan and Course the Account already holds", () => {
    const held = allowance({ plan: { id: "single-course", scope: "one-course", courseId: "phys101" } });
    expect(choiceUnchanged(held, plans, { planId: "single-course", courseId: "phys101" })).toBe(true);
    expect(choiceUnchanged(held, plans, { planId: "single-course", courseId: "chem101" })).toBe(false);
    expect(choiceUnchanged(held, plans, { planId: "all-courses", courseId: "phys101" })).toBe(false);
    const all = allowance({ plan: { id: "all-courses", scope: "all-courses" } });
    expect(choiceUnchanged(all, plans, { planId: "all-courses", courseId: "left-over" })).toBe(true);
  });
});

describe("parseGrantAmount", () => {
  it("accepts whole numbers from 1 to 1000", () => {
    expect(parseGrantAmount("1")).toBe(1);
    expect(parseGrantAmount(" 20 ")).toBe(20);
    expect(parseGrantAmount("1000")).toBe(1000);
  });

  it("refuses everything else", () => {
    for (const text of ["", "0", "-5", "2.5", "1e2", "+5", "1001", "abc", " "]) {
      expect(parseGrantAmount(text), text).toBeNull();
    }
  });
});
