# Classroom server

Runs the CAI 3801 Studio for a real class, without Canvas or USF sign-in. The instructor creates
the course, shares a class code, and each student makes their own account. Progress,
submissions and grades are saved on the server. AI is optional. The instructor picks where it comes
from: each person's own key (kept in their browser), the course's model on this server, or none.

Quickest local run (Windows, from the `cai` folder): `.\start-local.ps1`. Add `-Share` for a
temporary public link for teammates. The team test plan is in `TESTING.md`.

## Roles

| Role | Gets in by | Can |
|---|---|---|
| Faculty | First-run setup (needs the setup code from the server log) | Everything in the class: roster, class code, TA invites, settings, grading, sign-off, review requests, CSV export, turning accounts off |
| TA | One-time invite link from faculty (7 days) | For the sections faculty ticked (or All sections): roster, grading queue, AI first pass, reset links for students, insights, CSV export. No sections ticked means no students. With TA groups on: only their group, and faculty send the reset links |
| Student | Personal account link from the Canvas roster, or the class code while no roster is required | Their own work only. Download their data. Ask for a human review of any released grade |

Forgotten passwords: a TA or faculty member makes a reset link (48 hours, works once) on
**Accounts & invitations** and sends it to the student privately. No email service is needed.

## Roster, TA groups and the access log

Faculty do all of this on **Canvas roster and TA groups**.

1. Import the Canvas gradebook export. The page removes the scores before it sends the file. A preview shows who is new, changed or gone.
2. Download the account links (7 days, one use, locked after 5 wrong NetIDs) and send them as a mail merge. Then delete the file.
   An account someone made with the class code is never tied to the roster by itself: its name and email were typed, not checked. Faculty confirm each one.
3. Draw the TA groups, record each TA's FERPA training date and fix the groups. Then turn TA groups on in **Class settings**. Later imports place late students and make dropped ones inactive.

Every staff route is added with `staffRoute` in `scope.js`. It checks the role, the training date (TAs, with groups on) and
whose records these are, and writes a row to `accesslog` before it answers. If the row can't be written, the request is refused.
Rows hold ids, never names. The same list opened again within 10 minutes adds to a count in `accessrepeats` instead of a new
row. Opening one student's record always adds a row.

With TA groups on, `caseload.js` makes each TA a weekly contact list from fixed rules, with no AI and no score. The hourly job
adds a note on Monday and, if nothing is recorded, on Thursday. Contact notes are staff records: in the class export, not in a
student's own download.

## Run it locally

From `platform/backend`:

```
npm install
node build-site.js            # from the cai/ folder, builds ../../site
npm run classroom             # uses .env; Studio on http://localhost:8080
```

Open `/setup` the first time. The setup code is printed in the server log, or set `SETUP_TOKEN`.
Students go to `/join/CODE`. Everyone else uses `/login`.

## Free setup for about 600 students

Nothing here needs a paid plan. Check each provider's current free limits before term starts;
they change.

| Piece | Free option | Why it fits |
|---|---|---|
| AI | Each person's own key, added on the **Account** page. A free **Gemini API key** from Google AI Studio is the easiest | Calls go from the student's browser straight to the provider they picked. Each key has its own free daily quota, so 600 students get 600 quotas. The server never sees a key. |
| Web server | **Google Cloud Run** free tier (gives an HTTPS `*.run.app` address) | Handles the class easily; the server does little now that AI runs in browsers. Needs a Google Cloud billing account on file; set `--max-instances=1` and a $1 budget alert. |
| Database | **Turso** free plan (`CLASS_STORE=libsql`) | 5 GB, about 500 million row reads and 10 million row writes a month. The server writes two rows per batch of activity and caches the staff view for 60 seconds to stay well inside that. |
| No-card alternative | Render free web service + Turso | No credit card, but the server sleeps after 15 idle minutes, so the first visitor waits up to a minute. |

Deploy (from the `cai/` folder, after `node build-site.js`):

```
gcloud run deploy cai3801 --source . --region us-central1 --max-instances 1 --memory 1Gi \
  --set-env-vars CLASS_STORE=libsql,LLM_PROVIDER=none,COOKIE_SECURE=on,TRUST_PROXY=1,STUDENT_EMAIL_DOMAIN=usf.edu,PUBLIC_URL=https://YOUR-URL \
  --set-secrets TURSO_DATABASE_URL=turso-url:latest,TURSO_AUTH_TOKEN=turso-token:latest,SETUP_TOKEN=setup-token:latest
```

(`--source .` builds with the `Dockerfile` in the `cai` folder. Step-by-step: `LAUNCH.md`.)

Things to tell students, also shown on the Account page:
- Connecting a key is optional, and no credit depends on it.
- The AI company sees what you type. Free plans may use it to improve their products, so don't type names, grades or private data.
- The course doesn't save what you type or the answers. Your browser keeps them until you sign out.
- Google's own age and region rules apply to AI Studio. Anyone who can't or won't make a key still
  has everything except the AI features, and the practice tools fall back to built-in examples.
- If a key hits its provider's limit, AI pauses until that limit resets (midnight Pacific time for Gemini).

## Settings

