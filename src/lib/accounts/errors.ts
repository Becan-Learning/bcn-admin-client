import { authErrorKey, type AuthErrorKey } from "@/lib/auth/errors";
import type { BackendFailure } from "@/lib/backend/request";

// A failed backend call, as a key under `Errors` in messages/en.json. The backend answers
// `{ error: { message, code } }`; its message is never shown. 401 means the session ended.
export function backendErrorKey(failure: { status: number; code?: string }): AuthErrorKey {
  if (failure.status === 401) return "UNAUTHENTICATED";
  return authErrorKey(failure);
}

// The same for any way a call can fail. A time-out is a NETWORK failure.
export function failureErrorKey(failure: BackendFailure): AuthErrorKey {
  if (failure.kind === "network") return "NETWORK";
  if (failure.kind === "invalid") return "UNKNOWN";
  return backendErrorKey(failure);
}
