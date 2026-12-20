// The rules of a Coupon's email list, pure so they are tested without a screen: reading a pasted list,
// checking it before anything is saved, and what a send will do.
import { z } from "zod";
import type { CouponEmail, CouponState } from "./types";

// What the backend accepts (`PUT /admin/coupons/:id/emails`): at most 200 addresses of at most 254
// characters, each a valid email once trimmed and lowercased.
export const EMAILS_MAX = 200;
export const EMAIL_LENGTH_MAX = 254;

// The same check the backend runs (`z.email().max(254)`), so what passes here is not refused there.
const emailSchema = z.email().max(EMAIL_LENGTH_MAX);

export function isEmailAddress(value: string): boolean {
  return emailSchema.safeParse(value).success;
}

// Spreadsheets give one address a line or a tab apart, chats give commas, semicolons or spaces, and an Arabic
// keyboard types « ، » and « ؛ ». Invisible direction marks come along with text copied from chats.
const SEPARATORS = /[\s,;،؛]+/u;
const INVISIBLE = /[​-‏‪-‮⁦-⁩﻿]/gu;
// An address copied as `Name <a@b.co>` or "a@b.co" keeps its brackets and quotes off.
const WRAPPERS = /^[<"'(]+|[>"')]+$/gu;

// The pieces of a pasted text, in order, with no empty ones.
export function splitPasted(text: string): string[] {
  return text
    .replace(INVISIBLE, "")
    .split(SEPARATORS)
    .map((piece) => piece.replace(WRAPPERS, ""))
    .filter((piece) => piece !== "");
}

export type ParsedEmails = {
  // Valid addresses, lowercase, each once, in the order they were pasted.
  emails: string[];
  // The pieces that are not an email, as typed, each once, in the order they were pasted.
  invalid: string[];
};

export function parsePastedEmails(text: string): ParsedEmails {
  const emails: string[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();
  for (const piece of splitPasted(text)) {
    const address = piece.toLowerCase();
    if (seen.has(address)) continue;
    seen.add(address);
    if (isEmailAddress(address)) emails.push(address);
    else invalid.push(piece);
  }
  return { emails, invalid };
}

// The list as the backend keeps it: each address once, sorted by address.
export function sortedUnique(emails: readonly string[]): string[] {
  return [...new Set(emails)].sort();
}

export function sameEmails(a: readonly string[], b: readonly string[]): boolean {
  const left = sortedUnique(a);
  const right = sortedUnique(b);
  return left.length === right.length && left.every((email, index) => email === right[index]);
}

export type ListCheck =
  | { ok: true; emails: string[] }
  // Some pasted pieces are not emails. Nothing is added: a typo is a person who never gets their discount.
  | { ok: false; kind: "invalid"; invalid: string[] }
  | { ok: false; kind: "too-many"; count: number };

// The list after adding `pasted` to `current`, or why it cannot be.
export function checkList(current: readonly string[], pasted: string): ListCheck {
  const parsed = parsePastedEmails(pasted);
  if (parsed.invalid.length > 0) return { ok: false, kind: "invalid", invalid: parsed.invalid };
  const emails = sortedUnique([...current, ...parsed.emails]);
  if (emails.length > EMAILS_MAX) return { ok: false, kind: "too-many", count: emails.length };
  return { ok: true, emails };
}

// At most `limit` of the invalid pieces to name on screen, and how many more there are.
export function namedInvalid(invalid: readonly string[], limit = 10): { shown: string[]; more: number } {
  return { shown: invalid.slice(0, limit), more: Math.max(0, invalid.length - limit) };
}

// Who the Coupon works for: the list being empty means anyone with the code.
export function listMode(emails: readonly unknown[]): "anyone" | "listed" {
  return emails.length === 0 ? "anyone" : "listed";
}

// Saving changes who the Coupon works for when the list goes from empty to not empty or back.
export function changesWhoCanUse(saved: readonly unknown[], next: readonly unknown[]): boolean {
  return listMode(saved) !== listMode(next);
}

export type SendBlock = "stopped" | "ended" | "unsaved" | "empty";

export type SendPlan =
  | { offered: false; reason: SendBlock }
  // `all` is everyone on the saved list, `unsent` those with no send time, `resent` those a full send reaches
  // again.
  | { offered: true; all: number; unsent: number; resent: number };

// What a send can do now. The backend refuses a stopped or ended Coupon (one not started yet is sent), and
// sends what it has saved, so unsaved changes to the list stop the send being offered.
export function planSend(coupon: { state: CouponState; emails: readonly CouponEmail[] }, unsaved: boolean): SendPlan {
  if (coupon.state === "stopped") return { offered: false, reason: "stopped" };
  if (coupon.state === "ended") return { offered: false, reason: "ended" };
  if (unsaved) return { offered: false, reason: "unsaved" };
  if (coupon.emails.length === 0) return { offered: false, reason: "empty" };
  const unsent = coupon.emails.filter((each) => each.lastSentAt === null).length;
  return { offered: true, all: coupon.emails.length, unsent, resent: coupon.emails.length - unsent };
}

export type SendChoice = "all" | "unsent";

// How many emails a choice sends.
export function sendCount(plan: Extract<SendPlan, { offered: true }>, choice: SendChoice): number {
  return choice === "all" ? plan.all : plan.unsent;
}
