import type { AccountAllowance, ListedPlan } from "./detail-types";

// Pure rules of the Plan card (activate, change, end, grant). The backend re-checks every one.

export const GRANT_MAX = 1000;
export const NOTE_MAX = 500;

// A paid Plan is any Plan whose scope is not the Free chapter.
export function isPaid(allowance: AccountAllowance): boolean {
  return allowance.plan.scope !== "free-chapter";
}

// An unlimited (admin) Account has no cap to raise; neither does a Plan with no cap.
export function canGrantLiveAnswers(allowance: AccountAllowance): boolean {
  return !allowance.unlimited && allowance.liveAnswers.cap !== null;
}

export type LiveAnswersFigures =
  | { kind: "unlimited"; used: number }
  | { kind: "capped"; used: number; planCap: number; granted: number; percent: number };

// `cap` already includes the Extra Live answers, so the Plan's own cap is `cap - granted` and the card
// shows "used 104 of 100 + 20". `percent` is whole and capped to 0..100 against the whole cap.
export function liveAnswersFigures(liveAnswers: AccountAllowance["liveAnswers"]): LiveAnswersFigures {
  const { cap, used, granted } = liveAnswers;
  if (cap === null) return { kind: "unlimited", used };
  const percent = cap <= 0 ? 100 : Math.min(100, Math.max(0, Math.round((used / cap) * 100)));
  return { kind: "capped", used, planCap: Math.max(0, cap - granted), granted, percent };
}

export function needsCourse(plans: readonly ListedPlan[], planId: string): boolean {
  return plans.find((plan) => plan.id === planId)?.scope === "one-course";
}

export type PlanChoice = { planId: string; courseId: string };

// The choice can be sent: a Plan that is on sale, and a Course exactly when the Plan takes one.
export function choiceComplete(plans: readonly ListedPlan[], choice: PlanChoice): boolean {
  const plan = plans.find((candidate) => candidate.id === choice.planId);
  if (!plan) return false;
  return plan.scope === "one-course" ? choice.courseId !== "" : true;
}

// Change to the Plan and Course the Account already holds is refused (PLAN_UNCHANGED): keep the button off.
export function choiceUnchanged(allowance: AccountAllowance, plans: readonly ListedPlan[], choice: PlanChoice): boolean {
  const course = needsCourse(plans, choice.planId) ? choice.courseId : null;
  return allowance.plan.id === choice.planId && allowance.plan.courseId === course;
}

// The body of activate and change: no Course for a Plan that takes none, no empty note.
export function planBody(
  plans: readonly ListedPlan[],
  choice: PlanChoice,
  note: string,
): { planId: string; courseId?: string; note?: string } {
  const trimmed = note.trim();
  return {
    planId: choice.planId,
    ...(needsCourse(plans, choice.planId) ? { courseId: choice.courseId } : {}),
    ...(trimmed ? { note: trimmed } : {}),
  };
}

// A whole number from 1 to GRANT_MAX, or null. Digits only: "1e2", "+5" and "2.5" are not numbers here.
export function parseGrantAmount(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const amount = Number(trimmed);
  return amount >= 1 && amount <= GRANT_MAX ? amount : null;
}

// Wraps a user-supplied or Catalog value so it keeps its own direction inside an LTR sentence (the same
// first-strong isolates the Enrollments dialog uses).
export function isolate(value: string): string {
  return `⁨${value}⁩`;
}

// "Single course · until 31 Dec 2026" for the Plan picker. `termEnd` is already formatted.
export function planOptionLabel(plan: ListedPlan, termEnd: string | null): string {
  return termEnd ? `${plan.name.en} · ${termEnd}` : plan.name.en;
}
