// The browser's Plan calls. Same origin: next.config.ts rewrites /api/v1/* to the backend, so the Admin's
// cookie goes along. The route needs the `pricing: manage` permission and two-factor, and writes an
// Audit log entry. Backend text is never shown: each refusal becomes a key under `Errors`.
import type { AuthErrorKey } from "@/lib/auth/errors";
import { failureErrorKey } from "@/lib/accounts/errors";
import { changeFromBrowser } from "@/lib/backend/browser";
import { editPlanResponseSchema, type AdminPlan, type PlanField, type PlanPatch } from "./types";

export type EditPlanResult =
  // `plan` is null when the reply could not be read: the edit is done, and the page refresh shows it.
  | { ok: true; plan: AdminPlan | null }
  // An earlier Term end shortens the Plan of paid students; the edit waits for a confirmation.
  | { ok: false; kind: "confirm"; shortenedStudents: number; currentTermEndsOn: string | null }
  // A refusal about one field, shown on it.
  | { ok: false; kind: "field"; field: PlanField; errorKey: AuthErrorKey }
  | { ok: false; kind: "form"; errorKey: AuthErrorKey };

// Which field each refusal about a value belongs to.
const FIELD_OF_CODE: Partial<Record<string, PlanField>> = {
  PRICE_TOO_LOW: "price",
  COMPARE_PRICE_NOT_ABOVE_PRICE: "comparePrice",
  TERM_END_IN_THE_PAST: "termEndsOn",
};

export async function editPlan(planId: string, patch: PlanPatch): Promise<EditPlanResult> {
  const reply = await changeFromBrowser(`/api/v1/admin/plans/${encodeURIComponent(planId)}`, "PATCH", patch);
  if (reply.ok) {
    const parsed = editPlanResponseSchema.safeParse(reply.body);
    return { ok: true, plan: parsed.success ? parsed.data.plan : null };
  }

  const errorKey = failureErrorKey(reply);
  if (reply.kind !== "http") return { ok: false, kind: "form", errorKey };

  if (reply.code === "TERM_END_SHORTENS_PLANS") {
    const { shortenedStudents, currentTermEndsOn } = reply.fields ?? {};
    if (typeof shortenedStudents === "number") {
      return {
        ok: false,
        kind: "confirm",
        shortenedStudents,
        currentTermEndsOn: typeof currentTermEndsOn === "string" ? currentTermEndsOn : null,
      };
    }
  }
  const field = reply.code ? FIELD_OF_CODE[reply.code] : undefined;
  return field ? { ok: false, kind: "field", field, errorKey } : { ok: false, kind: "form", errorKey };
}
