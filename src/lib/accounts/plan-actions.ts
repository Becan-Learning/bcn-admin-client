// Calls the browser makes for one Account's Plan: activate, change, end and grant Extra Live answers.
// Same origin: next.config.ts rewrites /api/v1/* to the backend, so the Admin's cookie goes along. Each
// route needs the `plan: manage` permission and two-factor, writes an Audit log entry, and answers with
// the Account's Allowance after the action.
import type { AuthErrorKey } from "@/lib/auth/errors";
import { changeFromBrowser } from "@/lib/backend/browser";
import { allowanceSchema, type AccountAllowance } from "./detail-types";
import { failureErrorKey } from "./errors";

export type PlanActionResult =
  | { ok: true; allowance: AccountAllowance | null }
  | { ok: false; errorKey: AuthErrorKey };

async function post(accountId: string, route: string, body: object): Promise<PlanActionResult> {
  const reply = await changeFromBrowser(
    `/api/v1/admin/accounts/${encodeURIComponent(accountId)}/${route}`,
    "POST",
    body,
  );
  if (!reply.ok) return { ok: false, errorKey: failureErrorKey(reply) };
  // The action is done on the backend whatever the reply looks like. An unreadable reply only means the
  // card cannot redraw from it (`allowance` is null); the page refresh that follows shows the truth.
  const parsed = allowanceSchema.safeParse(reply.body);
  return { ok: true, allowance: parsed.success ? parsed.data : null };
}

type PlanBody = { planId: string; courseId?: string; note?: string };

export const activatePlan = (accountId: string, body: PlanBody) => post(accountId, "plan/activate", body);
export const changePlan = (accountId: string, body: PlanBody) => post(accountId, "plan/change", body);
export const endPlan = (accountId: string, body: { note?: string }) => post(accountId, "plan/end", body);
export const grantLiveAnswers = (accountId: string, body: { amount: number; note?: string }) =>
  post(accountId, "live-answer-grants", body);
