# Admin dashboard: state and handoff

Entry point for anyone (person or agent) picking up admin work. The decisions are in
[plans/admin-dashboard-v1.md](plans/admin-dashboard-v1.md) and the ADRs it names. Terms follow the backend
`GLOSSARY.md`. Last updated 2026-12-20 (Coupons pages, Coupon emails).

**Scope.** This dashboard does Account management and Insights. Milestone 1 is code complete on `dev`. Milestone 2
("Catalog and content") was dropped.

**Next step.** Merge the backend Insights endpoint, then the deploy of Milestone 1 (#8, below).

## Plans page (`/plans`)

Built against the backend's Plan pricing routes (bcn-backend-main #115; workspace ADR 0023, spec on workspace #62; admin #55).
Staff, not the seed, own what each Plan sells for, so this page is the only way to change a Price or end a sale without a deploy.

- **Permission.** `pricing: ["manage"]` is new in `src/lib/auth/access-control.ts` (verbatim copy of the backend's, also on the
  `admin` role; the contract test's snapshots have it). It is a different permission from `plan: ["manage"]`, which is for one
  Account's Plan. The sidebar entry comes from `navKeysFor(role)` (`src/lib/nav.ts`, pure and tested), and the route
  (`src/app/(dashboard)/plans/page.tsx`) answers `notFound()` to an Admin without it. Both only decide what to render: the
  backend re-checks every call.
- **Read.** The page fetches `GET /api/v1/admin/plans` (`src/lib/plans/fetch.ts`) inside `<Suspense>`, all three Plans, listed or
  not, and draws one `PlanEditCard` each (`src/components/plans/plan-edit-card.tsx`, client).
- **Edit.** Price and struck-through price are typed in SAR (VAT included) and converted to whole halalas on the digits, never
  through floating point (`src/lib/plans/money.ts`: `parseSar`, at most two decimals, 1 SAR to 10,000 SAR). Also: on sale
  (switch), Term end (native date input, a Riyadh day; cleared means the Plan does not end), the Arabic and English badge (both
  or neither, up to 40 characters each), featured, and an optional note for the Audit log. What a Plan opens and its Live answer
  caps are shown read-only. Free takes only a badge and featured, so its card hides the rest.
- **The patch** (`planPatch`, `src/lib/plans/plan-form.ts`, pure and tested) holds only the fields that changed, so an edit never
  overwrites a field another Admin just set; nothing changed means Save stays off. A successful `PATCH` answers with the Plan,
  and the form redraws from that reply, then `router.refresh()` brings the server data in.
- **Refusals.** Checked before sending: an amount that is not SAR with two decimals, a Price under 1 SAR or over 10,000 SAR, a
  struck-through price not above the Price, a badge in one language only or over 40 characters, a note over 500. From the backend
  (`plan-actions.ts` maps each code to a key under `Errors`, never its text): `PRICE_TOO_LOW`, `COMPARE_PRICE_NOT_ABOVE_PRICE` and
  `TERM_END_IN_THE_PAST` show on the Price, struck-through price and Term end fields; `TERM_END_SHORTENS_PLANS` opens a
  confirmation that says how many students the earlier date shortens (`shortenedStudents`) and, on confirm, sends the same edit
  with `confirmShorterTermEnd: true`; every other code (`PLAN_NOT_PAID`, `PLAN_NOT_FOUND`, `INVALID_REQUEST`, permission, rate
  limit, network) shows as an alert on the form. To read `shortenedStudents`, a failed backend call now carries `fields`: the
  error body's other keys besides `message` and `code` (`src/lib/backend/request.ts`).
- **A new Price reaches students after the public Plan list's 300 s cache**, and applies to the next Payment only (ADR 0023).
  The card says so in its page description.
- The Audit log labels `plan.update` and its fields (`priceHalalas`, `comparePriceHalalas`, `isListed`, `badge`, `featured`,
  `shortenedStudents`), and the Plan target type.
- Added shadcn `switch`.
- Not checked: a run against the real backend or a look in a browser (no local backend). Tested: the pure rules and the calls
  with a mocked `fetch` (`tests/plans-money.test.ts`, `plans-form.test.ts`, `plans-actions.test.ts`, `nav.test.ts`), like the
  Account page's tests; the repo has no DOM test setup, so the card itself is not rendered in a test.

## Payments page (`/payments`) and the Account's Payments

Read-only, over the backend's admin Payments routes (bcn-backend-main #114; workspace ADR 0022 and the spec on workspace #62;
admin #56). Staff read it to answer a student's question about money and to find the Payments that **need review**
(`needs_review`: Moyasar took the money and nothing was opened, such as a student who paid twice). Staff refund those in
Moyasar's dashboard, so each row shows Moyasar's payment id with a copy button.

- **Permission.** `payment: ["read"]` is new in `src/lib/auth/access-control.ts` (verbatim copy of the backend's, also on the
  `admin` role; the contract test's snapshots have it). `navKeysFor(role)` (`src/lib/nav.ts`) lists Payments, between Accounts and
  Plans, only with it; the route answers `notFound()` to an Admin without it, and the Account page's section renders nothing. All
  three only decide what to render: the backend re-checks every call.
- **Page.** `/payments` (`src/app/(dashboard)/payments/page.tsx`) is a server component: inside `<Suspense>` it reads the search
  params and fetches `GET /api/v1/admin/payments` (`src/lib/payments/fetch.ts`), 25 a page, newest first. The URL is the only
  state (`src/lib/payments/query-state.ts`, pure and tested): `?status=` (one of the five), `?review=yes|no` (the backend's
  `needsReview`: `yes` is only `needs_review`, `no` everything else) and `?page=`. The filters are two selects that navigate
  (`payments-filters.tsx`, client); paging is plain links (`payments-pagination.tsx`).
- **Account section.** `PaymentsSection` (`src/components/accounts/detail/payments-section.tsx`) on `/accounts/[id]`, after the Plan
  card, reads `GET /api/v1/admin/accounts/:accountId/payments`, ten a page, the page in `?paymentsPage=` (it keeps the Sessions
  section's `sessionsPage`, and the reverse). No filters, and no Student column. A failure shows in its own alert.
- **Columns** (`payments-table.tsx`, shared by both): Date (created, and the paid time under it, Riyadh time); Student (a link to
  the Account, the email under it; "Removed Account" once the Account is gone); Plan and Course (the Plan's English name, an
  Upgrade or Purchase badge, the Course, and for an Upgrade "Upgraded from {Plan} ({Course code})"); Price (before any discount);
  Charged (what Moyasar took, and the method: Card, Apple Pay or STC Pay); Refund; Status; Moyasar payment id with Copy. Amounts are
  SAR from halalas through the Plans page's `formatSar`, never floating-point arithmetic on the amount.
- **Status.** A badge: Pending, Paid, Failed, Needs review, Refunded; Failed and Needs review are red. Under it: the **review
  reason** in words, always when the row has one (it stays on a refunded Payment that once needed review), each ending with what
  staff do ("Nothing was opened: refund it in Moyasar"); and a Failed row's reason from Moyasar as it came.
- **Refund.** "None", or "{amount} refunded" (or "{amount} refunded (part)" when less than was charged), when, and what it did
  to the Plan: "Plan taken back" (a full refund that put the student back on Free, or an Upgrade back on its one-Course Plan),
  "Plan left unchanged" (a full refund that took nothing back, or a part refund, which never changes a Plan).
- **Coupon and Discount columns** (added with the Coupons pages): after Price, the Coupon code the Payment used ("None" without
  one) and what it took off ("{amount} off"). The code links to the Coupon's page only for an Admin with `pricing: manage`
  (`linkCoupons`, decided by the page from the viewer's Role) and not on the Coupon's own page. The reply schema now
  requires `coupon` and `discountHalalas`, which the backend always sends. Charged is still what Moyasar took.
- Not checked: a run against the real backend or a look in a browser (no local backend). Tested: the URL state and request
  building (`tests/payments-query-state.test.ts`), the reply mapping (`payments-types.test.ts`), the row's wording rules
  (`payments-present.test.ts`) and the navigation rule (`nav.test.ts`); the repo has no DOM test setup, so the table is not
  rendered in a test.

## Coupons pages (`/coupons`)

Built against the backend's staff Coupon routes (bcn-backend-main #116; workspace ADR 0022 and the spec on workspace #62; admin
#57). Staff create a Coupon for an influencer or a student group, copy its link to share on WhatsApp, watch its uses and the money
it brought, and stop it the moment it leaks. The email list and sending a code by email (bcn-admin-client#58) are under "Coupon emails" below.

- **Permission.** `pricing: ["manage"]`, the Plans page's. `src/lib/auth/access-control.ts` was already identical to the backend's
  (checked with `diff`), so it did not change. `navKeysFor` lists Coupons after Plans only with it; all three routes answer
  `notFound()` without it, and the backend re-checks every call.
- **Routes.** `/coupons` (list, 25 a page in `?page=`, newest first, code, discount, Plans, state, uses, collected, dates and a copy
  button per link), `/coupons/new` (the form) and `/coupons/[id]` (the Coupon page). Server reads are in `src/lib/coupons/fetch.ts`
  (`GET /api/v1/admin/coupons`, `GET /api/v1/admin/coupons/:id?limit&offset`); the Plans for the picker come from the Plans page's
  `fetchAdminPlans`, paid ones only. An id that names no Coupon (404, or 400 for a non-UUID) is `notFound()`.
- **The Coupon page**, top to bottom: Results (uses "x of max", money collected after discount, state, the backend's `link` with a
  copy button, created and stopped times, Stop or Restart), the edit form, `CouponEmailsSection` (the email list and Send, see
  "Coupon emails" below), and the Coupon's Payments in the Payments page's table
  with its own pager (`?page=`, every status, no filters). Uses count only paid Payments not refunded in full, so the table can
  hold more rows than the Coupon has uses; the card says so.
- **The form** (`coupon-form.tsx`, client, one component for create and edit). Rules are pure and tested in
  `src/lib/coupons/coupon-form.ts`. **The code field lowercases what is typed and drops anything but English letters and digits**
  (`normalizeCodeInput`, `code.ts`), 3 to 32, and is sent as it stands; it is read-only after creation. A discount is a
  percentage (whole, 1 to 100) or a fixed amount typed in SAR (`parseSar`, 0.01 to 10,000, sent as halalas), never both. Plans are
  checkboxes over the paid Plans. Dates are `datetime-local` inputs read as **Riyadh time** (`fromRiyadhInput` and
  `toRiyadhInput` in `datetime.ts`) and sent as ISO instants; empty means none. Total uses is a whole number 1 to 1,000,000 or
  empty, and the note is up to 500 characters. The edit sends only the fields that changed (`couponPatch`), so a date saved with
  seconds is left alone unless touched; `null` clears a date, the limit or the note.
- **A Coupon with a use** has its code, discount and Plans read-only (and never sent); its dates, total uses and note still change.
  A use that lands while the form is open makes the backend answer `COUPON_IN_USE`, shown on the discount field (or the Plans
  field when only Plans changed).
- **Stop and Restart** (`coupon-stop-control.tsx`): `PATCH { stopped: true | false }` behind a `ConfirmDialog`. Stopping tells the
  Admin a Payment already started keeps its discount. A stopped Coupon can be restarted (the backend allows it).
- **Refusals** (`coupon-actions.ts` maps each code to a key under `Errors`, never the backend's text): `COUPON_CODE_TAKEN` on the
  code field, `COUPON_DATES_INVALID` on the end field, `COUPON_IN_USE`, `PLAN_NOT_FOUND` and `PLAN_NOT_PAID` on the field they
  concern (`PLAN_NOT_PAID` has a Coupon's own text, `COUPON_PLAN_NOT_PAID`); `INVALID_REQUEST`, `COUPON_NOT_FOUND`, permission,
  rate limit and network show as an alert on the form (the stop dialog shows its own). Checked before sending: the code,
  percentage, amount, Plans, dates, limit and note, with keys such as `COUPON_CODE_INVALID` and `COUPON_PERCENT_INVALID`.
- The Audit log labels `coupon.create`, `coupon.update`, `coupon.set-emails` and `coupon.send`, the Coupon target type and the fields they
  record (the last two record counts only, never an address).
- Not checked: a run against the real backend or a look in a browser (no local backend). Tested: the form's rules, the code field,
  the calls with a mocked `fetch` and each refusal's field, the reply schemas and paging, the Riyadh date inputs and the
  navigation rule (`tests/coupons-*.test.ts`, `datetime.test.ts`, `nav.test.ts`, `payments-types.test.ts`); the repo has no DOM
  test setup, so the form and the pages are not rendered in a test.

  test setup, so the form and the pages are not rendered in a test.

### Coupon emails (bcn-admin-client#58, over backend #117)

Staff give a code to named people, some with no Account yet: paste their emails onto the Coupon, save, press Send. Only an Account
whose **verified** email is on the list can then use the Coupon (the backend decides; an empty list means anyone with the code).

- **Where.** `CouponEmailsSection` (client, `coupon-emails-section.tsx`: notice, paste box, list, Save) and `CouponSendControl`
  (`coupon-send-control.tsx`). Calls in `src/lib/coupons/coupon-email-actions.ts`: `PUT /api/v1/admin/coupons/:id/emails` (the whole
  list; `[]` clears it) and `POST .../send` (`{ onlyUnsent }`). The Coupon schema now **requires** `emails: { email, lastSentAt }[]`
  (the backend always sends it, sorted by address). Rules are pure and tested in `src/lib/coupons/coupon-emails.ts`.
- **Reading a paste.** Split on lines, tabs, spaces, commas, semicolons and the Arabic comma and semicolon; invisible direction marks
  are dropped and `<...>`, quotes and parentheses around an address are stripped. Each piece is lowercased and checked with the same
  `z.email().max(254)` the backend runs; repeats are dropped. **A piece that is not an email is named (up to ten, "and N more") and
  nothing is added or saved**, so a typo never silently costs a person their discount. More than 200 is refused the same way.
- **The list is a draft** held in the page: *Add to list* moves the pasted addresses into it, each row has Remove, *Remove all* empties it,
  *Save list* sends it whole (and also takes whatever is still in the paste box, so pasted text is never lost), *Discard changes* goes
  back to the saved list. Rows show the last sent time in Riyadh time, "Not sent yet" (never sent, or only failed), or "Not saved yet".
  An address that stays keeps its time. Saving a list that goes from empty to not empty (or back) asks first, because it changes who the
  Coupon works for. The page says which of the two it is now ("anyone with the code" or "only Accounts with a verified email on the list").
- **Send** (`CouponSendControl`) has two buttons, "Send to everyone (N)" and "Send to those not yet sent to (M)", each behind a
  `ConfirmDialog` that says how many emails will go out (and, for everyone, how many were sent before and get the code again). **It is not
  offered** for a stopped or ended Coupon (the backend answers 409 `COUPON_NOT_SENDABLE`; a Coupon that has not started yet is sent), with
  unsaved changes to the list (we do not auto-save: what is sent is what is on screen), or with an empty list. The dialog stays open and
  locked while the call runs, says it can take a minute or two, and a ref guards a double press. After it: "N emails sent, M failed", a
  line that a failed address has no sent time so "not yet sent to" retries it, and the table's times from the reply plus `router.refresh()`.
- **A long request.** The backend sends one address at a time and answers at the end, so up to 200 addresses is one long call.
  `TIMEOUT_MS.send` is 180 s (`changeFromBrowser` takes an optional timeout), and `next.config.ts` sets `experimental.proxyTimeout` to
  200 s, because the rewrite proxy otherwise gives up after 30 s. A lost connection or a timeout shows `COUPON_SEND_UNCONFIRMED` ("some
  emails may have gone out, reload and check each address's sent time before sending again") rather than a plain network error, because
  nothing is known about what went out.
- **Refusals** go through `Errors`: `COUPON_HAS_NO_EMAILS`, `COUPON_NOT_SENDABLE`, `COUPON_NOT_FOUND`, `INVALID_REQUEST`, permission, rate limit.
- **Not checked:** a run against a live backend or in a browser (no local backend), and the proxy timeout against a real long send.
  Tested: the paste parsing and checking, the empty/listed rule, what a send offers and counts, both calls and their refusals with a mocked
  `fetch` (including the long timeout), the schema, the message wording (`tests/coupons-emails.test.ts`, `coupons-email-actions.test.ts`,
  `coupons-types.test.ts`). The section is not rendered in a test (no DOM setup).

## Archived Institutions and Courses

Built against the backend's archive flag (branch `feat/archive-catalog` in bcn-backend-main; **this PR merges after
it**). An archived Institution or Course disappears from the student app but stays here, so Sessions, stats and
Accounts at those universities remain readable.

- **Contract.** Institution and Course objects in admin responses (Insights `institutions` and `courses`, the Account
  list's `institution`, and the Institutions list) carry `archivedAt`: an ISO 8601 string or `null`. The zod schemas
  accept it as optional (`archivedAtSchema` in `src/lib/archived.ts`; missing reads as `null`), so the client still
  works against a backend that does not send it. The Insights contract doc (`backend-insights-contract.md`) is the
  backend's verbatim copy and was not edited here.
- **Institutions list.** `fetchInstitutions(incoming)` now calls the admin-only `GET /api/v1/admin/institutions` with the
  forwarded cookie (same shape as the public list, archived ones included). It is no longer public, so the callers
  (Accounts list, Account detail) pass the request headers.
- **The tag.** `ArchivedBadge` (`src/components/archived-badge.tsx`, an outline `Badge`, text `Common.archived`) sits
  next to the name in the Insights Institutions and Courses tables, the Accounts table's Institution column, the
  Institution filter, and the Institution select of the Profile form. The text is English like the rest of the
  interface (`messages/en.json`).
- **Profile form.** `offeredInstitutions` (`profile-form.ts`, pure and tested) offers an archived Institution only when
  it is the Account's current one, so it stays selected (with its Majors) but no archived Institution is a new choice;
  the backend refuses a move to an archived one. The Accounts filter keeps offering archived Institutions, to read history.
- Majors and Chapters have no archive flag. Not checked: a run against the real backend or a look in a browser.
  Tested in `tests/archived.test.ts`.

## Plan card (account page)

Built against the backend's staff Plan actions (bcn-backend-main #99, #101 to #103; workspace ADR 0021, issue #39).

- The Plan section is a card: Plan (English and Arabic names), the Course for Single course, the Term end of a paid Plan
  (or the current Period on Free), and Live answers as "used of cap + extra" with a bar and, on Free, the reset date.
  The old meters (Sessions, minutes, Course slots), the longest Session and the minimum start are gone with the limits.
- **Permission.** `plan: ["manage"]` is new in `src/lib/auth/access-control.ts`, copied verbatim from the backend (also on
  the `admin` role). `PlanSection` checks it with `roleHasPermission` for the viewer; without it the card is read-only and
  says so. The copy also brought `set-phone`, so `better-auth` moved from 1.7.7 to 1.7.30 (the backend's version) for the
  copy to compile.
- **Actions**, each behind a `ConfirmDialog` naming the student: Activate (Account on Free: Single course with a Course, or
  All courses, plus an optional note), Change (paid: the other Plan or a corrected Course; Live answers used carry over),
  End (paid, back to Free) and Grant Extra Live answers (1 to 1000, optional note, not for an unlimited Account; on Free for
  the current Period only, on a paid Plan until the Term end). The Plans come from the public `GET /api/v1/plans`
  (Free left out), the Courses from the public Catalog. Each call answers with the Allowance, which the card draws at once.
- **Refusals** show as readable messages through `Errors` (`PLAN_NOT_AVAILABLE`, `COURSE_REQUIRED`, `PLAN_UNCHANGED`, and
  the rest of the list in `messages/en.json`); the validation error is `INVALID_REQUEST`.
- The Audit log page labels `plan.activate`, `plan.change`, `plan.end` and `plan.grant-live-answers` and their fields, and
  the Action filter lists them.
- The Enrollments card no longer handles `ENROLLMENT_LIMIT_REACHED` (the backend never refuses a grant for a limit), and the
  Session list shows counted time only.
- Not checked: a run against the real backend or a look in a browser. Tested: the pure rules, the response schemas and the
  calls with a mocked `fetch` (`tests/account-plan-card.test.ts`, `tests/account-plan-actions.test.ts`).

## Insights (home page `/`)

Shipped in code, **waits on the backend PR** for `GET /api/v1/admin/insights?range=7d|30d|90d`. The contract is
[backend-insights-contract.md](backend-insights-contract.md) (mirrored in the backend; change both together). It
was built against fixtures shaped like the contract, never against the real endpoint.

- `/` is a server component like the Accounts list: inside `<Suspense>` it reads `?range=` (`src/lib/insights/range.ts`,
  default 30 days, pure and tested), fetches with the forwarded cookie (`fetch.ts`, parsed with zod in `types.ts`) and
  hands the result to the client `InsightsView`. Picking a range is a navigation. Errors show through `Errors.<CODE>`
  with a retry; zero Students shows an empty state.
- Sections, all in `src/components/insights/`: KPI cards, four shadcn charts (Recharts; `--chart-*` tokens), Courses
  and Institutions tables whose rows open to Chapters and Majors, and Live answers by Plan (see below). Pure transforms are in
  `format.ts`; tests use `tests/fixtures/insights.ts`.
- **Live answers by Plan** (admin #40, backend #98, pricing spec workspace #86; replaces the minutes-based "Allowance by
  Plan", whose `allowance` section the backend no longer sends). `liveAnswersByPlan` has one entry per Plan: scope, `cap`
  (null = unlimited), `resetsEachPeriod`, `students`, `atCap` and the six `bands` of cap used. The section
  (`live-answers-section.tsx`) is a table (cap, students, at the cap, share at the cap = `atCapShare`, the owner's first
  pricing rule) and a stacked bar of the bands (the second: how heavily the cap is used). The caption says Free counts the
  current Period and paid Plans the whole term, and that the range does not change it. The bands include Extra Live answers
  in the cap; an unlimited Plan has no bands. No revenue or conversion figures. The contract copy is the backend's, verbatim.
  Not checked: a run against the real backend or a look in a browser.
- Added shadcn `chart` and `toggle-group` (and `toggle`). `chart.tsx` was changed to format tooltip numbers with
  `toLocaleString("en-US")`, so digits stay ASCII in any browser locale.
- Not checked: a run against the real backend, and a visual check of the charts in a browser (a local mock backend
  confirmed the server-rendered page, the empty and error states).

## Milestone 2: reverted on 2026-10-25

Milestone 2 had merged into `dev` (admin PRs #20, #27 to #31: Institutions and Majors, Courses, Chapters,
Content versions with upload, and the release runbook). It was reverted in this repo, and in the other three
repos in parallel. The reason: it was too heavy for what Becan needs. It changed contracts in all four repos
(UUID ids, versioned content, upload tokens, a JSON Schema copy) to avoid a few SQL statements.

The simpler model that replaces it (backend ADR 0007, 2026-10-25):

- The Catalog is managed **by hand with SQL**. There is no Catalog or content UI.
- A Course id is its slug again, and a Chapter is a Course plus a number.
- Each Chapter has **one content folder on Bunny** (`courses/{course_id}/{chapter_id}/`), as before.

What this app still reads from the Catalog: the public `GET /api/v1/courses`, only to fill the Course picker in
the Enrollments card. The Institutions list for the Profile card and the filters is the admin `GET /api/v1/admin/institutions` (see "Archived Institutions and Courses"). The sidebar has Insights, Accounts, Audit
log and My account. The Audit log shows an unknown target type as its raw value.

The history is in git (`git log` for the reverted merges) and in the dropped "Catalog and content" section of
the plan.

## Milestone 1: Admin basics. Code complete, not yet deployed

Tracking issue: Becan-Learning/bcn-admin-client#1. Every code ticket is merged into `dev`. Only the deploy
remains (#8, a task for a person).

### What shipped

| Repo | PRs | What |
|---|---|---|
| backend | #25 | Better Auth `admin()` plugin, `src/lib/access-control.ts`, `accountHasPermission`, `pnpm admin:promote <email>` |
| backend | #27 | `ADMIN_ORIGIN`, CORS list, dynamic `baseURL` (`allowedHosts` + `trustedProxyHeaders`), Origin check on in tests |
| backend | #28 | `twoFactor` (TOTP + backup codes), `requireAdmin(permissions)`, the `/admin/*` hook (two-factor, 10-minute fresh session on set-role and remove-user) |
| backend | #29 | Admin Sessions: `tutor:unlimited` + two-factor means no Enrollment, no Allowance, unpublished Chapters allowed, 10800 s with `session_limit=session`; `study_session.kind`; `/me/allowance.unlimited` |
| backend | #30 | `admin_audit_log`, audit hooks, `recordAdminAction(entry, tx?)`, `GET /admin/audit-log`, `audit:read`, the update-user field allowlist, personal-data scrub on removal |
| backend | #31 | A banned Account opening a verification link is redirected to the callback with `error=BANNED_USER` |
| backend | #32 | `/admin/accounts/:id/{enrollments,allowance,sessions}`, Admin grant and end of Enrollments (`ended_by_admin`) |
| backend | #33 | `GET /admin/accounts` (multi-filter list; `listUsers` takes only one filter) |
| backend | #34 | Admin password-reset and verification-email routes (links always on the web origin); an Admin email change goes through verification |
| backend | #35 | `ADMIN_SELF_TARGET`: no banning, demoting or removing yourself |
| backend | #37 | `requireSession` reads the session uncached: a ban or a Device session revocation cuts `/api/v1` access on the next request, not after the 5-minute cookie cache |
| web | #52 | Localized `BANNED_USER` message on sign-in and verify-email |
| web | #53 | `startDecision`: unlimited Accounts start any published Chapter without an Enrollment or Allowance gate |
| admin | #10 | Scaffold: Next 16.4, shadcn (Radix), next-intl `en`, proxy rewrites, the gate (`adminGate`), sign-in, two-factor challenge and forced setup |
| admin | #11 | Audit log page, My account (name, backup codes, Device sessions), `audit:read` contract sync |
| admin | #12 | Accounts list (URL state, filters, sort, paging) |
| admin | #13 | Account detail page: header, Profile (details, email, password reset), section slots |
| admin | #14 | Enrollments, Plan and Usage, Sessions (Langfuse links via `LANGFUSE_PROJECT_URL`) |
| admin | #15 | Actions: ban, Device sessions, Role, removal; sign-in follows `next` |
| admin | #18 | Detail page layout: `max-w-5xl` so the Enrollments and Sessions tables fit, Arabic display text isolated with `<bdi>` instead of block `dir="auto"`, left-aligned action buttons |
| admin | #35 | Session list shows counted seconds and Live answers used; states `open`, `grant_spent`, `superseded`, `closed`; end reasons `superseded`, `student`, `time_up`, `idle`, `no_heartbeat` (backend #64/#69); `connectedSeconds`, `firstJoinedAt`, `held`, `no_leave_event` are gone |

### Verified

- Backend CI is green on every PR. The full suite has 350 tests.
- **Final end-to-end run (2026-10-15): 94 of 94 checks pass.** It ran against the real backend `dev` on a throwaway
  Postgres, with the admin app proxying on :3002. It covered:
  - sign-in through the admin proxy, two-factor enrolment and the sign-in challenge, and the gate (streamed redirects to
    `/no-access` and `/setup-two-factor`);
  - the Accounts list, search and detail page, with all eleven sections rendered;
  - Profile edits, the field allowlist, phone and duplicate-email refusals, an email change (unverified, verification
    link on the web origin), "Mark email verified", and the Admin password-reset and verification emails (links on the
    web origin, Audit log entries without tokens);
  - Actions: timed and permanent ban and unban, listing and revoking Device sessions, Role change both ways, the
    `ADMIN_SELF_TARGET` refusals, `FRESH_SESSION_REQUIRED` on set-role and remove-user with an 11-minute-old session,
    and removal with the personal-data scrub;
  - Enrollments: grant, the Plan slot limit (409), end (`ended_by_admin`), re-grant, and their Audit log entries;
  - Sessions: a Student token for an enrolled Chapter, an Admin Session on an unpublished Chapter (`kind=admin`,
    10800 s, `session_limit=session`), Usage, the Sessions list and the Langfuse link;
  - a revoked cookie refused on the next `/api/v1` request (backend #37).
- **Browser check (Playwright, headless Chromium), 17 of 17.** It signed in with two-factor through the UI, then saved a
  Profile, sent a password reset, banned and lifted a ban, opened the Role dialog, and checked the self-Account lock
  and the Student's `/no-access`. Screenshots were reviewed at 1440 px and 390 px, light and dark. No page scrolls
  sideways at 390 px. The layout issues it found are fixed in admin #18.
- The scripts live outside the repos (the session scratchpad). They are not a CI suite yet.

### Known gaps and follow-ups

- **Deploy (#8).** Each environment needs:
  - backend: `ADMIN_ORIGIN`;
  - admin: `BACKEND_URL`, optionally `LANGFUSE_PROJECT_URL`, and the `admin.` domain, with Vercel deployment protection on previews. These are the only two variables (see `.env.example`).
  - Deploy targets: the backend runs in **production on Railway** and in **staging on Render**. Point `BACKEND_URL` at the matching one.
  Promote the first Admin with `pnpm admin:promote <email>`; that Account must have signed up in the web app first.
  Then check, on staging, that a password reset requested from the admin app links to the admin domain. Vercel's rewrite headers, and the handling of `x-forwarded-host` on Railway and Render, are unconfirmed. If they don't pass the host through, links fall back to the web origin, which is safe.
- **Streamed redirects.** With Cache Components, the gate's redirect for a refused visitor is streamed (HTTP 200 plus a meta refresh), not a 307. No gated content renders. Unknown `/accounts/<id>` renders "not found" with 200.
- **A Session already running is not ended by a ban.** Since backend #37 a banned or revoked Student cannot get a new
  token, but a LiveKit room they are already in runs until it ends on its own. Ending
  it would need the backend to remove the participant through the LiveKit server API. Not built.
- **Bare sign-in redirect.** `proxy.ts` redirects to `/sign-in` without `next`. Only "Sign in again" sets it.
- **Impersonation.** Deferred, as decided. If it comes back, do it as a hand-off to the student app with Better Auth's one-time-token plugin.
