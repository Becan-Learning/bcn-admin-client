# Repository guidance

The Becan admin dashboard: where Admins manage Accounts and read Insights (the Catalog is managed by hand with SQL, not here). It is a
**client of the backend** with no database or secrets (`docs/adr/0001-*`). Role checks here only
decide what to render; the backend re-checks every call.

## Commands and toolchain

- Use pnpm and the Node version in `.nvmrc` (`v24.12.0`). Non-interactive shells fall back to system
  Node 18, so initialise NVM and pnpm in **every** shell invocation, then run the command:

  ```bash
  export NVM_DIR="$HOME/.nvm"
  source "$NVM_DIR/nvm.sh" --no-use &&
    nvm use --silent 24 &&
    export PNPM_HOME="${PNPM_HOME:-$HOME/.local/share/pnpm}" &&
    export PATH="$PNPM_HOME/bin:$PATH" &&
    pnpm lint
  ```

- `pnpm dev` serves on **port 3002** (the backend's `ADMIN_ORIGIN` is `http://localhost:3002`).
  `pnpm build`, `pnpm start`.
- Verify in this order before calling work done: `pnpm lint`, then `pnpm type-check`, then
  `pnpm build`. Tests: `pnpm test` (`vitest run`); one file: `pnpm test tests/<file>.test.ts`.
- `BACKEND_URL` (see `.env.example`) defaults to `http://localhost:3000` in dev. In production the
  app throws at startup when it is unset.
- New packages whose install scripts are not approved fail `pnpm add`: list them in
  `pnpm-workspace.yaml` under `allowBuilds` (we set the ones we do not need to `false`).

## Stack

Next.js 16 (App Router, `src/`, Cache Components on), React 19, TypeScript strict, Tailwind 4,
shadcn (CLI v4, `radix-vega` style, neutral, `components.json`), next-intl, Better Auth client, zod,
Vitest. Read the guide in `node_modules/next/dist/docs/` before Next-specific code.

- **The student web app's design rules do not apply here.** No Becan-branded tokens, no Arabic-first
  RTL layout, no page patterns. This is a plain shadcn neutral look, light and dark, LTR.
- **Interface text** lives in `messages/en.json` (English only, no locale prefix). Never hard-code
  visible text in components. Show Better Auth errors through `Errors.<CODE>` in that file
  (`src/lib/auth/errors.ts`), never the backend's own text.
- **Arabic content** (names, titles) can appear anywhere. Inputs and textareas that take user content get
  `dir="auto"`, so typing Arabic right-aligns. Display text (headings, cells, labels, notices) does **not**:
  `dir="auto"` on a block right-aligns an Arabic value in this LTR page. Keep the block LTR and isolate the
  value inline with `<bdi>`, so it lines up with the rest of the page but still renders RTL. For a truncated
  line use `<span className="truncate"><bdi>…</bdi></span>`.
- Add shadcn components with `pnpm dlx shadcn@latest add <name>`.
- The auth screens are our own (`src/components/auth/`), built from shadcn blocks and `authClient`.
  Better Auth UI was evaluated and not used: it brings its own provider, TanStack Query and
  localization, which clash with next-intl and the forced-setup flow.

## Proxy and gate

- `next.config.ts` rewrites `/api/auth/:path*` and `/api/v1/:path*` to `BACKEND_URL`, so cookies stay
  first-party and host-only. Signing in here does not sign you in to the student app.
- Call the backend only through `src/lib/backend/`, never with a bare `fetch` (`authClient` calls
  aside). Server reads use `readBackend` (`server.ts`: base URL, only `cookie` and `x-forwarded-for`
  forwarded, zod parsing, one log line a failure with no query values); browser code uses
  `readFromBrowser` and `changeFromBrowser` (`browser.ts`, same origin). Both have a time limit
  (`request.ts`) and nothing is retried.
- `src/proxy.ts` is only an optimistic check: no session cookie means a redirect to `/sign-in`.
  `/sign-in` and `/two-factor` are public (the challenge runs before the session cookie exists).
- The real check is server-side. `src/lib/auth/session.ts` fetches
  `get-session?disableCookieCache=true` with the incoming cookie and validates it with zod.
  `adminGate(session)` in `src/lib/auth/gate.ts` is a pure function returning `"sign-in" |
  "no-access" | "setup-two-factor" | "ok"`; it decides from `user.role` through the copied `roles`
  (permission `user: ["list"]`), never `role === "admin"`. `requireGate(expected)` in `guard.ts`
  redirects to the page for the visitor's state. `(dashboard)/layout.tsx` requires `"ok"`;
  `/no-access` and `/setup-two-factor` require their own state.
- Request-time reads (cookies, the session) must sit inside `<Suspense>`: Cache Components is on.
- Everything is noindex: `robots` metadata plus an `X-Robots-Tag` header in `next.config.ts`.
- There is no sign-up page and no "trust this device" option.

## Dates and times

- Every date and time is shown in **Riyadh time** (`Asia/Riyadh`, UTC+3 all year), whatever the Admin's zone. Format
  them only through `src/lib/datetime.ts`; never build an `Intl.DateTimeFormat` or call `toLocale*String` for a date
  elsewhere. The one exception is the Insights footnote, which uses the zone in the backend's reply.
- A screen that shows a time of day says it is Riyadh time at least once, in `messages/en.json`.
- A `YYYY-MM-DD` day (a Plan's Term end, an Insights bucket) is already a Riyadh day, not an instant: show that same day.
- The Audit log's date filter is in Riyadh days: `toBackendQuery` sends each day's first and last instant.

## Insights

- `/` is the home page. Same pattern as the Accounts list: a server component fetches `GET /api/v1/admin/insights`
  (`docs/backend-insights-contract.md`) inside `<Suspense>`, the range is `?range=7d|30d|90d` (default 30d), and the
  client `InsightsView` draws it. Charts are shadcn `chart` (Recharts) with the `--chart-*` tokens. Live answers by Plan (`liveAnswersByPlan`:
  students, at-cap count and bands of cap used per Plan; Free counts the current Period, paid Plans the whole term)
  ignores the range. Pure helpers: `src/lib/insights/`.

## Accounts list

- `/accounts` is a server component: inside `<Suspense>` it reads `searchParams` and the request headers,
  fetches `GET /api/v1/admin/accounts` (backend `AGENTS.md`, "Admin Accounts list") with the forwarded
  cookie, and hands the result to the client `AccountsView`. The URL is the only table state
  (`src/lib/accounts/query-state.ts`, pure and tested); filters, sort and paging are navigations that
  re-run the fetch. Expected failures return an error key shown through `Errors.<CODE>`, never raw
  backend text. Follow this pattern for the other lists.
- The table is TanStack Table v9 (`useTable`, manual sorting and paging, `rowCount` from the backend).

## Account detail

- `/accounts/[id]` is a server component: inside `<Suspense>` it fetches Better Auth's `admin/get-user` and the
  Institutions, archived ones included, from the admin `GET /api/v1/admin/institutions` (`fetchAccountProfile`, `fetchInstitutions`), then renders `AccountHeader` and one
  component per section, all in `src/components/accounts/detail/`. The header shows the name (in a `<bdi>`),
  email, Role, banned and two-factor badges.
- **Sections are slots.** `ProfileSection` is built. `AccountActionsSection` (#5: ban, Device sessions, Role,
  removal), `EnrollmentsSection`, `PlanUsageSection` and `SessionsSection` (#6) are files that return `null`;
  the page already renders them, so a later issue fills in its own file and never edits the page. A section may
  be an async server component (own fetch, own `<Suspense>`) with client children. Reuse `ConfirmDialog` and
  `useAccountAction` (pending, error key, success line, then `router.refresh()`).
- **Profile.** Name, phone, Institution and Major go through `authClient.admin.updateUser` with only the changed
  fields (`diffProfile`, `src/lib/accounts/profile-form.ts`, pure and tested; a new Institution always sends its
  Major). Backend codes land on their field (`INVALID_PHONE_NUMBER`, `PHONE_NUMBER_TAKEN`, `INVALID_INSTITUTION`,
  `INVALID_MAJOR`, and `USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL` for the email field), shown through `Errors`.
- **Email.** Changing it asks for confirmation first: the backend makes the new address unverified and sends the
  verification email to it, on the web origin. "Mark email verified" is `updateUser({ emailVerified: true })`.
  "Resend verification email" and "Send password-reset email" call `POST /api/v1/admin/accounts/:id/
  verification-email` and `/password-reset` (backend "Admin emails"). There is no way to set a password in this
  UI and there must not be one.
- **Actions** (`AccountActionsSection`, an async Server Component that reads the viewer's session for `isSelf`).
  Four client cards, all through `authClient.admin.*` and `src/lib/accounts/account-actions.ts`: `BanCard` (`banUser`
  with `banExpiresIn` in seconds, `unbanUser`), `AccountDeviceSessionsCard` (`listUserSessions`, `revokeUserSession`,
  `revokeUserSessions`; the session token is only used to revoke and is never rendered), `RoleCard` (`setRole`
  `"user" | "admin"`) and `RemoveAccountCard` (`removeUser`, after typing the email; it goes to `/accounts` without a
  refresh). Pure rules (expiry to seconds, typed-email match, error mapping) are in `src/lib/accounts/account-safety.ts`.
  Viewing your own Account disables ban, Role change and removal (the backend also answers 403 `ADMIN_SELF_TARGET`).
- **Fresh session.** `set-role` and `remove-user` answer 403 `FRESH_SESSION_REQUIRED` when the Device session is older
  than ten minutes. The dialog then shows `SignInAgainButton`: sign out, then `/sign-in?next=/accounts/<id>`. The
  sign-in and two-factor forms follow `next` through `src/lib/auth/return-path.ts` (`safeReturnPath` accepts only a
  path on this app), and the two-factor redirect in `client.ts` carries it across the challenge.

- **Enrollments, Plan, Sessions** are three independent sections, each with its own `<Suspense>` and its own error
  alert, so one failing read never breaks the page. Their server reads are in `src/lib/accounts/fetch-detail.ts`
  (`GET /api/v1/admin/accounts/:id/enrollments`, `/allowance`, `/sessions`, and the public `GET /api/v1/courses` and
  `GET /api/v1/plans` for the pickers), with the forwarded cookie. Grant (`PUT`) and End (`DELETE`) of an Enrollment
  run in the browser through `enrollment-actions.ts`, then `router.refresh()`. No Plan limits Enrollments, Sessions or
  time: only Live answers are capped. The pure helpers are `enrollment-picker.ts`, `plan-card.ts` and `sessions-page.ts`
  (all tested). The Sessions page is server-paged (10 a page) in the `sessionsPage` search param.
- **Plan card** (`plan-section.tsx`, `plan-card.tsx`, `plan-choice-form.tsx`, `grant-live-answers-form.tsx`). Shows the
  Plan, Course, Term end (paid) or Period (Free) and Live answers as "used of cap + extra". An Admin holding the
  `plan: ["manage"]` permission (`roleHasPermission`; the backend re-checks) also gets Activate (Free), Change and End
  (paid) and Grant Extra Live answers (not for an unlimited Account), each behind a `ConfirmDialog` that names the
  student. The calls (`plan-actions.ts`: `POST /admin/accounts/:id/plan/{activate,change,end}` and
  `/live-answer-grants`) answer with the Allowance after the action, which the card shows at once while
  `router.refresh()` updates the Enrollments. Without the permission the card is read-only. Backend refusals
  (`PLAN_NOT_AVAILABLE`, `COURSE_REQUIRED`, ...) go through `Errors.<CODE>`.
- **`LANGFUSE_PROJECT_URL`** (server-only, optional, see `.env.example`): the Langfuse project URL, for example
  `https://cloud.langfuse.com/project/<id>`. Each Session links to `${LANGFUSE_PROJECT_URL}/sessions/<room>`
  (`langfuseSessionUrl`, the room is `ss_<study_session.id>`; Langfuse groups an agent Session's traces by room
  name). Unset or not an http(s) URL: no link. It is read at request time, so it needs no `NEXT_PUBLIC_` prefix.

## Plans page

- `/plans` edits what each Plan sells for (Price, struck-through price, on sale, Term end, badge, featured) over the backend's
  `GET /api/v1/admin/plans` and `PATCH /api/v1/admin/plans/:planId`, behind `pricing: ["manage"]` (not `plan: manage`). The
  sidebar entry (`navKeysFor`, `src/lib/nav.ts`) and the route (`notFound()`) both hide it from an Admin without it.
- Money is typed in SAR and sent as whole halalas, converted on the digits (`src/lib/plans/money.ts`). The edit sends only the
  changed fields (`planPatch`, `plan-form.ts`). Refusals become keys under `Errors`, on the field they concern; an earlier Term
  end is a confirmation dialog built from the 409's `shortenedStudents` (`BackendFailure.fields` carries the error body's extra
  keys). What a Plan opens and its caps are read-only: they are not editable on the backend. See `docs/STATE.md`, "Plans page".

## Coupons pages

- `/coupons`, `/coupons/new` and `/coupons/[id]` manage Coupons over the backend's `/api/v1/admin/coupons` routes, behind
  `pricing: ["manage"]` like Plans (sidebar entry and `notFound()` on each route). One `CouponForm` creates and edits; its pure
  rules are `src/lib/coupons/coupon-form.ts`. The code field lowercases and keeps only English letters and digits
  (`normalizeCodeInput`) and is read-only after creation; money is typed in SAR and sent as halalas; dates are Riyadh time in
  `datetime-local` inputs (`fromRiyadhInput`, `toRiyadhInput`). Once a Coupon has a use, its discount and Plans are read-only.
  Refusals land on their field through `coupon-actions.ts`. `CouponEmailsSection` edits the Coupon's email list (a draft
  saved whole with `PUT .../emails`; a pasted address that is not an email is named and nothing is added; rules in
  `src/lib/coupons/coupon-emails.ts`) and `CouponSendControl` emails the code to everyone or to those not yet sent to
  (`POST .../send`, one long request: `TIMEOUT_MS.send` and `experimental.proxyTimeout` in `next.config.ts`). The Payments table has Coupon and Discount columns. See `docs/STATE.md`, "Coupons pages".

## Cross-repo contract

`src/lib/auth/access-control.ts` is a **verbatim copy** of the backend's `src/lib/access-control.ts`
(`Becan-Learning/bcn-backend-main`, branch `dev`). Change both together or not at all. Do not reformat
or edit the copy; `tests/access-control-contract.test.ts` snapshots its statements and Role names and
fails when the two sides drift. The copy only compiles against a `better-auth` whose `user` statements match the
backend's (`set-phone` needs 1.7.30 or later): keep the version in step with the backend's.

## Branches

- `dev` is the working branch and the source of truth. Run `git switch dev && git pull` before
  reading code. Work branches come from `dev`, and PRs target `dev`: `gh pr create --base dev`.
- `main` is production. Never commit, push or merge to `main` unless asked for a production release.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
