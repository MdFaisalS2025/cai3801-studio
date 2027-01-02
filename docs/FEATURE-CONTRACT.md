# Feature contract

How the Spring 2027 features fit together. Read this before you change a feature file.

## Fixed rules

- Canvas holds submissions and grades when a class uses `gradebook: 'canvas'`. The Studio exports effort credit as a file.
- No student sees another student's activity, entry, name or rank. No total describes fewer than `minCell` people.
- Chat text stays in the student's browser. The server never stores or logs it.
- Credit is for effort. Right or wrong never changes credit. XP, badges and the weekly streak stay private and ungraded.
- AI never decides credit, scores, deals or approvals. Every feature works with AI off.
- Text is short and plain. US spelling. No em dashes. USF colors through the existing CSS variables.
- Every screen works by keyboard, at 320 px, in light and dark mode, and with reduced motion.
- Only fictional data in the repository. No keys, rosters or private questions.

## Where things live

| Part | File |
|---|---|
| Class settings | `platform/backend/classroom/settings.js`. Read them with `settingsOf(cls)` |
| Server features | One module each in `platform/backend/classroom/`, registered in `modules.js` with `register(api, ctx)` |
| Pages for features | `studio-moves.js`, `studio-progress.js`, `studio-caseload.js`, `studio-moments.js`, `studio-evidence.js`, `studio-settings.js` (the faculty Class settings page). `studio-canvas.js` changes the student and staff screens when `gradebook` is `canvas` |
| Week content | `content/weeks/NN/week.js`, `items.js`, `moves.js` (NN is 01 to 14) |
| Competencies | `core/competencies.js` |
| Private questions, keys and staff examples | Uploaded by faculty to the `bank` collection. Local copies go in `platform/backend/data/bank/`, which git ignores |

`ctx` holds: `store, env, llm, logger, clock, auth, staff, HttpError, bad, str, newId, rateLimiter, withLock, classOf, sameClass, editUser, publicUser, settingsOf, weekOf, snapshot, dropSnap, inMySections, taSections, sendCsv, sendJson, notes, hashPassword, passwordProblem, claimEmail, startSession, siteDir, bootParts, editClass, whileActive, dueAt, today, zone, oneLine, realDate, later, onErase, scopeFor, staffRoute, courseTz, publicClass, releaseEmail`. A module may add to `ctx` for later modules. `ctx.bootParts.push(async (user, cls) => ({ key: value }))` adds data to the page a person is served.

