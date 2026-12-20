// The browser's calls for a Coupon's email list. Same origin, same rules as `coupon-actions.ts`: the routes
// need `pricing: manage` and two-factor, and backend text is never shown (each refusal is a key under
// `Errors`).
import type { AuthErrorKey } from "@/lib/auth/errors";
import { failureErrorKey } from "@/lib/accounts/errors";
import { changeFromBrowser } from "@/lib/backend/browser";
import { TIMEOUT_MS } from "@/lib/backend/request";
import { couponSendResponseSchema, couponWriteResponseSchema, type AdminCoupon } from "./types";

export type SaveEmailsResult =
  // `coupon` is null when the reply could not be read: the list is saved, and a page refresh shows it.
  | { ok: true; coupon: AdminCoupon | null }
  | { ok: false; errorKey: AuthErrorKey };

// `PUT /admin/coupons/:id/emails`: the whole list (an empty one clears it). An address that stays keeps its
// send time.
export async function saveCouponEmails(couponId: string, emails: string[]): Promise<SaveEmailsResult> {
  const reply = await changeFromBrowser(`/api/v1/admin/coupons/${encodeURIComponent(couponId)}/emails`, "PUT", {
    emails,
  });
  if (!reply.ok) return { ok: false, errorKey: failureErrorKey(reply) };
  const parsed = couponWriteResponseSchema.safeParse(reply.body);
  return { ok: true, coupon: parsed.success ? parsed.data.coupon : null };
}

export type SendEmailsResult =
  // `outcome` is null when the reply could not be read: the emails went out, and a page refresh shows
  // which addresses were reached.
  | { ok: true; outcome: { coupon: AdminCoupon; sent: number; failed: number } | null }
  | { ok: false; errorKey: AuthErrorKey };

// `POST /admin/coupons/:id/send`: emails the code to everyone on the saved list, or only to those with no
// send time. The backend sends one address at a time and answers at the end, so this call is long (a
// timeout of `TIMEOUT_MS.send`). When no answer comes back, nothing is known about what was sent.
export async function sendCouponEmails(couponId: string, onlyUnsent: boolean): Promise<SendEmailsResult> {
  const reply = await changeFromBrowser(
    `/api/v1/admin/coupons/${encodeURIComponent(couponId)}/send`,
    "POST",
    { onlyUnsent },
    TIMEOUT_MS.send,
  );
  if (!reply.ok) {
    return { ok: false, errorKey: reply.kind === "network" ? "COUPON_SEND_UNCONFIRMED" : failureErrorKey(reply) };
  }
  const parsed = couponSendResponseSchema.safeParse(reply.body);
  return { ok: true, outcome: parsed.success ? parsed.data : null };
}
