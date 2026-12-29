// The weekly goal, the extra review case, "Caught it" marks and the pulse. Fictional people only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bandOf, bandLabel, targetStep, visible, finished, enrolled, figures, settle, marksFrom, pulseTotals } from '../classroom/goals.js';
import { answersBand, share } from '../classroom/week-totals.js';
import { BY_ID } from '../classroom/core-files.js';
import { NEW_CLASS } from '../classroom/settings.js';
import { createMemoryDocStore } from '../classroom/store.js';
import { register } from '../classroom/goals.js';
import { boot } from './helpers.mjs';
import { bodies, sid, written } from './answers-kit.mjs';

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
  assert.deepEqual(f, { course: { n: 3, done: 1 }, groups: { g1: { n: 2, done: 1 }, g2: { n: 1, done: 0 } } });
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
  for (const g of [17, 18, 19]) await x.db.put('progress', 'usr_g1-' + g, { classId: x.cid, userId: 'usr_g1-' + g, items: {}, weeks: { 5: { ...done } } });
  now = MON_W6; d = (await s('GET', '/api/c/me/goal')).d;
  assert.deepEqual([d.week, d.figures[0].label, d.cases.map((c) => c.week)], [6, 'under 10%', [5]]);
  for (const g of ['g1-1', 'g1-2', 'g1-3', 'g1-4', 'g1-5']) await x.db.del('progress', 'usr_' + g);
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
function fakeCtx({ now = 6, features = {}, moves, items = {}, noDates = false } = {}) {
  const time = { now: MON_W6 };
  const store = createMemoryDocStore(), routes = {}, cls = { id: 'c', features: { ...NEW_CLASS, ...features } };
  class HttpError extends Error { constructor(status, code, m) { super(m); this.status = status; this.code = code; } }
  const add = (m) => (p, ...h) => { routes[m + ' ' + p] = h.pop(); }, api = { get: add('GET'), post: add('POST') };
  const ctx = {
    store, clock: () => time.now, dueAt: (c, w) => (noDates ? null : MON_W6 + (w - 6) * 7 * 86400_000 + 6 * 86400_000 + 13 * 3600_000), sweeps: [], auth: () => () => {}, HttpError, bad: (m) => new HttpError(400, 'bad_request', m), classOf: async () => cls, settingsOf: (c) => c.features, withLock: (k, f) => f(), whileActive: (u, f) => f({ id: u }),
    weekOf: () => now + Math.floor((time.now - MON_W6) / (7 * 86400_000)), today: () => '2027-02-15', rateLimiter: () => ({ hit: () => true }), staffRoute: (m, p, o, h) => { routes[m.toUpperCase() + ' ' + p] = h; },
    progressOf: async () => ({ items, weeks: {} }), creditFor: async () => ({ moves, credited: false }),
  };
  register(api, ctx);
  const call = async (key, req = {}) => { let out; await routes[key]({ user: { id: 'u1', role: 'student' }, params: {}, query: {}, cls, ...req }, { json: (v) => { out = JSON.parse(JSON.stringify(v)); } }); return out; };
  return { call, store, ctx, time, cls };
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
  assert.deepEqual(await f.call('GET /me/pulse/:week', { params: { week: '6' } }), { answer: { clear: 'clear', explain: 'partly' }, open: true, help: false });
  assert.deepEqual([(await f.store.find('progress')).length, (await f.store.find('creditfixes')).length], [0, 0]);
});
test('asking the TA for contact is its own record, works before the moves are done, and needs TA groups', async () => {
  const none = { judge: { done: false } }, all = Object.fromEntries(['judge', 'design', 'say', 'stretch'].map((m) => [m, { done: true }])), f = fakeCtx({ moves: all, features: { groups: true } });
  await f.call('POST /me/pulse', { body: { week: 6, clear: 'unclear', explain: 'no' } });
  assert.equal((await f.call('POST /me/contact-me', { body: { week: 6, help: true } })).help, true);
  const named = (await f.store.find('pulse')).filter((p) => 'help' in p).map((p) => ({ ...p, at: 0 }));
  assert.deepEqual(named, [{ id: 'u1:w6:contact', classId: 'c', userId: 'u1', week: 6, help: true, at: 0 }], 'the record the contact list reads holds no answer');
  assert.ok((await f.store.find('pulse')).filter((p) => p.clear).every((p) => !('help' in p)));
  assert.equal((await f.call('POST /me/contact-me', { body: { week: 6, help: false } })).help, false);
  await assert.rejects(f.call('POST /me/contact-me', { body: { week: 5, help: true } }), { status: 400 });
  await assert.rejects(f.call('POST /me/contact-me', { body: { week: 6, help: 'yes' } }), { status: 400 });
  await fakeCtx({ moves: none, features: { groups: true } }).call('POST /me/contact-me', { body: { week: 6, help: true } });
  await assert.rejects(fakeCtx({ moves: none }).call('POST /me/contact-me', { body: { week: 6, help: true } }), { status: 404 });
});

