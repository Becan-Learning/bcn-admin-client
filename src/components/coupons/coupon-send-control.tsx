"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ConfirmDialog } from "@/components/accounts/detail/confirm-dialog";
import { Button } from "@/components/ui/button";
import type { AuthErrorKey } from "@/lib/auth/errors";
import { sendCouponEmails } from "@/lib/coupons/coupon-email-actions";
import { planSend, sendCount, type SendChoice } from "@/lib/coupons/coupon-emails";
import type { AdminCoupon } from "@/lib/coupons/types";

// "Send by email": to everyone on the saved list, or only to those with no send time. Each choice asks to
// confirm and says how many emails will go out. The backend emails one address at a time and answers at
// the end, so the dialog stays open and locked while it works (it can take a minute or two), and the
// button cannot be pressed twice. After it, how many were sent and how many failed; a failed address
// keeps no send time, so "not yet sent to" tries it again.
export function CouponSendControl({
  coupon,
  unsaved,
  onSent,
  onSentUnreadable,
}: {
  coupon: AdminCoupon;
  unsaved: boolean;
  // The Coupon with its new send times.
  onSent: (coupon: AdminCoupon) => void;
  onSentUnreadable: () => void;
}) {
  const t = useTranslations("Coupons.emails.send");
  const [choice, setChoice] = useState<SendChoice | null>(null);
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);
  const [errorKey, setErrorKey] = useState<AuthErrorKey | null>(null);
  const [result, setResult] = useState<{ sent: number; failed: number } | "unknown" | null>(null);

  const plan = planSend(coupon, unsaved);

  async function send(chosen: SendChoice) {
    if (inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    setErrorKey(null);
    try {
      const reply = await sendCouponEmails(coupon.id, chosen === "unsent");
      if (!reply.ok) {
        setErrorKey(reply.errorKey);
        return;
      }
      setChoice(null);
      if (reply.outcome) {
        setResult({ sent: reply.outcome.sent, failed: reply.outcome.failed });
        onSent(reply.outcome.coupon);
      } else {
        setResult("unknown");
        onSentUnreadable();
      }
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  }

  function open(next: SendChoice) {
    setErrorKey(null);
    setResult(null);
    setChoice(next);
  }

  const count = plan.offered && choice ? sendCount(plan, choice) : 0;

  return (
    <div className="flex flex-col gap-3 border-t pt-6">
      <div>
        <h3 className="text-sm font-medium">{t("title")}</h3>
        <p className="text-sm text-muted-foreground">{t("description")}</p>
      </div>

      {plan.offered ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" disabled={sending || plan.all === 0} onClick={() => open("all")}>
            {t("all", { count: plan.all })}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={sending || plan.unsent === 0}
            onClick={() => open("unsent")}
          >
            {t("unsent", { count: plan.unsent })}
          </Button>
          {plan.unsent === 0 ? <p className="text-sm text-muted-foreground">{t("nothingUnsent")}</p> : null}
        </div>
      ) : (
        <p role="status" className="text-sm text-muted-foreground">
          {t(plan.reason)}
        </p>
      )}

      {result ? (
        <div role="status" className="flex flex-col gap-1 text-sm">
          {result === "unknown" ? (
            <p>{t("resultUnknown")}</p>
          ) : (
            <>
              <p className="font-medium">{t("result", { sent: result.sent, failed: result.failed })}</p>
              {result.failed > 0 ? <p className="text-muted-foreground">{t("resultFailed")}</p> : null}
            </>
          )}
        </div>
      ) : null}

      <ConfirmDialog
        open={choice !== null && plan.offered}
        onOpenChange={(next) => {
          if (!next) setChoice(null);
        }}
        title={choice === "unsent" ? t("confirmTitleUnsent") : t("confirmTitleAll")}
        description={t("confirmDescription", { count, code: coupon.code })}
        confirmLabel={t("confirm", { count })}
        pendingLabel={t("sending")}
        pending={sending}
        errorKey={errorKey}
        onConfirm={() => choice && void send(choice)}
      >
        {choice === "all" && plan.offered && plan.resent > 0 ? (
          <p className="text-sm text-muted-foreground">{t("confirmResent", { resent: plan.resent })}</p>
        ) : null}
        {sending ? <p className="text-sm font-medium">{t("working", { count })}</p> : null}
      </ConfirmDialog>
    </div>
  );
}
