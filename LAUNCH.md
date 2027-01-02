# Launching the CAI 3801 classroom

Share the hosted classroom URL in Canvas. Students sign in to the classroom server, which stores their submissions and progress. For a rehearsal on one laptop, follow [TESTING.md](TESTING.md) and use fictional accounts. A static site preview is suitable for exploring the lessons.

## Everything a person must do before January 11, 2027

The software can't do these. Give each line a name and a date. The screens are described in the [faculty guide](docs/FACULTY-GUIDE.md) and the [TA guide](docs/TA-GUIDE.md).

**Approvals and hosting**

- [ ] Get USF's approval for the host, the database, what student data is kept, and for how long. The `/privacy` page lists what the software keeps. It doesn't show that any law or policy is met; that is for USF to decide.
- [ ] Name who runs the server, who may open its console, and who is called when it is down.
- [ ] Set the server settings in the table under "Deploy over HTTPS". Every one marked required must be there.
- [ ] Run **one server process**: maximum instances 1, one container, no second copy. Turns, limits and locks are kept in that process's memory, so two copies could save over each other.
- [ ] Turn on database backups. Make a restore into a second database, sign in there and check one student's work. Write down how long it took and who can do it.
- [ ] Run `node platform/backend/scripts/smoke.mjs https://YOUR-SERVICE`.

**AI**

- [ ] Choose: each student's own key, the course's own AI, or none. The course works without any.
- [ ] For the course's own AI, get USF's approval of the model first. Then set the provider and both limits, `AI_CLASS_DAILY_TOKENS` and `AI_CLASS_TOTAL_TOKENS`. The AI stays off until both are set. For the term limit, divide your dollar limit by the price of a token. Set a budget alert with the provider too. Details: "The course's own AI" in [BACKEND.md](BACKEND.md).
- [ ] Set how many requests each student may send in a day. A new class allows 150.
- [ ] Call the phone numbers in the safety message (`core/safety.js`) and check that they are right.

**Canvas**

- [ ] In a Canvas **test course**, import the practice columns, the outcomes, the rubrics and one practice credit file. Check two students with similar names by their ID. No real Canvas course has been tried yet.
- [ ] Attach the outcomes to the rubrics by hand. Canvas can't do this from a file.
- [ ] Agree on weights, letter scale and missing work for all sections.
- [ ] Make the week 1 test from your private quiz file with `platform/backend/scripts/make-canvas-quizzes.mjs`, import it and take it once as a student. It can't be collected later in the term.

**Class set-up in the Studio**

- [ ] Create the course at `/setup`, with the first day of week 1 and spring break.
- [ ] Invite the TAs, then record each TA's FERPA training date.
- [ ] Import the roster from the Canvas gradebook export, once for each Canvas course.
- [ ] Draw the TA groups, fix them, then turn on **TA groups decide who a TA can see** in **Class settings**. Sign in as a TA and check that only that group shows.
- [ ] Make the students' personal links, send them, then delete the file.
- [ ] Check the due dates in **Course plan**. A week without one is due on its last day, counted from the first day of week 1. Without that first day, no week closes: no practice credit and no class totals.
- [ ] Upload the **private question bank** in **Class activities**, **Private files**: `week-01.json` to `week-14.json`. These files are not in this repository and must never be added to it. Open each week and check that nothing says "Not ready for students yet".
- [ ] Leave **Check my file, week 5 lab** off until staff have compared its results with 30 real files.

**Rehearsal**

- [ ] Go through one week with fictional accounts: a student, a TA and faculty, on the real server.
- [ ] Have all TAs mark the same two sample labs and talk about where they differ.
- [ ] Have someone who uses a screen reader, and someone on a phone, finish one week.
- [ ] Decide go or no-go. If the Studio isn't ready, start in Canvas and set **First week in the Studio** to the week it opens. Change over on a Monday, never in the middle of a week.

## Prepare the pilot

