# Testing the CAI 3801 Studio with Dr. Uddin and the team

The goal: everyone uses the real classroom version, with their own account and role, the way a
student, TA and instructor will. Takes about 45 minutes together.

## 1. Get it running (pick one)

**A. Today, from this laptop (free, no accounts).** Good for one test session.

1. Install the tunnel tool once: `winget install --id Cloudflare.cloudflared`
2. From the `cai` folder: `powershell -ExecutionPolicy Bypass -File .\start-local.ps1 -Share`
3. Copy the `https://....trycloudflare.com` address it prints. That is the link for everyone.
   It works only while that window stays open and the laptop is awake. It changes every run.

**C. On a teammate's own computer.** Anyone can run their own private copy to test alone.

1. Install Node.js 24 (LTS) from nodejs.org. Nothing else is needed.
2. Get the code: `git clone https://github.com/MdFaisalS2025/cai3801-studio.git`, then
   `cd cai3801-studio` (or unzip the folder if they were sent a zip). Each person who runs their
   own copy does the professor setup on it; it is their own private course.
3. Open a terminal in that folder and run:
   - Windows: `powershell -ExecutionPolicy Bypass -File .\start-local.ps1`
   - Mac or Linux: `bash start-local.sh`
   The first run installs packages (about a minute) and prints a setup code.
4. Open http://localhost:8080/setup and follow the script below, playing every role.
   Use a private window for the TA and a different browser for the student.
5. To start over, stop it with Ctrl+C and delete `platform/backend/data/classroom.db`.

To let others in too, add `-Share` (Windows) or `--share` (Mac) after installing cloudflared
(`winget install --id Cloudflare.cloudflared` or `brew install cloudflared`).

**B. Hosted (free, always on).** For the pilot and the real term: follow `LAUNCH.md`
(Turso + Google Cloud Run). The link stays the same.

Use test accounts and made-up work only on option A. No real student data on a laptop link.

## 2. Roles

| Who | Role | How they get in |
|---|---|---|
| Dr. Uddin | Faculty | Opens `/setup` with the setup code from the server window |
| One teammate | TA | Invite link from Dr. Uddin (Accounts & invitations, Invite a TA) |
| Everyone else | Students | Class code from Dr. Uddin, on `/join` |

Each person uses their own browser. To play two roles on one computer, open a private window for
the second one. Everyone connects their own AI key under Account: Gemini, OpenAI, Claude, OpenRouter, Groq or Grok. Gemini and Groq are free and take about 2 minutes.

## 3. Script

**Dr. Uddin (faculty), first 10 minutes**
1. `/setup`: name, email, password, class name, first day of week 1.
2. Accounts & invitations: sections `001, 002`, Save. Invite a TA and send the link. Tick the TA's section.
3. Copy invite message and share the class code with the students.

4. **Class settings**: for this test, set grading to the Studio and turn on Study Pods. A new class grades in Canvas and has pods off, so the steps below on handing in, grading and discussion need this.

**Students, 20 minutes**
1. Join with the code. Pick a section. Connect your AI key (any provider).
2. This week: do the reading (answer the check inside it, write the reflection), the quick check,
   submit the build, write the reflection step.
3. Ask the AI tutor something from the reading. Try asking it for the lab answer: it should give
   hints, not the answer.
4. Practice: try Prompt Lab and Fact-check the AI.
5. Open Grades & feedback: your build shows "Waiting for review".
6. Use Report a problem for anything odd, even small things.

**TA, 15 minutes**
1. Accept the invite.
2. Grading queue opens on your sections. Pick a submission, set the
   scores (an AI first pass shows only if the server has its own model and faculty turned it on), tap feedback chips, Approve & next.
3. Accounts & invitations: one student uses Forgot your password on the sign-in page; make the reset
   link and send it to them.

**Dr. Uddin, last 10 minutes**
1. Grading calibration: sign off on anything routed to you.
2. A student asks for a human review on a released grade; mark it reviewed.
3. Export grades (CSV). Open it in Excel. Download Export class records (JSON) and confirm it contains the sample class.
4. Read the problem reports. Mark them fixed as they are handled.

## 4. What to check

- Did anyone get stuck? Where?
- Did every submission reach the TA queue, and every released grade reach the student?
- Was anything confusing to read? Anything slow on a phone?
- Did the tutor ever give away an answer?

Write findings in Report a problem so they're all in one list.

## 5. After testing

Delete the test accounts from Accounts & invitations (or delete `platform/backend/data/classroom.db`
while the server is stopped) before the real class.

## New since the 28 November meeting: please also test

- **Any AI key.** Account: pick a provider (Gemini, OpenAI, Claude, OpenRouter, Groq or
  Grok), paste the key, then pick a model.
- **Join page.** It asks for your name as it appears in Canvas, and whether to save your AI prompts.
  Change that choice later on Account.
- **Course plan (professor).** Change an activity's AI rule, points, tries, tutor prompt limit or
  answer check. The student sees the change after a page reload.
