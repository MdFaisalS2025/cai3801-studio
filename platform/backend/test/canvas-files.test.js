// Files to and from Canvas. Every person, ID and course here is made up.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createMemoryDocStore } from '../classroom/store.js';
import { readFileSync } from 'node:fs';
import { register, readGradebook, readMissing, readMastery, outcomesCsv, rubricsCsv, checklistHtml, competencies, idIndex, COLUMN } from '../classroom/canvas-files.js';
import { HttpError } from '../classroom/app.js';
import { parseCsv, toCsv } from '../classroom/csv.js';

const core = (name) => { const m = { exports: {} }; new Function('module', readFileSync(new URL('../../../core/' + name, import.meta.url), 'utf8'))(m); return m.exports; };

// ---------- a sample Canvas export, in the layout Canvas's own exporter writes ----------
const FIRST = ['Ava', 'Ben', 'Cleo', 'Dev', 'Eli', 'Fay', 'Gus', 'Hana', 'Ivo', 'José'], LAST = ['Abel', "O'Neil", 'Cruz', 'Núñez', 'Smith-Lee', 'Fox', 'Garza', 'Hall', 'Ito', 'Jones'];
const people = Array.from({ length: 626 }, (_, i) => ({
  name: i === 7 || i === 8 ? 'Twin, Sam' : `${LAST[Math.floor(i / 10) % 10]}, ${FIRST[i % 10]}`,
  canvasId: String(500001 + i), sisUserId: `U${10000001 + i}`, sisLoginId: `fict${i}`, section: ['001', '002', '003'][i % 3],
}));
const HEADERS = ['Week 4 lab (9004)', 'Studio practice week 4 (12345)', 'Studio practice week 5 (12346)', 'Assignments Current Score'];
const exportOf = (list, headers = HEADERS, points = ['10', '2', '2', '(read only)']) => toCsv([
  ['Student', 'ID', 'SIS User ID', 'SIS Login ID', 'Section', ...headers],
  ['    Points Possible', '', '', '', '', ...points],
  ...list.map((p) => [p.name, p.canvasId, p.sisUserId, p.sisLoginId, `CAI3801-${p.section}`, ...headers.map(() => '77.7')]),
  ['Student, Test', '999999', '', 'abc123hash', 'CAI3801-001', ...headers.map(() => '')],
]);

const store = createMemoryDocStore();
const CID = 'cls1', DUE = Date.UTC(2027, 1, 8, 4, 59, 59);
let now = DUE + 3600_000, creditFor, base, server, ctx;
before(async () => {
  const app = express(), api = express.Router();
  app.use(express.json({ limit: '4mb' }));
  const locks = new Map();
  ctx = {
    store, HttpError, bad: (m) => new HttpError(400, 'bad_request', m), clock: () => now, eraseHooks: [],
    newId: (p) => p + Math.random().toString(36).slice(2, 10),
    classOf: (u) => store.get('classes', u.classId), dueAt: (cls, w) => DUE + (w - 4) * 7 * 86400_000, creditFor: (...a) => creditFor(...a),
    withLock: async (k, fn) => { const p = (locks.get(k) || Promise.resolve()).then(fn, fn); locks.set(k, p.catch(() => {})); return p; },
    auth: (...roles) => (req, res, next) => { const role = req.get('x-role') || 'faculty'; req.user = { id: 'prof', role, classId: CID }; next(roles.includes(role) ? undefined : new HttpError(403, 'forbidden', 'No.')); },
  };
  register(api, ctx);
  app.use(api);
  app.use((e, req, res, next) => res.status(e.status || 500).json({ error: e.code || 'internal', message: e.message })); // eslint-disable-line no-unused-vars
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());
const post = async (p, body, role) => { const r = await fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(role ? { 'x-role': role } : {}) }, body: JSON.stringify(body || {}) }); return { status: r.status, data: await r.json() }; };
const get = async (p, role) => { const r = await fetch(base + p, { headers: role ? { 'x-role': role } : {} }); const t = await r.text(); return { status: r.status, text: t, data: /json/.test(r.headers.get('content-type')) ? JSON.parse(t) : null, headers: r.headers }; };
const rosterRow = (p, i, more = {}) => store.put('roster', `${CID}:${p.sisLoginId}`, { classId: CID, ...p, status: 'active', userId: `u${i}`, ...more });

