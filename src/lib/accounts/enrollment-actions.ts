// Calls the browser makes to grant or end one Enrollment. Same origin: next.config.ts rewrites
// /api/v1/* to the backend, so the Admin's cookie goes along. Both write an Audit log entry.
import { changeFromBrowser } from "@/lib/backend/browser";
import { failureErrorKey } from "./errors";
import type { ActionResult } from "./account-actions";

async function enrollmentRoute(
  accountId: string,
  courseId: string,
  method: "PUT" | "DELETE",
): Promise<ActionResult> {
  const reply = await changeFromBrowser(
    `/api/v1/admin/accounts/${encodeURIComponent(accountId)}/enrollments/${encodeURIComponent(courseId)}`,
    method,
  );
  return reply.ok ? { ok: true } : { ok: false, errorKey: failureErrorKey(reply) };
}

// 201 when created, 200 when the Account already held the Course. Both are success. No Plan limits
// Enrollments, so the only refusal is 404 COURSE_NOT_FOUND.
export const grantEnrollment = (accountId: string, courseId: string) =>
  enrollmentRoute(accountId, courseId, "PUT");

// 204, or 404 ENROLLMENT_NOT_FOUND when there is no active Enrollment.
export const endEnrollment = (accountId: string, courseId: string) =>
  enrollmentRoute(accountId, courseId, "DELETE");
