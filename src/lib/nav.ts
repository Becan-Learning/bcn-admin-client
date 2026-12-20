import { roleHasPermission } from "@/lib/auth/gate";

// The sidebar entries, in order. Which of them an Admin sees only decides what to render: each page also
// checks its own permission, and the backend re-checks every call.
export const NAV_KEYS = ["insights", "accounts", "payments", "plans", "coupons", "auditLog", "myAccount"] as const;
export type NavKey = (typeof NAV_KEYS)[number];

// What the Admin's Role may open. Payments is for `payment: read`, Plans and Coupons for `pricing: manage`; the
// rest are open to every Admin.
export function navKeysFor(role: string | null | undefined): NavKey[] {
  const allowed: Partial<Record<NavKey, boolean>> = {
    payments: roleHasPermission(role, { payment: ["read"] }),
    plans: roleHasPermission(role, { pricing: ["manage"] }),
    coupons: roleHasPermission(role, { pricing: ["manage"] }),
  };
  return NAV_KEYS.filter((key) => allowed[key] ?? true);
}
