// The weekly goal, the extra review case, "Caught it" marks and the pulse. Fictional people only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bandOf, bandLabel, targetStep, visible, finished, enrolled, figures, marksFrom, pulseTotals } from '../classroom/goals.js';
import { BY_ID } from '../classroom/core-files.js';
import { NEW_CLASS } from '../classroom/settings.js';
import { createMemoryDocStore } from '../classroom/store.js';
import { register } from '../classroom/goals.js';
import { boot } from './helpers.mjs';

const done = { judge: true, design: true, say: true, stretch: true, credited: true };
const MON_W6 = Date.parse('2027-02-15T15:00:00Z'); // a Monday in week 6 of a term that starts on January 11

/** A class of n enrolled students in two groups, written straight into the store. */
async function fill(x, sizes, { finishedIn = {}, week = 6, features = {} } = {}) {
  const cls = await x.db.get('classes', x.cid);
  await x.db.put('classes', x.cid, { ...cls, termStart: '2027-01-11', breakStart: '2027-03-15', features: { ...NEW_CLASS, groups: true, ...features } });
  for (const [g, size] of Object.entries(sizes)) {
    await x.db.put('tagroups', g, { classId: x.cid, name: g });
    for (let i = 0; i < size; i += 1) {
      const login = `${g}-${i}`, userId = `usr_${login}`;
      await x.db.put('roster', `${x.cid}:${login}`, { classId: x.cid, sisLoginId: login, name: 'Fictional ' + login, status: 'active', userId });
      await x.db.put('tamembers', `${x.cid}:${login}`, { classId: x.cid, sisLoginId: login, groupId: g, active: true, userId });
      if (i < (finishedIn[g] || 0)) await x.db.put('progress', userId, { classId: x.cid, userId, items: {}, weeks: { [week]: { ...done } } });
    }
  }
}
/** Ties a signed-in student to a roster row. */
async function link(x, s, login) {
  await x.db.put('users', s.id, { ...await x.db.get('users', s.id), sisLoginId: login });
  for (const c of ['roster', 'tamembers']) { const r = await x.db.get(c, `${x.cid}:${login}`); await x.db.put(c, r.id, { ...r, userId: s.id }); }
}

test('figures go in steps of 10, with one word for each end', () => {
  assert.deepEqual([0, 9, 10, 19, 79, 80, 89, 90, 100].map((p) => bandOf(p, 100)), [0, 0, 10, 10, 70, 80, 80, 90, 90]);
  assert.equal(bandOf(3, 10), 30); assert.equal(bandOf(0, 0), 0); assert.equal(bandOf(29, 100), 20);
  assert.deepEqual([bandLabel(0), bandLabel(40), bandLabel(90)], ['under 10%', '40%', '90% or more']);
  assert.deepEqual([50, 80, 83, 90, 95, 100].map(targetStep), [50, 80, 90, 90, 90, 90], 'met never tells more than the step');
});
test('a figure is hidden when it, or the people outside the group, are fewer than the smallest group', () => {
  assert.deepEqual(visible({ n: 9 }, { n: 100 }, 10), { course: true, group: false });
  assert.deepEqual(visible({ n: 92 }, { n: 100 }, 10), { course: true, group: false }, 'course minus group would describe 8 people');
  assert.deepEqual(visible({ n: 90 }, { n: 100 }, 10), { course: true, group: true });
  assert.deepEqual(visible({ n: 40 }, { n: 40 }, 10), { course: true, group: true });
  assert.deepEqual(visible(null, { n: 9 }, 10), { course: false, group: false });
});
test('silent students, students without an account and moved students count where they are now; dropped ones do not', () => {
  const roster = [['a', 'active', 'u1'], ['b', 'active', null], ['c', 'dropped', 'u3'], ['d', 'active', 'u4']].map(([sisLoginId, status, userId]) => ({ sisLoginId, status, userId }));
  const members = [['a', 'g1'], ['b', 'g1'], ['c', 'g1'], ['d', 'g2']].map(([sisLoginId, groupId]) => ({ sisLoginId, groupId, active: sisLoginId !== 'c' }));
  const people = enrolled({ roster, members, users: [] });
  assert.equal(people.length, 3);
  const f = figures(people, new Map([['u1', { weeks: { 4: done } }], ['u3', { weeks: { 4: done } }]]), 4);
  assert.deepEqual(f, { course: { n: 3, band: 30 }, groups: { g1: { n: 2, band: 50 }, g2: { n: 1, band: 0 } } });
  assert.equal(enrolled({ roster: [], members: [], users: [{ id: 'x', role: 'student' }, { id: 'y', role: 'student', disabled: true }, { id: 'z', role: 'ta' }] }).length, 1);
});
test('finished means the week counts: late work does not, a correction does, and no deadline means all four moves', () => {
  assert.equal(finished({ weeks: { 4: { ...done, credited: false } } }, 4), false);
  assert.equal(finished({ weeks: { 4: { credited: true } } }, 4), true);
  assert.equal(finished({ weeks: { 4: { ...done, credited: null } } }, 4), true);
  assert.equal(finished({ weeks: { 4: { judge: true, credited: null } } }, 4), false);
  assert.equal(finished(null, 4), false);
});