beforeEach(async () => {
  for (const c of ['classes', 'roster', 'users', 'canvasdata', 'subs']) for (const d of await store.find(c)) await store.del(c, d.id);
  now = DUE + 3600_000; creditFor = async (id) => ({ credited: Number(id.slice(1)) % 2 === 0 });
  await store.put('classes', CID, { id: CID, classId: CID, name: 'Fictional <b>class</b>', sections: ['001', '002', '003'], features: { serverMarking: true, gradebook: 'canvas' } });
  for (const [i, p] of people.entries()) { await rosterRow(p, i); await store.put('users', `u${i}`, { classId: CID, role: 'student', name: p.name, email: `${p.sisLoginId}@example.edu` }); }
});
const upload = (text = exportOf(people), apply = true) => post('/canvas-files/gradebook', { text, apply });
const preview = (more = {}) => post('/canvas-files/credit/preview', { week: 4, ...more });
const file = (stamp, more = {}) => post('/canvas-files/credit/file', { week: 4, stamp, ...more });

test('a class with no start date has no deadline, so no credit file can be made', async () => {
  await upload();
  const real = ctx.dueAt; ctx.dueAt = () => null;
  try { assert.equal((await preview()).data.error, 'no_date'); } finally { ctx.dueAt = real; }
});

test('626 students: every row in the credit file matches one Canvas row by ID, in the right course', async () => {
  const up = await upload();
  assert.deepEqual([up.data.ok, up.data.students, up.data.problems], [true, 626, []]);
  const p = await preview();
  assert.equal(p.status, 200);
  assert.deepEqual([p.data.students, p.data.credited, p.data.zero, p.data.problems, p.data.points], [626, 313, 313, [], 2]);
  const f = await file(p.data.stamp);
  assert.equal(f.data.rows, 626);
  const [head, points, ...rows] = parseCsv(f.data.text);
  assert.deepEqual(head, ['Student', 'ID', 'SIS User ID', 'SIS Login ID', 'Section', 'Studio practice week 4 (12345)']);
  assert.deepEqual(points, ['    Points Possible', '', '', '', '', '2']);
  const sample = new Map(parseCsv(exportOf(people)).slice(2).map((r) => [r[1], r]));
  for (const r of rows) assert.deepEqual(r.slice(0, 5), sample.get(r[1]).slice(0, 5), 'the name and IDs are exactly what Canvas wrote');
  assert.equal(rows.filter((r) => !sample.has(r[1])).length, 0);
  assert.equal(new Set(rows.map((r) => r[1])).size, 626);
  assert.ok(rows.every((r) => r[5] === '2' || r[5] === '0'), 'no blanks');
});

test('two students with the same name stay apart', async () => {
  await upload();
  const p = await preview(), rows = parseCsv((await file(p.data.stamp)).data.text).filter((r) => r[0] === 'Twin, Sam');
  assert.deepEqual(rows.map((r) => [r[1], r[5]]), [['500008', '0'], ['500009', '2']]);
});

test('scores in the Canvas file are never stored', async () => {
  await upload();
  assert.ok(!JSON.stringify(await store.find('canvasdata')).includes('77.7'));
});

test('only faculty can use these files', async () => {
  for (const role of ['ta', 'student']) {
    assert.equal((await get('/canvas-files', role)).status, 403);
    assert.equal((await post('/canvas-files/credit/preview', { week: 4 }, role)).status, 403);
    assert.equal((await get('/canvas-files/setup/columns.csv', role)).status, 403);
  }
});

test('people who cannot be matched are listed, never guessed', async () => {
  await rosterRow(people[0], 0, { status: 'dropped' });
  await rosterRow(people[1], 1, { canvasId: '999' });
  await rosterRow(people[2], 2, { userId: null });
  await store.del('users', 'u2');
  await rosterRow(people[4], 4, { userId: null });
  await store.del('roster', `${CID}:${people[3].sisLoginId}`);
  await rosterRow({ name: 'New, Nia', canvasId: '', sisUserId: '', sisLoginId: 'fictnew', section: '001' }, 'x', { userId: null });
  await upload();
  const p = (await preview()).data;
  assert.equal(p.dropped, 1);
  assert.deepEqual(p.noAccount, [people[2].name]);
  const why = p.problems.map((x) => x.name + ': ' + x.why).join('\n');
  assert.match(why, /do not agree/); assert.match(why, /not on the roster/); assert.match(why, /not linked/); assert.match(why, /New, Nia: On the roster but not in a Canvas file/);
  const ids = parseCsv((await file(p.stamp)).data.text).map((r) => r[1]);
  for (const i of [0, 1, 3, 4]) assert.ok(!ids.includes(people[i].canvasId));
  assert.ok(ids.includes(people[2].canvasId), 'no Studio account means no practice: a 0, and faculty see the name');
});