/* ---------- pulse totals: nothing that moves with one answer ---------- */
const DAY = 86400_000;
const answer = (f, n, o = {}) => f.store.put('pulse', `u${n}:w6`, { userId: 'u' + n, classId: 'c', week: 6, clear: 'clear', explain: 'yes', at: '2027-02-16T15:00:00.000Z', ...o });
const week6 = async (f) => (await f.call('GET /class/pulse')).weeks.find((w) => w.week === 6);
test('before a week closes staff get the same answer whether nobody, ten or eleven students answered', async () => {
  const f = fakeCtx(), none = await f.call('GET /class/pulse');
  assert.deepEqual(none.weeks.at(-1), { week: 6, open: true });
  for (let i = 0; i < 10; i += 1) await answer(f, i);
  assert.deepEqual(await f.call('GET /class/pulse'), none);
  await answer(f, 10, { clear: 'unclear' }); assert.deepEqual(await f.call('GET /class/pulse'), none);
});
test('the published total never moves: not for a late answer, a changed one, a deleted account or a moved deadline', async () => {
  const all = Object.fromEntries(['judge', 'design', 'say', 'stretch'].map((m) => [m, { done: true }])), f = fakeCtx({ moves: all });
  for (let i = 0; i < 12; i += 1) await answer(f, i, { clear: i < 4 ? 'unclear' : 'clear', explain: i < 6 ? 'yes' : 'partly' });
  f.time.now += 7 * DAY; // the week has closed and nobody has looked yet
  await answer(f, 50, { clear: 'mostly', at: new Date(f.time.now).toISOString() });
  const first = await f.call('GET /class/pulse'), w = first.weeks.find((x) => x.week === 6);
  assert.deepEqual(w, { week: 6, answers: '10 to 19', clear: { clear: '70%', mostly: 'almost no one', unclear: '30%' }, explain: { yes: '50%', partly: '50%', no: 'almost no one' } });
  await answer(f, 51, { clear: 'unclear' }); await answer(f, 0, { clear: 'mostly' }); for (const u of [1, 2, 3]) await f.store.del('pulse', `u${u}:w6`);
  f.ctx.dueAt = () => f.time.now + DAY;
  assert.deepEqual(await f.call('GET /class/pulse'), first);
  await assert.rejects(f.call('POST /me/pulse', { body: { week: 6, clear: 'clear', explain: 'yes' } }), { status: 409 }, 'a published week takes no more answers');
  assert.equal((await f.call('GET /me/pulse/:week', { params: { week: '6' } })).open, false);
});
test('too few answers stay hidden for good, a stricter smallest group hides more, and a class without dates publishes nothing', async () => {
  const f = fakeCtx(); for (let i = 0; i < 9; i += 1) await answer(f, i);
  f.time.now += 7 * DAY; assert.deepEqual(await week6(f), { week: 6, few: true });
  await answer(f, 9); assert.deepEqual(await week6(f), { week: 6, few: true });
  const g = fakeCtx(); for (let i = 0; i < 17; i += 1) await answer(g, i); g.time.now += 7 * DAY;
  assert.equal((await week6(g)).answers, '10 to 19');
  g.cls.features = { ...NEW_CLASS, minCell: 15 }; assert.deepEqual(await week6(g), { week: 6, few: true });
  const h = fakeCtx({ noDates: true }); for (let i = 0; i < 20; i += 1) await answer(h, i); h.time.now += 7 * DAY;
  assert.deepEqual((await h.call('GET /class/pulse')).weeks, []);
});
test('counts are bands and shares are steps, with words when nearly everyone agrees', () => {
  assert.deepEqual([10, 19, 20, 99, 100, 650].map(answersBand), ['10 to 19', '10 to 19', '20 to 29', '90 to 99', '100 or more', '100 or more']);
  assert.deepEqual([[0, 20], [2, 20], [3, 20], [10, 20], [16, 20], [17, 20], [20, 20]].map(([a, b]) => share(a, b)), ['almost no one', 'almost no one', '20%', '50%', '80%', 'almost everyone', 'almost everyone']);
  assert.equal(pulseTotals(Array.from({ length: 9 }, () => ({ clear: 'clear', explain: 'yes' })), 10), null);
  assert.deepEqual(pulseTotals(Array.from({ length: 10 }, (_, i) => ({ clear: i ? 'clear' : 'unclear', explain: 'yes' })), 10).clear, { clear: 'almost everyone', mostly: 'almost no one', unclear: 'almost no one' });
});

