"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { AlertCircleIcon, XIcon } from "lucide-react";
import { ConfirmDialog } from "@/components/accounts/detail/confirm-dialog";
import { DateTimeWithZone } from "@/components/accounts/detail/date-time";
import { FormError } from "@/components/auth/form-error";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import type { AuthErrorKey } from "@/lib/auth/errors";
import { saveCouponEmails } from "@/lib/coupons/coupon-email-actions";
import {
  changesWhoCanUse,
  checkList,
  EMAILS_MAX,
  listMode,
  namedInvalid,
  sameEmails,
  type ListCheck,
} from "@/lib/coupons/coupon-emails";
import type { AdminCoupon } from "@/lib/coupons/types";
import { CouponSendControl } from "./coupon-send-control";

// A Coupon's email list: paste addresses, remove some, save, then send the code to them. The list is
// edited as a draft and saved whole (`PUT .../emails`); an address that stays keeps its send time. A
// pasted address that is not an email is named and nothing is added. Sending is not offered while the
// draft differs from the saved list, so what is sent is what is on screen.
export function CouponEmailsSection({ coupon }: { coupon: AdminCoupon }) {
  const t = useTranslations("Coupons.emails");
  const router = useRouter();

  // The reply to the last save or send, shown until the refreshed server data replaces it. A reply made
  // against an older `coupon` prop is dropped.
  const [reply, setReply] = useState<{ against: AdminCoupon; value: AdminCoupon } | null>(null);
  const saved = reply && reply.against === coupon ? reply.value : coupon;
  const savedEmails = saved.emails.map((each) => each.email);
  const sentAt = new Map(saved.emails.map((each) => [each.email, each.lastSentAt]));

  const [draft, setDraft] = useState<string[]>(savedEmails);
  const [pasted, setPasted] = useState("");
  const [problem, setProblem] = useState<Exclude<ListCheck, { ok: true }> | null>(null);
  const [saveError, setSaveError] = useState<AuthErrorKey | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const [refreshing, startRefresh] = useTransition();
  const busy = saving || refreshing;

  const unsaved = !sameEmails(draft, savedEmails) || pasted.trim() !== "";

  function changed() {
    setDone(false);
    setSaveError(null);
  }

  // Adds what is pasted to the draft, or names the pieces that are not emails and adds nothing.
  function add() {
    changed();
    const outcome = checkList(draft, pasted);
    if (!outcome.ok) {
      setProblem(outcome);
      return;
    }
    setProblem(null);
    setDraft(outcome.emails);
    setPasted("");
  }

  function remove(email: string) {
    changed();
    setProblem(null);
    setDraft((current) => current.filter((each) => each !== email));
  }

  function clearAll() {
    changed();
    setProblem(null);
    setDraft([]);
  }

  function discard() {
    changed();
    setProblem(null);
    setDraft(savedEmails);
    setPasted("");
  }

  // The list a save would send: the draft plus anything still in the box, so pasted text is never lost.
  function listToSave(): string[] | null {
    const outcome = checkList(draft, pasted);
    if (!outcome.ok) {
      setProblem(outcome);
      return null;
    }
    setProblem(null);
    return outcome.emails;
  }

  function requestSave() {
    changed();
    const list = listToSave();
    if (list === null) return;
    if (changesWhoCanUse(savedEmails, list)) setConfirming(true);
    else void save(list);
  }

  async function save(list: string[]) {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setSaveError(null);
    try {
      const result = await saveCouponEmails(saved.id, list);
      if (result.ok) {
        setConfirming(false);
        setDone(true);
        setPasted("");
        if (result.coupon) {
          setReply({ against: coupon, value: result.coupon });
          setDraft(result.coupon.emails.map((each) => each.email));
        } else {
          setDraft(list);
        }
        startRefresh(() => router.refresh());
      } else {
        setSaveError(result.errorKey);
      }
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  const pendingList = checkList(draft, pasted);
  const listAfterSave = pendingList.ok ? pendingList.emails : draft;
  const invalid = problem?.kind === "invalid" ? namedInvalid(problem.invalid) : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <Alert role="status">
          <AlertCircleIcon />
          <AlertDescription>
            {listMode(savedEmails) === "anyone" ? t("anyoneNotice") : t("listedNotice")}
          </AlertDescription>
        </Alert>

        <Field data-invalid={problem ? true : undefined}>
          <FieldLabel htmlFor="coupon-emails-add">{t("addLabel")}</FieldLabel>
          <Textarea
            id="coupon-emails-add"
            dir="auto"
            rows={4}
            className="font-mono"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={pasted}
            disabled={busy}
            aria-invalid={problem ? true : undefined}
            onChange={(event) => {
              changed();
              setProblem(null);
              setPasted(event.target.value);
            }}
          />
          <FieldDescription>{t("addHelp", { max: EMAILS_MAX })}</FieldDescription>
          {invalid && problem?.kind === "invalid" ? (
            <p role="alert" className="text-sm text-destructive">
              {t("invalid", {
                count: problem.invalid.length,
                names: invalid.shown.join(", "),
                more: invalid.more,
              })}
            </p>
          ) : null}
          {problem?.kind === "too-many" ? (
            <p role="alert" className="text-sm text-destructive">
              {t("tooMany", { count: problem.count, max: EMAILS_MAX })}
            </p>
          ) : null}
          <div>
            <Button type="button" variant="outline" disabled={busy || pasted.trim() === ""} onClick={add}>
              {t("addButton")}
            </Button>
          </div>
        </Field>

        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-medium">{t("listTitle", { count: draft.length })}</h3>
            {draft.length > 0 ? (
              <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={clearAll}>
                {t("clear")}
              </Button>
            ) : null}
          </div>
          {draft.length === 0 ? (
            <p className="rounded-md border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
              {t("empty")}
            </p>
          ) : (
            <div className="max-h-96 overflow-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-muted text-left text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-medium">
                      {t("columnEmail")}
                    </th>
                    <th scope="col" className="px-3 py-2 font-medium">
                      {t("columnSent")}
                    </th>
                    <th scope="col" className="w-10 px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {draft.map((email) => {
                    const lastSentAt = sentAt.get(email);
                    return (
                      <tr key={email} className="border-t">
                        <td className="px-3 py-1.5 font-mono text-xs break-all">
                          <bdi>{email}</bdi>
                        </td>
                        <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">
                          {lastSentAt === undefined ? (
                            t("notSaved")
                          ) : lastSentAt === null ? (
                            t("notSent")
                          ) : (
                            <DateTimeWithZone iso={lastSentAt} />
                          )}
                        </td>
                        <td className="px-1 py-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            disabled={busy}
                            aria-label={t("remove", { email })}
                            onClick={() => remove(email)}
                          >
                            <XIcon aria-hidden />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3">
          <FormError errorKey={confirming ? null : saveError} />
          {unsaved ? (
            <p role="status" className="text-sm text-muted-foreground">
              {t("unsavedNotice")}
            </p>
          ) : null}
          {done && !unsaved ? (
            <p role="status" className="text-sm text-muted-foreground">
              {t("saved")}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" disabled={busy || !unsaved} onClick={requestSave}>
              {saving ? t("saving") : t("save")}
            </Button>
            <Button type="button" variant="outline" disabled={busy || !unsaved} onClick={discard}>
              {t("revert")}
            </Button>
          </div>
        </div>

        <CouponSendControl
          coupon={saved}
          unsaved={unsaved}
          onSent={(updated) => {
            setReply({ against: coupon, value: updated });
            setDraft(updated.emails.map((each) => each.email));
            startRefresh(() => router.refresh());
          }}
          onSentUnreadable={() => startRefresh(() => router.refresh())}
        />
      </CardContent>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={savedEmails.length === 0 ? t("saveDialog.firstTitle") : t("saveDialog.clearTitle")}
        description={
          savedEmails.length === 0
            ? t("saveDialog.firstDescription", { code: saved.code })
            : t("saveDialog.clearDescription", { code: saved.code })
        }
        confirmLabel={savedEmails.length === 0 ? t("saveDialog.firstConfirm") : t("saveDialog.clearConfirm")}
        pendingLabel={t("saving")}
        pending={saving}
        errorKey={saveError}
        destructive={savedEmails.length > 0}
        onConfirm={() => void save(listAfterSave)}
      />
    </Card>
  );
}
