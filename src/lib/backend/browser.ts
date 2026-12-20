// The browser's calls. Same origin: next.config.ts rewrites /api/v1/* to the backend, so the Admin's
// cookie goes along. Nothing is retried: a change that timed out may still have happened.
import type { ZodType } from "zod";
import { parseReply, sendRequest, TIMEOUT_MS, type BackendReply, type BackendResult } from "./request";

export async function readFromBrowser<T>(
  path: string,
  schema: ZodType<T>,
  signal?: AbortSignal,
): Promise<BackendResult<T>> {
  return parseReply(await sendRequest(path, { signal }, TIMEOUT_MS.read), schema);
}

export function changeFromBrowser(
  path: string,
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  body?: object,
  timeoutMs: number = TIMEOUT_MS.write,
): Promise<BackendReply> {
  const json = body
    ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }
    : undefined;
  return sendRequest(path, { method, ...json }, timeoutMs);
}
