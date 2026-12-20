// The one place that calls the backend, under the server reads (server.ts) and the browser calls
// (browser.ts). It never throws, logs or retries: the reply says what happened.
import type { ZodType } from "zod";

// A change gets longer than a read: cut off early, the Admin cannot tell whether it happened.
// `send` is for a call the backend answers only after it has done a long job one item at a time (emailing
// a Coupon's list: up to 200 addresses, one after another).
export const TIMEOUT_MS = { read: 10_000, write: 20_000, send: 180_000 } as const;

export type BackendFailure =
  // No reply, or none in time.
  | { ok: false; kind: "network"; code: "NETWORK" | "TIMEOUT" }
  // A refusal. `code` is the backend's error code, when the body holds one.
  // `fields` holds what else the error body carries next to `message` and `code`, such as the count a
  // confirmation shows (`shortenedStudents`); absent when there is nothing else.
  | { ok: false; kind: "http"; status: number; code?: string; fields?: Record<string, unknown> }
  // A success whose body is not what was expected.
  | { ok: false; kind: "invalid"; status: number };

export type BackendReply =
  // `body` is undefined when it could not be read, `bodyTimedOut` when that is because time ran out.
  | { ok: true; status: number; body: unknown; bodyTimedOut: boolean }
  | Exclude<BackendFailure, { kind: "invalid" }>;

export type BackendResult<T> = { ok: true; data: T } | BackendFailure;

// Our routes answer `{ error: { code } }`, Better Auth's `get-user` answers `{ code }`.
function errorCodeOf(body: unknown): string | undefined {
  const reply = body as { code?: unknown; error?: { code?: unknown } } | null | undefined;
  const code = reply?.error?.code ?? reply?.code;
  return typeof code === "string" ? code : undefined;
}

// The error object's own fields besides `message` and `code` (our routes' shape only).
function errorFieldsOf(body: unknown): Record<string, unknown> | undefined {
  const error = (body as { error?: unknown } | null | undefined)?.error;
  if (typeof error !== "object" || error === null || Array.isArray(error)) return undefined;
  const fields: Record<string, unknown> = { ...error };
  delete fields.message;
  delete fields.code;
  return Object.keys(fields).length > 0 ? fields : undefined;
}

// The time limit covers reading the body too. A `signal` in `init` still aborts the request.
export async function sendRequest(url: string, init: RequestInit, timeoutMs: number): Promise<BackendReply> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  init.signal?.addEventListener("abort", abort);
  if (init.signal?.aborted) abort();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    abort();
  }, timeoutMs);

  try {
    let response: Response;
    try {
      response = await fetch(url, { ...init, cache: "no-store", signal: controller.signal });
    } catch {
      return { ok: false, kind: "network", code: timedOut ? "TIMEOUT" : "NETWORK" };
    }
    // Not JSON (a proxy error page, say) or empty (204): the status alone decides.
    const body: unknown = await response.json().catch(() => undefined);
    if (!response.ok) {
      const fields = errorFieldsOf(body);
      return { ok: false, kind: "http", status: response.status, code: errorCodeOf(body), ...(fields && { fields }) };
    }
    return { ok: true, status: response.status, body, bodyTimedOut: timedOut && body === undefined };
  } finally {
    clearTimeout(timer);
    init.signal?.removeEventListener("abort", abort);
  }
}

// For a call whose answer is the point: a success must hold a body that matches `schema`.
export function parseReply<T>(reply: BackendReply, schema: ZodType<T>): BackendResult<T> {
  if (!reply.ok) return reply;
  if (reply.bodyTimedOut) return { ok: false, kind: "network", code: "TIMEOUT" };
  const parsed = schema.safeParse(reply.body);
  return parsed.success ? { ok: true, data: parsed.data } : { ok: false, kind: "invalid", status: reply.status };
}
