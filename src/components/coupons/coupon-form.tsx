"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { AlertCircleIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { AuthErrorKey } from "@/lib/auth/errors";
import { CODE_MAX, normalizeCodeInput } from "@/lib/coupons/code";
import { createCoupon, editCoupon } from "@/lib/coupons/coupon-actions";
import {
  couponCreateBody,
  couponPatch,
  EMPTY_VALUES,
  formValuesOf,
  NOTE_MAX,
  type CouponFormErrors,
  type CouponFormValues,
  type DiscountKind,
} from "@/lib/coupons/coupon-form";
import { couponHref } from "@/lib/coupons/query-state";
import type { AdminCoupon, CouponField } from "@/lib/coupons/types";
import { formatSar } from "@/lib/plans/money";
import type { AdminPlan } from "@/lib/plans/types";

// The form of a new Coupon, or of an existing one. Checked before sending (`coupon-form.ts`), and every
// refusal from the backend lands on the field it concerns. The edit sends only what changed, and after a
// save the form redraws from the backend's reply. Once a Coupon has a use, its code, discount and Plans
// are read-only.
type Props = { plans: AdminPlan[] } & ({ coupon?: undefined } | { coupon: AdminCoupon });

export function CouponForm({ plans, coupon }: Props) {
  const t = useTranslations("Coupons.form");
  const errors = useTranslations("Errors");
  const router = useRouter();
  const editing = coupon !== undefined;
  const locked = coupon !== undefined && coupon.uses > 0;

  // The reply to the last save, shown until the refreshed server data replaces it. A reply made against
  // an older `coupon` prop is dropped.
  const [reply, setReply] = useState<{ against: AdminCoupon; value: AdminCoupon } | null>(null);
  const saved = coupon === undefined ? undefined : reply && reply.against === coupon ? reply.value : coupon;

  const [values, setValues] = useState<CouponFormValues>(() => (coupon ? formValuesOf(coupon) : EMPTY_VALUES));
  const [fieldErrors, setFieldErrors] = useState<CouponFormErrors>({});
  const [formError, setFormError] = useState<AuthErrorKey | null>(null);
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const busy = saving || refreshing;

  const unchanged = saved !== undefined && (() => {
    const outcome = couponPatch(saved, values);
    return !outcome.ok && outcome.kind === "unchanged";
  })();

  function edit(next: Partial<CouponFormValues>, field?: CouponField) {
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

  function showRefusal(result: { kind: "field"; field: CouponField; errorKey: AuthErrorKey } | { kind: "form"; errorKey: AuthErrorKey }) {
    if (result.kind === "field") setFieldErrors({ [result.field]: result.errorKey });
    else setFormError(result.errorKey);
  }

  async function submit() {
    setFormError(null);
    setDone(false);
    if (saved === undefined) {
      const outcome = couponCreateBody(values);
      if (!outcome.ok) {
        setFieldErrors(outcome.errors);
        return;
      }
      setFieldErrors({});
      setSaving(true);
      try {
        const result = await createCoupon(outcome.body);
        if (result.ok) router.push(result.coupon ? couponHref(result.coupon.id) : "/coupons");
        else showRefusal(result);
      } finally {
        setSaving(false);
      }
      return;
    }

    const outcome = couponPatch(saved, values);
    if (!outcome.ok) {
      if (outcome.kind === "invalid") setFieldErrors(outcome.errors);
      return;
    }
    setFieldErrors({});
    setSaving(true);
    try {
      const result = await editCoupon(saved.id, outcome.patch);
      if (result.ok) {
        setDone(true);
        if (result.coupon && coupon) {
          setReply({ against: coupon, value: result.coupon });
          setValues(formValuesOf(result.coupon));
        }
        startRefresh(() => router.refresh());
      } else {
        showRefusal(result);
      }
    } finally {
      setSaving(false);
    }
  }

  const fieldError = (field: CouponField) => (fieldErrors[field] ? errors(fieldErrors[field]) : undefined);
  const invalid = (field: CouponField) => (fieldErrors[field] ? true : undefined);
  const paidPlans = plans;

  function togglePlan(id: string, checked: boolean) {
    const planIds = checked ? [...values.planIds, id] : values.planIds.filter((planId) => planId !== id);
    edit({ planIds: [...new Set(planIds)].sort() }, "plans");
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{editing ? t("editTitle") : t("createTitle")}</CardTitle>
        {editing ? <CardDescription>{t("editDescription")}</CardDescription> : null}
      </CardHeader>
      <CardContent>
        <form
          className="flex flex-col gap-6"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <FieldGroup>
            <Field data-invalid={invalid("code")} className="sm:max-w-sm">
              <FieldLabel htmlFor="coupon-code">{t("code.label")}</FieldLabel>
              <Input
                id="coupon-code"
                dir="ltr"
                className="font-mono"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={CODE_MAX}
                value={values.code}
                disabled={busy || editing}
                aria-invalid={invalid("code")}
                onChange={(event) => edit({ code: normalizeCodeInput(event.target.value) }, "code")}
              />
              <FieldDescription>{editing ? t("code.fixed") : t("code.help")}</FieldDescription>
              <FieldError>{fieldError("code")}</FieldError>
            </Field>

            <div className="flex flex-col gap-4">
              <div className="grid items-start gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="coupon-kind">{t("discount.label")}</FieldLabel>
                  <Select
                    value={values.discountKind}
                    disabled={busy || locked}
                    onValueChange={(value) => edit({ discountKind: value as DiscountKind }, "discount")}
                  >
                    <SelectTrigger id="coupon-kind" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="percent">{t("discount.percent")}</SelectItem>
                      <SelectItem value="amount">{t("discount.amount")}</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                {values.discountKind === "percent" ? (
                  <Field data-invalid={invalid("discount")}>
                    <FieldLabel htmlFor="coupon-percent">{t("discount.percentLabel")}</FieldLabel>
                    <Input
                      id="coupon-percent"
                      inputMode="numeric"
                      autoComplete="off"
                      value={values.percent}
                      disabled={busy || locked}
                      aria-invalid={invalid("discount")}
                      onChange={(event) => edit({ percent: event.target.value }, "discount")}
                    />
                    <FieldDescription>{t("discount.percentHelp")}</FieldDescription>
                    <FieldError>{fieldError("discount")}</FieldError>
                  </Field>
                ) : (
                  <Field data-invalid={invalid("discount")}>
                    <FieldLabel htmlFor="coupon-amount">{t("discount.amountLabel")}</FieldLabel>
                    <Input
                      id="coupon-amount"
                      inputMode="decimal"
                      autoComplete="off"
                      value={values.amount}
                      disabled={busy || locked}
                      aria-invalid={invalid("discount")}
                      onChange={(event) => edit({ amount: event.target.value }, "discount")}
                    />
                    <FieldDescription>{t("discount.amountHelp")}</FieldDescription>
                    <FieldError>{fieldError("discount")}</FieldError>
                  </Field>
                )}
              </div>
              {locked && coupon ? (
                <p className="text-sm text-muted-foreground">{t("discount.locked", { uses: coupon.uses })}</p>
              ) : null}
            </div>

            <fieldset className="flex flex-col gap-2" data-invalid={invalid("plans")}>
              <legend className="mb-1 text-sm font-medium">{t("plans.label")}</legend>
              {paidPlans.map((plan) => (
                <div key={plan.id} className="flex items-center gap-2">
                  <Checkbox
                    id={`coupon-plan-${plan.id}`}
                    checked={values.planIds.includes(plan.id)}
                    disabled={busy || locked}
                    aria-invalid={invalid("plans")}
                    onCheckedChange={(checked) => togglePlan(plan.id, checked === true)}
                  />
                  <FieldLabel htmlFor={`coupon-plan-${plan.id}`} className="font-normal">
                    {plan.name.en}{" "}
                    <span className="text-muted-foreground">({formatSar(plan.priceHalalas)})</span>
                  </FieldLabel>
                </div>
              ))}
              <FieldDescription>{t("plans.help")}</FieldDescription>
              <FieldError>{fieldError("plans")}</FieldError>
            </fieldset>

            <div className="grid items-start gap-4 sm:grid-cols-2">
              <Field data-invalid={invalid("startsAt")}>
                <FieldLabel htmlFor="coupon-starts">{t("startsAt.label")}</FieldLabel>
                <Input
                  id="coupon-starts"
                  type="datetime-local"
                  value={values.startsAt}
                  disabled={busy}
                  aria-invalid={invalid("startsAt")}
                  onChange={(event) => edit({ startsAt: event.target.value }, "startsAt")}
                />
                <FieldDescription>{t("startsAt.help")}</FieldDescription>
                <FieldError>{fieldError("startsAt")}</FieldError>
              </Field>
              <Field data-invalid={invalid("endsAt")}>
                <FieldLabel htmlFor="coupon-ends">{t("endsAt.label")}</FieldLabel>
                <Input
                  id="coupon-ends"
                  type="datetime-local"
                  value={values.endsAt}
                  disabled={busy}
                  aria-invalid={invalid("endsAt")}
                  onChange={(event) => edit({ endsAt: event.target.value }, "endsAt")}
                />
                <FieldDescription>{t("endsAt.help")}</FieldDescription>
                <FieldError>{fieldError("endsAt")}</FieldError>
              </Field>
            </div>

            <Field data-invalid={invalid("maxUses")} className="sm:max-w-xs">
              <FieldLabel htmlFor="coupon-max-uses">{t("maxUses.label")}</FieldLabel>
              <Input
                id="coupon-max-uses"
                inputMode="numeric"
                autoComplete="off"
                value={values.maxUses}
                disabled={busy}
                aria-invalid={invalid("maxUses")}
                onChange={(event) => edit({ maxUses: event.target.value }, "maxUses")}
              />
              <FieldDescription>{t("maxUses.help")}</FieldDescription>
              <FieldError>{fieldError("maxUses")}</FieldError>
            </Field>

            <Field data-invalid={invalid("note")}>
              <FieldLabel htmlFor="coupon-note">{t("note.label")}</FieldLabel>
              <Input
                id="coupon-note"
                dir="auto"
                autoComplete="off"
                value={values.note}
                disabled={busy}
                aria-invalid={invalid("note")}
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
              {editing ? (busy ? t("saving") : t("save")) : saving ? t("creating") : t("create")}
            </Button>
            {editing ? (
              <Button
                type="button"
                variant="outline"
                disabled={busy || unchanged}
                onClick={() => {
                  if (saved) setValues(formValuesOf(saved));
                  setFieldErrors({});
                  setFormError(null);
                }}
              >
                {t("discard")}
              </Button>
            ) : null}
            {done ? (
              <p role="status" className="text-sm text-muted-foreground">
                {t("saved")}
              </p>
            ) : null}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
