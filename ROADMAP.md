# Roadmap

Goal: main development done by **20 December 2026**, then 2 to 3 weeks of testing and bug fixes
before the spring offering. Team meetings are Saturdays at 10 a.m.

## Done after the 28 November meeting

| What the meeting asked for | Where it is now |
|---|---|
| Any AI provider, not just Gemini; pick a provider, then a model from a list | Account & AI key: Gemini, OpenAI, Claude, OpenRouter, Groq and xAI Grok. Keys stay in the browser. |
| Students' names must match Canvas | Join page asks for the name exactly as in Canvas. |
| Consent before prompts are saved | Join page asks yes or no; students can change it on Account & AI key. If no, the server doesn't store their prompt text. The tutor shows whether prompts are saved. |
| Tutor for course questions only | Said on the join page, the account page and under the tutor's name. |
| AI-use rule for each assignment, set by the instructor | Lesson planner: AI rule, points, tries, tutor prompt limit and a note for every activity. Students see them on every activity. |
| Limit tutor prompts for an assignment ("only 3 prompts") | Lesson planner, per assignment. The reader shows how many are left; only answered prompts count. |
| How many tries on a question | Lesson planner, per quick check (1 to 5). |
| Clear order: learn, test yourself, then the assignment | Each week labels the steps Learn, Test yourself, Assignment, Reflect, with filters. |
| Reading timer that is easy to see, counts only real activity | Sticky timer on each reading (green while counting, red when paused), time per section, the week's goal, and a timer in the reader's top bar. Pauses after a minute without scrolling, moving or typing. |
| Participation points, explained openly | Each week: reading time, quick check and reflection. Rules are set in the Lesson planner and shown to students under Help. On the student home page, staff roster and exports. |
| Class standing (gamification) | Student home and top bar: Top 10%, Top 25%, Top half, Lower half or Bottom 20%. Only shown when a class has 5 or more students. |
| Tutor only answered about the open reading | It now favours the whole week's readings, knows the week's plan and AI rules, and gives a clearly labelled general answer when the readings don't cover a course-related question. |
| Tableau lab: steps in the tool, then a question only a finished worksheet can answer | Guided lab on assignments: steps checklist, an answer check (the answer stays on the server), and a link to the work. |
| Screenshots would fill the database | Labs ask for a link (Tableau Public, OneDrive, Google Drive) instead of an upload. |
| Grades into Canvas | "Canvas import file" on Roster & access, matched on SIS Login ID. Direct Canvas integration still needs USF IT approval. |
| AI grading help for TAs | Works with whichever AI key the TA connected. TAs approve every score. |
| Course sequence (Dr. Uddin) | 14 weeks in the new order; 5 new draft readings marked "Draft". See `CONTENT-GUIDE.md`. |
| A look that is less "AI template", more memorable for students | Graph-paper notebook theme in USF green with a lime highlighter. Dot, a data point with eyes, is the mascot. The home page shows each student's own progress line across the 14 weeks. The App Builder is a workbench: test lights, Dot as a coach, the app in a browser frame. Theme notes are at the top of the "Theme" block in `studio.src.html`. |
| Discussion at 500+ students (Sasank) | New Discussion page: groups of up to 7 per section, post first in your own words, then reply to 2 classmates. Text only, so it stays inside the free database. Staff see who took part; faculty set the weekly question. |
| Faculty can't change content without code (Azimjon) | Lesson planner: "Edit the wording students see" changes any activity's title, task text and the quick-check question. New weeks and new readings still need code (see CONTENT-GUIDE.md). |
| Security review fixes | Reading time can't grow faster than the clock; answer-check tries are counted on the server; saying no to saved prompts deletes the ones saved before. |
| Systems thinking as a skill | Added to the skills map and to the weeks that build it. |

## Open: pick one, put your name on it

| Feature | Owner | Notes |
|---|---|---|
| Write the content for your 2 topics | everyone | See `CONTENT-GUIDE.md`. Replace demo assignments with real ones. |
| Hint ladder improvements | | Make hints more step-by-step for weak students. |
| Stanford-style build lab: worked example first, then students build, with a test checklist | | Start from the App Builder. Points by checks passed. |
| Full content editor | | Add or reorder weeks and write readings in the browser. Wording edits already work in the Lesson planner. Big job. |
| Discussion points | | Count "posted + 2 replies" toward participation if Dr. Uddin wants it. The data is already there. |
| Class standing extras | | Weekly badges or streaks tied to participation. Keep it kind: no public leaderboard. |
| Agentic AI for one business function (marketing, operations, supply chain, management) | | A second agent lab in week 13. |
| Canvas integration (LTI) | | Only if USF IT approves. Ask Dr. Uddin. |
| Share Stanford course screenshots | Faisal | Reference for the build lab. |

## Ground rules for features

- Free for students. Keys stay in the browser.
- Works for 600 students on the free database (Turso). No file uploads; use links.
- Every rule that affects a grade is shown to students in plain words.