- **Week page (student).** Learn, Practice and Assignment filters; each activity shows its AI rule.
- **Reading timer.** Green while you scroll or move, red after a minute idle. Each section shows
  its time. Home shows participation points and, with 5+ students, class standing.
- **Week 5 Tableau lab.** Steps, an answer check (set one in Course plan first) and a link
  to your work. The TA sees all of it with the submission.
- **Canvas import file** on Accounts & invitations (professor).
- **Discussion (new page in the menu).** Students are put in groups of up to 4 from their section.
  Post your own answer first (40+ words, no AI), then you see your group and reply to 2 classmates.
  The professor can change each week's question; staff see who took part and can remove a post.
- **Edit wording (professor).** Course plan, open "Edit the wording students see" under any
  activity: change its title, the task text, or write your own quick-check question with options.
- **New look.** Graph-paper theme, Dot the mascot, a progress line on each home page (student, TA,
  professor), sliding page changes. Tell us if anything is hard to read or find.

## Local classroom capacity check

On December 20, 2026, a single Node 24 process on Windows served 600 fictional students across six sections using a disposable on-disk SQLite database. The load script ran 40 student workflows concurrently. Each student joined, signed out and back in, saved three times, logged activity and submitted. All 600 completed in 61.2 seconds with zero request failures. The TA snapshot held 600 students and 600 submissions, and the same counts survived reopening the database.

The 95th-percentile join took 2.07 seconds, sign-in took 2.11 seconds, saves took 14 ms and submissions took 17 ms. The first TA snapshot took 50 ms. Network latency, hosted database performance, live AI and a semester of accumulated work require separate testing.

To repeat, start a fresh local classroom with a disposable SQLite file and a setup code. From `platform/backend`, run `node scripts/loadtest.mjs http://127.0.0.1:PORT SETUP_CODE 600`. The script creates the faculty, TA and student accounts.

For answers marked on the server, run `node scripts/loadtest-answers.mjs` from `platform/backend`. It starts its own server with a throwaway database and takes under a minute. December 28, 2026: 650 students at the pace of finishing a week in 3 minutes, half of the answers got a reply within 6 ms and 95% within 22 ms, with no errors.

For a whole class session at full size, from `platform/backend`:

```
node scripts/seed-term.mjs --fresh --groups --students 650 --tas 5 --db <new file>
node scripts/load-class.mjs --db <that file>
```

It copies the file, starts its own server and takes about a minute: 650 page loads and 260 sign-ins in 25 seconds, then answers, saves and submissions while five TAs and faculty work. It prints times, errors, memory, and database calls and rows per request. It refuses any host but this computer. `test/scale.test.js` checks the same things by counting reads, so it doesn't depend on speed.

December 28, 2026, on a shared, busy 16-thread computer, two runs each. Before: answers took 2.5 s at the median and 12.3 s at the 95th percentile, and up to 9% of requests failed. After: 12 to 14 ms and 76 to 93 ms, no errors, and at most 400 MB of memory. Most of the gain came from no longer reading the whole class again after every answer, and no longer compressing the whole page for every visit. Sign-in is still limited by password hashing, about 0.3 s of processor time each. This does not replace the test on the real host.

## Local redeploy and restore rehearsal

`cd platform/backend && node scripts/restore-rehearsal.mjs` runs the Week 12 rehearsal on a new
throwaway SQLite file, stops the server abruptly and starts it again (a stand-in for a redeploy), takes
an online backup, starts a second server on the copy and checks sign-in, the released grade, the
submission and the Canvas import file on both. It also checks that invite links use `PUBLIC_URL`.
Everything is fictional and the files are deleted at the end.

This runs on one computer. It does not replace the hosted rehearsal in `LAUNCH.md`: a real host,
its persistent disk or database, its backups and its restore time still need checking there.

Measured on 20 December 2026 (Windows, Node 24): server start 0.3 to 0.4 s, restart after an abrupt
stop 0.3 s with nothing lost, online backup 13 ms, whole rehearsal 3.1 s.

During this rehearsal the server logs two "another classroom server is using this database" warnings.
Both are expected: the restart comes within seconds of the abrupt stop, so the dead server's heartbeat
is still fresh, and the restored copy carries the original server's heartbeat. On a real restore the
warning stops once the old heartbeat is older than the lease timeout (see BACKEND.md).

To test the staff pages late in the term, fill a new disposable SQLite file with a fictional 14-week class, then start a server on it and measure. From `platform/backend`: `node scripts/seed-term.mjs --fresh --db data-scale/scale.db` (600 students, 6 sections, 3 TAs, about 7,000 submissions), then `CLASS_STORE=sqlite CLASS_DB=data-scale/scale.db PORT=8822 node classroom/server.js` and `node scripts/measure-staff.mjs http://localhost:8822`. The seed script refuses to run without `--fresh`, on a file that already exists, or on a hosted database. Delete the file when you are done. `test/staff-scale.test.js` runs the same seed on a smaller class.