1. Confirm the institution's approved hosting, data retention and support arrangements with the instructor before collecting student records. Review the app's privacy page at `/privacy` and [backend overview](BACKEND.md).
2. Create a hosted libSQL database. Record its URL, generate a database-scoped write token, and choose a long random setup token. Restrict hosting-console and log access to authorized operators. Check provider pricing, quotas and the backup window for the selected plan. [Turso documentation](https://docs.turso.tech/introduction)
3. Run `node build-site.js` from the repository root for local testing. Hosted Docker builds run this step inside the build image. Start the pilot with `LLM_PROVIDER=none`. Students can join and practice without an AI key. Decide separately which provider and data the instructor approves for live AI activities.

## Before the first class

For the first hosted run, work through the one-page [staging pilot checklist](docs/STAGING-CHECKLIST.md).

The hosted classroom is the real course. The static site (`site/index.html` and the persona switcher) is only a preview, and the classroom server redirects its demo pages to the sign-in page.

| Item | Where | Why |
|---|---|---|
| Term start date and sections | `/setup`, then **Accounts & invitations** | Week numbers, reminders and due dates count from the term start. |
| Due dates | **Course plan**, then **Due dates** | Optional. A week you leave empty is due on its last day. Students see the date that counts. |
| Lab resources | The `LAB_CONFIG` block in `build-site.js`, which writes `site/config.js` | Optional. Without links, the lab uses its own charts from the course data. Add the class Tableau views and the Guardrail sheet when they exist. |
| TA invitations | **Accounts & invitations** | Tick the TA's sections (or All sections), then create one private link per TA. A TA with no sections sees no students. Cancel unused invites from the pending list. |
| Student join link | **Accounts & invitations** | Post it in Canvas. Close joining after the enrollment window. |


## Deploy over HTTPS

**Cloud Run.** Deploy the repository root as a source deployment using the included Dockerfile. Select a region near the database, configure billing alerts and **run exactly one server process: set the maximum number of instances to 1** (`--max-instances 1`) and leave it there. Two at once could save the same student's work in the wrong order, because the locks live in the server's memory. The service can scale to zero between requests. Then the hourly jobs only run when something calls them, so set `CRON_TOKEN` and the hourly job below. Its local filesystem is disposable. Set the following on the service revision. [Cloud Run overview](https://docs.cloud.google.com/run/docs/overview/what-is-cloud-run)

| Setting | Pilot value |
|---|---|
| Public access | Allow requests to reach the login and join pages. Classroom accounts control access to student records. |
| CLASS_STORE (required) | libsql |
| TURSO_DATABASE_URL (required) | Hosted database URL |
| TURSO_AUTH_TOKEN, SETUP_TOKEN (required) | Bind each variable to a Secret Manager secret version. Give the service identity access to those secrets. |
| COOKIE_SECURE (required) | on |
| TRUST_PROXY (required) | 1. The number of proxies in front of the server. The included Dockerfile and `render.yaml` already set it. See **Check the addresses** below. |
| LLM_PROVIDER | none |
| PUBLIC_URL (required) | The service's public HTTPS origin. Once the URL is assigned, update the revision before copying invitation links. |
| STUDENT_EMAIL_DOMAIN (required) | usf.edu. Students must join with that email, so the Canvas export matches the roster. |
| CRON_TOKEN (required if the service can sleep) | A long random secret. Add the hourly Cloud Scheduler job in `BACKEND.md`. It sends the reminders and TA contact lists, and clears old sign-ins and closed class votes. |
| ASSESSMENT_DRAFTS_ENABLED | Leave it out. `1` turns on an ungraded Week 1 and Week 14 assessment inside the Studio. Its questions and answers are in the public repository, and the Canvas tests already do this job. |
| COURSE_TZ | Optional. The course time zone for weeks, due dates, reminders, daily AI limits and export file names. Defaults to America/New_York. |
| AI_CLASS_DAILY_TOKENS, AI_CLASS_TOTAL_TOKENS | Required for the course's own AI, and only then. Without both it stays off. |
| AI_TIMEOUT_MS | Optional. How long the server waits for the course's own AI, in milliseconds. Defaults to 20000. The App Builder and first passes get three times as long. |

Google documents deployment permissions, Dockerfile detection and secret binding. [Source deployments](https://cloud.google.com/run/docs/deploying-source-code) · [Cloud Run secrets](https://cloud.google.com/run/docs/configuring/services/secrets)

**Render.** Keep it at one instance, for the same reason. Import the repository using `render.yaml`, select the pilot branch you tested and fill in the same database, setup and public URL settings. Check the selected plan's sleep behavior and resource limits before scheduling class.

### Check the addresses

The limits on wrong passwords and sign-ups count tries for each address. Behind a proxy the server must be told so, or everyone looks like one address. Without a proxy it must not be, or anyone can make up an address. `TRUST_PROXY` says how many proxies stand in front. If it is not set, the server trusts none. An existing service that does not use the included Dockerfile must set it before the next update.

Do this after the first deploy, and again whenever you add a custom domain, a load balancer or Cloudflare:

1. Open `https://YOUR-SERVICE/api/c/my-address` on a computer, and on a phone with Wi-Fi off. It shows only your own address. Each must match what a "what is my IP" page shows on that same device, and the two must differ.
2. Run `node platform/backend/scripts/smoke.mjs https://YOUR-SERVICE`. It sends a made-up address and fails if the server believes it.
3. If both devices show the same address, or one that starts with 10. or 169.254., there is another proxy: raise `TRUST_PROXY` by 1 and try again. A load balancer or Cloudflare in front usually makes it 2. If the made-up address was believed, the number is too high: lower it by 1. If you can reach the server directly, with no proxy at all, use `off`.

The log says `WARNING: a request came through a proxy, but TRUST_PROXY is not set` once if the setting is missing.

## Verify the hosted pilot

Run `node platform/backend/scripts/smoke.mjs https://YOUR-SERVICE` from the repository root. Check that health reports libSQL. This read-only check covers routing, health and basic access controls. Exercise the following with fictional accounts on the pilot service before inviting a section. A new class hands in and grades work in Canvas, so there the submit, grade and route steps below happen in Canvas, not in the Studio.

| Person | Walkthrough |
|---|---|
| Professor | Open `/setup` with the setup token, create the instructor account and enter the course name, term and start date. Save the section list under **Accounts & invitations**, **Exports and settings**. Choose each TA's sections (or All sections), create one invite per person and deliver it privately. Check each TA's row after they register. |
| Student | Open the professor's join link, create a classroom account, select a section, read a lesson and finish a check. Submit work, sign out and sign back in from another browser to verify the submission persists. |
| TA | Use the private invite to register. Check the assigned sections, grade a sample submission and route one to the professor. Verify the student's identity through the course's support channel before issuing a private reset link. |
| Professor and student | Review the routed work, release a grade, then sign in as the student to check what they see. Preview the Canvas CSV import and check that the roster identifiers match. |

## Expand enrollment

Have one section use the pilot through a full assignment and grading cycle. Record slow joins, failed saves, submission errors and support requests. Rehearse the expected deadline burst against a separate staging database with fictional students. Check response times, error counts, persisted submissions and the staff queue after the burst. Local tests alone cannot establish hosted capacity. When the pilot meets the course team's targets, post the student invite in the other sections' Canvas announcements. Close joining after the enrollment window.

## Recovery and end of term

**If the professor forgets the password,** nobody else can make the link. On a computer with the class database's settings, run this from `platform/backend`. It prints a link that works once, for one hour:

```
node scripts/faculty-reset.mjs professor@usf.edu
```

The class JSON export omits credentials and has no restore operation. Use the database provider's backups for disaster recovery. Before enrollment, create a restore point containing a fictional account, submission and released grade. Restore into a separate database, connect a private staging service to it and verify sign-in, submission history and the grade. Set `NUDGES=off` on the restored copy, so it never sends reminders to real students. Document who can perform the restore, the measured recovery time, the oldest recoverable point and where any separately retained copies are stored.

Export released grades for Canvas and confirm the import against the roster. Handle class exports, remaining accounts, backups and eventual deletion according to the institution's agreed retention schedule. The Studio doesn't delete anything by itself at the end of the term.
