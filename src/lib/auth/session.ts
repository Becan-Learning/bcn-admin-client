import "server-only";

import { headers } from "next/headers";
import { z } from "zod";
import { readBackend } from "@/lib/backend/server";

// Only what the dashboard uses. Unknown fields are dropped, so nothing else reaches the client.
const adminSessionSchema = z.object({
  user: z.object({
    id: z.string().min(1),
    name: z.string(),
    email: z.string(),
    emailVerified: z.boolean(),
    image: z.string().nullish(),
    role: z.string().nullish(),
    banned: z.boolean().nullish(),
    twoFactorEnabled: z.boolean().nullish()
  }),
  session: z.object({
    id: z.string().min(1),
    userId: z.string().min(1),
    expiresAt: z.coerce.date()
  })
});

export type AdminSession = z.infer<typeof adminSessionSchema>;

// `get-session` answers `null` when nobody is signed in.
const sessionReplySchema = adminSessionSchema.nullable();

// `disableCookieCache=true` makes the backend read the session row, not the signed cookie cache, so
// a ban, a Role change or a two-factor change shows up at once. No answer in time, a 5xx or a body
// that cannot be read throws: it does not mean signed out, and it must not let anyone through.
export async function getSessionFromHeaders(
  incoming: Pick<Headers, "get">
): Promise<AdminSession | null> {
  const result = await readBackend(
    "/api/auth/get-session?disableCookieCache=true",
    sessionReplySchema,
    incoming
  );
  if (result.ok) return result.data;
  if (result.kind === "http" && (result.status === 401 || result.status === 403)) return null;
  const reason =
    result.kind === "network" ? result.code : result.kind === "invalid" ? "unreadable reply" : result.status;
  throw new Error(`Session check failed (${reason})`);
}

// Read the request outside any try/catch, so Next's dynamic-render signals are not swallowed.
export async function getSession(): Promise<AdminSession | null> {
  return getSessionFromHeaders(await headers());
}
