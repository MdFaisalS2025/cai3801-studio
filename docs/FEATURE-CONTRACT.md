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

In the page: `addView(...)` adds a page, `addSlot(...)` puts a card on an existing page, and `window.CLS` (`user, role, cls, features, boot, call, post, get, allowView, choose, reload`) exists only in a real class. In the open demo `window.CLS` is undefined and features use the sample data in the week files.

## Settings

See the comments in `settings.js`. A new setting also needs an entry in `studio-settings.js` (a test compares the two). A class without a setting behaves as it did before the setting existed.

## Records

Every record has `classId`. Records about one student have `userId`, or `sisLoginId` before the student has an account.

| Collection | Key | Fields |
|---|---|---|
| `roster` | `{classId}:{sisLoginId}` | name, canvasId, sisUserId, sisLoginId, section, status `active`/`dropped`, userId or null, importedAt |
| `tagroups` | id | name, ownerTaId, cover `{taId, from, until, by}` or null, rev |
| `tamembers` | `{classId}:{sisLoginId}` | groupId, comfort 1 to 3 or null, active, userId or null, assignedAt |
| `groupevents`, `accesslog` | id | add only |
| `accessrepeats` | `accesslog` row id | classId, staffId, n, lastAt: repeats of the same list view within 10 minutes |
| `answers` | `{userId}:{itemId}:{stage}:{attempt}` | v, week, comp, move, response, correct true/false/null, at, sendId. stage is `before`, `after` or `only` |
| `progress` | `{userId}` | running summary rebuilt from `answers`: `{ items: {itemId: {...}}, weeks: {w: {judge, design, say, stretch, credited, at, startedAt}} }` |
| `bank` | `{classId}:{itemId}` | v, kind, week, data |
| `contactlists` | `{groupId}:w{n}` | groupId, week, list `[{sisLoginId, userId, reasons: [{code, text}], order, added, removed: {reason, at}, snoozeUntil}]`, waiting `[{sisLoginId, userId}]` (qualified but did not fit). `userId` is null for a student with no account |
| `contacts` | id | sisLoginId, userId, groupId, taId, week, contactedAt, how, repliedAt, outcome, note, originalNote. Contacts and list rows also keep updatedBy, updatedAt and changes `[{field, from, by, at}]` |
| `marks`, `pulse` | `{userId}:{itemId}`, `{userId}:w{n}` | The contact list reads `pulse` as `{ classId, userId, week, help: true }` when a student asks for help |
| `momententries` | `{momentId}:{userId}` | week, data |
| `canvasdata` | `{classId}:{kind}` | imported column IDs, missing work, lab outcomes |
| `packs`, `changes`, `doublemarks` | id | |

## Shared functions other modules may rely on

- `ctx.scopeFor(user)` returns `{ all, userIds: Set, logins: Set, groupIds, basis, has(userId) }`. The sets are empty when `all` is true, so check with `has()`. `ctx.staffRoute(method, path, { action, roles, student, kind }, handler)` adds a staff route that checks role, training date and scope and writes the access log. The handler gets `req.scope`, and `req.needStudent(userId)` refuses a student outside it. A `:uid` or `:userId` in the path is checked by itself. A test fails on any staff route added another way. `features.groups` changes only through `POST /class/features`, which answers 409 until the groups are fixed, each has a TA and every enrolled student is in one. Added by `scope.js`, called from `groups.js` or earlier.
- `ctx.editClass(id, fn)` is the only way to change a class record. `fn` changes the fresh record under a lock; if it throws, nothing is saved. Returns the saved record.
- `ctx.eraseRoster(user)` is the part of deleting an account that covers `roster`, `tamembers`, `groupevents` and account links.
- `ctx.aiRun({ user, cls, task, system, messages, json, maxTokens, allowed, read })` is the only way to call the course's model. It applies every limit and counts the call. Added by `ai-gateway.js`. New student-facing AI is a named task in `ai-tasks.js`, called on the page with `task` and `fields`.
- `ctx.dueAt(cls, week)` returns a time in milliseconds: 11:59:59.999 pm in the course time zone, on the date faculty set for that week or else the week's last day. It is null if the class has no real start date. Call `ctx.dropSnap(classId)` after a write, not before it. `ctx.weekOf(cls, date?)` and `ctx.today()` (YYYY-MM-DD) use the same zone, `ctx.zone`.
- `ctx.whileActive(userId, fn)` wraps every write to a student's records. `fn` gets a fresh copy of the account. It answers 401 if the account is off, and a deletion waits for it.
- `ctx.onErase.push(async function name(user) {})` (also `ctx.eraseHooks`, the same list) takes one person out of records the general loop can't handle. It may return `{ collection: count }`. It runs when an account is deleted, after it is turned off and before its records go. If it throws, the deletion is reported as unfinished, names the part, and can be run again.
- `ctx.bootParts` functions should have a name. If one fails, the page still loads and its name is in `CAI_BOOT.bootErrors`.
- `store.putIf(coll, id, doc, rev)` saves only over the revision you read (0 for none) and stores `rev + 1`. `store.putMany(coll, docs)` saves many docs at once.
- A new collection goes in `collections.js`; a test fails until it does. A row with `by` is erased by that ctx function, not by the general loop. Downloads, exports and deletion follow that list. A student's file never holds a field named `staffNote`, `taNote` or `answerKey`; use those names for such things.
- A new `logEvent` object or verb in the page goes in `classroom/events.js`, or the server drops it.
- `ctx.bankItem(classId, id)` returns a private item or null. `ctx.bankList(classId, { week, kind })` returns a list.
- `ctx.progressOf(userId)` returns the `progress` record. `ctx.creditFor(userId, week)` returns that week's moves and whether it is credited: `{ credited }` at least.
- `ctx.missingWork(classId)` returns `{ at, rows: [{ userId, sisLoginId, canvasId, sisUserId, week, title }] }` from the latest missing-work file. `userId` is null for a student who has not joined. Added by `canvas-files.js`.
- `ctx.outcomeSnapshots(classId)` returns `[{ week, at, rows }]`, one saved copy of Learning Mastery for each week. Added by `canvas-files.js`.
- Class activities (`moments.js`, rules in `core/moments-core.js`). `momentstate` `{classId}:wNN` holds `{ week, status, until, released, tas, results }`. One flag, `released`, decides whether any view may show an answer, reveal, debrief or class result. `ctx.momentPieces(userId)` returns what one student wrote in activities, `[{ week, kind, text, at }]`, for that student's own portfolio. `CLASS_BANK_DIR` names a folder of `week-NN.json` private files for local use.
- `CLS.wrapHelp(fn)` on the page changes the Help text: `fn` gets the HTML and returns it.

