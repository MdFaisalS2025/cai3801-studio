# Roadmap

Goal: main development done by **20 December 2026**, then 2 to 3 weeks of testing and bug fixes
before the spring offering. Team meetings are Saturdays at 10 a.m.

## Done after the 28 November meeting

| What the meeting asked for | Where it is now |
|---|---|
| Any AI provider, not just Gemini; pick a provider, then a model from a list | Account: Gemini, OpenAI, Claude, OpenRouter, Groq and xAI Grok. Keys stay in the browser. |
| Students' names must match Canvas | Join page asks for the name exactly as in Canvas. |
| Consent before prompts are saved | Join page asks yes or no; students can change it on Account. If no, the server doesn't store their prompt text. The tutor shows whether prompts are saved. |
| Tutor for course questions only | Said on the join page, the account page and under the tutor's name. |
| AI-use rule for each assignment, set by the instructor | Course plan: AI rule, points, tries, tutor prompt limit and a note for every activity. Students see them on every activity. |
| Limit tutor prompts for an assignment ("only 3 prompts") | Course plan, per assignment. The reader shows how many are left; only answered prompts count. |
| How many tries on a question | Course plan, per quick check (1 to 5). |
| Clear order: learn, test yourself, then the assignment | Each week labels the steps Learn, Test yourself, Assignment, Reflect, with filters. |
| Reading timer that is easy to see, counts only real activity | Sticky timer on each reading (green while counting, red when paused), time per section, the week's goal, and a timer in the reader's top bar. Pauses after a minute without scrolling, moving or typing. |
| Participation points, explained openly | Each week: reading time, quick check and reflection. Rules are set in Course plan and shown to students under Help. On the student home page, staff roster and exports. |
| Class standing (gamification) | Student home and top bar: Top 10%, Top 25%, Top half, Lower half or Bottom 20%. Only shown when a class has 5 or more students. |
| Tutor only answered about the open reading | It now favours the whole week's readings, knows the week's plan and AI rules, and gives a clearly labelled general answer when the readings don't cover a course-related question. |
| Tableau lab: steps in the tool, then a question only a finished worksheet can answer | Guided lab on assignments: steps checklist, an answer check (the answer stays on the server), and a link to the work. |
| Screenshots would fill the database | Labs ask for a link (Tableau Public, OneDrive, Google Drive) instead of an upload. |
| Grades into Canvas | "Canvas import file" on Roster & invitations, matched on SIS Login ID. Direct Canvas integration still needs USF IT approval. |
| AI grading help for TAs | Works with whichever AI key the TA connected. TAs approve every score. |
| Course sequence (Dr. Uddin) | 14 weeks in the new order; 5 new draft readings marked "Draft". See `CONTENT-GUIDE.md`. |
| A look that is less "AI template", more memorable for students | Graph-paper notebook theme in USF green with a lime highlighter. Dot, a data point with eyes, is the mascot. The home page shows each student's own progress line across the 14 weeks. The App Builder is a workbench: test lights, Dot as a coach, the app in a browser frame. Theme notes are at the top of the "Theme" block in `studio.src.html`. |
| Discussion at 500+ students (Sasank) | New Discussion page: groups of up to 7 per section, post first in your own words, then reply to 2 classmates. Text only, so it stays inside the free database. Staff see who took part; faculty set the weekly question. |
| Faculty can't change content without code (Azimjon) | Course plan: "Edit the wording students see" changes any activity's title, task text and the quick-check question. New weeks and new readings still need code (see CONTENT-GUIDE.md). |
| Security review fixes | Reading time can't grow faster than the clock; answer-check tries are counted on the server; saying no to saved prompts deletes the ones saved before. |
| Audit of 29 November: Discount Desk said "done" before the TA had it | The lab's last step has Submit to TA, with Draft saved, Submitting and Submitted to TA. The lab counts as done only once the server has it, and it shows in the TA queue. The download stays for the standalone lab. |
| Audit: dashboards claimed trends with no data | Faculty prompt trend shows how many prompts each side has and says rose, fell or stayed flat; with no prompts it says so. Skills with no work say "Not assessed yet" and name the weeks they come from. |
| Audit: prompt wording ignored the student's choice | My prompting and Help follow the student's save-prompts choice, and say separately what the AI provider receives. "Prompt score" is now "prompt checklist". |
| Audit: week labels disagreed | App Builder labels come from the lesson (Captions week 5, Reconciler week 6, Forecast week 8). The reader takes the week from the Studio; on its own it shows the unit you're reading. Checks and reflections are counted separately. |
| Audit: lab details | The policy line uses the same rule that decides the outcome (near-match names escalate). Both charts have a "See the numbers" table for keyboard and touch. Phones show "All 7 steps" instead of a rail running off screen. Same fonts as the Studio. |
| Audit: copy and layout | Join page explains name and email separately; distinct page titles; Practice grouped by Check evidence, Test an AI workflow, Explain a decision; App Builder test lights named and openable; Grades show Draft, Waiting for review, Released with times; Discussion shows your week and group; Course plan rows are compact with labelled participation fields; Features is staff-only; blueprint contents fold on phones. |
| Audit: one interaction that explains the course | The demo opens with "Make one call": three discount requests, a policy, a confident AI suggestion. You decide, then see the profit and why. No AI key needed. |
| Systems thinking as a skill | Added to the skills map and to the weeks that build it. |

