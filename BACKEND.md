# The classroom backend

What the server uses, how it stores data, what was fixed in the November 2026 review, and what to
choose next. For deploying, see `LAUNCH.md`.

## What it uses

| Part | What | Notes |
|---|---|---|
| Server | Node.js 24 and Express 5 (`platform/backend/classroom/`) | Serves the Studio and the API under `/api/c`: sign-in, roles, saved progress, submissions, grading, discussion, exports. |
| Database | SQLite on one machine (Node's built-in `node:sqlite`); Turso (hosted libSQL) for Cloud Run; Firestore optional; in-memory for tests | One `docs` table holding JSON records, indexed by type, class, user and write order (`store.js`). |
| Accounts | Email and password (scrypt), cookie sessions, a class code to join, one-time TA invites and reset links | No USF sign-in or Canvas link yet. Grades go to Canvas as a CSV import. |
| AI | Off on the server by default. Each person uses their own key from their browser. | The server can also run one shared provider (`LLM_PROVIDER`) or local Ollama. |
| Lab scoring | `core/case-core.js`, the same file the lab page and the bulk grader use | The server now recomputes every automatic lab check from the submitted case. |
| Hosting | Docker image; Cloud Run or Render (`LAUNCH.md`) | `platform/backend/api` and `mcp` are a separate prototype, not what students use. |
| Checks | GitHub Actions (`.github/workflows/ci.yml`) | Builds the site, runs all tests, builds the container and runs the Week 12 rehearsal against it. |

## What changed in this review

**Grades**
- The Discount Desk submission carries the whole case. The server checks it, recomputes the 69
  automatic points from it (control total, forecast, caps, agent decisions, the memo drill), and keeps
  every submitted version unchanged (`subver`). Scores sent by the browser are ignored.
- The lab is graded on its own 100-point rubric, the one the bulk grader uses: 69 automatic points from
  the server and 31 judgment points from the TA (questions 4 and 7, memo quality, reflection). The TA
  sees the checks, the agent decisions and the history beside the memo; the student sees the automatic
  checks with their released grade.
- Grading actions are one at a time per submission. Each one sends the revision the grader opened;
  if the student resubmitted or another grader acted since, it is refused with "reload and check again".
  Every step is recorded with who did it, and each grade records the rubric it used.
- Grading calibration groups scores by rubric and then by criterion (two rubrics both used the ids c1,
  c2, c3 for different things), and shows the sample size on each row.

**Data that can't be lost or doubled**
- Saved progress (Studio, reader, lab) is sent with the revision it builds on. A tab that is behind
  gets "saved in another tab; reload" instead of overwriting the newer copy.
- Activity batches have ids and are resent until the server answers; a resent batch counts once.
- One account per email, enforced in the database (an insert-once `emails` record), so two sign-ups at
  the same moment can't both succeed. Setup runs once. One-time links are consumed in one step.
- Deleting a student also removes their versions, problem reports and links, and frees the email.

**Staff access**
- A TA with assigned sections sees and acts on those sections only (queue, student progress, reset
  links, section changes, CSV), matching the discussion pages. A TA with no sections covers the class.
- The staff page cache holds only what is the same for every staff member; each person's problem
  reports are added after, so a cache hit can't show one person another's reports.

**Database**
- "Newest" means most recently written, updates included (a `seq` column, added automatically to
  existing databases). Filtered "newest" queries no longer miss matches.
- In production, `CLASS_STORE=libsql` without `TURSO_DATABASE_URL` stops at startup instead of quietly
  writing to a local file that Cloud Run throws away.
- The class export is named a class data export: it is for keeping records, not a backup.

## Notifications

Code: `classroom/notify.js` (server) and `studio-notify.js` (the bell in the Studio).

- **The bell.** Notes for things other people did: feedback released, a review request answered,
  a reply in your discussion group, an announcement from staff, and (for faculty) a student asking
  for a full review. Kept 60 days. Staff post announcements from the bell (280 characters, one
  section or the whole class, 10 an hour; a TA only to their own sections).
- **Dot's reminders.** Worked out in the browser from the student's own progress: due soon, the
  practice day they picked, a new week, coming back after a break, a streak, reviews waiting. At most
  one a day and four a week; "due" and "your planned day" can go past the weekly limit. Never the
  same wording twice in a row.
- **Student controls.** Playful or plain wording, each kind on or off, quiet hours (10 pm to 8 am,
  their time zone).
- **Push to a phone or computer (optional).** The student turns it on in the bell. Uses Web Push
  with the `web-push` library; messages are encrypted for the browser. **Payloads never carry
  grades, scores or other students' names** ("Week 5 feedback is ready."). Nothing is pushed in quiet
  hours. iPhones need iOS 16.4 or later and the Studio added to the home screen first.

| Setting | What it does |
|---|---|
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | The server's push keys. If unset, a pair is made once and kept in the database (`meta/vapid`). Make your own with `npx web-push generate-vapid-keys` and keep the private key in Secret Manager. Changing keys drops every existing subscription. |
| `VAPID_SUBJECT` | Contact for the push services: a `mailto:` or `https:` URL. Defaults to `PUBLIC_URL`. |
| `CRON_TOKEN` | Turns on `POST /api/c/cron/nudges` (header `x-cron-token`). Unset means the route is a 404. |
| `NUDGES=off` | Stops the hourly reminder job. |

The reminder job (push only: "Week N is due tomorrow", "your planned practice day") runs every hour
on an always-on server. **Cloud Run sleeps when idle**, so there add a Cloud Scheduler job that calls
the cron route each hour:

```
gcloud scheduler jobs create http cai3801-nudges --schedule="5 * * * *"   --uri="https://YOUR-SERVICE/api/c/cron/nudges" --http-method=POST   --headers="x-cron-token=YOUR_CRON_TOKEN"
```

Each reminder is sent once per student per week (the `nudgelog` records, kept 30 days).

## Decisions for the team

| Question | Recommendation |
|---|---|
| Which database for the pilot? | **Turso**, if USF approves it: least work, same code. Before the pilot, check your plan's backup and restore options and rehearse a restore into a second database. |
| Which database for campus-wide use? | **PostgreSQL** (Cloud SQL if USF runs it; Supabase if approved). Keep Express; add tables with constraints for accounts, enrollments, links, submissions and grade revisions. Drafts and notes can stay JSON. Firestore wouldn't fix anything that matters here. |
| How should AI work in a real class? | One course-managed, server-side provider for the tutor and the TA first pass, with per-activity rules and budgets on the server. Keep "bring your own key" for development. Browser keys can be read by scripts on the page, and the server can't limit calls that go straight from a browser to a provider. |
| Sign-in and Canvas? | USF sign-in (SSO) or Canvas LTI 1.3 when IT supports it: no passwords to reset, real rosters, grade passback. Until then, check the SIS Login ID column against a real Canvas import preview; it is taken from the part of the email before @. |
| TA permissions | Confirm the rule above (sections limit a TA; no sections means the whole class) with Dr. Uddin. |

## Still open

- Participation credit still uses browser events for reading time. Checks and reflections should come
  from server-confirmed records; reading time stays an estimate.
- Alerts for failed saves, failed submissions and database errors (Cloud Run logs and alerting).
- Secrets in Secret Manager rather than plain environment variables on Cloud Run.
- A browser test of Course schedule → Week 12 → reading → lab → My activity (the API path is covered by
  `scripts/rehearse.mjs`).
- Paging the grading queue once a class has thousands of submissions.

## Running the checks yourself

```
node build-site.js
node --test tests/core.test.js tests/grader.test.js tests/lessons.test.js
cd platform/backend && npm test
```

Week 12 rehearsal on a throwaway server (it creates test accounts, so it refuses a server that is set up):

```
cd platform/backend
SETUP_TOKEN=any-code CLASS_STORE=memory node classroom/server.js
node scripts/rehearse.mjs http://localhost:8080 any-code
```