## Week files

`week.js`: `{ week, topic, lesson, mission, skills: { critical, design, communication, creativity }, rubric, requiredMoves }`.

`items.js`: an array of practice items in the shape `studio-lessons.js` uses, plus `id`, `v`, `was` (the old position key), `comp`, `move`, `measured` and `hint`.

`moves.js`:

```js
module.exports = {
  week: 7,
  design: { task: "", fields: { user: "", decision: "", fail: "", approver: "" }, checks: ["", ""], example: { user: "", decision: "", fail: "", approver: "" } },
  say: { reader: "Dana Reyes", prompt: "", checks: ["", "", ""], example: "" },
  boss: null, // or { title, prompt, checks, example, client: { name, role, opening, facts: [{ id, ask: ["words"], answer }], pushback: [""], closing } }
  stretch: { problem: "", limit: "", sample: "" }, // sample is the open demo's AI idea. A class uses the private one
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

Item ids are those in `core/item-index.js`, plus five per week that are not practice items: `wNN-creative` and `wNN-matched` (private bank, marked), and `wNN-design`, `wNN-say` and `wNN-stretch` (written, never marked). Response shapes are listed at the top of `core/item-mark.js`. Written responses are `{ fields: { name: text } }` for design, `{ text, checks: [bool] }` for say and `{ own, ai: "kept"|"changed"|"rejected", why }` for stretch.

| Call | Body | Answer |
|---|---|---|
| `GET /me/weeks/:n` | | `{ week, now, dueAt, open, late, required, items: [view], written: { design, say, stretch }, moves: { judge, design, say, stretch }, credited }` |
| `POST /me/answers` | `{ itemId, stage, response, sendId }` | `{ answer, view, moves, credited }` |
| `GET /me/progress` | | `{ lines: [{ id, name, answered, right, shown }], weeks: [{ week, moves, credited }], ai: { caught, missed, trusted, doubted } }` |

- A `view` is `{ id, v, week, comp, move, item, attempts, done, locked, hint, ai, reveal }`. `item` never carries a key. `hint` appears after the first wrong try, `ai` after the `before` answer is saved, and `reveal` once the item is finished.
- Each entry in `moves` is `{ done, need, have }`. `credited` is true when every required move is done by `dueAt` plus 15 minutes.
- The server sets the attempt number, version, time and result. The same `sendId` always returns the first result.
- `stretch` gives the AI's idea only after the student's own idea is saved.
- In the open demo the same calls are answered in the page from `MARK` and `MOVES`, through `answersApi()` in `studio-moves.js`.
- `ctx.recordAnswer`, `ctx.progressOf(userId)`, `ctx.creditFor(userId, week)` and `ctx.weekView(user, week)` are the server functions behind these calls.
