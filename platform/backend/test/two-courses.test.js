// One class over several Canvas courses. Each course has its own gradebook file, and a file may only change the students
// of its own course. Fictional people, made-up logins.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { boot, PW } from './helpers.mjs';
import { NEW_CLASS } from '../classroom/settings.js';
import { parseCsv } from '../classroom/csv.js';
import { compareRoster } from '../classroom/roster.js';

let now = Date.parse('2027-01-20T15:00:00Z');
const open = [];
after(() => Promise.all(open.map((x) => x.close())));
const HEAD = 'Student,ID,SIS User ID,SIS Login ID,Section,Studio practice week 1 (9{c}1)\r\n    Points Possible,,,,,1\r\n';
/** A gradebook file. people: { login: Canvas section name }. */
const file = (people, c = 1) => HEAD.replace('{c}', c) + Object.entries(people).map(([login, sec]) => `"Last, ${login}",${login.replace(/\D/g, '')},U${login},${login},"${sec}",0.77\r\n`).join('');
const many = (from, n, sec) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`s${from + i}`, sec]));
const without = (o, ...keys) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));
const A = 'CAI3801.001S27', B = 'CAI3801.002S27';

async function world() {
  const w = await boot({ clock: () => now, env: { STUDENT_EMAIL_DOMAIN: 'example.edu' }, setup: { sections: '001', features: { ...NEW_CLASS } } });
  open.push(w);
  const post = (p, b) => w.fac('POST', '/api/c' + p, b || {});
  w.post = post;
  w.preview = async (text, more = {}) => { const r = await post('/class/roster/preview', { text, ...more }); assert.equal(r.s, 200, r.text); return r.d; };
  w.load = async (text, more = {}) => { const p = await w.preview(text, more), r = await post('/class/roster/import', { text, ...more, stamp: p.stamp }); assert.equal(r.s, 200, r.text); return { p, r: r.d }; };
  w.rows = async () => Object.fromEntries((await w.db.find('roster')).map((r) => [r.sisLoginId, r]));
  w.active = async () => Object.values(await w.rows()).filter((r) => r.status === 'active').map((r) => r.sisLoginId).sort();
  return w;
}

test('importing the second Canvas course keeps every student of the first', async () => {
  const w = await world(), a = many(100, 6, A), b = many(200, 5, B);
  await w.load(file(a, 1));
  const { p, r } = await w.load(file(b, 2));
  assert.deepEqual([p.added.length, p.dropped, p.ask, r.dropped], [5, [], [], 0]);
  assert.deepEqual(p.courses, { updates: [], untouched: [{ names: [A], students: 6 }] });
  assert.equal((await w.active()).length, 11);
  // the same file twice changes nothing
  const again = await w.load(file(b, 2));
  assert.deepEqual([again.p.same, again.p.added, again.p.dropped, again.p.ask], [5, [], [], []]);
  // someone leaves the first course: only they are dropped
  const next = await w.load(file(without(a, 's103'), 1));
  assert.deepEqual([next.p.dropped.map((x) => x.login), next.p.courses.updates[0].names, next.p.courses.untouched[0].names], [['s103'], [A], [B]]);
  assert.equal((await w.active()).length, 10);
});

test('two courses through import, groups and the weekly credit file', async () => {
  const w = await world(), a = many(100, 4, A), b = many(200, 4, B);
  await w.load(file(a, 1)); await w.load(file(b, 2));
  const inv = await w.post('/class/ta-invite', { all: true }), ta = await w.client()('POST', '/api/c/link/use', { token: inv.d.link.split('#')[1], name: 'Tia Example', email: 'tia@example.edu', password: PW });
  assert.equal(ta.s, 200, ta.text);
  const csv = (await w.post('/class/roster/links', { who: 'all' })).text, links = Object.fromEntries(parseCsv(csv).slice(1).map((x) => [x[2].split('@')[0], x[4].split('#')[1]]));
  assert.equal(Object.keys(links).length, 8, 'both courses get links');
  const kid = await w.client()('POST', '/api/c/claim/use', { token: links.s100, netid: 's100', password: PW, consent: true });
  assert.equal(kid.s, 201, kid.text);
  const pre = (await w.post('/class/groups/preview', {})).d;
  assert.equal((await w.post('/class/groups/save', { quotas: pre.quotas, seed: pre.seed, stamp: pre.stamp })).d.students, 8);
  await w.post('/class/groups/fix', {});
  // The second file again, after the links went out: nobody loses a link or a group.
  await w.load(file(b, 2));
  assert.equal((await w.db.find('tokens')).filter((t) => t.kind === 'claim' && !t.used).length, 7);
  assert.equal((await w.db.find('tamembers')).filter((m) => m.active).length, 8);
  assert.equal((await w.post('/class/features', { groups: true })).s, 200);
  for (const [people, c] of [[a, 1], [b, 2]]) assert.equal((await w.post('/canvas-files/gradebook', { text: file(people, c), apply: true })).d.saved, true);
  const courses = (await w.fac('GET', '/api/c/canvas-files')).d.courses;
  for (const [i, c] of courses.entries()) {
    const p = await w.post('/canvas-files/credit/preview', { week: 1, course: c.id });
    assert.deepEqual([p.s, p.d.students, p.d.dropped, p.d.problems], [200, 4, 0, []], 'course ' + (i + 1));
    assert.equal((await w.post('/canvas-files/credit/file', { week: 1, course: c.id, stamp: p.d.stamp })).d.rows, 4);
  }
});

