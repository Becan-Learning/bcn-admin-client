"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ConfirmDialog } from "@/components/accounts/detail/confirm-dialog";
import { Button } from "@/components/ui/button";
import type { AuthErrorKey } from "@/lib/auth/errors";
import { editCoupon } from "@/lib/coupons/coupon-actions";

// Stops a Coupon the moment it leaks, or restarts a stopped one. A Payment already started keeps its
// discount. The dialog stays open while the call runs and shows a refusal; on success the page reloads.
export function CouponStopControl({ couponId, code, stopped }: { couponId: string; code: string; stopped: boolean }) {
  const t = useTranslations("Coupons.stop");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [errorKey, setErrorKey] = useState<AuthErrorKey | null>(null);
  const [done, setDone] = useState<"stopped" | "restarted" | null>(null);

  async function confirm() {
    setSaving(true);
    setErrorKey(null);
    try {
      const result = await editCoupon(couponId, { stopped: !stopped });
      if (result.ok) {
        setOpen(false);
        setDone(stopped ? "restarted" : "stopped");
        startRefresh(() => router.refresh());
      } else {
        setErrorKey(result.errorKey);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3 border-t pt-6">
      <Button
        type="button"
        variant={stopped ? "outline" : "destructive"}
        disabled={refreshing}
        onClick={() => {
          setErrorKey(null);
          setOpen(true);
        }}
      >
        {stopped ? t("restartButton") : t("button")}
      </Button>
      {done ? (
        <p role="status" className="text-sm text-muted-foreground">
          {t(done)}
        </p>
      ) : null}
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={stopped ? t("restartTitle") : t("title")}
        description={stopped ? t("restartDescription", { code }) : t("description", { code })}
        confirmLabel={stopped ? t("restartConfirm") : t("confirm")}
        pendingLabel={stopped ? t("restarting") : t("stopping")}
        pending={saving}
        errorKey={errorKey}
        destructive={!stopped}
        onConfirm={() => void confirm()}
      />
    </div>
  );
}