In the page: `addView(...)` adds a page (for students, `menu:"practice"` or another group id from `SMENU` in `studio-ux.js` lists it with that group's pages, and without it the page gets its own menu line), `addSlot(...)` puts a card on an existing page, and `window.CLS` (`user, role, cls, features, boot, call, post, get, allowView, choose, reload`) exists only in a real class. In the open demo `window.CLS` is undefined and features use the sample data in the week files.

## Settings

See the comments in `settings.js`. A new setting also needs an entry in `studio-settings.js` (a test compares the two). A class without a setting behaves as it did before the setting existed.

## Records

Every record has `classId`. Records about one student have `userId`, or `sisLoginId` before the student has an account.

| Collection | Key | Fields |
|---|---|---|
| `roster` | `{classId}:{sisLoginId}` | name, canvasId, sisUserId, sisLoginId, section, status `active`/`dropped`, userId or null, importedAt, from `[{ course, name, section }]`: the Canvas sections the student came from. Rows that share a `course` came in one Canvas course's file, and a file changes only those rows (`coursesOf` in `roster.js`). Rows from before this field have none, and faculty are asked before one is dropped |
| `tagroups` | id | name, ownerTaId, cover `{taId, from, until, by}` or null, rev |
| `tamembers` | `{classId}:{sisLoginId}` | groupId, comfort 1 to 3 or null, active, userId or null, assignedAt |
| `groupevents`, `accesslog` | id | add only |
| `accessrepeats` | `accesslog` row id | classId, staffId, n, lastAt: repeats of the same list view within 10 minutes |
| `answers` | `{userId}:{itemId}:{stage}:{attempt}` | v, week, comp, move, response, correct true/false/null, at, sendId, seq, wk (course week it was answered in), and marks for the summary: first, counts, done, late, ai, completes. stage is `before`, `after` or `only` |
| `creditfixes` | `{userId}:{n}` | week, credited true/false/null, reason, by, at. Add only |
| `progress` | `{userId}` | running summary rebuilt from `answers`: `{ seq, n (answers counted), items: {itemId: {week, move, comp, before, tries, at, done, first, wk, ai, own}}, weeks: {w: {judge, design, say, stretch, credited, at, late, startedAt, answered, right, earned, fix}} }`. The four moves are true or false, `answered` and `right` count first tries. A week with no answers has no entry. `credited` here is from the last save, so ask `ctx.creditFor` when it must be exact |
| `bank` | `{classId}:{itemId}` | v, kind, week, data |
| `contactlists` | `{groupId}:w{n}` | groupId, week, list `[{sisLoginId, userId, reasons: [{code, text}], order, added, removed: {reason, at}, snoozeUntil}]`, waiting `[{sisLoginId, userId}]` (qualified but did not fit). `userId` is null for a student with no account |
| `contacts` | id | sisLoginId, userId, groupId, taId, week, contactedAt, how, repliedAt, outcome, note, originalNote, withdrawn `{by, at}` (kept, not counted, seen by its author and faculty). Contacts and list rows also keep updatedBy, updatedAt and changes `[{field, from, by, at}]` |
| `pulse` | `{userId}:w{n}` and `{userId}:w{n}:contact` | Two kinds of record that never mix. The first holds the check-in answers (clear, explain): no staff page, list or export may show one, only the closed week's total. The second is `{ classId, userId, week, help: true }`, the student asking their TA to contact them, which the contact list shows with their name |
| `weektotals` | `{classId}:w{n}:{kind}` | A closed week's totals in bands (`week-totals.js`). Written once and never worked out again, so nobody can compare before and after one person's answer |
| `commonideas` | `{classId}:w{n}` | until, few, list `[{userId}]`: whose "Stretch it" idea was a common one, worked out once after the week closes (`ideas.js`). Only while `commonIdea` is on. In no export and on no staff page |
| `improve` | `{userId}:w{n}` | Repair one skill (`improve.js`, rules in `core/improve-core.js`): skill, itemId, tries, right true/false/null, text (their own rule), at. Weeks 4, 9 and 12: note `{hard, next}`. For the student only: on no staff page and not in the class export. Never touches answers, progress or credit |
| `ledger` | `{userId}:w{n}` | who, number, cost, risk, sure `guess`/`some`/`tested`, at. For the student only |
| `markdone` | `{groupId}:w{n}` | groupId, week, by, at: a TA ticked this group's work as marked in Canvas |
| `goals` | `{classId}:w{n}` | day, course and groups `{n, band, base}`, opened. Worked out once a day; a band moves only when at least 3 people's work has changed. Not in any export |
| `momententries` | `{momentId}:{userId}` | week, data |
| `canvasdata` | `{classId}:{kind}` | imported column IDs, missing work, lab outcomes. Missing work is one record for each Canvas course (`missing-{course}`, `missing: true`), or `missing` when the course is not known. `ctx.missingWork` joins them |
| `packs` | `{classId}:w{n}` | title, points, items, reads, editedBy, signed `{by, at}` or null, rev. Students get signed packs only, and any edit sets signed to null |
| `changes` | `{classId}:w{n}` | text, by, at, rev: one change to the course each week |
| `topiccodes`, `topickeys` | `{classId}:w{n}:{topic}:{code}`, `{classId}:w{n}` | Count each student once per tutor topic. Deleted when the week closes |
| `doublemarks` | id | |
| `assessmentCohorts` | `{classId}` | cohortVersion, formId, frozenAt: the test version this class uses. Made once |
| `assessmentAttempts`, `assessmentFinals` | one per student and occasion (`week1`, `week14`) | The saved draft, and the finished test. A finished test never changes. Both are off unless `ASSESSMENT_DRAFTS_ENABLED=1` |

## Shared functions other modules may rely on

- `ctx.scopeFor(user)` returns `{ all, userIds: Set, logins: Set, groupIds, basis, has(userId) }`. The sets are empty when `all` is true, so check with `has()`. `ctx.staffRoute(method, path, { action, roles, student, kind }, handler)` adds a staff route that checks role, training date and scope and writes the access log. For a rule about the record itself, pass `check: async (req) => an error or null`: it runs once the student is in scope, and a refusal is logged as refused. The handler gets `req.scope`, and `req.needStudent(userId)` refuses a student outside it. A `:uid` or `:userId` in the path is checked by itself. A test fails on any staff route added another way. `features.groups` changes only through `POST /class/features`, which answers 409 until the groups are fixed, each has a TA and every enrolled student is in one. Added by `scope.js`, called from `groups.js` or earlier.
- `ctx.editClass(id, fn)` is the only way to change a class record. `fn` changes the fresh record under a lock; if it throws, nothing is saved. Returns the saved record.
- `ctx.eraseRoster(user)` is the part of deleting an account that covers `roster`, `tamembers`, `groupevents` and account links.
- The class server takes the large scripts and styles out of the built `studio.html` and serves them as files (`page-files.js`). Student files come from the page after `student-page.js` and may be kept for a year; every other file is for staff, is checked on each request and holds answer keys. Anything about a person belongs in `CAI_BOOT` or an API route, never in those files. Keep the blocks in `studio.src.html` as plain `<script>` and `<style>` tags: with attributes, the page goes out whole again and the server log says so.
- After a write that changes what staff see, call `ctx.patchSnap(classId, { progress })` for one student's progress record or `{ sub }` for one submission. It updates that row in the kept class view. Use `ctx.dropSnap(classId)` for anything else (people, groups, settings): the whole class is then read again, about 10,000 rows late in the term, so never call it from something every student does.
- `ctx.aiRun({ user, cls, task, system, messages, json, maxTokens, allowed, read })` is the only way to call the course's model. It applies every limit and counts the call. A route that reads the text itself first (a safety check, taking out names) checks the size, then calls `ctx.aiTurn(user)` for the per-minute limit, and passes `turn: true` to `aiRun` so the turn isn't counted twice. Any pattern that runs on typed or uploaded text needs a growth test (`tests/growth.js`): a slow one stops the server for everyone. `ctx.aiMissing` lists the settings the course AI still needs; it is off until that list is empty. Every box whose text goes to an AI calls `helpFirst(text)` on the page first (`core/safety.js`). Added by `ai-gateway.js`. New student-facing AI is a named task in `ai-tasks.js`, called on the page with `task` and `fields`.
- `ctx.dueAt(cls, week)` returns a time in milliseconds: 11:59:59.999 pm in the course time zone, on the date faculty set for that week or else the week's last day. It is null if the class has no real start date. Call `ctx.dropSnap(classId)` after a write, not before it. `ctx.weekOf(cls, date?)` and `ctx.today()` (YYYY-MM-DD) use the same zone, `ctx.zone`.
- `ctx.whileActive(userId, fn)` wraps every write to a student's records. `fn` gets a fresh copy of the account. It answers 401 if the account is off, and a deletion waits for it.
- `ctx.onErase.push(async function name(user) {})` (also `ctx.eraseHooks`, the same list) takes one person out of records the general loop can't handle. It may return `{ collection: count }`. It runs when an account is deleted, after it is turned off and before its records go. If it throws, the deletion is reported as unfinished, names the part, and can be run again.
- `ctx.bootParts` functions should have a name. If one fails, the page still loads and its name is in `CAI_BOOT.bootErrors`.
- `store.putIf(coll, id, doc, rev)` saves only over the revision you read (0 for none) and stores `rev + 1`. `store.putMany(coll, docs)` saves many docs at once.
- A new collection goes in `collections.js`; a test fails until it does. A row with `by` is erased by that ctx function, not by the general loop. Downloads, exports and deletion follow that list. A student's file never holds a field named `staffNote`, `taNote` or `answerKey`; use those names for such things.
- A new `logEvent` object or verb in the page goes in `classroom/events.js`, or the server drops it.
- `ctx.bankItem(classId, id)` returns a private item or null. `ctx.bankList(classId, { week, kind })` returns a list.
- `ctx.progressOf(userId)` returns the `progress` record. `ctx.creditFor(userId, week)` returns that week's moves and whether it is credited: `{ credited }` at least.
- `ctx.sweeps.push(async function name(cls) {})` runs once an hour for each class.
- Totals about people that anyone may look at twice go through `weekTotals(ctx)` in `week-totals.js`.
- `ctx.marksOf(userId, cls)` returns the student's "Caught it" marks, worked out from `progress`. Nothing else is stored.
- `ctx.missingWork(classId)` returns `{ at, rows: [{ userId, sisLoginId, canvasId, sisUserId, week, title }] }` from the latest missing-work file of each Canvas course. An upload also calls `ctx.addMissing(cls)` (`caseload.js`), which adds it to this week's contact lists. `userId` is null for a student who has not joined. Added by `canvas-files.js`.
- `ctx.outcomeSnapshots(classId)` returns `[{ week, at, rows }]`, one saved copy of Learning Mastery for each week. Added by `canvas-files.js`.
- Class activities (`moments.js`, rules in `core/moments-core.js`). `momentstate` `{classId}:wNN` holds `{ week, status, until, released, everyone, tas, results }`. In weeks 3 and 11 staff can start a second vote while the activity is open (`round: 2`). A vote entry then holds `option` (the first vote, never changed) and `again` (the second). No count of either is sent before release, and released results are rounded shares per round. If fewer than 5 people differ between the rounds, the second is not shown on its own. The online version has one vote. Entry ids start with the week, so a week is read with `find(..., { prefix })` and not the whole term. One flag, `released`, decides whether any view may show an answer, reveal, debrief or class result. `momententries` keeps what the student sent and, for the contest, a phrase for each try. Exact scores are worked out after release and never stored, because the entry is in the student's own download. `ctx.momentPieces(userId)` returns what one student wrote in activities, `[{ week, kind, text, at }]`, for that student's own portfolio. `CLASS_BANK_DIR` names a folder of `week-NN.json` private files for local use.
- `CLS.wrapHelp(fn)` on the page changes the Help text: `fn` gets the HTML and returns it.

## Week files

`week.js`: `{ week, topic, lesson, mission, skills: { critical, design, communication, creativity }, rubric, requiredMoves }`.

`week.js` also has `value: { who, number, cost, risk }`, `focus` (the main topic competency, and one more at most) and `topicRow` (the fifth rubric row). `repair.js` holds four exercises for weeks 5, 6, 7, 8, 10, 11 and 13. `plan.js` is the class plan. Both hold answers, so `student-page.js` takes them out of a student's page. The build stops when a week lacks any of these.

`items.js`: an array of practice items in the shape `studio-lessons.js` uses, plus `id`, `v`, `was` (the old position key), `comp`, `move`, `measured` and `hint`.

`moves.js`:

```js
module.exports = {
  week: 7,
  design: { task: "", fields: { user: "", decision: "", fail: "", approver: "" }, checks: ["", ""], example: { user: "", decision: "", fail: "", approver: "" } },
  say: { reader: "Dana Reyes", prompt: "", checks: ["", "", ""], example: "" },
  boss: null, // or { title, prompt, checks, example, client: { name, role, opening, facts: [{ id, ask: ["words"], answer }], pushback: [""], closing } }
  stretch: { problem: "", limit: "", sample: "", technique: { name: "", how: "", example: "" } }, // sample is the open demo's AI idea. A class uses the private one
  story: { act: 2, title: "", text: "" },
  moment: { type: "flaws|vote|contest|brief|teach|bot|portfolio|call", title: "", minutes: 15, steps: [""], online: "", backup: "", data: {} },
  matched: null, // or one question without AI: { q, o, a, w, comp }. Class versions use the private one
  hints: { "w07-item-id": "" }
};
```

## Private bank files

`platform/backend/data/bank/week-NN.json`: `{ "week": 7, "entries": [{ "id", "v", "kind", "week", "data" }] }`. Kinds and their `data`:

- `item`: a practice item in the same shape as `items.js`, with its key.
- `stretch`: `{ "idea": "about 40 words" }`.
- `flaws`: `{ title, intro, source, segments: [{ id, text, flaw: null | { why, fix } }], checklist: [""] }`.
- `vote`: `{ title, prompt, options: [{ id, text, reveal }], debrief }`.
- `contest`: `{ title, train: [{ period, value }], answers: [number], baseline: [number], tries }`.
- `matched`: one question with its key.

A small fictional bank for tests is in `platform/backend/test/fixtures/bank/`.

## Before you hand work over

1. Write tests first for rules that protect students, credit or privacy.
2. Run `node build-site.js`, then the site tests and the server tests. They can run at the same time.
3. Open the changed screens in a browser as each role.

## Answers API

Item ids are those in `core/item-index.js`, plus up to six per week: `wNN-creative` and `wNN-matched` (private bank, marked), `wNN-own` (the instructor's own quick check, marked), and `wNN-design`, `wNN-say` and `wNN-stretch` (written, never marked). Responses to marked items are listed at the top of `core/item-mark.js`. The rules are in `classroom/credit.js` and the routes in `classroom/answers.js`. Classes without `serverMarking` get 404.

| Call | Body | Answer |
|---|---|---|
| `GET /me/weeks/:n` | | `{ week, now, opensAt, dueAt, open, late, ended, required, items: [view], written: { design, say, stretch }, notOpened, moves, credited, corrected }` |
| `POST /me/answers` | `{ itemId, stage, response, sendId }` | `{ answer, view, moves, credited }` |
| `GET /me/progress` | | `{ lines: [{ id, name, answered, right, lastWeek, shown }], weeks: [{ week, required, moves, credited, late, corrected }], ai: { caught, missed, trusted, doubted }, ended }` (`ended`: week 14 is over, so nothing more counts) |
| `GET /students/:uid/credit?week=n` (faculty) | | `{ week, required, moves, credited, late, corrected, at, changes: [{ credited, reason, by, at }] }` |
| `POST /students/:uid/credit` (faculty) | `{ week, credited: true, false or null, reason }` | the same. `null` goes back to the rule |

**Week.** `now`, `opensAt` and `dueAt` are milliseconds. `required` lists the moves, and is empty before `firstWeek`. A week that is not open has no items and `written: null`; faculty can look early. `notOpened` lists private items that are missing. They are not needed for credit. `ended` is true two weeks after the week 14 deadline. After that nothing is accepted. A class with no real start date has `opensAt`, `dueAt` and `credited` null: week 1 is open, nothing is late, the class doesn't end, and credit is decided once there is a date.

**View.** `{ id, v, week, comp, move, item, attempts, left, done, locked, hint, ai, reveal, late }`, plus `rule` on written items.
- `item` never has a key. Written items are `{ k: "design", task, fields, checks }`, `{ k: "say", reader, prompt, checks }` (with `boss: true` and `title` in boss weeks) and `{ k: "stretch", problem, limit }`.
- `attempts` is a list of `{ stage, attempt, response, correct, detail, at }`. Until the item is done, `detail` is empty and `correct` on a `before` answer is null.
- `reveal` is sent once the item is done. For design and say it is `{ example }`. For stretch it is null.

**Stages.**

| Kind | Stages | Notes |
|---|---|---|
| call, pack, eval | one `before`, then one `after` | `before` is locked, then `ai` is sent. pack: `{ sel }` gives `{ ok, say, fb }`. eval: `{ sort }` gives `{ cases }`. The server uses its locked copy with `after`. No hint |
| other marked items | `only`, up to 3 tries | One hint after the first wrong try. teach needs `{ pick, text }` each time |
| stretch | `before` `{ ideas: ["", "", ""] }` (also saved as `own`, one text), then `after` `{ better, ground, ai: "kept", "changed" or "rejected", why }` | `ai` is `{ idea, technique }`. With no idea in the bank, the three ideas alone finish the move |
| design `{ fields }`, say `{ text, checks }`, prompt `{ text }` | `only`, up to 30 saves | Done after the first save. The first save decides credit. No changes after the deadline |

**Written answers** need enough different words with a letter in them: prompt 12, teach 8, design 15 with all four boxes filled, say 20, stretch 3 for each of three different ideas, 8 for the pushed idea, 3 for what ties it to the business and 5 for the reason. Anything less is refused with the rule in words, and nothing is saved.

**Credit.** Each entry in `moves` is `{ done, need, have }`. `credited` is true when every required move is done by `dueAt` plus 15 minutes, or when faculty said so. Right or wrong never matters. Credit once earned stays. In time, it is marked on the answer that finished the week (`completes`). `ctx.keepCredit(cls, { weeks })` puts the same mark on work a moved due date brought in time. It runs before and after due dates, the term start or the break change, before a private file is uploaded or a quick check changes, and when a credit file is made. So dates moved earlier take no credit away. A correction by faculty always wins. A mark is part of the answer, so it survives a rebuild and is erased with the account. Raising `firstWeek` still takes a week out of credit for everyone. Turning `serverMarking` on saves `markedFrom` (the week) on the class: participation points for practice up to that week stay, and weekly credit never uses them. Late work is saved and never credited by itself.

**Progress.** `right` and `lastWeek` are shares from 0 to 1, or null below 10 answers. They use the student's own first tries, weighted 0.85 for each week back.

**Errors** are `{ error, message }`. A 409 `locked`, `finished`, `closed` or `not_opened` also has `view`. The same `sendId` always returns the first result, also after the deadline.

- In the open demo the same calls are answered in the page from `MARK` and `MOVES`, through `answersApi()` in `studio-moves.js`.
- Server functions: `ctx.recordAnswer(user, body)`, `ctx.weekView(user, week)`, `ctx.progressOf(userId)`, `ctx.creditFor(userId, week)`, which returns `{ week, required, moves, credited, late, corrected, at }`, and `ctx.rebuildProgress(userId)`.
- With `serverMarking` a student's page comes from `studentPage()` in `classroom/student-page.js`: `LSETS[w]` is `[]`, `PRACTICE` is `{}`, `MOVES[w]` is only `{ story: { act, title, text }, boss: { title, prompt, checks, client } or null, moment: { type, title, minutes, steps, online, data } }` (`data` is `{}` for votes, planted errors and the contest, which come from the server), and reading checks that repeat a marked question are gone. A screen that needs more of a week file must get it from the server.
- One exception: five activities run in the page, are ungraded, and keep their script there. They are weeks 1 (`call`, with its answer and the AI's pick), 6 (`teach`), 10 (`tournament`), 12 (`bot`) and 13 (`portfolio`). A test in `student-page.test.js` holds this list, and checks that no marked item shares their text.
- `ctx.bankGaps(cls)` lists what the private files lack, by week: `[{ week, missing, activity }]`. Faculty get it as `bankGaps` in the page, in `GET /bank` as `gaps`, and as `notReady` on the activity. Students see "This activity isn't ready yet."
- The student's page gets `practice: { [week]: { done, score } }` in its boot data. The server drops browser events that claim practice.

## Rubric versions and term evidence

- With `metRubric` on, new `wN-build` work gets rubric version 4: four rows, met (1) or not met (0). `rubricStamp(key, met)` returns what to store. The submission and its `subver` copy keep the rows word for word in `rubric`. Read rows only with `rubricFor(sub)`. Versions 1 to 3 never read a stored `rubric`.
- `evidence.js` holds the routes and `evidence-math.js` the sums and the small-group rules. `test-results.js` reads the week 1 and 14 files, for the page and for `scripts/analyze-tests.mjs`.
- `doublemarks`: `{ classId, userId, subId, ver, week, code, source, rubric, first, second, settled, to, cross, drawnAt, drawnBy, rev }`. It holds marks and never the student's work. The second marker is blind by rule: until their mark is saved, nothing the server sends them has the first one (queue, `/subs/:id`, snapshot, exports, student page). Grading, sign-off and the AI pass answer 409 `second_marker`, and so does the Canvas import file, because a file with a grade missing looks complete. A new route that sends marks to staff must ask `ctx.blindFor(user)` (`sub(s)`, `week(userId, week)`, `piece(p)`) and send `blindView(s)`. Canvas itself still shows the first mark. `cross` is true when faculty chose a marker who can't otherwise see that student; opening such a piece writes an `accesslog` row with basis `assigned`, and nothing opens if that fails.
- `changes`: `{classId}:report` holds `{ notes: { [competency]: text } }`, `{classId}:tests` holds the test totals only, and `{classId}:moves` the one comparison of four moves finished on time in weeks 4 and 5 against 6 to 8, stored after week 8 is due. Weekly notes are the rows with a `week`; filter by it when you read this collection.
- The term report uses weekly Canvas copies if there are any, and otherwise released version 4 grades. It never mixes them. A TA's marks go to faculty when 2 or more version 4 rows differ from the AI's (`SIGNOFF_RULE` has the words). Practice and labs are separate fields everywhere and are never added together.

| Call | Who | Answer |
|---|---|---|
| `GET /class/evidence/competencies`, `GET /students/:uid/competencies` | faculty, TAs in scope | 15 lines. `enough: false` when evidence is thin. `lab` is separate |
| `GET /class/evidence/report`, `POST /class/evidence/change`, `POST /class/evidence/tests` | faculty | term report, `moves` (`{ shown, why }` or rounded shares), one change made, week 1 and 14 totals |
| `GET /class/doublemarks`, `GET /class/doublemarks/:id`, `POST .../:id/mark` | faculty, assigned TA | the marker's own pieces. Faculty also get the full list |
| `POST /class/doublemarks/draw`, `.../:id/assign`, `/first`, `/settle`, `/remove` | faculty | |
| `GET /me/closing` | student | `{ open, total, mine: { calls, caught, trusted } }`. `total` is rounded, worked out once a day, and null under `minCell` people. There is one class total: `ctx.classTotal(cls)`, with the words in `EV_TOTAL`. `/me/moments/closing` uses it too |
