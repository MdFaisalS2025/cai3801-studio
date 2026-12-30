# Staging pilot checklist

One page, professor to student, for the first hosted run. Use a staging database and fictional accounts until every box is ticked. Details are in [LAUNCH.md](../LAUNCH.md).

## 1. Before anyone signs in

- [ ] The instructor and USF have approved the host, the database and what student data it stores.
- [ ] The host has `CLASS_STORE=libsql`, the database URL and token, `SETUP_TOKEN`, `COOKIE_SECURE=on`, `TRUST_PROXY=1`, `PUBLIC_URL` and `STUDENT_EMAIL_DOMAIN=usf.edu`.
- [ ] One running copy of the server (maximum instances 1).
- [ ] `node platform/backend/scripts/smoke.mjs https://YOUR-SERVICE` passes and health shows libsql.
- [ ] `/api/c/my-address` shows the right address on a computer and on a phone with Wi-Fi off (LAUNCH.md, **Check the addresses**).

## 2. Professor

- [ ] Open `/setup` with the setup token. Enter the course name, term, **term start date** and sections.
- [ ] **Course plan:** check the due dates. A week without one is due on its last day.
- [ ] Optional: add the class Tableau views and the Guardrail sheet link (`LAB_CONFIG` in `build-site.js`). Without them the lab uses its own charts.
- [ ] **Accounts & invitations:** for each TA, tick their sections (or All sections), create the invite link and send it privately. Cancel any invite you no longer need.
- [ ] After each TA registers, check their row shows the right sections.

## 3. TA

- [ ] Open the invite link, create the account and sign in.
- [ ] The grading queue and My students show only your sections.
- [ ] Grade one sample submission and send one to the professor.

## 4. Students (fictional accounts first)

- [ ] Post the join link in Canvas. Students join with their @usf.edu email and pick their section.
- [ ] Read a lesson, finish a check, submit work, sign out, sign in from another browser: the submission is still there.
- [ ] After the professor releases a grade, the student sees it under Grades & feedback.

## 5. Grades to Canvas

- [ ] Export the Canvas CSV. The SIS Login ID column comes from the imported roster, and is empty for an account that is not matched to it. Without a roster it is the part of the email before @. Check it matches the Canvas roster.
- [ ] Preview the import in Canvas with fictional records before importing real grades.

## 6. Before opening to every section

- [ ] Restore the staging database into a separate database and check sign-in, a submission and a released grade.
- [ ] Redeploy once during a quiet hour and check nothing was lost.
- [ ] One section completes a full assignment and grading cycle.
- [ ] Close joining after the enrollment window.
- [ ] Name who handles failed submissions, backups and releases.