test('no file before the deadline, for weeks before the Studio started, or without what it needs', async () => {
  assert.equal((await preview()).data.error, 'no_gradebook');
  await upload();
  now = DUE + 60_000;
  assert.equal((await preview()).data.error, 'too_early');
  now = DUE + 3600_000;
  assert.equal((await preview({ week: 15 })).status, 400);
  const cls = await store.get('classes', CID);
  await store.put('classes', CID, { ...cls, features: { ...cls.features, firstWeek: 5 } });
  assert.equal((await preview()).data.error, 'too_early');
  await store.put('classes', CID, { ...cls, features: { ...cls.features, serverMarking: false } });
  assert.equal((await preview()).data.error, 'not_ready');
  await store.put('classes', CID, cls);
  await upload(exportOf(people, ['Week 4 lab (9004)'], ['10']));
  assert.equal((await preview()).data.error, 'no_column');
  await upload(exportOf(people, HEADERS, ['10', '', '2', '']));
  assert.equal((await preview()).data.error, 'no_points');
  await upload();
  for (const d of await store.find('roster')) await store.del('roster', d.id);
  assert.equal((await preview()).data.error, 'no_roster');
});

test('an error while reading credit stops the file. It never becomes a 0', async () => {
  await upload();
  creditFor = async () => { throw new Error('database'); };
  assert.equal((await preview()).status, 500);
  creditFor = async () => null;
  assert.equal((await preview()).status, 500);
});

test('credit that is cancelled later shows as a change and sends a clear 0', async () => {
  await upload();
  await file((await preview()).data.stamp);
  assert.deepEqual((await preview()).data.changes, []);
  const old = (await preview()).data.stamp;
  creditFor = async (id) => ({ credited: id !== 'u2' && Number(id.slice(1)) % 2 === 0 });
  const p = (await preview()).data;
  assert.deepEqual(p.changes, [{ name: people[2].name, section: `CAI3801-${people[2].section}`, from: 2, to: 0 }]);
  assert.equal((await file(old, { only: 'changes' })).data.error, 'changed', 'the file always matches the preview');
  const f = (await file(p.stamp, { only: 'changes' })).data;
  assert.deepEqual(parseCsv(f.text).slice(2).map((r) => [r[1], r[5]]), [[people[2].canvasId, '0']]);
  assert.deepEqual((await preview()).data.changes, []);
});

test('each Canvas course keeps its own columns and gets its own file', async () => {
  const [a, b] = ['001', '002'].map((s) => people.filter((p) => p.section === s));
  await upload(exportOf(a));
  assert.equal((await upload(exportOf(b, ['Studio practice week 4 (777)'], ['5']))).data.replaces, null);
  assert.equal((await preview()).status, 400, 'with two courses, one must be chosen');
  const { courses } = (await get('/canvas-files')).data;
  assert.equal(courses.length, 2);
  const p = (await preview({ course: courses[1].id })).data;
  assert.equal(p.column, 'Studio practice week 4 (777)');
  assert.equal(p.students, b.length);
  assert.equal(p.problems.length, people.filter((x) => x.section === '003').length, 'the third section has no file yet');
  assert.equal((await upload(exportOf(a))).data.replaces, 'CAI3801-001', 'the same course again replaces the old file');
  assert.equal((await get('/canvas-files')).data.courses.length, 2);
});

test('names that look like formulas are made safe, and the ID still matches', async () => {
  const odd = { ...people[0], name: '=HYPERLINK("x")' };
  await upload(exportOf([odd, ...people.slice(1)]));
  const p = (await preview()).data;
  assert.equal(p.notes.length, 1);
  assert.equal(parseCsv((await file(p.stamp)).data.text)[2][0], `'=HYPERLINK("x")`);
});

