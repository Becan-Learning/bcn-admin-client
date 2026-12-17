"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { AccountAllowance, CatalogCourse, ListedPlan } from "@/lib/accounts/detail-types";
import { activatePlan, changePlan } from "@/lib/accounts/plan-actions";
import {
  choiceComplete,
  choiceUnchanged,
  isolate,
  needsCourse,
  NOTE_MAX,
  planBody,
  planOptionLabel,
} from "@/lib/accounts/plan-card";
import { formatCalendarDay } from "@/lib/datetime";
import { ConfirmDialog } from "./confirm-dialog";
import { useAccountAction } from "./use-account-action";

// Choose a paid Plan (and the Course for Single course) and an optional note, then confirm. The same
// form activates a Plan for an Account on Free and changes the Plan or Course of one on a paid Plan; the
// two differ in their copy and in the route they call. A change starts from what the Account holds.
export function PlanChoiceForm({
  mode,
  accountId,
  studentName,
  allowance,
  plans,
  catalog,
  onDone,
}: {
  mode: "activate" | "change";
  accountId: string;
  studentName: string;
  allowance: AccountAllowance;
  plans: ListedPlan[] | null;
  catalog: CatalogCourse[] | null;
  onDone: (allowance: AccountAllowance | null) => void;
}) {
  const t = useTranslations(`AccountDetail.plan.${mode}`);
  const common = useTranslations("AccountDetail.plan.choice");
  const action = useAccountAction();
  const change = mode === "change";
  const [open, setOpen] = useState(false);
  const [planId, setPlanId] = useState(change ? allowance.plan.id : "");
  const [courseId, setCourseId] = useState(change ? (allowance.plan.courseId ?? "") : "");
  const [note, setNote] = useState("");

  const choice = { planId, courseId };
  const available = plans ?? [];
  // A Plan taken off sale since the Account got it is not in the list: the select then shows no value.
  const selectedPlan = available.find((plan) => plan.id === planId) ?? null;
  const takesCourse = needsCourse(available, planId);
  const course = takesCourse ? (catalog?.find((candidate) => candidate.id === courseId) ?? null) : null;
  const complete = choiceComplete(available, choice);
  const unchanged = change && choiceUnchanged(allowance, available, choice);
  const termEnd = selectedPlan?.termEndsOn ? formatCalendarDay(selectedPlan.termEndsOn) : null;

  async function confirm() {
    const body = planBody(available, choice, note);
    const result = await action.run(
      () => (change ? changePlan(accountId, body) : activatePlan(accountId, body)),
      t("done"),
    );
    if (result.ok) {
      onDone(result.allowance);
      setOpen(false);
      setNote("");
    }
  }

  const summary = {
    student: isolate(studentName),
    plan: isolate(selectedPlan?.name.en ?? ""),
    course: isolate(course ? `${course.code} ${course.name.en}` : courseId),
    termEnd: termEnd ?? "",
  };

  return (
    <div className="flex flex-col gap-3 border-t pt-6">
      <div>
        <h3 className="font-medium">{t("title")}</h3>
        <p className="text-sm text-muted-foreground">{t("description")}</p>
      </div>

      {plans === null ? (
        <p className="text-sm text-muted-foreground">{common("plansFailed")}</p>
      ) : plans.length === 0 ? (
        <p className="text-sm text-muted-foreground">{common("noPlans")}</p>
      ) : (
        <FieldGroup>
          <div className="flex flex-wrap items-end gap-3">
            <Field className="w-full sm:w-80">
              <FieldLabel htmlFor={`${mode}-plan`}>{common("plan")}</FieldLabel>
              <Select
                value={planId}
                onValueChange={(value) => {
                  setPlanId(value);
                  action.reset();
                }}
                disabled={action.pending}
              >
                <SelectTrigger id={`${mode}-plan`} className="w-full">
                  <SelectValue placeholder={common("choosePlan")} />
                </SelectTrigger>
                <SelectContent>
                  {plans.map((plan) => (
                    <SelectItem key={plan.id} value={plan.id}>
                      <span dir="auto">
                        {planOptionLabel(
                          plan,
                          plan.termEndsOn ? common("until", { date: formatCalendarDay(plan.termEndsOn) }) : null,
                        )}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            {takesCourse ? (
              <Field className="w-full sm:w-80">
                <FieldLabel htmlFor={`${mode}-course`}>{common("course")}</FieldLabel>
                {catalog === null ? (
                  <p className="text-sm text-muted-foreground">{common("catalogFailed")}</p>
                ) : (
                  <Select
                    value={courseId}
                    onValueChange={(value) => {
                      setCourseId(value);
                      action.reset();
                    }}
                    disabled={action.pending}
                  >
                    <SelectTrigger id={`${mode}-course`} className="w-full">
                      <SelectValue placeholder={common("chooseCourse")} />
                    </SelectTrigger>
                    <SelectContent>
                      {catalog.map((option) => (
                        <SelectItem key={option.id} value={option.id}>
                          <span dir="auto">
                            {option.code} {option.name.en}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </Field>
            ) : null}
          </div>
          <Field>
            <FieldLabel htmlFor={`${mode}-note`}>{common("note")}</FieldLabel>
            <Input
              id={`${mode}-note`}
              dir="auto"
              autoComplete="off"
              maxLength={NOTE_MAX}
              value={note}
              disabled={action.pending}
              onChange={(event) => setNote(event.target.value)}
            />
            <FieldDescription>{common("noteHelp")}</FieldDescription>
          </Field>
          <div>
            <Button
              type="button"
              disabled={!complete || unchanged || action.pending}
              onClick={() => {
                action.reset();
                setOpen(true);
              }}
            >
              {t("action")}
            </Button>
          </div>
        </FieldGroup>
      )}

      {action.done && !open ? (
        <p role="status" className="text-sm text-muted-foreground">
          {action.done}
        </p>
      ) : null}

      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={t("dialogTitle")}
        description={
          takesCourse
            ? t("dialogDescriptionCourse", summary)
            : t("dialogDescription", summary)
        }
        confirmLabel={t("confirm")}
        pendingLabel={t("pending")}
        pending={action.pending}
        errorKey={action.errorKey}
        onConfirm={confirm}
      />
    </div>
  );
}
