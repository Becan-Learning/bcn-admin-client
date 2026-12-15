# Admin Insights contract (backend ↔ admin)

Status: agreed 2026-10-25; the minutes-based `allowance` section was removed on 2026-12-15 (backend #94,
part of the pricing spec, workspace #86) and replaced by `liveAnswersByPlan` the same day (backend #98; the
admin client builds it in bcn-admin-client#40). Mirrored in both repos: backend `docs/admin-insights-contract.md`, admin
`docs/backend-insights-contract.md`. Change both in lockstep.

## Endpoint

`GET /api/v1/admin/insights?range=7d|30d|90d` (default `30d`; anything else is `400`).

- Auth: `requireAdmin({ user: ["list"] })`, the same permission as the Accounts list. No new
  access-control statement. Reads are not audited. Rate-limited like the Accounts list.
- One request returns every section. The admin app makes one call per page load.

## Definitions

- **Time zone:** `Asia/Riyadh` (UTC+3, no daylight saving). Every day boundary uses it.
- **Range:** `7d` and `30d` are the last 7 or 30 local days including today, from 00:00 on the
  first day to now. `90d` is the last 90 local days, bucketed by week.
- **Bucket:** `day` for `7d` and `30d`; `week` for `90d`. A week starts on Sunday (local). The first
  week bucket may start before the range start; its counts still include only data inside the range.
  Every bucket in the range is present, zero-filled. `date` is the bucket's first local day,
  `YYYY-MM-DD`.
- **Student:** an Account with `role = 'user'`. Admin Accounts are excluded everywhere, banned
  Students are included.
- **Student Session:** a `study_session` row with `kind = 'student'` whose Account is a Student.
  Admin Sessions are excluded everywhere.
- **Held Session:** a Student Session with counted seconds above 0. Bucketed by `first_counted_at`, the
  time of its first counted heartbeat (it was `first_joined_at` when Session time was LiveKit presence;
  the response shape is unchanged).
- **Study seconds:** the sum of the Sessions' counted seconds (`study_session.counted_seconds`, the seconds
  the device reported and the backend accepted; no Plan limits them), attributed to the bucket of the
  Session's `first_counted_at`.
- **Active Student:** a Student with at least one Held Session in the bucket (or in the range, for
  the total). Distinct per bucket.
- **Signup:** a Student whose `user.created_at` falls in the bucket or range.
- **Current assignment:** the Student's Plan assignment with no end (`plan_assignment.ends_at IS NULL`), the
  one that decides their Plan now. Read as stored: a paid assignment past its Term end that nobody has read
  since still shows on its paid Plan until the Student's next request lapses it to Free.
- **Live answers used:** the Live answers a current assignment has claimed (`live_answer_claim` rows). On a
  Plan whose count resets each Period (Free) only those inside the assignment's current **Period** count
  (30-day Periods counted from the assignment's `starts_at`, the same definition as `GET /me/allowance`), so a
  Student whose Period has turned over has used 0. On any other Plan every claim of the assignment counts.
- **Cap:** the Plan's Live answer cap plus the Extra Live answers in force for that assignment (on Free the
  ones granted for the current Period, on a paid Plan the ones that last the assignment). A Plan with no cap
  (unlimited) has none.
- **At the cap:** Live answers used at or above the cap.
- **Bands of cap used:** used divided by cap, compared in whole numbers: `0` is no Live answer used; `1-25` is
  above 0 and up to 25 percent of the cap; `26-50` above 25 and up to 50; `51-75` above 50 and up to 75;
  `76-99` above 75 and below the cap; `100` is the cap reached. A Student is in exactly one band.

## Response `200`

