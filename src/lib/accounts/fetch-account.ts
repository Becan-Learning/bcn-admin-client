import "server-only";

import { z } from "zod";
import type { AuthErrorKey } from "@/lib/auth/errors";
import { readBackend } from "@/lib/backend/server";
import { failureErrorKey } from "./errors";

// Better Auth's admin `get-user`, which returns the user row (the plugin allows it for `user: get`).
// Only the columns the detail page shows are read; unknown fields are dropped.
const profileSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  email: z.string(),
  emailVerified: z.boolean(),
  phoneNumber: z.string(),
  institutionId: z.string(),
  majorId: z.string(),
  role: z.string().nullish(),
  banned: z.boolean().nullish(),
  banReason: z.string().nullish(),
  banExpires: z.string().nullish(),
  twoFactorEnabled: z.boolean().nullish(),
});

export type AccountProfile = z.infer<typeof profileSchema>;

export type AccountProfileResult =
  | { ok: true; account: AccountProfile }
  | { ok: false; errorKey: AuthErrorKey };

export async function fetchAccountProfile(
  id: string,
  incoming: Pick<Headers, "get">,
): Promise<AccountProfileResult> {
  const result = await readBackend(
    `/api/auth/admin/get-user?id=${encodeURIComponent(id)}`,
    profileSchema,
    incoming,
  );
  return result.ok
    ? { ok: true, account: result.data }
    : { ok: false, errorKey: failureErrorKey(result) };
}
