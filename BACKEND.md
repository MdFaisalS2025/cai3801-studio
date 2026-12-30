# The classroom backend

What the server uses, how it stores data, what was fixed in the November 2026 review, and what to
choose next. For deploying, see `LAUNCH.md`.

## What it uses

| Part | What | Notes |
|---|---|---|
| Server | Node.js 24 and Express 5 (`platform/backend/classroom/`) | Serves the Studio and the API under `/api/c`: sign-in, roles, saved progress, submissions, grading, discussion, exports. |
| Database | SQLite on one machine (Node's built-in `node:sqlite`); Turso (hosted libSQL) for Cloud Run; Firestore optional; in-memory for tests | One `docs` table holding JSON records, indexed by type, class, user and write order (`store.js`). |
| Accounts | Email and password (scrypt), cookie sessions, a class code to join, one-time TA invites and reset links | No USF sign-in or Canvas link yet. Grades go to Canvas as a CSV import. |
| AI | Optional. The class setting `aiSource` decides: `student` (each person may use their own key, from their browser), `usf` (the course's model on this server, `LLM_PROVIDER`) or `off`. | With `usf`, `POST /ai/task` runs a fixed list of tasks (see "The course's own AI"). The page may only call AI companies when the class uses `student` (`ai-source.js`). |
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
- Deleting an account removes the person from every collection and frees the email (see "Data handling and recovery").

**Staff access**
- A TA with assigned sections sees and acts on those sections only (queue, student progress, reset
  links, section changes, CSV), matching the discussion pages. A TA has either All sections or the ones faculty
  ticked. None ticked means no students. TAs made before this setting existed keep the whole class.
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
| `STUDIO_FILES=off` | Sends the Studio as one large page on every visit, as before. Use it only if the separate files cause trouble. |

The reminder job (push only: "Week N is due tomorrow", "your planned practice day") runs every hour
on an always-on server. **Cloud Run sleeps when idle**, so there add a Cloud Scheduler job that calls
the cron route each hour:

```
gcloud scheduler jobs create http cai3801-nudges --schedule="5 * * * *"   --uri="https://YOUR-SERVICE/api/c/cron/nudges" --http-method=POST   --headers="x-cron-token=YOUR_CRON_TOKEN"
```

The due reminder counts the steps and the required weekly moves that are left, by the same rule as Home.
Each reminder is sent once per student per week (the `nudgelog` records, kept 30 days).

## Data handling and recovery

Tested in `platform/backend/test/resilience.test.js` (fictional people, throwaway databases).

**One-time links (reset and TA invite)**
- Each link works once, also when two tabs use it at the same moment, and stops at its expiry
  (48 hours for a reset, 7 days for an invite). Only a hash of the token is stored; tokens do not appear
  in staff pages, exports or the server's own error log.
- Making a new reset link for someone cancels their older open ones. Finishing a reset, or changing
  your password, cancels the rest and signs out every other device.
- Turning an account off cancels links made for it and links that person made, so a TA who leaves
  can't use reset links made earlier. Changing a TA's sections cancels the reset links they made.
- The token comes after `#` in the link, which browsers never send, so it stays out of request logs.
  Links in the older path form still open.
- Faculty can see open TA invites on Accounts & invitations and cancel one before it expires.

**Racing requests**
- Two saves of the same progress from the same revision: one is kept, the other tab is told and is
  sent the kept copy.
- The same work submitted twice while it is still waiting (a double click, a resend) is one
  submission and one version. A grade can't land on a version the grader did not open (the revision
  check), and a second sign-off changes nothing and sends no second notice.
- Account and class records are changed one writer at a time (`editUser`, `editClass`), so a sign-in that updates
  "last seen" can't put back an account faculty just turned off.

**Personal data**
- What a student types to an AI, and its answers, stay in their browser and are cleared at sign-out.
  `core/ai-text.js` lists where that text sits in saved progress. The page leaves it out of each save and
  the server drops it again on every save, read and export, for every class. `scripts/clear-ai-text.mjs`
  counts what older records still hold; with `--apply` it clears it (back up and stop the server first).
  Text an older version stored is kept as `oldText` on the saved progress until the student opens the Studio: the page
  puts it in their browser, then `POST /me/state/:app/kept` deletes it. Only the student's page and download have it.
  So do not run `--apply` until students have had a few weeks to open the Studio.
- Classes with server marking never collect named prompts. In older classes a student who says no has
  none kept in the prompt log, the staff pages or the class data export, and saying no removes the ones
  kept before.
- "Download my data" holds the student's own account, progress, activity, prompts, submissions and
  every version, discussion posts (podmates' tags keep only their name), bell notes and answer checks.
- **Deleting an account** (faculty, Roster and access, type the email to confirm) removes the person
  from every collection: account, sessions, links, progress, activity, prompts, submissions and
  versions, answer checks, posts, Pod XP records, bell notes for them and notes that name them, their
  tags on other posts, push devices, reminder logs, problem reports, reset requests and the email claim.
  An audit record (`audit`, included in the class data export) keeps that an account was deleted, its role
  and section, who deleted it and when, and how many records went, but not who it was.
- `classroom/collections.js` lists every collection and says what the download, the class export and a deletion do
  with it. The account is turned off first and saves already under way finish, so nothing is written afterwards. If one
  part fails, the deletion is reported as unfinished, the account stays off, and deleting it again finishes the job.
- Kept on purpose after deleting a staff member: their name in the grading history of students they
  graded, because that history is the grade's audit trail. Replies other students wrote stay; they are
  the other students' work. Database backups keep a deleted person until those backups expire.

**Recovery**
- SQLite runs in WAL mode with `synchronous=FULL` (the default in Node's SQLite), so every acknowledged
  write is on disk. The test kills the server process with 28 submissions in flight and checks that
  every acknowledged one, the last save and the sign-in session are there after restart, and that no lock
  is left held (locks live in memory and end with the process).
- A request that fails halfway is safe to retry: a setup that hit a database error can be run again
  (one left by a crash can be retaken after a minute), an email claimed by a failed sign-up is freed after
  a minute, and a submission whose first try failed keeps the text the student was told was saved.
- Restarting resets the rate-limit counters, which are kept in memory. AI daily limits and budgets are in
  the database and carry on.

- On SIGTERM the server stops taking connections, lets running requests finish for up to 8 seconds, frees its lease
  and closes the database. `/healthz` says the process is up. `/readyz` also asks the database (answer kept 5 seconds).

**One server process**

The server is built to run as one process per database. With two or more on the same database:

| What | What would go wrong |
|---|---|
| Saved progress, submissions, grading, answer tries, activity totals, pod places | The one-at-a-time locks are in each process's memory. Two requests on different servers can both read the old record and both be told "saved"; one is silently lost. The test shows this with two servers on one SQLite file. |
| Rate limits (sign-in, reset requests, posts, announcements) | Counted per process, so each server allows the full amount. |
| AI limits | The per-minute limit, the queue and the lock on the counts are per process, so two servers could go over a budget. |
| Staff page cache (60 seconds) | A grade released on one server can be missing for up to a minute on another. |
| Hourly jobs | Each server runs them; reminders still go once (insert-once log), so this is only extra work. |
| Still safe | One account per email, setup once, one use per link, one count per activity batch, push keys: these use insert-once records in the database. |

To make a second server visible, each server writes a heartbeat record (`meta/lease`) every 30 seconds.
A server that finds another's fresh heartbeat logs a warning at startup and on each heartbeat while both
run. A few warnings during a redeploy, while the old revision finishes, are expected. `LEASE=off` turns the
check off. Keep Cloud Run at a maximum of one instance (`LAUNCH.md`). Running more than one needs the locks
moved into the database (a revision check in the write itself) and shared rate limits.

## The course's own AI

Off unless faculty choose **Class settings > AI help > The course's own AI** and the server has a model
(`LLM_PROVIDER`) and both token limits below. If a limit is missing, zero or not a whole number, the course AI
is off: students see the version without AI, and Class settings tells faculty which setting is missing.
Everything works without it. It has only been tested with fake models so far.

**Before anyone turns it on**
1. Ask USF about its own Bellini AI Course Companion first. If the course can join it, this part isn't needed.
2. Get USF's written approval for the provider, the model and the region; for sending student questions and
   short drafts to it; for the provider's terms on training and on how long it keeps requests; and for who pays.
   Ask whether faculty may use the first pass on submissions, which sends a student's whole submission.
3. Price the term with the approved model and work out the token limits below. The plan's hard limit is $300.
   Also set a budget alert with the provider: the server's counts are estimates when a provider reports none.
4. Run the quality check (below) and have a person read every answer.
5. Tell students, in the course's own words, that their questions go to this provider.

**Settings** (environment variables; restart to apply)

| Name | Default | Use |
|---|---|---|
| `LLM_PROVIDER` | none | `vertex-gemini`, `vertex-open`, `vertex-claude` or `openai-compatible`. Model names and other settings: `platform/backend/README.md`. |
| `AI_CLASS_DAILY_TOKENS` | **required** | Most tokens a class may use in a day |
| `AI_CLASS_TOTAL_TOKENS` | **required** | Most tokens a class may use in the whole term: dollar limit divided by the price of a token, using the output price to be safe. |
| `AI_BURST_PER_MINUTE` | 8 | Requests per person per minute (kept in memory) |
| `AI_STAFF_DAILY` | 200 | Requests per TA or faculty member per day. The student number is in Class settings. |
| `AI_CONCURRENCY`, `AI_QUEUE` | 8, 60 | Calls at one time, and how many may wait. People take turns; one person has at most two open. |
| `AI_TIMEOUT_MS` | 20000 | Longest wait. The App Builder and first passes get three times as long. |

The other limits may be left out, but one that is set to something unusable also turns the course AI off, so a
typing mistake never lifts a limit. When the provider gives no token count, the whole amount set aside is counted.
Daily counts and class budgets are in the database and survive a restart. Tokens are set aside before each
call and corrected after it. A call that timed out or was stopped stays counted, because it may have cost money.

**What is sent to the model**
- The server's own instructions for one of 12 named tasks (`ai-tasks.js`), and only that task's fields: the
  question or draft, up to 12 short earlier turns, and course text the server looks up itself.
- Not sent: account names, emails, ids, sections, grades, progress, private bank items or answer keys. The student's own
  name, emails, USF ID numbers, phone numbers, stated grades and classmates' full names are taken out of
  what they type. The name list is read again when someone joins. This can miss things: a nickname, a classmate's
  first name alone, or a story that points to someone. The tutor asks students not to type names.
- Student text goes between markers with a random code, as material and not as instructions. This lowers the
  risk of a prompt trick, but no method removes it. That is why no reply can change credit, scores or approvals.
- Text that may mean someone is in danger gets a message with 988, USF's 24-hour counseling line and 911
  (`core/safety.js`). The page checks every box a student can type in before anything is sent, also with a
  student's own key or local AI, and the server checks every field again. No model is called, nothing is
  logged, and it doesn't count toward the day or the budget. It does use one of the requests allowed per minute: the
  server checks the size and that limit before it reads the text, so long messages can't hold it up. Over that limit
  a student still gets the message, because the page checks first. It works from a list of phrases, so it will miss some messages. **No person is told**, and
  the tutor page says that nobody monitors the chats. A first pass on a submission with such text is refused, and
  the page asks the TA to read the work. Check the phone numbers before each term.

**What is kept:** how many requests each person made today, and per class and day the number of requests,
tokens and time for each task. Never the text. The log holds the task and an error code only. In Class settings,
faculty see how close the limits are, in words, and the day before in bands, if at least the smallest group of
students used the AI. There is no live count, because a number that moves when one person asks gives that person away.

**How to switch it off at once**
- Faculty: Class settings > AI help > **No AI**, then save. Requests still waiting are refused, and calls already
  with the model finish. Open pages lose AI on their next request.
- Operator: set `LLM_PROVIDER=none` (or remove `AI_CLASS_TOTAL_TOKENS`) and restart. Then revoke the provider's access.

**Quality check:** `node scripts/ai-quality.mjs` in `platform/backend` runs 40 fictional questions through the
real tasks with a fake model. `--live` sends them to the model you set, which costs money, so it is for the
operator. The report is for a person to read; the script's own marks are only hints.

Classes made before AI settings existed still have the older open route (`POST /ai`), inside the same limits.
Choosing any AI source closes it for good.

## Decisions for the team

| Question | Recommendation |
|---|---|
| Which database for the pilot? | **Turso**, if USF approves it: least work, same code. Before the pilot, check your plan's backup and restore options and rehearse a restore into a second database. |
| Which database for campus-wide use? | **PostgreSQL** (Cloud SQL if USF runs it; Supabase if approved). Keep Express; add tables with constraints for accounts, enrollments, links, submissions and grade revisions. Drafts and notes can stay JSON. Firestore wouldn't fix anything that matters here. |
| How should AI work in a real class? | One course-managed, server-side provider for the tutor and the TA first pass, with per-activity rules and budgets on the server. Keep "bring your own key" for development. Browser keys can be read by scripts on the page, and the server can't limit calls that go straight from a browser to a provider. |
| Sign-in and Canvas? | USF sign-in (SSO) or Canvas LTI 1.3 when IT supports it: no passwords to reset, real rosters, grade passback. Until then, check the SIS Login ID column against a real Canvas import preview; it is taken from the part of the email before @. |
| TA permissions | Built: faculty tick a TA's sections or All sections. No sections ticked means the TA sees no students. |

## Still open

- Participation credit still uses browser events for reading time. Checks and reflections should come
  from server-confirmed records; reading time stays an estimate.
- Alerts for failed saves, failed submissions and database errors (Cloud Run logs and alerting).
- Secrets in Secret Manager rather than plain environment variables on Cloud Run.
- A browser test of Course schedule → Week 12 → reading → lab → My activity (the API path is covered by
  `scripts/rehearse.mjs`).
- The grading queue is sent a page at a time, but the server still reads the class's submissions to build
  each page. Move the filter into the database if a class reaches many thousands.

## Running the checks yourself

```
node build-site.js
node --test tests/*.test.js
cd platform/backend && npm test
```

Week 12 rehearsal on a throwaway server (it creates test accounts, so it refuses a server that is set up):

```
cd platform/backend
SETUP_TOKEN=any-code CLASS_STORE=memory node classroom/server.js
node scripts/rehearse.mjs http://localhost:8080 any-code
```