## Open: pick one, put your name on it

| Feature | Owner | Notes |
|---|---|---|
| Discount Decision Replay (from Google's ML Crash Course threshold exercise) | | Predict, move the cap and a labelled retention assumption, compare profit and requests sent to review, pin two scenarios and explain which to recommend. |
| One playable example inside each key reading (Elements of AI style) | | Reconciliation: toggle a duplicated export and see which totals change. Forecasting: pick between two VP statements and check which the range supports. |
| Desk Tutor coaching flow (CS50 style) | | Commit to an answer, get a hint tied to the reading, then a fresh example to check transfer. Prewritten questions when there's no AI key. |
| App Builder regression lab (Hugging Face Agents Course style) | | Run version 1 of a workflow, change one rule, rerun the same cases, show what improved and what regressed. Feeds the capstone evidence summary. |
| Grading queue as one work surface | | Submission, rubric and feedback visible together; what needs attention today before long-term trends. |
| Bring "Make one call" into three weeks | | Reconcile a number (week 5), interpret a forecast (week 8), supervise an agent (week 12), same format each time. |
| Resolve content flags before the pilot | Dr. Uddin + topic owners | Five Draft readings, source checks, forecast tolerances, and products that already break even at the maximum cap (see PROFESSOR-REVIEW.md). |
| Write the content for your 2 topics | everyone | See `CONTENT-GUIDE.md`. Replace demo assignments with real ones. |
| Hint ladder improvements | | Make hints more step-by-step for weak students. |
| Stanford-style build lab: worked example first, then students build, with a test checklist | | Start from the App Builder. Points by checks passed. |
| Full content editor | | Add or reorder weeks and write readings in the browser. Wording edits already work in Course plan. Big job. |
| Discussion points | | Count "posted + 2 replies" toward participation if Dr. Uddin wants it. The data is already there. |
| Class standing extras | | Weekly badges or streaks tied to participation. Keep it kind: no public leaderboard. |
| Agentic AI for one business function (marketing, operations, supply chain, management) | | A second agent lab in week 11. |
| Week 3: three prompt patterns | | Direct, ask-me-first and with-examples prompts on the same table, then one unseen row. Prepared replies when no AI is connected. |
| Week 8: forecast workbook | | Monthly rows in Excel or Sheets, commit to a baseline, then reveal the actuals. An optional Python notebook with the same data and question. |
| Dana pushes back in the Client Meeting | | She asks for the source, another option and a stop rule. Scripted, so it works without AI. Then a Study Pod debrief with buyer, analyst and manager roles. |
| Canvas integration (LTI) | | Only if USF IT approves. Ask Dr. Uddin. |
| Share Stanford course screenshots | Faisal | Reference for the build lab. |
| UX: Account connection states | | Sections are in place. Left: show which features work without a key, and clear Checking / Connected / Couldn't connect states. |
| UX: Desk Tutor labels and context | | Open tutor / Close tutor; "Search course materials" in search mode; show the reading, its AI rule and prompts left; keep the place after a citation. |
| UX: My Notes by week | | Group notes by week, "Jump to passage", a keyboard Add note button. |
| UX: Discussion checklist | | Open on the current week; "Your post" and "Replies 0 of 2"; say when group replies become visible; moderation dialog shows the post and "Remove post". |
| UX: Discount Desk contents panel | | "All 7 steps" opens Current / Complete / locked steps; preview a backup before restoring. |
| UX: Course plan preview | | Weeks now save on their own with an unsaved-changes warning. Left: Preview as student. |
| UX: Roster row actions | | Tabs are in place. Left: delete and disable in a row menu with named confirm dialogs, and a stacked roster table on phones. |
| UX: TA review surface | | Evidence, rubric and feedback on one screen; Save draft / Send to faculty / Release kept separate; routed grades show why and who acts next. |
| Case-file finale: an escape-room week | | Week 7 or 14: a timed breakout where each lock is a practice item from earlier weeks (control total, MASE, cap, injection). Evidence is promising but thin; pilot with one section. |
| Audio recap per week | | A 3-minute podcast-style recap of each reading (NotebookLM or a script read by the team), linked from the week. Check accessibility: transcript on the page. |
| Dana role play | | Let students brief Dana live in the client-meeting tool at the end of Weeks 8, 11 and 14, with the brief as the scenario. |
| UX: Reviewer tour as a panel | | Back / Next / Exit instead of stacked overlays; demo-only controls out of classroom menus. |

## Ground rules for features

- Free for students. Keys stay in the browser.
- Works for 600 students on the free database (Turso). No file uploads; use links.
- Every rule that affects a grade is shown to students in plain words.