test('a student who moves between sections or courses', async () => {
  const w = await world(), a = { ...many(100, 6, A), ...many(150, 6, 'CAI3801.901S27') }, b = many(200, 5, B);
  await w.load(file(a, 1)); await w.load(file(b, 2));
  // section, same course
  const m = await w.load(file({ ...a, s100: 'CAI3801.901S27' }, 1));
  assert.deepEqual(m.p.changed.map((x) => [x.login, x.what[0].to]), [['s100', '901']]);
  // course, the new course's file first: the section follows, and the old course's old file does not move them back
  await w.load(file({ ...b, s101: B }, 2));
  assert.equal((await w.rows()).s101.section, '002');
  assert.deepEqual((await w.load(file({ ...a, s100: 'CAI3801.901S27' }, 1))).p.changed, []);
  const left = await w.load(file(without({ ...a, s100: 'CAI3801.901S27' }, 's101'), 1));
  assert.deepEqual([left.p.dropped, (await w.rows()).s101.status, (await w.rows()).s101.section], [[], 'active', '002']);
  // they leave the second course too
  assert.deepEqual((await w.load(file(b, 2))).p.dropped.map((x) => x.login), ['s101']);
  // course, the old course's file first: dropped, then back
  await w.load(file(without({ ...a, s100: 'CAI3801.901S27' }, 's101', 's102'), 1));
  const back = await w.load(file({ ...b, s102: B }, 2));
  assert.deepEqual([back.p.added.map((x) => [x.login, x.back]), (await w.rows()).s102.section], [[['s102', true]], '002']);
  // back to the first course while the second still lists them, then not
  await w.load(file(without({ ...a, s100: 'CAI3801.901S27' }, 's101'), 1)); await w.load(file(b, 2));
  assert.deepEqual([(await w.rows()).s102.status, (await w.rows()).s102.section], ['active', '001']);
});

test('a section renamed in Canvas is the same course, and people who left it are still dropped', async () => {
  const w = await world(), a = many(100, 6, A);
  await w.load(file(a, 1)); await w.load(file(many(200, 5, B), 2));
  const { p } = await w.load(file(without(many(100, 6, 'CAI 3801 section 001'), 's105'), 1));
  assert.deepEqual([p.courses.updates.map((c) => c.names), p.dropped.map((x) => x.login), p.added, p.ask], [[[A]], ['s105'], [], []]);
  assert.deepEqual((await w.rows()).s100.from.map((f) => f.name), ['CAI 3801 section 001'], 'the old name is gone');
});

test('nobody drops a whole section by accident: it stays until it is ticked by name', async () => {
  const w = await world(), a = { ...many(100, 6, A), ...many(150, 6, 'CAI3801.901S27') };
  await w.load(file(a, 1)); await w.load(file(many(200, 5, B), 2));
  await w.post('/class/roster/links', { who: 'all' });
  const cut = file(many(100, 5, A), 1), p = await w.preview(cut); // 901 is not in the file, and one left 001
  assert.deepEqual([p.dropped.map((x) => x.login), p.ask.map((g) => [g.name, g.why, g.n, g.of, g.drop])], [['s105'], [['CAI3801.901S27', 'most', 6, 6, false]]]);
  await w.load(cut);
  assert.equal((await w.active()).length, 16);
  assert.equal((await w.db.find('tokens')).filter((t) => t.kind === 'claim').length, 16, 'their links still work');
  const drop = [p.ask[0].key];
  assert.equal((await w.post('/class/roster/import', { text: cut, drop, stamp: (await w.preview(cut)).stamp })).s, 409, 'a tick after the preview is not enough');
  assert.equal((await w.load(cut, { drop })).r.dropped, 6);
  assert.equal((await w.active()).length, 10);
});

