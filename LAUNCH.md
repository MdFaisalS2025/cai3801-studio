# Launching the CAI 3801 classroom

Share the hosted classroom URL in Canvas. Students sign in to the classroom server, which stores their submissions and progress. For a rehearsal on one laptop, follow [TESTING.md](TESTING.md) and use fictional accounts. A static site preview is suitable for exploring the lessons.

## Prepare the pilot

1. Confirm the institution's approved hosting, data retention and support arrangements with the instructor before collecting student records. Review the app's privacy page at `/privacy` and [backend overview](BACKEND.md).
2. Create a hosted libSQL database. Record its URL, generate a database-scoped write token, and choose a long random setup token. Restrict hosting-console and log access to authorized operators. Check provider pricing, quotas and the backup window for the selected plan. [Turso documentation](https://docs.turso.tech/introduction)
3. Run `node build-site.js` from the repository root for local testing. Hosted Docker builds run this step inside the build image. Start the pilot with `LLM_PROVIDER=none`. Students can join and practice without an AI key. Decide separately which provider and data the instructor approves for live AI activities.

## Before the first class

For the first hosted run, work through the one-page [staging pilot checklist](docs/STAGING-CHECKLIST.md).

The hosted classroom is the real course. The static site (`site/index.html` and the persona switcher) is only a preview, and the classroom server redirects its demo pages to the sign-in page.

| Item | Where | Why |
|---|---|---|
| Term start date and sections | `/setup`, then **Roster & invitations** | Week numbers, reminders and due dates count from the term start. |
| Due dates | **Course plan**, then **Due dates** | Students see a due date only for weeks you set. |
| Lab resources | The `LAB_CONFIG` block in `build-site.js`, which writes `site/config.js` | Optional. Without links, the lab uses its own charts from the course data. Add the class Tableau views and the Guardrail sheet when they exist. |
| TA invitations | **Roster & invitations** | Tick the TA's sections (or All sections), then create one private link per TA. A TA with no sections sees no students. Cancel unused invites from the pending list. |
| Student join link | **Roster & invitations** | Post it in Canvas. Close joining after the enrollment window. |


## Deploy over HTTPS

**Cloud Run.** Deploy the repository root as a source deployment using the included Dockerfile. Select a region near the database, configure billing alerts and **run exactly one server process: set the maximum number of instances to 1** (`--max-instances 1`) and leave it there. Two at once could save the same student's work in the wrong order, because the locks live in the server's memory. The service can scale to zero between requests. Its local filesystem is disposable. Set the following on the service revision. [Cloud Run overview](https://docs.cloud.google.com/run/docs/overview/what-is-cloud-run)

| Setting | Pilot value |
|---|---|
| Public access | Allow requests to reach the login and join pages. Classroom accounts control access to student records. |
| CLASS_STORE | libsql |
| TURSO_DATABASE_URL | Hosted database URL |
| TURSO_AUTH_TOKEN, SETUP_TOKEN | Bind each variable to a Secret Manager secret version. Give the service identity access to those secrets. |
| COOKIE_SECURE | on |
| LLM_PROVIDER | none |
| PUBLIC_URL | The service's public HTTPS origin. Once the URL is assigned, update the revision before copying invitation links. |
| STUDENT_EMAIL_DOMAIN | usf.edu. Students must join with that email, so the Canvas export matches the roster. |
| COURSE_TZ | Optional. The course time zone for weeks, due dates, reminders, daily AI limits and export file names. Defaults to America/New_York. |
| AI_TIMEOUT_MS | Optional. How long the server waits for the AI first pass, in milliseconds. Defaults to 60000 (one minute). Only used with a shared AI provider. |

Google documents deployment permissions, Dockerfile detection and secret binding. [Source deployments](https://cloud.google.com/run/docs/deploying-source-code) · [Cloud Run secrets](https://cloud.google.com/run/docs/configuring/services/secrets)

**Render.** Keep it at one instance, for the same reason. Import the repository using `render.yaml`, select the pilot branch you tested and fill in the same database, setup and public URL settings. Check the selected plan's sleep behavior and resource limits before scheduling class.

## Verify the hosted pilot

Run `node platform/backend/scripts/smoke.mjs https://YOUR-SERVICE` from the repository root. Check that health reports libSQL. This read-only check covers routing, health and basic access controls. Exercise the following with fictional accounts on the pilot service before inviting a section.

| Person | Walkthrough |
|---|---|
| Professor | Open `/setup` with the setup token, create the instructor account and enter the course name, term and start date. Save the section list under **Roster & invitations**. Choose each TA's sections (or All sections), create one invite per person and deliver it privately. Check each TA's row after they register. |
| Student | Open the professor's join link, create a classroom account, select a section, read a lesson and finish a check. Submit work, sign out and sign back in from another browser to verify the submission persists. |
| TA | Use the private invite to register. Check the assigned sections, grade a sample submission and route one to the professor. Verify the student's identity through the course's support channel before issuing a private reset link. |
| Professor and student | Review the routed work, release a grade, then sign in as the student to check what they see. Preview the Canvas CSV import and check that the roster identifiers match. |

## Expand enrollment

Have one section use the pilot through a full assignment and grading cycle. Record slow joins, failed saves, submission errors and support requests. Rehearse the expected deadline burst against a separate staging database with fictional students. Check response times, error counts, persisted submissions and the staff queue after the burst. Local tests alone cannot establish hosted capacity. When the pilot meets the course team's targets, post the student invite in the other sections' Canvas announcements. Close joining after the enrollment window.

## Recovery and end of term

The class JSON export omits credentials and has no restore operation. Use the database provider's backups for disaster recovery. Before enrollment, create a restore point containing a fictional account, submission and released grade. Restore into a separate database, connect a private staging service to it and verify sign-in, submission history and the grade. Document who can perform the restore, the measured recovery time, the oldest recoverable point and where any separately retained copies are stored.

Export released grades for Canvas and confirm the import against the roster. Handle class exports, remaining accounts, backups and eventual deletion according to the institution's agreed retention schedule.
