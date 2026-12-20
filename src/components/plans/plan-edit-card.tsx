"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { AlertCircleIcon } from "lucide-react";
import { ConfirmDialog } from "@/components/accounts/detail/confirm-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldContent, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import type { AuthErrorKey } from "@/lib/auth/errors";
import { formatCalendarDay } from "@/lib/datetime";
import { formatSar } from "@/lib/plans/money";
import { editPlan } from "@/lib/plans/plan-actions";
import {
  BADGE_MAX,
  formValuesOf,
  NOTE_MAX,
  planPatch,
  type PlanFormErrors,
  type PlanFormValues,
} from "@/lib/plans/plan-form";
import { isPaidPlan, type AdminPlan, type PlanField, type PlanPatch } from "@/lib/plans/types";

// An earlier Term end waits here for the Admin's yes: the backend counted the students it shortens.
type PendingShorterTermEnd = { patch: PlanPatch; shortenedStudents: number; currentTermEndsOn: string | null };

// One Plan: what it opens and its caps (read-only), and the form for what it sells for. The form sends
// only the fields that changed. Every refusal lands on the field it concerns, an earlier Term end asks
// for confirmation first, and after a save the form redraws from the backend's reply.
export function PlanEditCard({ plan }: { plan: AdminPlan }) {
  const t = useTranslations("Plans");
  const errors = useTranslations("Errors");
  const router = useRouter();
  const paid = isPaidPlan(plan);

  // The reply to the last save, shown until the refreshed server data replaces it. A reply made against
  // an older `plan` prop is dropped.
  const [reply, setReply] = useState<{ against: AdminPlan; value: AdminPlan } | null>(null);
  const saved = reply && reply.against === plan ? reply.value : plan;

  const [values, setValues] = useState<PlanFormValues>(() => formValuesOf(plan));
  const [fieldErrors, setFieldErrors] = useState<PlanFormErrors>({});
  const [formError, setFormError] = useState<AuthErrorKey | null>(null);
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [pendingEnd, setPendingEnd] = useState<PendingShorterTermEnd | null>(null);
  const [dialogError, setDialogError] = useState<AuthErrorKey | null>(null);
  const busy = saving || refreshing;

  const outcome = planPatch(saved, values);
  const unchanged = !outcome.ok && outcome.kind === "unchanged";

  function edit(next: Partial<PlanFormValues>, field?: PlanField) {
    setValues((current) => ({ ...current, ...next }));
    setDone(false);
    setFormError(null);
    if (field) {
      setFieldErrors((current) => {
        const rest = { ...current };
        delete rest[field];
        return rest;
      });
    }
  }

  async function send(patch: PlanPatch) {
    setSaving(true);
    setFormError(null);
    setDialogError(null);
    setDone(false);
    try {
      const result = await editPlan(plan.id, patch);
      if (result.ok) {
        setPendingEnd(null);
        setFieldErrors({});
        setDone(true);
        if (result.plan) {
          setReply({ against: plan, value: result.plan });
          setValues(formValuesOf(result.plan));
        } else {
          setValues((current) => ({ ...current, note: "" }));
        }
        startRefresh(() => router.refresh());
      } else if (result.kind === "confirm") {
        setPendingEnd({ patch, ...result });
      } else if (result.kind === "field") {
        setPendingEnd(null);
        setFieldErrors({ [result.field]: result.errorKey });
      } else if (pendingEnd) {
        setDialogError(result.errorKey);
      } else {
        setFormError(result.errorKey);
      }
    } finally {
      setSaving(false);
    }
  }

  function save() {
    const next = planPatch(saved, values);
    if (next.ok) {
      setFieldErrors({});
      void send(next.patch);
    } else if (next.kind === "invalid") {
      setFieldErrors(next.errors);
    }
  }

  const fieldError = (field: PlanField) => (fieldErrors[field] ? errors(fieldErrors[field]) : undefined);
  const id = (field: string) => `plan-${plan.id}-${field}`;
  const { liveAnswers } = saved;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle>
            {saved.name.en} <span className="font-normal text-muted-foreground">(<bdi>{saved.name.ar}</bdi>)</span>
          </CardTitle>
          {paid ? (
            <Badge variant={saved.isListed ? "default" : "secondary"}>
              {saved.isListed ? t("status.onSale") : t("status.offSale")}
            </Badge>
          ) : null}
          {saved.featured ? <Badge variant="outline">{t("status.featured")}</Badge> : null}
        </div>
        <CardDescription>
          {paid
            ? t("summaryPaid", {
                price: formatSar(saved.priceHalalas),
                termEnd: saved.termEndsOn ? formatCalendarDay(saved.termEndsOn) : t("noTermEnd"),
              })
            : t("summaryFree")}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
          <dt className="text-muted-foreground">{t("opens.label")}</dt>
          <dd>{t(`opens.${saved.scope}`)}</dd>
          <dt className="text-muted-foreground">{t("liveAnswers.label")}</dt>
          <dd>
            {liveAnswers.cap === null
              ? t("liveAnswers.unlimited")
              : t("liveAnswers.cap", {
                  cap: liveAnswers.cap,
                  resets: liveAnswers.resetsEachPeriod ? "yes" : "no",
                  shown: liveAnswers.countShown ? "yes" : "no",
                  warnAt: liveAnswers.warnAt,
                })}
          </dd>
        </dl>
        <p className="text-sm text-muted-foreground">{t("readOnlyNote")}</p>

        <form
          className="flex flex-col gap-6 border-t pt-6"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <FieldGroup>
            {paid ? (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field data-invalid={fieldErrors.price ? true : undefined}>
                    <FieldLabel htmlFor={id("price")}>{t("price.label")}</FieldLabel>
                    <Input
                      id={id("price")}
                      inputMode="decimal"
                      autoComplete="off"
                      value={values.price}
                      disabled={busy}
                      aria-invalid={fieldErrors.price ? true : undefined}
                      onChange={(event) => edit({ price: event.target.value }, "price")}
                    />
                    <FieldDescription>{t("price.help")}</FieldDescription>
                    <FieldError>{fieldError("price")}</FieldError>
                  </Field>
                  <Field data-invalid={fieldErrors.comparePrice ? true : undefined}>
                    <FieldLabel htmlFor={id("compare")}>{t("comparePrice.label")}</FieldLabel>
                    <Input
                      id={id("compare")}
                      inputMode="decimal"
                      autoComplete="off"
                      value={values.comparePrice}
                      disabled={busy}
                      aria-invalid={fieldErrors.comparePrice ? true : undefined}
                      onChange={(event) => edit({ comparePrice: event.target.value }, "comparePrice")}
                    />
                    <FieldDescription>{t("comparePrice.help")}</FieldDescription>
                    <FieldError>{fieldError("comparePrice")}</FieldError>
                  </Field>
                </div>

                <Field orientation="horizontal">
                  <FieldContent>
                    <FieldLabel htmlFor={id("listed")}>{t("onSale.label")}</FieldLabel>
                    <FieldDescription>{t("onSale.help")}</FieldDescription>
                  </FieldContent>
                  <Switch
                    id={id("listed")}
                    checked={values.isListed}
                    disabled={busy}
                    onCheckedChange={(checked) => edit({ isListed: checked })}
                  />
                </Field>

                <Field data-invalid={fieldErrors.termEndsOn ? true : undefined} className="sm:max-w-xs">
                  <FieldLabel htmlFor={id("term-end")}>{t("termEnd.label")}</FieldLabel>
                  <Input
                    id={id("term-end")}
                    type="date"
                    value={values.termEndsOn}
                    disabled={busy}
                    aria-invalid={fieldErrors.termEndsOn ? true : undefined}
                    onChange={(event) => edit({ termEndsOn: event.target.value }, "termEndsOn")}
                  />
                  <FieldDescription>{t("termEnd.help")}</FieldDescription>
                  <FieldError>{fieldError("termEndsOn")}</FieldError>
                </Field>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">{t("freeFixed")}</p>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={fieldErrors.badgeAr ? true : undefined}>
                <FieldLabel htmlFor={id("badge-ar")}>{t("badge.arLabel")}</FieldLabel>
                <Input
                  id={id("badge-ar")}
                  dir="auto"
                  autoComplete="off"
                  maxLength={BADGE_MAX}
                  value={values.badgeAr}
                  disabled={busy}
                  aria-invalid={fieldErrors.badgeAr ? true : undefined}
                  onChange={(event) => edit({ badgeAr: event.target.value }, "badgeAr")}
                />
                <FieldError>{fieldError("badgeAr")}</FieldError>
              </Field>
              <Field data-invalid={fieldErrors.badgeEn ? true : undefined}>
                <FieldLabel htmlFor={id("badge-en")}>{t("badge.enLabel")}</FieldLabel>
                <Input
                  id={id("badge-en")}
                  dir="auto"
                  autoComplete="off"
                  maxLength={BADGE_MAX}
                  value={values.badgeEn}
                  disabled={busy}
                  aria-invalid={fieldErrors.badgeEn ? true : undefined}
                  onChange={(event) => edit({ badgeEn: event.target.value }, "badgeEn")}
                />
                <FieldError>{fieldError("badgeEn")}</FieldError>
              </Field>
            </div>
            <FieldDescription>{t("badge.help", { max: BADGE_MAX })}</FieldDescription>

            <Field orientation="horizontal">
              <FieldContent>
                <FieldLabel htmlFor={id("featured")}>{t("featured.label")}</FieldLabel>
                <FieldDescription>{t("featured.help")}</FieldDescription>
              </FieldContent>
              <Switch
                id={id("featured")}
                checked={values.featured}
                disabled={busy}
                onCheckedChange={(checked) => edit({ featured: checked })}
              />
            </Field>

            <Field data-invalid={fieldErrors.note ? true : undefined}>
              <FieldLabel htmlFor={id("note")}>{t("note.label")}</FieldLabel>
              <Input
                id={id("note")}
                dir="auto"
                autoComplete="off"
                value={values.note}
                disabled={busy}
                aria-invalid={fieldErrors.note ? true : undefined}
                onChange={(event) => edit({ note: event.target.value }, "note")}
              />
              <FieldDescription>{t("note.help", { max: NOTE_MAX })}</FieldDescription>
              <FieldError>{fieldError("note")}</FieldError>
            </Field>
          </FieldGroup>

          {formError ? (
            <Alert variant="destructive" role="alert">
              <AlertCircleIcon />
              <AlertDescription>{errors(formError)}</AlertDescription>
            </Alert>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={busy || unchanged}>
              {busy ? t("saving") : t("save")}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy || unchanged}
              onClick={() => {
                setValues(formValuesOf(saved));
                setFieldErrors({});
                setFormError(null);
              }}
            >
              {t("discard")}
            </Button>
            {done ? (
              <p role="status" className="text-sm text-muted-foreground">
                {t("saved")}
              </p>
            ) : null}
          </div>
        </form>
      </CardContent>

      <ConfirmDialog
        open={pendingEnd !== null}
        onOpenChange={(open) => {
          if (!open) setPendingEnd(null);
        }}
        title={t("shorter.title")}
        description={
          pendingEnd
            ? t("shorter.description", {
                count: pendingEnd.shortenedStudents,
                newEnd: pendingEnd.patch.termEndsOn ? formatCalendarDay(pendingEnd.patch.termEndsOn) : "",
                currentEnd: pendingEnd.currentTermEndsOn
                  ? formatCalendarDay(pendingEnd.currentTermEndsOn)
                  : t("noTermEnd"),
              })
            : ""
        }
        confirmLabel={t("shorter.confirm")}
        pendingLabel={t("saving")}
        pending={busy}
        errorKey={dialogError}
        destructive
        onConfirm={() => {
          if (pendingEnd) void send({ ...pendingEnd.patch, confirmShorterTermEnd: true });
        }}
      />
    </Card>
  );
}
