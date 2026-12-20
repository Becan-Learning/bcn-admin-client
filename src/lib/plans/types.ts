import { z } from "zod";
import { PLAN_SCOPES } from "@/lib/accounts/detail-types";

// The body of `GET /api/v1/admin/plans` and the `plan` of a `PATCH /api/v1/admin/plans/:planId` reply
// (backend AGENTS.md, "Plan pricing"). Money is in halalas. `termEndsOn` is a `YYYY-MM-DD` Riyadh day.
// What a Plan opens and its Live answer caps are read-only here.
const localized = z.object({ ar: z.string(), en: z.string() });

export const adminPlanSchema = z.object({
  id: z.string().min(1),
  name: localized,
  scope: z.enum(PLAN_SCOPES),
  priceHalalas: z.number().int().nonnegative(),
  comparePriceHalalas: z.number().int().nonnegative().nullable(),
  isListed: z.boolean(),
  termEndsOn: z.string().nullable(),
  badge: localized.nullable(),
  featured: z.boolean(),
  sortOrder: z.number().int(),
  liveAnswers: z.object({
    cap: z.number().int().nonnegative().nullable(),
    resetsEachPeriod: z.boolean(),
    countShown: z.boolean(),
    warnAt: z.number().int().nonnegative(),
  }),
});
export type AdminPlan = z.infer<typeof adminPlanSchema>;

export const adminPlansResponseSchema = z.object({ plans: z.array(adminPlanSchema) });
export const editPlanResponseSchema = z.object({ plan: adminPlanSchema });

// Free is the only Plan that is not sold: no Price, sale or Term end, only a badge and `featured`.
export function isPaidPlan(plan: Pick<AdminPlan, "scope">): boolean {
  return plan.scope !== "free-chapter";
}

// The fields of the edit form, by name: where an error is shown.
export const PLAN_FIELDS = ["price", "comparePrice", "termEndsOn", "badgeAr", "badgeEn", "note"] as const;
export type PlanField = (typeof PLAN_FIELDS)[number];

// The body of a `PATCH`: only what changed, so an edit never overwrites a field another Admin just set.
export type PlanPatch = {
  priceHalalas?: number;
  comparePriceHalalas?: number | null;
  isListed?: boolean;
  termEndsOn?: string | null;
  badge?: { ar: string; en: string } | null;
  featured?: boolean;
  confirmShorterTermEnd?: boolean;
  note?: string;
};