| Name | Default | Use |
|---|---|---|
| `CLASS_STORE` | `sqlite`; in production it must be set | `libsql` (Turso; use with Cloud Run), `sqlite` (one file, one server), `firestore` (small classes only), `memory` (tests) |
| `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` | | For `libsql`. Without a URL it uses a local file, but in production the server stops instead, unless `ALLOW_LOCAL_DB=on`. |
| `TURSO_CONCURRENCY` | 20 | Most database calls at once, for `libsql` |
| `COURSE_TZ` | `America/New_York` | Time zone for weeks, due dates and reminders |
| `CLASS_DB` | `./data/classroom.db` | SQLite or local libSQL file. To back it up, see below. |
| `CLASS_BANK_DIR` | off | Local use only: a folder of private week files (`week-01.json` to `week-14.json`), read at startup. Uploads in Class activities win over it |
| `SITE_DIR` | `../../site` | Built site (`node build-site.js`) |
| `LLM_PROVIDER` | none | Leave unset for the free setup (everyone uses their own key). Set `vertex-gemini` only if the course pays for a shared model that USF has approved; `openai-compatible` for Ollama on a laptop. Read "The course's own AI" in `BACKEND.md` first. |
| `AI_CLASS_DAILY_TOKENS`, `AI_CLASS_TOTAL_TOKENS`, `AI_BURST_PER_MINUTE`, `AI_STAFF_DAILY`, `AI_CONCURRENCY`, `AI_QUEUE`, `AI_TIMEOUT_MS` | see `BACKEND.md` | Limits for the course's own AI. The first two have no default: without both, the course AI stays off. |
| `GEMINI_MODEL`, `GOOGLE_CLOUD_PROJECT` | | For `vertex-gemini` |
| `SETUP_TOKEN` | random, printed once | First-run code. Only works while there are no accounts. |
| `COOKIE_SECURE` | off locally, on in the Docker image | Must be on behind HTTPS |
| `TRUST_PROXY` | off locally, 1 in the Docker image | How many proxies stand in front (or their addresses). Without it, addresses that a request claims for itself are ignored. How to check it: **Check the addresses** in `LAUNCH.md` |
| `ANSWER_LIMIT` | `150` | Most answers one student can send in 10 minutes |
| `PUBLIC_URL` | from the request | Base for invite and reset links, e.g. `https://studio.example.org` |
| `PORT`, `HOST` | `8080`, `0.0.0.0` | |
| `CRON_TOKEN` | off | Lets a scheduler run the hourly jobs on a server that sleeps (see `BACKEND.md`) |
| `ASSESSMENT_DRAFTS_ENABLED` | off | `1` turns on the ungraded Week 1 and Week 14 assessment |

**Back up a SQLite file.** Don't copy it while the server runs: the newest data is in a second file. From `platform/backend`, this makes a complete copy at any time:

```
node -e "const s=require('node:sqlite');s.backup(new s.DatabaseSync('data/classroom.db'),'data/backup.db').then(()=>console.log('saved'))"
```

## Security choices

- Passwords: scrypt (N=2^15, r=8, p=3, which OWASP rates equal to N=2^17, r=8, p=1 with a quarter of the memory) with a per-user salt; at least 10 characters. At most 3 hashes run at once. When 200 more are waiting, sign-in answers 503 and asks people to try again in a few seconds. One address can hold at most three quarters of those places and one email 4, so a flood leaves room for others.
- AI keys stay in each person's browser (this tab only, unless they tick "remember on this device") and go only to the AI company they chose. A TA's key is never used on student work: the AI first pass runs only on the server's own model.
- Sessions: 256-bit random tokens, stored only as SHA-256 hashes; cookie is HttpOnly, SameSite=Lax, Secure on HTTPS; 14 days.
- CSRF: every state-changing call needs the `x-cai-csrf` header and a same-host Origin.
- Shared computers: a page says whose it is with `x-cai-user` (the account's id), set in one place, `studio-account.js`. If someone else is signed in by then, every call gets 409 `other_account`, with nothing read or written. A write without the header gets 409 `old_page`. The writes that work without it are in `NO_PAGE` (app.js), and `test/account.test.js` checks every route. Scripts and tests import `scripts/account-fetch.mjs`.
- Failed sign-ins are limited: 8 in 15 minutes for one email from one network, 50 in an hour for one email from anywhere, and 3,000 in 15 minutes from one network. A try that one limit refuses does not count toward the next, and neither do malformed emails, codes and links. Wrong join codes, dead account links and sign-ups are limited per network; a right code or link is never refused by those limits.
- A browser that has signed in to an account before carries a second cookie (`cai_k`, HttpOnly, no personal data, signed with a key kept in the database). It has its own 8 tries and skips the shared limits, so nobody else can lock a student out of it. A new password makes it worthless everywhere else.
- A signed-out request can send at most 20 KB. Only faculty can send files over 1 MB, and only to the two places that take them.
- Students can only read and write their own data; every staff route checks the class.
- AI requests are capped per student per day (faculty sets the number). Messages are size-limited.
- The AI first pass never releases a grade. Quotes not found in the submission lower its confidence.
- CSV export guards against spreadsheet formula injection.
- The Studio never stores account data in the browser, so shared lab computers don't leak work.

## Known limits

- Rate limits are kept in memory: run one instance (Cloud Run `--max-instances=1`)
  or move them to the database before scaling out.
- Class averages on a student's skills page are not shown yet.
- Staff pages load graded work's text only when it is opened, to keep the class view small.

## Tests

`npm test` runs everything, including `test/classroom.test.js` (setup, join, roles, CSRF, state,
TA invite, AI first pass, review routing, sign-off, CSV, reset links, AI limits, rate limits).
