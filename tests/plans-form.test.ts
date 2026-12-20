import { describe, expect, it } from "vitest";
import { formValuesOf, planPatch, type PlanFormValues } from "@/lib/plans/plan-form";
import { adminPlanSchema, isPaidPlan, type AdminPlan } from "@/lib/plans/types";

const paid: AdminPlan = {
  id: "single-course",
  name: { ar: "مادة واحدة", en: "Single course" },
  scope: "one-course",
  priceHalalas: 7900,
  comparePriceHalalas: 14900,
  isListed: true,
  termEndsOn: "2027-01-01",
  badge: null,
  featured: false,
  sortOrder: 1,
  liveAnswers: { cap: 100, resetsEachPeriod: false, countShown: false, warnAt: 10 },
};

const free: AdminPlan = {
  ...paid,
  id: "free",
  name: { ar: "مجاني", en: "Free" },
  scope: "free-chapter",
  priceHalalas: 0,
  comparePriceHalalas: null,
  termEndsOn: null,
  liveAnswers: { cap: 10, resetsEachPeriod: true, countShown: true, warnAt: 3 },
};

function edited(plan: AdminPlan, changes: Partial<PlanFormValues>) {
  return planPatch(plan, { ...formValuesOf(plan), ...changes });
}

describe("the Plans contract", () => {
  it("reads a Plan the way the backend sends it", () => {
    expect(adminPlanSchema.parse(paid)).toEqual(paid);
    expect(adminPlanSchema.parse({ ...paid, badge: { ar: "الأفضل", en: "Best" }, extra: 1 }).badge).toEqual({
      ar: "الأفضل",
      en: "Best",
    });
  });

  it("knows Free is the only Plan that is not sold", () => {
    expect(isPaidPlan(free)).toBe(false);
    expect(isPaidPlan(paid)).toBe(true);
  });
});

describe("the form's values", () => {
  it("starts from the Plan, in SAR", () => {
    expect(formValuesOf(paid)).toEqual({
      price: "79",
      comparePrice: "149",
      isListed: true,
      termEndsOn: "2027-01-01",
      badgeAr: "",
      badgeEn: "",
      featured: false,
      note: "",
    });
  });
});

describe("the patch", () => {
  it("has nothing to send when nothing changed, even a note alone", () => {
    expect(planPatch(paid, formValuesOf(paid))).toEqual({ ok: false, kind: "unchanged" });
    expect(edited(paid, { note: "just checking" })).toEqual({ ok: false, kind: "unchanged" });
  });

  it("sends only what changed, with the Price in whole halalas", () => {
    expect(edited(paid, { price: "69.5" })).toEqual({ ok: true, patch: { priceHalalas: 6950 } });
    expect(edited(paid, { isListed: false, featured: true })).toEqual({
      ok: true,
      patch: { isListed: false, featured: true },
    });
  });

  it("clears the struck-through price and the Term end with null", () => {
    expect(edited(paid, { comparePrice: "" })).toEqual({ ok: true, patch: { comparePriceHalalas: null } });
    expect(edited(paid, { termEndsOn: "" })).toEqual({ ok: true, patch: { termEndsOn: null } });
  });

  it("moves the Term end", () => {
    expect(edited(paid, { termEndsOn: "2026-12-25" })).toEqual({ ok: true, patch: { termEndsOn: "2026-12-25" } });
  });

  it("sends the badge in both languages, trimmed, or null to remove it", () => {
    expect(edited(paid, { badgeAr: " الأفضل ", badgeEn: " Best value " })).toEqual({
      ok: true,
      patch: { badge: { ar: "الأفضل", en: "Best value" } },
    });
    const badged = { ...paid, badge: { ar: "الأفضل", en: "Best" } };
    expect(edited(badged, { badgeAr: "", badgeEn: "  " })).toEqual({ ok: true, patch: { badge: null } });
    expect(planPatch(badged, formValuesOf(badged))).toEqual({ ok: false, kind: "unchanged" });
  });

  it("adds the note, trimmed, to a real change", () => {
    expect(edited(paid, { price: "59", note: "  finals campaign " })).toEqual({
      ok: true,
      patch: { priceHalalas: 5900, note: "finals campaign" },
    });
  });

  it("lets Free change only its badge and featured card", () => {
    // The fields Free does not show are left out, whatever they hold.
    expect(edited(free, { price: "50", isListed: false, termEndsOn: "2027-01-01", featured: true })).toEqual({
      ok: true,
      patch: { featured: true },
    });
    expect(edited(free, { badgeAr: "جديد", badgeEn: "New" })).toEqual({
      ok: true,
      patch: { badge: { ar: "جديد", en: "New" } },
    });
  });
});

describe("what is refused before it is sent", () => {
  const refused = (changes: Partial<PlanFormValues>) => {
    const outcome = edited(paid, changes);
    return outcome.ok === false && outcome.kind === "invalid" ? outcome.errors : outcome;
  };

  it("refuses a Price that is not an amount, is under 1 SAR or over 10,000 SAR", () => {
    expect(refused({ price: "free" })).toEqual({ price: "PRICE_INVALID" });
    expect(refused({ price: "" })).toEqual({ price: "PRICE_INVALID" });
    expect(refused({ price: "49.999" })).toEqual({ price: "PRICE_INVALID" });
    expect(refused({ price: "0.99" })).toEqual({ price: "PRICE_TOO_LOW" });
    expect(refused({ price: "0" })).toEqual({ price: "PRICE_TOO_LOW" });
    expect(refused({ price: "10000.5" })).toEqual({ price: "PRICE_TOO_HIGH" });
  });

  it("refuses a struck-through price that is not above the Price", () => {
    expect(refused({ comparePrice: "79" })).toEqual({ comparePrice: "COMPARE_PRICE_NOT_ABOVE_PRICE" });
    expect(refused({ comparePrice: "50" })).toEqual({ comparePrice: "COMPARE_PRICE_NOT_ABOVE_PRICE" });
    // The Price is checked together with the struck-through price: raising it past the old one is refused.
    expect(refused({ price: "150" })).toEqual({ comparePrice: "COMPARE_PRICE_NOT_ABOVE_PRICE" });
    expect(edited(paid, { price: "150", comparePrice: "200" })).toEqual({
      ok: true,
      patch: { priceHalalas: 15000, comparePriceHalalas: 20000 },
    });
    expect(refused({ comparePrice: "abc" })).toEqual({ comparePrice: "PRICE_INVALID" });
  });

  it("refuses a badge in one language only, or over 40 characters", () => {
    expect(refused({ badgeEn: "Best" })).toEqual({ badgeAr: "BADGE_BOTH_LANGUAGES" });
    expect(refused({ badgeAr: "الأفضل" })).toEqual({ badgeEn: "BADGE_BOTH_LANGUAGES" });
    expect(refused({ badgeAr: "ا".repeat(41), badgeEn: "Best" })).toEqual({ badgeAr: "BADGE_TOO_LONG" });
    expect(edited(paid, { badgeAr: "ا".repeat(40), badgeEn: "B".repeat(40) }).ok).toBe(true);
  });

  it("refuses a note over 500 characters", () => {
    expect(refused({ price: "60", note: "x".repeat(501) })).toEqual({ note: "NOTE_TOO_LONG" });
  });

  it("reports every problem at once", () => {
    expect(refused({ price: "abc", comparePrice: "x", badgeEn: "Best" })).toEqual({
      price: "PRICE_INVALID",
      comparePrice: "PRICE_INVALID",
      badgeAr: "BADGE_BOTH_LANGUAGES",
    });
  });
});
