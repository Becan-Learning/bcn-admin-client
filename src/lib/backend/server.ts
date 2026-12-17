import "server-only";

import { cache } from "react";
import type { ZodType } from "zod";
import { backendUrl } from "@/lib/auth/backend";
import { forwardedHeaders } from "@/lib/auth/forwarded-headers";
import { parseReply, sendRequest, TIMEOUT_MS, type BackendFailure, type BackendResult } from "./request";

// One line a failed call. Never a body, a header or a query value: the Accounts search holds names
// and emails.
function logFailure(path: string, failure: BackendFailure) {
  const status = failure.kind === "network" ? "none" : failure.status;
  const code = failure.kind === "invalid" ? "INVALID_RESPONSE" : (failure.code ?? "none");
  console.error(`Backend call failed: ${path.split("?")[0]} status=${status} code=${code}`);
}

// React's cache makes one call of the same read in one render (the gate and several sections all
// read the session). Next.js does that for a plain `fetch`, but not for one with a signal.
const sharedRead = cache(
  async (path: string, schema: ZodType, headers: string): Promise<BackendResult<unknown>> => {
    const reply = await sendRequest(`${backendUrl()}${path}`, { headers: JSON.parse(headers) }, TIMEOUT_MS.read);
    const result = parseReply(reply, schema);
    if (!result.ok) logFailure(path, result);
    return result;
  },
);

// A server read of the backend. `incoming` is the visitor's request headers, of which only the cookie
// and the client address are forwarded; null for a public read. Never throws.
export function readBackend<T>(
  path: string,
  schema: ZodType<T>,
  incoming: Pick<Headers, "get"> | null,
): Promise<BackendResult<T>> {
  const headers = JSON.stringify(incoming ? [...forwardedHeaders(incoming)] : []);
  return sharedRead(path, schema, headers) as Promise<BackendResult<T>>;
}
