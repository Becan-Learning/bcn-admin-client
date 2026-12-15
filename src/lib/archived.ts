import { z } from "zod";

// Admin responses mark an archived Institution or Course with an ISO 8601 `archivedAt`; a live one
// has null. A backend that does not send the field yet is read as "not archived".
export const archivedAtSchema = z
  .string()
  .nullish()
  .transform((value) => value ?? null);

export function isArchived(item: { archivedAt: string | null }): boolean {
  return item.archivedAt !== null;
}