test('rows from before the source was kept are never dropped silently', async () => {
  const w = await world(), a = many(100, 6, A);
  await w.load(file(a, 1)); await w.load(file(many(200, 5, B), 2));
  for (const r of await w.db.find('roster')) { const { from: _f, ...old } = r; await w.db.put('roster', r.id, old); }
  assert.equal((await w.fac('GET', '/api/c/class/roster')).d.noSource, 11);
  const text = file(without(a, 's100'), 1), p = await w.preview(text);
  assert.deepEqual([p.dropped, p.ask.map((g) => [g.name, g.why, g.n, g.of])], [[], [['001', 'old', 1, 6], ['002', 'old', 5, 5]]]);
  await w.load(text);
  assert.equal((await w.active()).length, 11);
  assert.deepEqual((await w.load(text, { drop: ['old:001'] })).p.dropped.map((x) => x.login), ['s100']);
  assert.equal((await w.fac('GET', '/api/c/class/roster')).d.noSource, 5, 'the other course is asked about when its file comes');
});

test('one merged file covers both courses; leaving a section out does not touch it', async () => {
  const w = await world(), a = many(100, 4, A), b = many(200, 4, B);
  await w.load(file(a, 1)); await w.load(file(b, 2));
  const { p } = await w.load(file(without({ ...a, ...b }, 's100', 's200')));
  assert.deepEqual([p.courses.updates.length, p.dropped.map((x) => x.login).sort()], [2, ['s100', 's200']]);
  const out = await w.load(file({ ...a, ...without(b, 's201', 's202') }), { map: { [A]: '001', [B]: '' } });
  assert.deepEqual([out.p.dropped, out.p.ask, (await w.active()).length], [[], [], 7]);
  // merged from the start, then one course alone: the other half is asked about, and stays
  const v = await world(); await v.load(file({ ...a, ...b }));
  const one = await v.load(file(a, 1));
  assert.deepEqual([one.p.ask.map((g) => [g.name, g.n]), (await v.active()).length], [[[B, 4]], 8]);
});

test('a Canvas course with nobody left has no file, so faculty say so, with the count', async () => {
  const w = await world(), a = many(100, 3, A);
  await w.load(file(a, 1)); await w.load(file({ ...many(200, 3, B), s100: B }, 2));
  const bad = await w.post('/class/roster/preview', { text: HEAD.replace('{c}', 1) });
  assert.match(bad.d.message, /Drop everyone/);
  const list = (await w.fac('GET', '/api/c/class/roster')).d.courses, gone = list.find((c) => c.names[0] === A);
  assert.deepEqual(list.map((c) => c.students), [3, 4]);
  assert.equal((await w.post('/class/roster/empty', { course: gone.id, count: 2 })).s, 409);
  assert.deepEqual((await w.post('/class/roster/empty', { course: gone.id, count: 3 })).d.dropped, 2);
  assert.deepEqual(await w.active(), ['s100', 's200', 's201', 's202'], 'the one who is in both stays');
});

test('two courses whose sections share a name are told apart by their students', () => {
  const row = (login, course) => ({ sisLoginId: login, name: login, section: '1', status: 'active', userId: null, from: [{ course, name: 'Main', section: '1' }] });
  const roster = [...['a1', 'a2', 'a3'].map((l) => row(l, 'A')), ...['b1', 'b2', 'b3'].map((l) => row(l, 'B'))], who = (l) => ({ login: l, name: l, canvasId: '', sisUserId: '', sections: ['Main'] });
  const run = (list) => compareRoster({ file: list.map(who), map: { Main: '1' }, roster, users: [] });
  assert.deepEqual([run(['c1', 'c2']).dropped, run(['c1', 'c2']).ask], [[], []], 'a third course');
  assert.deepEqual(run(['b1', 'b2', 'a1']).dropped.map((x) => x.login), ['b3']);
});
