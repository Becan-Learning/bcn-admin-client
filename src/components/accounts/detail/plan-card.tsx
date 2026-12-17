"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { AccountAllowance, CatalogCourse, ListedPlan } from "@/lib/accounts/detail-types";
import { endPlan } from "@/lib/accounts/plan-actions";
import {
  canGrantLiveAnswers,
  isolate,
  isPaid,
  liveAnswersFigures,
  NOTE_MAX,
} from "@/lib/accounts/plan-card";
import { formatCalendarDay, formatDate, readInstant } from "@/lib/datetime";
import { ConfirmDialog } from "./confirm-dialog";
import { GrantLiveAnswersForm } from "./grant-live-answers-form";
import { PlanChoiceForm } from "./plan-choice-form";
import { useAccountAction } from "./use-account-action";

// The Plan card: shows the Account's Plan, Course, Term end and Live answers, and, for an Admin holding
// `plan: manage`, offers Activate (on Free), Change and End (on a paid Plan) and Grant Extra Live answers.
// Every action answers with the Allowance after it, so the card redraws at once; the page refresh that
// follows brings the Enrollments (a Course may have been added) up to date.
export function PlanCard({
  accountId,
  studentName,
  allowance,
  plans,
  catalog,
  canManage,
}: {
  accountId: string;
  studentName: string;
  allowance: AccountAllowance;
  // null when the Plans on sale could not be loaded; the Catalog likewise.
  plans: ListedPlan[] | null;
  catalog: CatalogCourse[] | null;
  canManage: boolean;
}) {
  const t = useTranslations("AccountDetail.plan");
  // The reply to the last action, shown until the refreshed server data replaces it. A new `allowance`
  // prop is a new object, so a reply made against an older one is dropped.
  const [reply, setReply] = useState<{ against: AccountAllowance; value: AccountAllowance } | null>(null);
  const shown = reply && reply.against === allowance ? reply.value : allowance;
  const onDone = (value: AccountAllowance | null) => setReply(value ? { against: allowance, value } : null);

  const paid = isPaid(shown);
  const figures = liveAnswersFigures(shown.liveAnswers);
  const course = shown.plan.courseId
    ? (catalog?.find((candidate) => candidate.id === shown.plan.courseId) ?? null)
    : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-sm text-muted-foreground">{t("plan")}</dt>
            <dd className="flex flex-wrap items-center gap-2 font-medium">
              <bdi>{shown.plan.name.en}</bdi>
              {shown.unlimited ? <Badge>{t("unlimitedAdmin")}</Badge> : null}
            </dd>
            <dd lang="ar" className="text-xs text-muted-foreground">
              <bdi>{shown.plan.name.ar}</bdi>
            </dd>
          </div>
          {shown.plan.scope === "one-course" ? (
            <div>
              <dt className="text-sm text-muted-foreground">{t("course")}</dt>
              <dd className="font-medium">
                {course ? (
                  <>
                    {course.code} <bdi>{course.name.en}</bdi>
                  </>
                ) : (
                  <bdi>{shown.plan.courseId}</bdi>
                )}
              </dd>
            </div>
          ) : null}
          {paid ? (
            <div>
              <dt className="text-sm text-muted-foreground">{t("termEnd")}</dt>
              <dd className="font-medium">
                {shown.plan.termEndsOn ? formatCalendarDay(shown.plan.termEndsOn) : t("noTermEnd")}
              </dd>
            </div>
          ) : (
            <div>
              <dt className="text-sm text-muted-foreground">{t("period")}</dt>
              <dd className="font-medium">
                {t("periodRange", {
                  start: riyadhDay(shown.period.start),
                  end: riyadhDay(shown.period.end),
                })}
              </dd>
            </div>
          )}
        </dl>

        {shown.unlimited ? <p className="text-sm text-muted-foreground">{t("unlimitedAdminNote")}</p> : null}

        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
            <span className="font-medium">{t("liveAnswers")}</span>
            <span className="text-muted-foreground">
              {figures.kind === "unlimited"
                ? t("liveUsedOnly", { used: figures.used })
                : figures.granted > 0
                  ? t("liveUsedOfPlus", { used: figures.used, cap: figures.planCap, granted: figures.granted })
                  : t("liveUsedOf", { used: figures.used, cap: figures.planCap })}
            </span>
          </div>
          {figures.kind === "capped" ? (
            <div
              role="progressbar"
              aria-label={t("meterLabel", { used: figures.used, cap: figures.planCap + figures.granted })}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={figures.percent}
              className="h-2 overflow-hidden rounded-full bg-muted"
            >
              <div
                className={figures.percent >= 100 ? "h-full bg-destructive" : "h-full bg-primary"}
                style={{ width: `${figures.percent}%` }}
              />
            </div>
          ) : null}
          {shown.liveAnswers.resetsAt ? (
            <p className="text-sm text-muted-foreground">
              {t("resetsOn", { date: riyadhDay(shown.liveAnswers.resetsAt) })}
            </p>
          ) : null}
        </div>

        {canManage ? (
          <>
            <PlanChoiceForm
              key={paid ? "change" : "activate"}
              mode={paid ? "change" : "activate"}
              accountId={accountId}
              studentName={studentName}
              allowance={shown}
              plans={plans}
              catalog={catalog}
              onDone={onDone}
            />
            {paid ? (
              <EndPlan accountId={accountId} studentName={studentName} planName={shown.plan.name.en} onDone={onDone} />
            ) : null}
            {canGrantLiveAnswers(shown) ? (
              <GrantLiveAnswersForm
                accountId={accountId}
                studentName={studentName}
                paid={paid}
                onDone={onDone}
              />
            ) : (
              <p className="border-t pt-6 text-sm text-muted-foreground">{t("grant.unavailable")}</p>
            )}
          </>
        ) : (
          <Alert>
            <AlertDescription>{t("readOnly")}</AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  );
}

// The Riyadh day of an instant. An unreadable one is shown as it came.
function riyadhDay(iso: string): string {
  const instant = readInstant(iso);
  return instant ? formatDate(instant) : iso;
}

// Back to Free with a fresh Period, behind a confirmation. The optional note is for the Audit log.
function EndPlan({
  accountId,
  studentName,
  planName,
  onDone,
}: {
  accountId: string;
  studentName: string;
  planName: string;
  onDone: (allowance: AccountAllowance | null) => void;
}) {
  const t = useTranslations("AccountDetail.plan.end");
  const action = useAccountAction();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");

  async function confirm() {
    const trimmed = note.trim();
    const result = await action.run(() => endPlan(accountId, trimmed ? { note: trimmed } : {}), t("done"));
    if (result.ok) {
      onDone(result.allowance);
      setOpen(false);
      setNote("");
    }
  }

  return (
    <div className="flex flex-col gap-3 border-t pt-6">
      <div>
        <h3 className="font-medium">{t("title")}</h3>
        <p className="text-sm text-muted-foreground">{t("description")}</p>
      </div>
      <div>
        <Button
          type="button"
          variant="outline"
          disabled={action.pending}
          onClick={() => {
            action.reset();
            setOpen(true);
          }}
        >
          {t("action")}
        </Button>
      </div>
      {action.done ? (
        <p role="status" className="text-sm text-muted-foreground">
          {action.done}
        </p>
      ) : null}
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={t("dialogTitle")}
        description={t("dialogDescription", { student: isolate(studentName), plan: isolate(planName) })}
        confirmLabel={t("confirm")}
        pendingLabel={t("pending")}
        pending={action.pending}
        errorKey={action.errorKey}
        destructive
        onConfirm={confirm}
      >
        <Field>
          <FieldLabel htmlFor="end-plan-note">{t("noteLabel")}</FieldLabel>
          <Input
            id="end-plan-note"
            dir="auto"
            autoComplete="off"
            maxLength={NOTE_MAX}
            value={note}
            disabled={action.pending}
            onChange={(event) => setNote(event.target.value)}
          />
          <FieldDescription>{t("noteHelp")}</FieldDescription>
        </Field>
      </ConfirmDialog>
    </div>
  );
}