const routesOf = (router) => router.stack.filter((l) => l.route).flatMap((l) => Object.keys(l.route.methods).map((m) => ({ method: m.toUpperCase(), path: l.route.path, staff: l.route.stack.some((x) => x.handle.staffAction) })));
/** Every page and list a person can open, as text. Ids in paths point at one student and one group. */
async function everything(x, client, pick, sid) {
  const out = {};
  for (const r of routesOf(x.app.locals.api)) if (r.method === 'GET' && pick(r)) {
    const p = r.path.replace(/:(uid|userId)\b/, sid).replace('/groups/:id', '/groups/g1').replace(/:week|:n\b/, '5').replace(':app', 'studio').replace(/:\w+/g, 'x');
    out[r.path] = (await client('GET', '/api/c' + p)).text;
  }
  out.page = (await client('GET', '/')).text;
  return out;
}
// The time a file was made differs by nature; anything else must be equal.
const plain = (t) => t.replace(/"(exportedAt|generatedAt|ts|lastSeen)":("[^"]*"|\d+)/g, '"$1":0');
test('one more pulse answer changes nothing any staff member or other student can open, and no answer carries a name', async () => {
  const x = await boot({ clock: () => MON_W6 });
  await fill(x, { g1: 20, g2: 20 }, { week: 5 });
  const put = (login, week, clear) => x.db.put('pulse', `usr_${login}:w${week}`, { userId: 'usr_' + login, classId: x.cid, week, clear, explain: 'no', at: week === 5 ? '2027-02-10T15:00:00.000Z' : '2027-02-15T14:00:00.000Z' });
  for (let i = 0; i < 12; i += 1) { await put('g1-' + i, 5, i % 2 ? 'mostly' : 'unclear'); await put('g1-' + i, 6, 'mostly'); }
  await x.db.put('pulse', 'usr_g1-3:w6:contact', { classId: x.cid, userId: 'usr_g1-3', week: 6, help: true, at: '2027-02-15T14:00:00.000Z' });
  for (let i = 0; i < 19; i += 1) await x.db.put('users', 'usr_g1-' + i, { classId: x.cid, role: 'student', name: 'Fictional ' + i, email: `f${i}@example.test`, section: '001', sisLoginId: 'g1-' + i, createdAt: '2027-01-12T15:00:00Z', lastSeen: '2027-02-15T14:00:00Z' });
  const s = await x.join('Other Student'); await link(x, s, 'g1-19');
  const invite = (await x.fac('POST', '/api/c/class/ta-invite', { all: true })).d.link.split('#')[1], ta = x.client();
  const taId = (await ta('POST', '/api/c/link/use', { token: invite, name: 'Tia Example', email: 'tia@example.test', password: 'fictional pass phrase 2' })).d.user.id;
  await x.db.put('users', taId, { ...await x.db.get('users', taId), ferpaTrainedAt: '2027-01-05' });
  await x.db.put('tagroups', 'g1', { ...await x.db.get('tagroups', 'g1'), ownerTaId: taId, cover: null, rev: 1 });
  const staff = (r) => r.staff && !/access|audit/.test(r.path), own = (r) => /^\/me\//.test(r.path);
  const look = async () => ({ fac: await everything(x, x.fac, staff, 'usr_g1-1'), ta: await everything(x, ta, staff, 'usr_g1-1'), other: await everything(x, s, own, s.id) });
  await look(); const before = await look();
  await put('g1-15', 5, 'clear'); await put('g1-15', 6, 'unclear');
  const after = await look();
  let n = 0;
  for (const who of ['fac', 'ta', 'other']) for (const [p, text] of Object.entries(before[who])) { n += 1; assert.equal(plain(after[who][p]), plain(text), `${who} ${p}`); }
  assert.ok(n > 60, 'compared ' + n);
  for (const who of ['fac', 'ta']) for (const [p, text] of Object.entries(after[who])) if (p !== '/class/pulse' && p !== 'page') assert.ok(!/"(clear|explain)":/.test(text.replace(/"kind":"pulse"[^]*?\}\}/g, '')), `${who} ${p} holds a check-in answer`);
  assert.ok(!/usr_|g1-/.test(after.fac['/class/pulse']));
  assert.match(after.fac['/class/pulse'], /"week":6,"open":true/);
  assert.match(after.ta['/class/contacts'], /Asked their TA to contact them in week 6/); assert.ok(!/unclear|mostly/.test(after.ta['/class/contacts']));
  await x.close();
});

