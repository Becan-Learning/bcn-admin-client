import type { AuthErrorKey } from "@/lib/auth/errors";
import { MIN_PAID_HALALAS, parseSar, toSarInput } from "./money";
import { isPaidPlan, type AdminPlan, type PlanField, type PlanPatch } from "./types";

// The pure rules of the Plan edit form. The backend re-checks every one and decides the ones that need
// the clock or the database (a Term end in the past, how many students an earlier one shortens).

export const BADGE_MAX = 40;
export const NOTE_MAX = 500;

export type PlanFormValues = {
  // SAR text, VAT included.
  price: string;
  comparePrice: string;
  isListed: boolean;
  // `YYYY-MM-DD`, or "" for a Plan that does not end.
  termEndsOn: string;
  badgeAr: string;
  badgeEn: string;
  featured: boolean;
  note: string;
};

export function formValuesOf(plan: AdminPlan): PlanFormValues {
  return {
    price: toSarInput(plan.priceHalalas),
    comparePrice: plan.comparePriceHalalas === null ? "" : toSarInput(plan.comparePriceHalalas),
    isListed: plan.isListed,
    termEndsOn: plan.termEndsOn ?? "",
    badgeAr: plan.badge?.ar ?? "",
    badgeEn: plan.badge?.en ?? "",
    featured: plan.featured,
    note: "",
  };
}

// Error messages are keys under `Errors` in messages/en.json, the same table the backend's refusals use.
export type PlanFormErrors = Partial<Record<PlanField, AuthErrorKey>>;

export type PlanFormOutcome =
  | { ok: true; patch: PlanPatch }
  // Nothing differs from the saved Plan: there is nothing to send.
  | { ok: false; kind: "unchanged" }
  | { ok: false; kind: "invalid"; errors: PlanFormErrors };

// The patch the form would send, or what is wrong with it. A paid Plan edits everything; Free only its
// badge and `featured`, so the fields it does not show are left out whatever they hold.
export function planPatch(plan: AdminPlan, values: PlanFormValues): PlanFormOutcome {
  const errors: PlanFormErrors = {};
  const patch: PlanPatch = {};
  const paid = isPaidPlan(plan);

  if (paid) {
    const price = parseSar(values.price);
    const compare = values.comparePrice.trim() === "" ? null : parseSar(values.comparePrice);

    let priceHalalas: number | null = null;
    if (!price.ok) errors.price = price.reason === "tooHigh" ? "PRICE_TOO_HIGH" : "PRICE_INVALID";
    else if (price.halalas < MIN_PAID_HALALAS) errors.price = "PRICE_TOO_LOW";
    else priceHalalas = price.halalas;

    let comparePriceHalalas: number | null = null;
    if (compare && !compare.ok) {
      errors.comparePrice = compare.reason === "tooHigh" ? "PRICE_TOO_HIGH" : "PRICE_INVALID";
    } else if (compare) {
      comparePriceHalalas = compare.halalas;
      if (priceHalalas !== null && compare.halalas <= priceHalalas) {
        errors.comparePrice = "COMPARE_PRICE_NOT_ABOVE_PRICE";
      }
    }

    if (priceHalalas !== null && priceHalalas !== plan.priceHalalas) patch.priceHalalas = priceHalalas;
    if (!errors.comparePrice && comparePriceHalalas !== plan.comparePriceHalalas) {
      patch.comparePriceHalalas = comparePriceHalalas;
    }
    if (values.isListed !== plan.isListed) patch.isListed = values.isListed;

    const termEndsOn = values.termEndsOn === "" ? null : values.termEndsOn;
    if (termEndsOn !== null && !/^\d{4}-\d{2}-\d{2}$/.test(termEndsOn)) errors.termEndsOn = "TERM_END_INVALID";
    else if (termEndsOn !== plan.termEndsOn) patch.termEndsOn = termEndsOn;
  }

  const badgeAr = values.badgeAr.trim();
  const badgeEn = values.badgeEn.trim();
  if (badgeAr.length > BADGE_MAX) errors.badgeAr = "BADGE_TOO_LONG";
  if (badgeEn.length > BADGE_MAX) errors.badgeEn = "BADGE_TOO_LONG";
  // A badge is in both languages or in neither.
  if (badgeAr === "" && badgeEn !== "") errors.badgeAr ||= "BADGE_BOTH_LANGUAGES";
  if (badgeEn === "" && badgeAr !== "") errors.badgeEn ||= "BADGE_BOTH_LANGUAGES";
  const badge = badgeAr !== "" && badgeEn !== "" ? { ar: badgeAr, en: badgeEn } : null;
  if (!errors.badgeAr && !errors.badgeEn && JSON.stringify(badge) !== JSON.stringify(plan.badge)) {
    patch.badge = badge;
  }

  if (values.featured !== plan.featured) patch.featured = values.featured;

  const note = values.note.trim();
  if (note.length > NOTE_MAX) errors.note = "NOTE_TOO_LONG";

  if (Object.keys(errors).length > 0) return { ok: false, kind: "invalid", errors };
  if (Object.keys(patch).length === 0) return { ok: false, kind: "unchanged" };
  return { ok: true, patch: note ? { ...patch, note } : patch };
}