test('reading a gradebook: odd layouts and clear problems', () => {
  assert.equal(readGradebook('').ok, false);
  assert.match(readGradebook('Name,Email\nA,b').problems[0], /not a Canvas gradebook/);
  // no SIS User ID column, semicolons, a posting row, and a name Canvas protected
  const g = readGradebook('\uFEFFStudent;ID;SIS Login ID;Section;Studio practice week 04 (55)\n;;;;Manual Posting\n    Points Possible;;;;1,00\n"=""=Eve""";7;eve;001;1,00\n');
  assert.deepEqual([g.ok, g.columns, g.students.map((s) => s.canvasId)], [true, [{ week: 4, header: 'Studio practice week 04 (55)', id: '55', points: 1 }], ['7']]);
  const two = readGradebook('Student,ID,Section,Studio practice week 4 (1),Studio practice week 4 copy (2),Studio practice week 40 (3)\nPoints Possible,,,1,1,1\nA,1,001,,,\nB,,001,,,\nA,1,001,,,\n');
  assert.deepEqual(two.columns, []);
  assert.equal(two.students.length, 1);
  assert.match(two.problems.join('\n'), /two practice columns for week 4/);
  assert.match(two.problems.join('\n'), /not a course week/);
  assert.match(two.problems.join('\n'), /B has no Canvas ID/);
  assert.match(two.problems.join('\n'), /in the file twice/);
});

test('matching never uses a name, and a shared ID matches nobody', () => {
  const find = idIndex([{ name: 'A', canvasId: '1', sisLoginId: 'a' }, { name: 'B', canvasId: '2', sisLoginId: 'b' }, { name: 'C', sisLoginId: 'c' }, { name: 'D', sisLoginId: 'C' }]);
  assert.equal(find({ sisLoginId: 'A' }).person.name, 'A');
  assert.deepEqual(find({ name: 'A' }), { person: null, conflict: false });
  assert.equal(find({ canvasId: '1', sisLoginId: 'b' }).conflict, true);
  assert.equal(find({ canvasId: '9', sisLoginId: 'a' }).conflict, true);
  assert.equal(find({ sisLoginId: 'c' }).conflict, true);
});

test('setup files: practice columns, outcomes and rubrics', async () => {
  assert.equal((await get('/canvas-files/setup/columns.csv')).data.error, 'no_gradebook');
  await upload();
  const c = await get('/canvas-files/setup/columns.csv?from=4&to=7&points=2');
  assert.match(c.headers.get('content-disposition'), /attachment/);
  const rows = parseCsv(c.text);
  assert.deepEqual(rows[0].slice(5), [COLUMN(6), COLUMN(7)], 'weeks Canvas already has are left out');
  assert.deepEqual(rows[1].slice(5), ['2', '2']);
  assert.equal(rows.length, 628);
  assert.equal((await get('/canvas-files/setup/columns.csv?from=4&to=5')).data.error, 'empty');
  assert.equal((await get('/canvas-files/setup/columns.csv?from=9&to=2')).status, 400);

  const o = parseCsv(outcomesCsv());
  assert.deepEqual(o[0], ['vendor_guid', 'object_type', 'title', 'description', 'calculation_method', 'mastery_points', 'parent_guids', 'workflow_state', 'ratings', '', '', '']);
  assert.equal(o.length, 17);
  const { COMPETENCIES } = core('competencies.js'), { weekRubric4 } = core('week-skills.js');
  assert.deepEqual(o.slice(2).map((r) => [r[0], r[2]]), COMPETENCIES.map((c) => ['cai3801-' + c.id, c.name]), 'the same names the Studio uses');
  assert.ok(competencies().length === 15 && competencies().every((c) => c.d), 'every outcome says what it asks for');
  for (const r of o.slice(2)) assert.deepEqual([r[1], r[4], r[5], r[6], ...r.slice(8)], ['outcome', 'latest', '1', 'cai3801-skills', '1', 'Met', '0', 'Not met']);
  assert.deepEqual(o[1].slice(4, 6), ['', ''], 'a group has no calculation or mastery');

  const r = parseCsv(rubricsCsv([4, 5]));
  assert.deepEqual(r[0], ['Rubric Name', 'Criteria Name', 'Criteria Description', 'Criteria Enable Range', 'Rating Name', 'Rating Description', 'Rating Points', 'Rating Name', 'Rating Description', 'Rating Points']);
  assert.deepEqual(r.slice(1).map((x) => [x[0], x[1], x[2], x[5]]), [4, 5].flatMap((w) => weekRubric4(w).map((c) => [`Week ${w} lab`, c.name, c.d, c.test])), 'the four met or not met rows');
  assert.equal(parseCsv(rubricsCsv([4, 5], true)).length, 11, 'five rows a week with the topic');
  assert.deepEqual([r[1][0], r[1][4], r[1][6], r[1][7], r[1][9]], ['Week 4 lab', 'Met', '1', 'Not met', '0']);
});