test('a student gets only steps, for their own group and the course, and the same ones all day', async () => {
  let now = MON_W6;
  const x = await boot({ clock: () => now });
  await fill(x, { g1: 20, g2: 30 }, { finishedIn: { g1: 13, g2: 7 } });
  const s = await x.join(); await link(x, s, 'g1-19');
  const r = await s('GET', '/api/c/me/goal');
  assert.deepEqual(r.d, { week: 6, target: 80, figures: [{ who: 'group', band: 60, label: '60%', met: false }, { who: 'course', band: 40, label: '40%', met: false }], cases: [] });
  assert.ok(!/65|13|"n"|g1|g2|usr_/.test(r.text), 'no count, exact figure, group id or person: ' + r.text);
  // ten more finish during the day: nothing moves until tomorrow
  for (let i = 0; i < 6; i += 1) await x.db.put('progress', `usr_g1-${13 + i}`, { classId: x.cid, userId: `usr_g1-${13 + i}`, items: {}, weeks: { 6: { ...done } } });
  assert.deepEqual((await s('GET', '/api/c/me/goal')).d, r.d);
  now += 86400_000;
  const next = (await s('GET', '/api/c/me/goal')).d;
  assert.deepEqual(next.figures.map((f) => [f.who, f.label, f.met]), [['group', '90% or more', true], ['course', '50%', false]]);
  assert.deepEqual(next.cases.map((c) => c.week), [6]); assert.ok(next.cases[0].case && next.cases[0].ask && next.cases[0].answer);
  // the page itself doesn't carry the figures either
  assert.ok(!/"band"|"opened"/.test((await s('GET', '/')).text));
  await x.close();
});
test('small groups, small rests, switched-off figures and early weeks send nothing', async () => {
  const x = await boot({ clock: () => MON_W6 });
  await fill(x, { g1: 9, g2: 30 }, { finishedIn: { g1: 9 } });
  const s = await x.join(); await link(x, s, 'g1-0');
  const who = async (c = s) => (await c('GET', '/api/c/me/goal')).d.figures.map((f) => f.who);
  assert.deepEqual(await who(), ['course']);
  const t = await x.join(); await link(x, t, 'g2-0');
  assert.deepEqual(await who(t), ['course'], 'with nine people outside the group, the two figures would describe them');
  const set = (f) => x.fac('POST', '/api/c/class/features', f);
  assert.equal((await set({ minCell: 40 })).s, 200); assert.deepEqual(await who(t), [], 'a stricter smallest group applies at once');
  await set({ minCell: 10, courseGoal: false }); assert.deepEqual(await who(t), []);
  await set({ courseGoal: true, firstWeek: 7 }); assert.deepEqual((await t('GET', '/api/c/me/goal')).d, { week: 6, figures: [], cases: [] });
  assert.equal((await x.fac('GET', '/api/c/me/goal')).s, 403);
  await x.close();
});
test('Sunday night work counts on Monday, and a case that opened stays open', async () => {
  let now = MON_W6 - 14 * 3600_000; // Sunday evening of week 5
  const x = await boot({ clock: () => now });
  await fill(x, { g1: 20, g2: 20 }, { finishedIn: { g1: 15 }, week: 5 });
  const s = await x.join(); await link(x, s, 'g1-0');
  await x.db.put('progress', s.id, { classId: x.cid, userId: s.id, items: {}, weeks: { 5: { ...done } } });
  let d = (await s('GET', '/api/c/me/goal')).d;
  assert.deepEqual([d.week, d.figures[0].band, d.cases.length], [5, 70, 0]);
  await x.db.put('progress', 'usr_g1-19', { classId: x.cid, userId: 'usr_g1-19', items: {}, weeks: { 5: { ...done } } });
  now = MON_W6; d = (await s('GET', '/api/c/me/goal')).d;
  assert.deepEqual([d.week, d.figures[0].label, d.cases.map((c) => c.week)], [6, 'under 10%', [5]]);
  for (const g of ['g1-1', 'g1-2', 'g1-3']) await x.db.del('progress', 'usr_' + g);
  now += 86400_000;
  assert.deepEqual((await s('GET', '/api/c/me/goal')).d.cases.map((c) => c.week), [5]);
  await x.close();
});
test('650 students opening the page read each collection once, together', async () => {
  const x = await boot({ clock: () => MON_W6 });
  await fill(x, { g1: 130, g2: 130, g3: 130, g4: 130, g5: 130 }, { finishedIn: { g1: 60, g2: 120 } });
  const s = await x.join(); await link(x, s, 'g1-0');
  x.ctl.delay = 5; x.ctl.calls = {};
  const all = await Promise.all(Array.from({ length: 40 }, () => s('GET', '/api/c/me/goal')));
  assert.ok(all.every((r) => r.s === 200 && r.d.figures.length === 2));
  for (const c of ['progress', 'roster', 'tamembers', 'users', 'goals']) assert.equal(x.ctl.calls['find:' + c], 1, c);
  assert.equal(x.ctl.calls['get:progress'], undefined);
  x.ctl.calls = {}; await s('GET', '/api/c/me/goal');
  assert.deepEqual(Object.keys(x.ctl.calls).filter((k) => /find|put/.test(k)), [], 'the rest of the day reads nothing in bulk');
  await x.close();
});
test('a database error is not kept: the next student tries again', async () => {
  const x = await boot({ clock: () => MON_W6 });
  await fill(x, { g1: 20 }, {}); const s = await x.join(); await link(x, s, 'g1-0');
  x.ctl.fail = (op, c) => op === 'find' && c === 'progress';
  assert.equal((await s('GET', '/api/c/me/goal')).s, 500);
  x.ctl.fail = null; assert.equal((await s('GET', '/api/c/me/goal')).d.figures.length, 2);
  await x.close();
});

