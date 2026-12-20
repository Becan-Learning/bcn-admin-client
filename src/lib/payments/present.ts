// What a Payment row says in words, as keys under `Payments` in messages/en.json plus the values to
// fill in. Pure, so the rules (what a refund did, what an Upgrade came from) are tested without a DOM.
import { formatSar } from "@/lib/plans/money";
import type { AdminPayment, PaymentStatus } from "./types";

export type BadgeTone = "default" | "secondary" | "destructive" | "outline";

// A Payment that needs a person (`needs_review`: money taken, nothing opened) or failed stands out;
// paid is calm.
export const STATUS_TONE: Record<PaymentStatus, BadgeTone> = {
  pending: "outline",
  paid: "secondary",
  failed: "destructive",
  needs_review: "destructive",
  refunded: "outline",
};

export function money(halalas: number, currency: string): string {
  // The backend only issues SAR today; show another code rather than a wrong one.
  return currency === "SAR" ? formatSar(halalas) : `${(halalas / 100).toFixed(2)} ${currency}`;
}

export type RefundSummary =
  | { kind: "none" }
  // `partial`: less than the amount charged came back, so no Plan was touched.
  | { kind: "refunded"; amount: string; at: string | null; partial: boolean; effect: "plan_taken_back" | "plan_unchanged" | null };

// A refund is whatever came back: the amount, when, and what it did to the Plan (a partial refund
// changes none, and has no effect recorded).
export function refundSummary(payment: AdminPayment): RefundSummary {
  if (payment.refundedHalalas <= 0) return { kind: "none" };
  return {
    kind: "refunded",
    amount: money(payment.refundedHalalas, payment.currency),
    at: payment.refundedAt,
    partial: payment.refundedHalalas < payment.amountHalalas,
    effect: payment.refundEffect,
  };
}

// The Payment's Course as a short label, or null when its Plan has none (All courses).
export function upgradeSource(payment: AdminPayment): { plan: string; course: string | null } | null {
  if (!payment.upgradedFrom) return null;
  return {
    plan: payment.upgradedFrom.plan.name.en,
    course: payment.upgradedFrom.course?.code ?? null,
  };
}

export const KNOWN_METHODS = ["creditcard", "applepay", "stcpay"] as const;

// The key of a known payment method under `Payments.methods`; null for none or one we have no word for.
export function methodKey(method: string | null): (typeof KNOWN_METHODS)[number] | null {
  return KNOWN_METHODS.find((known) => known === method) ?? null;
}
