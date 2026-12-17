import { z } from "zod";
import { authErrorKey, type AuthErrorKey } from "@/lib/auth/errors";
import { readFromBrowser } from "@/lib/backend/browser";

const values = z.record(z.string(), z.unknown()).nullable();

const entrySchema = z.object({
  id: z.coerce.string(),
  actor: z.object({ id: z.string(), name: z.string(), email: z.string() }).nullable(),
  action: z.string(),
  targetType: z.string(),
  targetId: z.string(),
  before: values,
  after: values,
  reason: z.string().nullable(),
  createdAt: z.string(),
});

const pageSchema = z.object({
  entries: z.array(entrySchema),
  total: z.number().int().nonnegative(),
  limit: z.number().int(),
  offset: z.number().int(),
});

export type AuditEntry = z.infer<typeof entrySchema>;
export type AuditPage = z.infer<typeof pageSchema>;

export type AuditResult =
  | { ok: true; page: AuditPage }
  | { ok: false; errorKey: AuthErrorKey };

export async function fetchAuditLog(
  query: URLSearchParams | string,
  signal?: AbortSignal,
): Promise<AuditResult> {
  const result = await readFromBrowser(`/api/v1/admin/audit-log?${query}`, pageSchema, signal);
  if (result.ok) return { ok: true, page: result.data };
  if (result.kind === "network") return { ok: false, errorKey: "NETWORK" };
  if (result.kind === "invalid") return { ok: false, errorKey: "UNKNOWN" };
  // Only the code is used, never the backend's text. Not `backendErrorKey`: here a 401 shows the
  // key of its own code.
  return { ok: false, errorKey: authErrorKey(result) };
}
