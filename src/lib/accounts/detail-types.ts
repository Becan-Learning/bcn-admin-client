import { z } from "zod";

const localized = z.object({ ar: z.string(), en: z.string() });
const count = z.number().int().nonnegative();

// The contracts of the Account detail routes (backend AGENTS.md, "Account detail routes"). Unknown
// fields are dropped.

export const ENROLLMENT_END_REASONS = ["unenrolled", "ended_by_admin"] as const;

export const enrollmentSchema = z.object({
  id: z.string().min(1),
  course: z.object({ id: z.string().min(1), code: z.string(), name: localized }),
  enrolledAt: z.string(),
  endedAt: z.string().nullable(),
  endReason: z.enum(ENROLLMENT_END_REASONS).nullable(),
});
export const enrollmentsResponseSchema = z.array(enrollmentSchema);
export type AdminEnrollment = z.infer<typeof enrollmentSchema>;

export const PLAN_SCOPES = ["free-chapter", "one-course", "all-courses"] as const;
export type PlanScope = (typeof PLAN_SCOPES)[number];

// The Account's Allowance: the body of GET /admin/accounts/:id/allowance, of the student's own
// /me/allowance, and of the reply to each Plan action. `cap` includes `granted` (Extra Live answers)
// and is null, like `left`, when unlimited. `resetsAt` is set on Free only. `termEndsOn` is the last
// day (YYYY-MM-DD, Riyadh) a paid Plan holds.
export const allowanceSchema = z.object({
  unlimited: z.boolean().optional().default(false),
  plan: z.object({
    id: z.string().min(1),
    name: localized,
    scope: z.enum(PLAN_SCOPES),
    courseId: z.string().nullable(),
    termEndsOn: z.string().nullable(),
  }),
  period: z.object({ start: z.string(), end: z.string() }),
  liveAnswers: z.object({
    cap: count.nullable(),
    used: count,
    left: count.nullable(),
    countShown: z.boolean(),
    warnAt: count,
    granted: count,
    resetsAt: z.string().nullable(),
  }),
});
export type AccountAllowance = z.infer<typeof allowanceSchema>;

// GET /api/v1/plans (public): the Plans on sale. A paid Plan past its Term end is left out. Only what
// the Plan picker needs.
export const listedPlanSchema = z.object({
  id: z.string().min(1),
  name: localized,
  scope: z.enum(PLAN_SCOPES),
  termEndsOn: z.string().nullable(),
});
export const plansResponseSchema = z.object({ plans: z.array(listedPlanSchema) });
export type ListedPlan = z.infer<typeof listedPlanSchema>;

export const SESSION_STATES = ["open", "grant_spent", "superseded", "closed"] as const;
export const SESSION_KINDS = ["student", "admin"] as const;
export const SESSION_END_REASONS = [
  "superseded",
  "student",
  "time_up",
  "idle",
  "no_heartbeat",
] as const;

export const sessionSchema = z.object({
  id: z.string().min(1),
  room: z.string().min(1),
  course: z.object({ id: z.string(), code: z.string(), name: localized }),
  chapterNumber: count,
  kind: z.enum(SESSION_KINDS),
  issuedAt: z.string(),
  endedAt: z.string().nullable(),
  endReason: z.enum(SESSION_END_REASONS).nullable(),
  countedSeconds: count,
  liveAnswersUsed: count,
  state: z.enum(SESSION_STATES),
});
export type AdminStudySession = z.infer<typeof sessionSchema>;

export const sessionsResponseSchema = z.object({
  sessions: z.array(sessionSchema),
  total: count,
  limit: z.number().int().positive(),
  offset: count,
});
export type SessionsResponse = z.infer<typeof sessionsResponseSchema>;

// GET /api/v1/courses (public Catalog). Only what the picker needs.
export const catalogCourseSchema = z.object({
  id: z.string().min(1),
  code: z.string(),
  name: localized,
});
export const catalogResponseSchema = z.array(catalogCourseSchema);
export type CatalogCourse = z.infer<typeof catalogCourseSchema>;
