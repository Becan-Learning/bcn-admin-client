"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { AccountAllowance } from "@/lib/accounts/detail-types";
import { grantLiveAnswers } from "@/lib/accounts/plan-actions";
import { GRANT_MAX, isolate, NOTE_MAX, parseGrantAmount } from "@/lib/accounts/plan-card";
import { ConfirmDialog } from "./confirm-dialog";
import { useAccountAction } from "./use-account-action";

// Grant Extra Live answers: a whole number from 1 to GRANT_MAX and an optional note, behind a
// confirmation that names the student and the number. On Free they count for the current Period only; on
// a paid Plan they last until the Term end and carry over a change of Plan.
export function GrantLiveAnswersForm({
  accountId,
  studentName,
  paid,
  onDone,
}: {
  accountId: string;
  studentName: string;
  paid: boolean;
  onDone: (allowance: AccountAllowance | null) => void;
}) {
  const t = useTranslations("AccountDetail.plan.grant");
  const action = useAccountAction();
  const [open, setOpen] = useState(false);
  const [amountText, setAmountText] = useState("");
  const [note, setNote] = useState("");

  const amount = parseGrantAmount(amountText);
  const invalid = amountText.trim() !== "" && amount === null;
  const duration = paid ? t("durationPaid") : t("durationFree");

  async function confirm() {
    if (amount === null) return;
    const trimmed = note.trim();
    const result = await action.run(
      () => grantLiveAnswers(accountId, { amount, ...(trimmed ? { note: trimmed } : {}) }),
      t("done", { amount }),
    );
    if (result.ok) {
      onDone(result.allowance);
      setOpen(false);
      setAmountText("");
      setNote("");
    }
  }

  return (
    <div className="flex flex-col gap-3 border-t pt-6">
      <div>
        <h3 className="font-medium">{t("title")}</h3>
        <p className="text-sm text-muted-foreground">
          {t("description")} {duration}
        </p>
      </div>
      <FieldGroup>
        <div className="flex flex-wrap items-start gap-3">
          <Field className="w-full sm:w-40" data-invalid={invalid || undefined}>
            <FieldLabel htmlFor="grant-amount">{t("amount")}</FieldLabel>
            <Input
              id="grant-amount"
              inputMode="numeric"
              autoComplete="off"
              maxLength={String(GRANT_MAX).length}
              value={amountText}
              disabled={action.pending}
              aria-invalid={invalid || undefined}
              onChange={(event) => setAmountText(event.target.value)}
            />
            <FieldError>{invalid ? t("amountInvalid", { max: GRANT_MAX }) : undefined}</FieldError>
          </Field>
          <Field className="min-w-0 flex-1 basis-64">
            <FieldLabel htmlFor="grant-note">{t("note")}</FieldLabel>
            <Input
              id="grant-note"
              dir="auto"
              autoComplete="off"
              maxLength={NOTE_MAX}
              value={note}
              disabled={action.pending}
              onChange={(event) => setNote(event.target.value)}
            />
            <FieldDescription>{t("noteHelp")}</FieldDescription>
          </Field>
        </div>
        <div>
          <Button
            type="button"
            disabled={amount === null || action.pending}
            onClick={() => {
              action.reset();
              setOpen(true);
            }}
          >
            {t("action")}
          </Button>
        </div>
      </FieldGroup>

      {action.done && !open ? (
        <p role="status" className="text-sm text-muted-foreground">
          {action.done}
        </p>
      ) : null}

      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={t("dialogTitle")}
        description={t("dialogDescription", {
          student: isolate(studentName),
          amount: amount ?? 0,
          duration,
        })}
        confirmLabel={t("confirm")}
        pendingLabel={t("pending")}
        pending={action.pending}
        errorKey={action.errorKey}
        onConfirm={confirm}
      />
    </div>
  );
}
