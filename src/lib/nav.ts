import { roleHasPermission } from "@/lib/auth/gate";

// The sidebar entries, in order. Which of them an Admin sees only decides what to render: each page also
// checks its own permission, and the backend re-checks every call.
export const NAV_KEYS = ["insights", "accounts", "plans", "auditLog", "myAccount"] as const;
export type NavKey = (typeof NAV_KEYS)[number];

// What the Admin's Role may open. Plans is for `pricing: manage`; the rest are open to every Admin.
export function navKeysFor(role: string | null | undefined): NavKey[] {
  const canEditPlans = roleHasPermission(role, { pricing: ["manage"] });
  return NAV_KEYS.filter((key) => key !== "plans" || canEditPlans);
}