/* ---------- the same question for the goal ---------- */
test('one person at the edge of a step moves no figure, today or on a later day; three do', () => {
  const first = settle(null, { n: 20, done: 9 });
  assert.equal(first.band, 40);
  assert.equal(settle(first, { n: 20, done: 10 }).band, 40, 'the tenth of 20 would show 50%');
  assert.equal(settle(settle(first, { n: 20, done: 10 }), { n: 20, done: 11 }).band, 40, 'two people over two days');
  assert.equal(settle(settle(first, { n: 20, done: 10 }), { n: 20, done: 12 }).band, 60);
  assert.equal(settle(settle(null, { n: 20, done: 10 }), { n: 21, done: 10 }).band, 50, 'one person joining');
  assert.equal(settle(first, { n: 9, done: 9 }).n, 9, 'the size used for hiding small groups is always the real one');
});
test('one more finished student changes nothing another student can open, the same day or the next', async () => {
  let now = MON_W6; const x = await boot({ clock: () => now });
  await fill(x, { g1: 20, g2: 20 }, { finishedIn: { g1: 9, g2: 10 } });
  const s = await x.join(); await link(x, s, 'g1-19');
  const goal = async () => (await s('GET', '/api/c/me/goal')).text, before = await goal();
  assert.match(before, /"band":40.*"band":40/);
  const finish = (i) => x.db.put('progress', 'usr_g1-' + i, { classId: x.cid, userId: 'usr_g1-' + i, items: {}, weeks: { 6: { ...done } } });
  await finish(9); assert.equal(await goal(), before);
  now += DAY; assert.equal(await goal(), before, 'group 10 of 20 and course 20 of 40 are both past an edge');
  await finish(10); now += DAY; assert.equal(await goal(), before);
  await finish(11); now += DAY; assert.notEqual(await goal(), before);
  await x.close();
});

/* ---------- with the real answers module, over HTTP ---------- */
test('a student does week 6 for real: marks, check-in, contact request, credit untouched, and nothing leaks', async () => {
  let now = MON_W6; const x = await boot({ clock: () => now });
  await fill(x, { g1: 20 }, { features: { groups: true } });
  const s = await x.join('Riley Morgan'); await link(x, s, 'g1-0');
  const send = async (b) => { const r = await s('POST', '/api/c/me/answers', { ...b, sendId: sid() }); assert.equal(r.s, 200, r.text); return r.d; };
  assert.equal((await s('POST', '/api/c/me/pulse', { week: 6, clear: 'clear', explain: 'yes' })).d.error, 'not_yet');
  const V = (await s('GET', '/api/c/me/weeks/6')).d, wrongCall = V.items.find((i) => BY_ID[i.id]?.type === 'call');
  assert.ok(wrongCall, 'week 6 has an AI call');
  for (const i of V.items) if (BY_ID[i.id]) for (const b of bodies(BY_ID[i.id].item, false)) await send(b);
  const got = (await s('GET', '/api/c/me/marks')).d;
  assert.ok(got.marks.some((m) => m.itemId === wrongCall.id));
  // a replay is refused by the server, and the mark stays one
  assert.equal((await s('POST', '/api/c/me/answers', { ...bodies(BY_ID[wrongCall.id].item, true)[1], sendId: sid() })).s, 409);
  assert.deepEqual((await s('GET', '/api/c/me/marks')).d, got);
  await send({ itemId: 'w06-design', stage: 'only', response: written.design }); await send({ itemId: 'w06-say', stage: 'only', response: written.say }); await send({ itemId: 'w06-stretch', stage: 'before', response: written.own });
  if (V.written?.stretch?.idea !== false) await s('POST', '/api/c/me/answers', { itemId: 'w06-stretch', stage: 'after', response: written.after, sendId: sid() });
  const prog = await x.db.get('progress', s.id);
  const p = await s('POST', '/api/c/me/pulse', { week: 6, clear: 'unclear', explain: 'partly' });
  assert.equal(p.s, 200, p.text); assert.deepEqual(p.d, { answer: { clear: 'unclear', explain: 'partly' }, open: true, help: false });
  assert.equal((await s('POST', '/api/c/me/contact-me', { week: 6, help: true })).d.help, true);
  assert.deepEqual(await x.db.get('progress', s.id), prog, 'neither one touches progress or credit');
  const mine = (await s('GET', '/api/c/me/export')).text; assert.match(mine, /unclear/, 'their own download has their answer');
  const cls = (await x.fac('GET', '/api/c/class/export.json')).text; assert.match(cls, /Riley Morgan/); assert.ok(!/"explain":"partly"|"clear":"unclear"/.test(cls));
  now += 7 * DAY; assert.equal((await s('POST', '/api/c/me/pulse', { week: 6, clear: 'clear', explain: 'yes' })).d.error, 'closed');
  await x.close();
});