test('the checklist escapes the class name and says outcomes are attached by hand', async () => {
  const h = await get('/canvas-files/setup/checklist.html');
  assert.match(h.headers.get('content-security-policy'), /default-src 'none'/);
  assert.ok(h.text.includes('Fictional &lt;b&gt;class&lt;/b&gt;'));
  assert.match(h.text, /Attach outcomes to rubrics by hand/);
  assert.match(checklistHtml({ name: 'x' }), /Missing work policy/);
});

test('missing work: rows, columns, emails and unclear weeks', () => {
  const long = readMissing('Report\nStudent,Login ID,Assignment,Status\nA,fict1@example.edu,Week 4 lab,Missing\nA,fict1,Week 4 lab,missing\nB,fict2,Week 5 lab,Submitted\nC,fict3,Reading notes,Missing\nD,,Week 4 lab,Missing\n');
  assert.deepEqual(long.rows.map((r) => [r.sisLoginId, r.week, r.title]), [['fict1', 4, 'Week 4 lab']]);
  assert.match(long.problems.join('\n'), /"Reading notes" has no clear week/);
  assert.match(long.problems.join('\n'), /1 row has no login/);
  const wide = readMissing('Student,ID,Week 4 lab (9004),Lab five (9005),Notes\nA,500001,missing,x,missing\nB,500002,1,0,\n', { assignments: [{ id: '9005', week: 5 }] });
  assert.deepEqual(wide.rows.map((r) => [r.canvasId, r.week]), [['500001', 4], ['500001', 5]], 'a number in an assignment column is a score, not a flag');
  assert.deepEqual(readMissing('login,missing\na,1\nb,0\n', { week: 6 }).rows.map((r) => [r.sisLoginId, r.week]), [['a', 6]]);
  assert.equal(readMissing('Name,Work\nA,Week 1').ok, false);
  assert.equal(readMissing('ID,Name\n1,A').ok, false);
});

test('missing work is previewed, saved whole, and given to other modules with the right person', async () => {
  await upload();
  const text = 'Canvas ID,Assignment\n500003,Week 4 lab\n';
  assert.equal((await post('/canvas-files/missing', { text })).data.saved, false);
  assert.deepEqual((await ctx.missingWork(CID)).rows, []);
  const r = (await post('/canvas-files/missing', { text, apply: true })).data;
  assert.deepEqual([r.saved, r.count, r.byWeek], [true, 1, { 4: 1 }]);
  // the roster has no Canvas ID for this student, so the uploaded gradebook links the two
  await rosterRow(people[2], 2, { canvasId: '', sisUserId: '' });
  assert.deepEqual((await ctx.missingWork(CID)).rows.map((x) => [x.userId, x.sisLoginId, x.week]), [['u2', 'fict2', 4]]);
  await post('/canvas-files/missing/clear');
  assert.deepEqual((await ctx.missingWork(CID)).rows, []);
});

