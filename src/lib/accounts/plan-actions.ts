// Calls the browser makes for one Account's Plan: activate, change, end and grant Extra Live answers.
// Same origin: next.config.ts rewrites /api/v1/* to the backend, so the Admin's cookie goes along. Each
// route needs the `plan: manage` permission and two-factor, writes an Audit log entry, and answers with
// the Account's Allowance after the action.
import type { AuthErrorKey } from "@/lib/auth/errors";
import { allowanceSchema, type AccountAllowance } from "./detail-types";
import { backendErrorKey } from "./errors";

export type PlanActionResult =
  | { ok: true; allowance: AccountAllowance | null }
  | { ok: false; errorKey: AuthErrorKey };

async function errorCode(response: Response): Promise<string | undefined> {
  try {
    const body: unknown = await response.json();
    const code = (body as { error?: { code?: unknown } } | null)?.error?.code;
    return typeof code === "string" ? code : undefined;
  } catch {
    return undefined;
  }
}

async function post(accountId: string, route: string, body: object): Promise<PlanActionResult> {
  let response: Response;
  try {
    response = await fetch(`/api/v1/admin/accounts/${encodeURIComponent(accountId)}/${route}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    return { ok: false, errorKey: "NETWORK" };
  }
  if (!response.ok) {
    return {
      ok: false,
      errorKey: backendErrorKey({ status: response.status, code: await errorCode(response) }),
    };
  }
  // The action is done on the backend whatever the reply looks like. An unreadable reply only means the
  // card cannot redraw from it (`allowance` is null); the page refresh that follows shows the truth.
  const parsed = allowanceSchema.safeParse(await response.json().catch(() => null));
  return { ok: true, allowance: parsed.success ? parsed.data : null };
}

type PlanBody = { planId: string; courseId?: string; note?: string };

export const activatePlan = (accountId: string, body: PlanBody) => post(accountId, "plan/activate", body);
export const changePlan = (accountId: string, body: PlanBody) => post(accountId, "plan/change", body);
export const endPlan = (accountId: string, body: { note?: string }) => post(accountId, "plan/end", body);
export const grantLiveAnswers = (accountId: string, body: { amount: number; note?: string }) =>
  post(accountId, "live-answer-grants", body);