/* ---------- marks and the pulse, with a stand-in for the answers module ---------- */
const CALLS = Object.values(BY_ID).filter((x) => x.type === 'call'), SPOTS = Object.values(BY_ID).filter((x) => x.type === 'spot');
const at = (list, from) => list.filter((x) => x.week >= from);
test('one private mark per item, for overruling a wrong AI, keeping a right one, or finding the line first time', () => {
  const [a, b, c, d] = at(CALLS, 6), spot = at(SPOTS, 6)[0], early = CALLS.find((x) => x.week < 6);
  const items = { [a.id]: { done: true, ai: 'caught', first: 0, tries: 1 }, [b.id]: { done: true, ai: 'trusted' }, [c.id]: { done: true, ai: 'missed' }, [d.id]: { done: true, ai: 'doubted' }, [early.id]: { done: true, ai: 'caught' }, 'w07-made-up': { done: true, ai: 'caught' } };
  if (spot) items[spot.id] = { done: true, first: 1 };
  const m = marksFrom({ items }, 6);
  assert.deepEqual(new Set(m.map((x) => x.itemId + x.how)), new Set([a.id + 'overruled', b.id + 'kept', ...(spot ? [spot.id + 'found'] : [])]));
  for (const x of m) { assert.deepEqual(Object.keys(x), ['itemId', 'week', 'how', 'q']); assert.ok(x.q, 'says which question'); }
  if (spot) assert.equal(marksFrom({ items: { [spot.id]: { done: true, first: 0, tries: 2 } } }, 6).length, 0, 'a later try is a replay');
});
function fakeCtx({ now = 6, features = {}, moves, items = {} } = {}) {
  const store = createMemoryDocStore(), routes = {}, cls = { id: 'c', features: { ...NEW_CLASS, ...features } };
  class HttpError extends Error { constructor(status, code, m) { super(m); this.status = status; this.code = code; } }
  const add = (m) => (p, ...h) => { routes[m + ' ' + p] = h.pop(); }, api = { get: add('GET'), post: add('POST') };
  const ctx = {
    store, clock: () => MON_W6, auth: () => () => {}, HttpError, bad: (m) => new HttpError(400, 'bad_request', m), classOf: async () => cls, settingsOf: (c) => c.features, withLock: (k, f) => f(), whileActive: (u, f) => f({ id: u }),
    weekOf: () => now, today: () => '2027-02-15', rateLimiter: () => ({ hit: () => true }), staffRoute: (m, p, o, h) => { routes[m.toUpperCase() + ' ' + p] = h; },
    progressOf: async () => ({ items, weeks: {} }), creditFor: async () => ({ moves, credited: false }),
  };
  register(api, ctx);
  const call = async (key, req = {}) => { let out; await routes[key]({ user: { id: 'u1', role: 'student' }, params: {}, query: {}, cls, ...req }, { json: (v) => { out = JSON.parse(JSON.stringify(v)); } }); return out; };
  return { call, store, ctx };
}
test('marks are hidden before their first week, and carry no score', async () => {
  const a = at(CALLS, 6)[0], items = { [a.id]: { done: true, ai: 'caught' } };
  assert.deepEqual(await fakeCtx({ now: 5, items }).call('GET /me/marks'), { shown: false, marks: [] });
  const r = await fakeCtx({ now: 6, items }).call('GET /me/marks');
  assert.equal(r.shown, true); assert.equal(r.marks.length, 1); assert.ok(!/score|xp|points/i.test(JSON.stringify(Object.keys(r.marks[0]))));
  assert.deepEqual(await fakeCtx({ now: 6, items, features: { serverMarking: false } }).call('GET /me/marks'), { shown: false, marks: [] });
});
test('the pulse opens after the four moves, is one answer a week, and never touches credit', async () => {
  const all = Object.fromEntries(['judge', 'design', 'say', 'stretch'].map((m) => [m, { done: true }])), body = { week: 6, clear: 'mostly', explain: 'partly' };
  await assert.rejects(fakeCtx({ moves: { ...all, say: { done: false } } }).call('POST /me/pulse', { body }), { status: 409 });
  const f = fakeCtx({ moves: all });
  for (const b of [{ ...body, clear: 'x' }, { week: 6, clear: 'clear' }, { ...body, week: 15 }]) await assert.rejects(f.call('POST /me/pulse', { body: b }), { status: 400 });
  await f.call('POST /me/pulse', { body }); await f.call('POST /me/pulse', { body: { ...body, clear: 'clear', note: 'x' } });
  const saved = await f.store.find('pulse');
  assert.equal(saved.length, 1); assert.deepEqual(Object.keys(saved[0]).sort(), ['at', 'classId', 'clear', 'explain', 'id', 'userId', 'week']);
  assert.deepEqual(await f.call('GET /me/pulse/:week', { params: { week: '6' } }), { answer: { clear: 'clear', explain: 'partly' }, help: false });
  assert.deepEqual([(await f.store.find('progress')).length, (await f.store.find('creditfixes')).length], [0, 0]);
});
test('asking the TA for help works before the moves are done, is kept apart from the two answers, and needs TA groups', async () => {
  const none = { judge: { done: false } }, f = fakeCtx({ moves: none, features: { groups: true } });
  assert.deepEqual(await f.call('POST /me/pulse', { body: { week: 6, help: true } }), { answer: null, help: true });
  const [p] = await f.store.find('pulse'); assert.deepEqual([p.help, p.week, p.userId, p.clear], [true, 6, 'u1', undefined]);
  assert.equal(pulseTotals((await f.store.find('pulse')).filter((x) => x.clear), 1), null);
  assert.equal((await f.call('POST /me/pulse', { body: { week: 6, help: false } })).help, false);
  await assert.rejects(f.call('POST /me/pulse', { body: { week: 5, help: true } }), { status: 400 });
  await assert.rejects(fakeCtx({ moves: none }).call('POST /me/pulse', { body: { week: 6, help: true } }), { status: 404 });
});
test('staff see pulse totals in steps of 10 percent, from 10 answers up, and no names', async () => {
  const f = fakeCtx(), put = (n) => f.store.put('pulse', 'u' + n + ':w6', { userId: 'u' + n, classId: 'c', week: 6, clear: n < 4 ? 'unclear' : 'clear', explain: 'yes' });
  for (let i = 0; i < 9; i += 1) await put(i);
  assert.equal((await f.call('GET /class/pulse')).weeks[5].totals, null);
  await put(9); const r = await f.call('GET /class/pulse');
  assert.deepEqual(r.weeks[5].totals, { answers: 10, clear: { clear: 60, mostly: 0, unclear: 40 }, explain: { yes: 100, partly: 0, no: 0 } });
  assert.ok(!/"u\d|userId/.test(JSON.stringify(r)));
  assert.equal(pulseTotals([], 10), null);
});