test('each Canvas course keeps its own missing work, and the page is told what was replaced and what stays', async () => {
  const A = people.filter((p) => p.section === '001').slice(0, 5), B = people.filter((p) => p.section === '002').slice(0, 5);
  const late = async () => (await ctx.missingWork(CID)).rows.map((x) => `${x.sisLoginId}:${x.week}`).sort();
  const send = async (text, more = {}) => (await post('/canvas-files/missing', { text, apply: true, ...more })).data;
  // from before courses were told apart, with no gradebook uploaded yet
  await store.put('canvasdata', `${CID}:missing`, { classId: CID, kind: 'missing', at: '2027-02-01', rows: [{ canvasId: '', sisUserId: '', sisLoginId: A[0].sisLoginId, week: 3, title: 'Week 3 lab' }, { canvasId: '', sisUserId: '', sisLoginId: B[0].sisLoginId, week: 3, title: 'Week 3 lab' }] });
  await upload(exportOf(A, ['Week 4 lab (9004)'], ['10'])); await upload(exportOf(B, ['Week 4 lab (8004)'], ['10']));
  const first = await send(`login,Assignment\n${A[0].sisLoginId},Week 4 lab (9004)\n${A[1].sisLoginId},Week 4 lab (9004)\n`);
  assert.deepEqual([first.courses.map((c) => [c.label, c.count]), first.replaces.map((x) => x.count), first.keeps.map((x) => x.count)], [[['CAI3801-001', 2]], [1], [1]]);
  assert.deepEqual(await late(), [`${A[0].sisLoginId}:4`, `${A[1].sisLoginId}:4`, `${B[0].sisLoginId}:3`].sort());
  // the second course, from its students alone: the first course's list stays
  const second = await send(`login,Assignment\n${B[1].sisLoginId},Week 4 lab\n${B[2].sisLoginId},Week 4 lab\n`);
  assert.deepEqual([second.courses.map((c) => c.label), second.replaces.map((x) => x.count), second.keeps.map((x) => [x.label, x.count])], [['CAI3801-002'], [1], [['CAI3801-001', 2]]]);
  assert.deepEqual(await late(), [A[0], A[1], B[1], B[2]].map((p) => p.sisLoginId + ':4').sort());
  // the first course again replaces only itself
  assert.deepEqual((await send(`login,Assignment\n${A[2].sisLoginId},Week 5 lab (9004)\n`)).replaces.map((x) => [x.label, x.count]), [['CAI3801-001', 2]]);
  assert.deepEqual(await late(), [`${A[2].sisLoginId}:4`, `${B[1].sisLoginId}:4`, `${B[2].sisLoginId}:4`].sort());
  const D = (await get('/canvas-files')).data.missing; assert.deepEqual([D.count, D.lists.map((l) => l.count).sort()], [3, [1, 2]]);
  // one merged file, and one course cleared
  await send(`login,Assignment\n${A[0].sisLoginId},Week 6 lab\n${B[0].sisLoginId},Week 6 lab\n`, { course: 'all' });
  assert.deepEqual(await late(), [`${A[0].sisLoginId}:6`, `${B[0].sisLoginId}:6`].sort());
  await post('/canvas-files/missing/clear', { course: D.lists.find((l) => l.label === 'CAI3801-001').course });
  assert.deepEqual(await late(), [`${B[0].sisLoginId}:6`]);
  assert.equal((await post('/canvas-files/missing', { text: 'login,Assignment\na,Week 1', course: 'nope' })).status, 400);
  // deleting an account reaches every list
  await ctx.eraseHooks[0]({ id: 'u' + people.indexOf(B[0]), role: 'student', classId: CID, email: `${B[0].sisLoginId}@example.edu` });
  assert.deepEqual(await late(), []);
});

const mastery = (rows) =>
 toCsv([['Student name', 'Student ID', 'Student SIS ID', 'CAI 3801 > Critical thinking result', 'CAI 3801 > Critical thinking mastery points', 'Agentic AI result', 'Agentic AI mastery points'], ...rows]);
test('Learning Mastery is kept as one copy a week', async () => {
  const r = readMastery(mastery([['A', '500001', 'N/A', '1', '1', '', '1'], ['B', '500002', '', '0.0', '1.0', '1', '1']]));
  assert.deepEqual(r.rows[0], { canvasId: '500001', sisUserId: '', sisLoginId: '', results: { critical: { score: 1, mastery: 1, met: true } } });
  assert.deepEqual(r.rows[1].results.critical.met, false);
  assert.equal(readMastery('a,b\n1,2').ok, false);

  const send = (week, rows) => post('/canvas-files/outcomes', { text: mastery(rows), week, apply: true });
  await send(4, [['A', '500001', '', '0', '1', '', '']]);
  await send(4, [['B', '500002', '', '1', '1', '', '']]);
  await send(5, [['A', '500001', '', '1', '1', '', '']]);
  const snaps = await ctx.outcomeSnapshots(CID);
  assert.deepEqual(snaps.map((s) => [s.week, s.rows.length]), [[4, 2], [5, 1]]);
  assert.deepEqual([snaps[0].rows[0].userId, snaps[0].rows[0].results.critical.met, snaps[1].rows[0].results.critical.met], ['u0', false, true]);
  assert.equal((await post('/canvas-files/outcomes', { text: mastery([['A', '1', '', '1', '1', '', '']]) })).status, 400, 'the week must be chosen');
});