```jsonc
{
  "range": "30d",
  "timeZone": "Asia/Riyadh",
  "bucket": "day",                       // "day" | "week"
  "from": "2026-09-25T21:00:00.000Z",    // range start (local midnight), ISO UTC
  "to": "2026-10-25T15:40:00.000Z",      // now
  "generatedAt": "2026-10-25T15:40:00.000Z",
  "totals": {
    "students": 412,          // all Students, all time
    "signups": 57,            // in range
    "activeStudents": 133,    // distinct, in range
    "heldSessions": 640,      // in range
    "studySeconds": 712345    // in range
  },
  "series": [                 // one entry per bucket, oldest first
    { "date": "2026-09-26", "signups": 3, "activeStudents": 18, "heldSessions": 22, "studySeconds": 24410 }
  ],
  "institutions": [           // every Institution
    {
      "id": "kau",
      "name": { "ar": "…", "en": "…" },
      "students": 120,        // all time
      "signups": 14,          // in range
      "majors": [ { "id": "kau-cs", "name": { "ar": "…", "en": "…" }, "students": 40, "signups": 5 } ]
    }
  ],
  "courses": [                // every Course, sorted by heldSessions desc, then code
    {
      "id": "acct-101",
      "code": "ACCT 101",
      "name": { "ar": "…", "en": "…" },
      "heldSessions": 210,    // in range
      "studySeconds": 250000, // in range
      "activeStudents": 61,   // distinct, in range
      "chapters": [           // every Chapter of the Course, by number
        {
          "number": 1,
          "title": { "ar": "…", "en": "…" },
          "published": true,
          "heldSessions": 90,
          "studySeconds": 110000,
          "activeStudents": 48
        }
      ]
    }
  ],
  "liveAnswersByPlan": [ /* see below */ ]
}
```

### `liveAnswersByPlan`

How much of their Live answer cap Students use, per Plan (backend #98, pricing spec workspace #86). One entry
for **every** Plan in the database, listed or not, in display order (`sort_order`, then `id`), zero-filled.

```jsonc
"liveAnswersByPlan": [
  {
    "id": "free",
    "name": { "ar": "…", "en": "…" },
    "scope": "free-chapter",     // "free-chapter" | "one-course" | "all-courses"
    "cap": 10,                   // the Plan's own cap, without Extra Live answers; null = unlimited
    "resetsEachPeriod": true,    // true: the count is the current Period's (Free); false: the whole assignment's
    "students": 120,             // Students whose current assignment is on this Plan
    "atCap": 14,                 // of them, used >= cap (Extra Live answers included in the cap)
    "bands": [                   // always these six, in this order; they add up to `students`
      { "band": "0", "students": 40 },
      { "band": "1-25", "students": 30 },
      { "band": "26-50", "students": 18 },
      { "band": "51-75", "students": 10 },
      { "band": "76-99", "students": 8 },
      { "band": "100", "students": 14 }
    ]
  }
]
```

- **Present, not a range.** It describes the Students' current assignments now and ignores `range`: every
  `range` value returns the same section.
- **Students only.** Admin Accounts are left out, banned Students are included, and an Account with no current
  assignment is in no Plan. Revenue, payment and conversion figures are not here.
- **Extra Live answers** raise the Student's cap, so a Student with 10 of 12 is in `76-99`, not `100`, and
  `atCap` counts only those who have reached the raised cap.
- **A Plan with no cap** (`cap: null`) still counts its `students`, but they are in no band (all six are 0)
  and `atCap` is 0, so its bands then add up to less than `students`. None of the launch Plans is unlimited.
- The two figures the pricing document reads off it: the share of Students at the cap, `atCap / students`
  (over 10 percent means the cap is low or answers are long), and how the bands spread (how heavily the cap
  is used). Both are the client's arithmetic; a Plan with `students: 0` has no share.
- `cap` is the Plan's, but a Student's own cap can be higher by their Extra Live answers: the bands, not
  `cap`, say where Students stand.
- There is no `allowance` section (the minutes-based "Allowance by Plan" is gone); clients must not read one.

## Errors

- `400` with `error.code: "INVALID_REQUEST"` (the shared Zod error handler) for a bad `range`.
- `401` and `403` as for every Admin route (including two-factor and the permission check).