test('deleting an account takes the person out of every Canvas list, and nobody else', async () => {
  await upload(); await file((await preview()).data.stamp);
  await post('/canvas-files/missing', { text: 'login,Assignment\nfict0,Week 4 lab\nfict1,Week 4 lab\n', apply: true });
  await post('/canvas-files/outcomes', { text: mastery([['A', '500001', '', '1', '1', '', '']]), week: 4, apply: true });
  assert.deepEqual(await ctx.eraseHooks[0]({ id: 'u0', role: 'student', classId: CID, email: 'fict0@example.edu' }), { canvasdata: 4 });
  const left = JSON.stringify(await store.find('canvasdata'));
  assert.ok(!left.includes('500001"') && !left.includes('"fict0"') && left.includes('"fict1"'));
  // a personal address that happens to look like someone else's login
  assert.deepEqual(await ctx.eraseHooks[0]({ id: 'zz', role: 'student', classId: CID, email: 'fict5@mail.example' }), {});
  // the same when nobody has claimed that login yet, and when the class has no roster at all
  await store.put('roster', `${CID}:fict1`, { ...await store.get('roster', `${CID}:fict1`), userId: null });
  assert.deepEqual(await ctx.eraseHooks[0]({ id: 'zz', role: 'student', classId: CID, email: 'fict1@mail.example' }), {});
  assert.deepEqual(await ctx.eraseHooks[0]({ id: 'zz', role: 'student', classId: CID, email: 'zz@mail.example', sisLoginId: 'fict2' }), {}, "linked to someone else");
  for (const r of await store.find('roster')) await store.del('roster', r.id);
  assert.deepEqual(await ctx.eraseHooks[0]({ id: 'zz', role: 'student', classId: CID, email: 'fict1@mail.example' }), {});
  assert.ok(JSON.stringify(await store.find('canvasdata')).includes('"fict1"'), 'the real student still has their records');
  assert.notDeepEqual(await ctx.eraseHooks[0]({ id: 'zz', role: 'student', classId: CID, email: 'x@mail.example', sisLoginId: 'fict1' }), {}, 'a login the roster gave this account');
});

test('the overview says what is ready', async () => {
  await store.put('subs', 'u1:w4-build', { classId: CID, userId: 'u1', status: 'submitted' });
  await store.put('subs', 'u2:w4-build', { classId: CID, userId: 'u2', status: 'released', appeal: { done: false } });
  await store.put('subs', 'u3:w4-build', { classId: CID, userId: 'u3', status: 'released' });
  const o = (await get('/canvas-files')).data;
  assert.deepEqual([o.gradebook, o.open, o.creditReady, o.weeks[3].ready, o.weeks[4].ready], ['canvas', 2, true, true, false]);
});

test('weekly reminders: one for each week with a date, the day before, in course time and in plain words', async () => {
  const { reminders } = await import('../classroom/canvas-files.js'), zone = 'America/New_York';
  const due = (w) => (w === 7 ? null : Date.parse('2027-01-18T04:59:00Z') + (w - 1) * 7 * 86400000 - (w >= 9 ? 3600000 : 0)), all = reminders(due, { zone });
  assert.deepEqual(all.map((r) => r.week), [1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14]);
  assert.deepEqual([all[0].post, all[0].title], ['Sat, Jan 16, 9:00 AM', 'Week 1 is due tomorrow']); assert.match(all[0].text, /^Week 1 is due Sunday, January 17, at 11:59 PM ET\./);
  const nine = all.find((r) => r.week === 9); assert.equal(nine.post, 'Sat, Mar 13, 9:00 AM', 'the clocks change that night'); assert.match(nine.text, /Sunday, March 14, at 11:59 PM ET/);
  assert.match(all[0].text, /here in Canvas/); assert.ok(!/here in Canvas/.test(reminders(due, { zone, canvas: false })[0].text)); assert.equal(reminders(due, { zone, firstWeek: 4 })[0].week, 4);
  assert.ok(all.every((r) => !/—|–/.test(r.text + r.post)));
  assert.ok(Array.isArray((await get('/canvas-files')).data.reminders));
});
