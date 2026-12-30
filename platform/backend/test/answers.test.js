// Answers marked on the server: attempts, retries, locks, deadlines, credit, leaks. Fictional people and @example.edu only.
import '../scripts/account-fetch.mjs';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createMemoryDocStore, createSqliteDocStore } from '../classroom/store.js';
import { createClassroomApp } from '../classroom/app.js';
import { NEW_CLASS, LEGACY, settingsOf } from '../classroom/settings.js';
import { weekOf, dueAt } from '../classroom/calendar.js';
import { rateLimiter, newId } from '../classroom/security.js';
import { register } from '../classroom/answers.js';
import { MARK, BY_ID, WEEK_MOVES } from '../classroom/core-files.js';
import { WORDS, written, response, bodies, staged, sid } from './answers-kit.mjs';

const PUBLIC = Object.values(BY_ID), NN = (w) => String(w).padStart(2, '0');
const ofKind = (k, f = () => true) => PUBLIC.find((x) => x.item.k === k && f(x.item)).item;
const T = (s) => Date.parse(s);
class HttpError extends Error { constructor(status, code, message) { super(message); this.status = status; this.code = code; } }

/** The module on its own, with a clock, a bank and a store the test controls. */
async function engine({ store = createMemoryDocStore(), bank = {}, features = NEW_CLASS, now = '2027-01-13T12:00:00-05:00', cls = {} } = {}) {
  const locks = new Map(), E = { store, bank, now: T(now), routes: {} };
  const withLock = async (key, fn) => { const prev = locks.get(key) || Promise.resolve(); let free; locks.set(key, prev.then(() => new Promise((r) => { free = r; }))); await prev; await Promise.resolve(); try { return await fn(); } finally { free(); } };
  await store.put('classes', 'c1', { termStart: '2027-01-11', breakStart: '2027-03-15', dues: {}, features, classId: 'c1', ...cls });
  E.user = async (id, role = 'student') => { const u = { id, role, classId: 'c1', name: 'Name ' + id }; await store.put('users', id, u); return u; };
  const api = Object.fromEntries(['get', 'post'].map((m) => [m, (p, ...h) => { E.routes[`${m} ${p}`] = h; }]));
  E.ctx = { store, env: {}, clock: () => E.now, auth: () => () => {}, HttpError, bad: (m) => new HttpError(400, 'bad_request', m), str: (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : ''), withLock, rateLimiter, newId,
    classOf: (u) => store.get('classes', u.classId), sameClass: async () => null, settingsOf, weekOf, logger: { error() {} }, dropSnap() {}, patchSnap() {}, zone: 'America/New_York', dueAt: (c, w) => dueAt(c, w, 'America/New_York'), whileActive: async (id, fn) => fn(await store.get('users', id)), bootParts: [], bankItem: async (_c, id) => (E.bank[id] ? { id, v: 1, week: +id.slice(1, 3), ...E.bank[id] } : null) };
  register(api, E.ctx);
  E.send = (u, itemId, stage, r, sendId = sid()) => E.ctx.recordAnswer(u, { itemId, stage, response: r, sendId });
  E.view = (u, w) => E.ctx.weekView(u, w);
  E.at = (s) => { E.now = T(s); };
  E.item = async (u, id) => { const v = await E.view(u, +id.slice(1, 3)); return [...v.items, ...Object.values(v.written)].find((x) => x.id === id); };
  /** Does one week. skip leaves moves out. */
  E.doWeek = async (u, w, { wrong = false, skip = [] } = {}) => {
    const V = await E.view(u, w); let last;
    if (!skip.includes('judge')) for (const x of V.items) for (const b of bodies(BY_ID[x.id]?.item || { ...E.bank[x.id].data, k: 'mcq', id: x.id, v: 1 }, wrong)) last = await E.send(u, b.itemId, b.stage, b.response);
    if (!skip.includes('design')) last = await E.send(u, `w${NN(w)}-design`, 'only', written.design);
    if (!skip.includes('say')) last = await E.send(u, `w${NN(w)}-say`, 'only', written.say);
    if (!skip.includes('stretch')) { last = await E.send(u, `w${NN(w)}-stretch`, 'before', written.own); if (E.bank[`w${NN(w)}-stretch`]) last = await E.send(u, `w${NN(w)}-stretch`, 'after', written.after); }
    return last;
  };
  return E;
}
const fails = (code) => (e) => { assert.equal(e.code, code, e.message); assert.ok(e.message.length > 8); return true; };
const sqlite = async () => createSqliteDocStore(':memory:');

for (const [name, make] of [['memory', async () => createMemoryDocStore()], ['sqlite', sqlite]]) {
  test(`one answer sent five times is saved once and always gets the first result: ${name}`, async () => {
    const E = await engine({ store: await make() }), u = await E.user('u1'), it = ofKind('mcq', (x) => x.week === 1), id = sid();
    const out = await Promise.all(Array.from({ length: 5 }, () => E.send(u, it.id, 'only', response(it, 'only', true), id)));
    for (const o of out) assert.deepEqual(o, out[0]);
    assert.equal((await E.store.find('answers', { userId: 'u1' })).length, 1);
    await E.send(u, it.id, 'only', response(it));
    const again = await E.send(u, it.id, 'only', response(it, 'only', true), id);
    assert.deepEqual([again.answer.attempt, again.answer.correct, again.view.done], [1, false, true]);
  });

  test(`two tabs can't both make a first try: ${name}`, async () => {
    const E = await engine({ store: await make() }), u = await E.user('u1'), it = ofKind('mcq', (x) => x.week === 1);
    const out = await Promise.all([E.send(u, it.id, 'only', response(it, 'only', true)), E.send(u, it.id, 'only', response(it))]);
    assert.deepEqual(out.map((o) => o.answer.attempt).sort(), [1, 2]);
    assert.equal((await E.ctx.progressOf('u1')).items[it.id].first, 0, 'the first one to arrive is the first try');
    const call = ofKind('call', (x) => x.week === 1);
    const two = await Promise.allSettled([E.send(u, call.id, 'before', response(call)), E.send(u, call.id, 'before', response(call, 'before', true))]);
    assert.deepEqual(two.map((x) => x.status).sort(), ['fulfilled', 'rejected']);
    assert.equal(two.find((x) => x.status === 'rejected').reason.code, 'locked');
  });

  test(`a server that stops between the answer and the summary loses nothing: ${name}`, async () => {
    const store = await make(); delete store.writeAll; // a store that can only write one thing at a time
    const E = await engine({ store }), u = await E.user('u1'), it = ofKind('call', (x) => x.week === 1);
    const put = store.put; let broken = true;
    store.put = async (c, ...a) => { if (broken && c === 'progress') throw new Error('stopped'); return put.call(store, c, ...a); };
    const id = sid(), wrong = response(it, 'before', true);
    await assert.rejects(E.send(u, it.id, 'before', wrong, id), /stopped/);
    broken = false;
    assert.equal((await E.send(u, it.id, 'before', wrong, id)).view.locked, true);
    assert.equal((await store.find('answers', { userId: 'u1' })).length, 1);
    broken = true; const id2 = sid(); await assert.rejects(E.send(u, it.id, 'after', response(it, 'after'), id2)); broken = false;
    assert.equal((await E.item(u, it.id)).done, true, 'opening the week repairs it too');
    assert.equal((await E.ctx.progressOf('u1')).items[it.id].done, true);
  });
}

test('at most three tries, one hint after the first wrong one, the key only at the end', async () => {
  const E = await engine(), u = await E.user('u1'), it = ofKind('mcq', (x) => x.week === 1);
  assert.equal((await E.item(u, it.id)).hint, null);
  for (let n = 1; n <= 3; n++) {
    const { answer, view } = await E.send(u, it.id, 'only', response(it, 'only', true));
    assert.equal(answer.correct, false); assert.equal(answer.attempt, n); assert.equal(view.hint, it.hint); assert.equal(view.left, 3 - n);
    assert.equal(view.done, n === 3); assert.equal(!!view.reveal, n === 3); if (n < 3) assert.deepEqual(answer.detail, {});
  }
  assert.equal((await E.item(u, it.id)).reveal.w, it.w);
  await assert.rejects(E.send(u, it.id, 'only', response(it)), (e) => fails('finished')(e) && e.view.done === true);
  const other = ofKind('blank', (x) => x.week === 1), right = await E.send(u, other.id, 'only', response(other));
  assert.deepEqual([right.view.done, right.view.hint, right.view.left], [true, null, 0]);
});

test('the AI answer comes only after the student\'s own, and the first answer stays', async () => {
  const E = await engine(), u = await E.user('u1'), it = ofKind('call', (x) => x.week === 1);
  await assert.rejects(E.send(u, it.id, 'after', response(it, 'after')), fails('own_first'));
  await assert.rejects(E.send(u, it.id, 'only', response(it)), fails('bad_request'));
  const b = await E.send(u, it.id, 'before', response(it, 'before', true));
  assert.deepEqual([b.answer.correct, b.view.hint, b.view.reveal, b.view.done, b.view.locked], [null, null, null, false, true]);
  assert.deepEqual(b.view.ai, MARK.aiFor(it));
  assert.equal((await E.store.get('answers', `u1:${it.id}:before:1`)).correct, null, 'nor is it in the record a student can download');
  await assert.rejects(E.send(u, it.id, 'before', response(it)), fails('locked'));
  const a = await E.send(u, it.id, 'after', response(it, 'after'));
  assert.deepEqual(a.view.attempts.map((x) => [x.stage, x.correct]), [['before', false], ['after', true]]);
  assert.equal(a.view.done, true);
  const p = await E.ctx.progressOf('u1');
  assert.equal(p.items[it.id].first, 0, 'the student\'s own answer is the first try, not the one after the AI');
  assert.equal(p.items[it.id].ai, it.ai.pick === it.a ? 'trusted' : 'caught');
});

test('right and wrong "before" answers get replies that can\'t be told apart', async () => {
  for (const x of PUBLIC.filter((y) => y.item.k === 'call')) {
    const seen = [];
    for (const wrong of [false, true]) {
      const E = await engine({ now: '2027-04-20T12:00:00-04:00' }), u = await E.user('u1'); await E.store.put('meta', 'answer-order', { secret: 'same' });
      const r = response(x.item, 'before', wrong), out = await E.send(u, x.id, 'before', r);
      seen.push(JSON.stringify([out, await E.ctx.weekView(u, x.week)]).split(`"response":${JSON.stringify(r)}`).join('"response":{}'));
    }
    assert.equal(seen[0], seen[1], x.id);
  }
});

test('pack and eval: the first part is locked and the later copy of it is ignored', async () => {
  const E = await engine({ now: '2027-04-06T12:00:00-04:00' }), u = await E.user('u1');
  const pack = ofKind('pack'), ev = ofKind('eval'), first = response(pack, 'before', true);
  const b = await E.send(u, pack.id, 'before', first);
  assert.deepEqual(b.view.ai, MARK.packReply(pack, first.sel)); assert.equal(b.view.ai.ok, false);
  const a = await E.send(u, pack.id, 'after', response(pack, 'after'));
  assert.deepEqual(a.answer.response.sel, first.sel); assert.equal(a.answer.correct, false); assert.equal(a.answer.detail.stressOk, true);
  await assert.rejects(E.send(u, ev.id, 'before', { sort: {} }), fails('incomplete'));
  const s = response(ev, 'before'), eb = await E.send(u, ev.id, 'before', s);
  assert.deepEqual(eb.view.ai, { cases: MARK.evalResults(ev) });
  await assert.rejects(E.send(u, ev.id, 'after', { ...response(ev, 'after'), num: [1] }), fails('incomplete'));
  const ea = await E.send(u, ev.id, 'after', { ...response(ev, 'after'), sort: {} });
  assert.deepEqual([ea.answer.response.sort, ea.answer.correct, ea.view.done], [s.sort, true, true]);
});

test('Stretch it: the own idea is locked before the AI idea is sent', async () => {
  const E = await engine({ bank: { 'w01-stretch': { kind: 'stretch', data: { idea: 'CANARY-IDEA', problem: 'Bank problem', limit: 'Bank limit' } } } }), u = await E.user('u1');
  const start = await E.view(u, 1);
  assert.ok(!JSON.stringify(start).includes('CANARY-IDEA')); assert.deepEqual([start.written.stretch.item.problem, start.written.stretch.item.limit], ['Bank problem', 'Bank limit']);
  assert.ok(!start.notOpened.includes('w01-stretch'));
  await assert.rejects(E.send(u, 'w01-stretch', 'after', written.after), fails('own_first'));
  await assert.rejects(E.send(u, 'w01-stretch', 'before', { ideas: ['more money more money', 'Open an hour earlier', 'Sell gift cards online'] }), fails('too_short'));
  await assert.rejects(E.send(u, 'w01-stretch', 'before', { ideas: ['Open an hour earlier', 'open an hour EARLIER!', 'Sell gift cards online'] }), fails('too_short'));
  await assert.rejects(E.send(u, 'w01-stretch', 'before', { own: 'One idea in the old shape is not three ideas' }), fails('too_short'));
  const b = await E.send(u, 'w01-stretch', 'before', written.own);
  assert.deepEqual(b.view.ai, { idea: 'CANARY-IDEA', technique: b.view.ai.technique }); assert.equal(b.view.ai.technique.name, 'Reverse the question'); assert.ok(!JSON.stringify(start).includes('Reverse the question'), 'the technique comes after the own ideas'); assert.deepEqual(b.moves.stretch, { done: false, need: 2, have: 1 });
  await assert.rejects(E.send(u, 'w01-stretch', 'before', { ideas: ['A different first idea', 'A different second idea', 'A different third idea'] }), fails('locked'));
  for (const k of ['better', 'ground', 'why']) await assert.rejects(E.send(u, 'w01-stretch', 'after', { ...written.after, [k]: 'no' }), fails('too_short'));
  const a = await E.send(u, 'w01-stretch', 'after', { ...written.after, own: 'something else', ideas: ['x', 'y', 'z'] });
  assert.equal(a.answer.response.own, written.own.ideas.join('\n')); assert.deepEqual(a.answer.response.ideas, written.own.ideas); assert.equal(a.answer.response.better, written.after.better); assert.equal(a.moves.stretch.done, true);
  // no AI idea yet: the move can still be finished
  const F = await engine(), v = await F.user('u2'), own = await F.send(v, 'w01-stretch', 'before', written.own);
  assert.deepEqual([own.view.ai, own.view.done, own.moves.stretch], [null, true, { done: true, need: 1, have: 1 }]);
  await assert.rejects(F.send(v, 'w01-stretch', 'after', written.after), fails('not_opened'));
});

test('written answers: refused when empty, short or repeated; revised until the deadline; the first save counts', async () => {
  const E = await engine(), u = await E.user('u1');
  for (const text of ['', 'fine', 'word '.repeat(300)]) await assert.rejects(E.send(u, 'w01-say', 'only', { text }), (e) => /Use at least 20 different words/.test(e.message));
  assert.equal((await E.store.find('answers', {})).length, 0);
  const first = await E.send(u, 'w01-say', 'only', written.say);
  assert.deepEqual(first.view.reveal, { example: WEEK_MOVES[1].say.example }); assert.equal(first.answer.correct, null);
  E.at('2027-01-18T00:10:00-05:00');
  const second = await E.send(u, 'w01-say', 'only', { text: WORDS + ' And I would tell Dana today.' });
  assert.equal(second.answer.attempt, 2); assert.equal((await E.ctx.progressOf('u1')).items['w01-say'].at, first.answer.at);
  E.at('2027-01-18T00:15:00-05:00');
  await assert.rejects(E.send(u, 'w01-say', 'only', written.say), (e) => fails('closed')(e) && e.view.attempts.length === 2);
  const late = await E.send(u, 'w01-design', 'only', written.design);
  assert.equal(late.view.late, true); assert.equal((await E.store.get('answers', 'u1:w01-design:only:1')).late, true);
  await assert.rejects(E.send(u, 'w01-design', 'only', written.design), fails('closed'));
});

test('all-wrong work with every move earns credit; one missing move does not', async () => {
  const E = await engine(), a = await E.user('a'), b = await E.user('b');
  const last = await E.doWeek(a, 1, { wrong: true });
  assert.equal(last.credited, true); assert.deepEqual(Object.values(last.moves).map((m) => m.done), [true, true, true, true]);
  await E.doWeek(b, 1, { skip: ['say'] });
  const c = await E.ctx.creditFor('b', 1);
  assert.deepEqual([c.credited, c.moves.say, c.late], [false, { done: false, need: 1, have: 0 }, false]);
  assert.equal((await E.ctx.creditFor('nobody-yet', 1).catch((e) => e)).constructor, Error);
});

test('deadlines: 11:59:59 pm, 15 minutes of grace, March 14 and spring break, by the server clock', async () => {
  const run = async (w, when) => { const E = await engine({ now: '2027-04-20T12:00:00-04:00' }), u = await E.user('u1'); E.at(when); await E.doWeek(u, w); return E.ctx.creditFor('u1', w); };
  assert.equal((await run(8, '2027-03-07T23:59:59-05:00')).credited, true);
  assert.equal((await run(8, '2027-03-08T00:14:59-05:00')).credited, true);
  const late = await run(8, '2027-03-08T00:15:00-05:00'); assert.deepEqual([late.credited, late.late], [false, true]);
  assert.equal((await run(9, '2027-03-14T23:58:00-04:00')).credited, true, '11:58 pm after the clocks change');
  assert.equal((await run(9, '2027-03-15T00:20:00-04:00')).credited, false);
  const E = await engine(), u = await E.user('u1');
  E.at('2027-03-21T23:59:00-04:00'); assert.equal((await E.view(u, 10)).open, false, 'spring break');
  E.at('2027-03-22T00:00:00-04:00'); const v = await E.view(u, 10); assert.deepEqual([v.open, v.late, new Date(v.dueAt).toISOString().slice(0, 16)], [true, false, '2027-03-29T03:59']);
});

test('weeks open on their first day, faculty can look earlier, and nothing is taken after the class ends', async () => {
  const E = await engine({ now: '2027-01-17T23:59:59-05:00', bank: { 'w02-creative': { kind: 'item', data: { q: 'CANARY-Q', o: ['x', 'y'], a: 1, w: 'z' } } } }), u = await E.user('u1'), f = await E.user('f', 'faculty'), it = ofKind('mcq', (x) => x.week === 2);
  const closed = await E.view(u, 2);
  assert.deepEqual([closed.open, closed.items, closed.written, closed.notOpened], [false, [], null, []]); assert.ok(!JSON.stringify(closed).includes('CANARY'));
  await assert.rejects(E.send(u, it.id, 'only', response(it)), fails('not_open'));
  const early = await E.view(f, 2); assert.equal(early.open, true); assert.ok(early.items.length > 5); assert.ok(early.items.every((x) => x.reveal === null));
  E.at('2027-01-18T00:00:00-05:00'); assert.equal((await E.view(u, 2)).open, true);
  E.at('2027-05-09T12:00:00-04:00'); assert.equal((await E.send(u, it.id, 'only', response(it))).view.late, true);
  E.at('2027-05-10T12:00:00-04:00'); assert.equal((await E.view(u, 2)).ended, true);
  await assert.rejects(E.send(u, ofKind('blank', (x) => x.week === 2).id, 'only', response(ofKind('blank', (x) => x.week === 2))), fails('ended'));
});

test('weeks before the class starts in the Studio are open but not required', async () => {
  const E = await engine({ features: { ...NEW_CLASS, firstWeek: 4 }, now: '2027-02-02T12:00:00-05:00' }), u = await E.user('u1');
  assert.deepEqual((await E.view(u, 3)).required, []); assert.equal((await E.view(u, 4)).required.length, 4);
  await E.doWeek(u, 3); const c = await E.ctx.creditFor('u1', 3);
  assert.deepEqual([c.credited, c.late, c.moves.judge.done], [false, false, true]);
});

test('private questions: missing ones are named and not needed; opening one later takes nobody\'s credit', async () => {
  const E = await engine(), u = await E.user('u1'), v = await E.user('u2');
  assert.deepEqual((await E.view(u, 1)).notOpened, ['w01-creative', 'w01-stretch']);
  assert.equal((await E.doWeek(u, 1)).credited, true);
  E.bank['w01-creative'] = { kind: 'item', data: { q: 'Which idea is new?', o: ['One', 'Two', 'Three'], a: 2, w: 'CANARY-WHY', hint: 'CANARY-HINT' } };
  E.bank['w01-matched'] = { kind: 'matched', data: { q: 'Broken', o: ['One'] } };
  const now = await E.view(u, 1);
  assert.deepEqual(now.notOpened, ['w01-matched', 'w01-stretch'], 'a question that can\'t be used counts as not opened');
  assert.equal(now.credited, true); assert.equal(now.moves.judge.done, false);
  assert.equal((await E.ctx.rebuildProgress('u1')).weeks[1].credited, true, 'also after a rebuild');
  const x = now.items.find((i) => i.id === 'w01-creative'); assert.equal(x.comp, 'creativity'); assert.ok(!JSON.stringify(now).includes('CANARY'));
  await E.doWeek(v, 1); assert.equal((await E.ctx.creditFor('u2', 1)).credited, true); assert.equal((await E.ctx.creditFor('u2', 1)).moves.judge.need, now.items.length);
});

test('an instructor\'s own quick check is marked on the server', async () => {
  const E = await engine({ cls: { acts: { 'w1-practice': { quiz: { q: 'Pick two', o: ['one', 'two'], a: 1, w: 'CANARY-OWN' } } } } }), u = await E.user('u1');
  const x = (await E.view(u, 1)).items[0]; assert.equal(x.id, 'w01-own'); assert.ok(!JSON.stringify(x).includes('CANARY'));
  const out = await E.send(u, 'w01-own', 'only', { pick: x.item.o[1].id });
  assert.equal(out.answer.correct, true); assert.equal(out.view.reveal.w, 'CANARY-OWN');
});

test('a new version of a question never gives a new first try', async () => {
  const E = await engine({ bank: { 'w01-creative': { kind: 'item', data: { q: 'Q', o: ['One', 'Two', 'Three'], a: 2, w: 'w' } } } }), u = await E.user('u1');
  const pick = async (i) => (await E.item(u, 'w01-creative')).item.o[i].id;
  const old = await pick(0); await E.send(u, 'w01-creative', 'only', { pick: old });
  E.bank['w01-creative'].v = 2;
  await assert.rejects(E.send(u, 'w01-creative', 'only', { pick: old }), /has changed: reload/);
  const out = await E.send(u, 'w01-creative', 'only', { pick: await pick(2) });
  assert.deepEqual([out.answer.attempt, out.answer.correct], [2, true]); assert.equal((await E.ctx.progressOf('u1')).items['w01-creative'].first, 0);
});

test('junk and oversized requests are refused with words a student can use', async () => {
  const E = await engine(), u = await E.user('u1'), it = ofKind('match', (x) => x.week === 1), ok = response(it);
  const send = (b) => E.ctx.recordAnswer(u, { itemId: it.id, stage: 'only', response: ok, sendId: sid(), ...b });
  for (const b of [{ itemId: 'w99-x' }, { itemId: 'w01-nope' }, { itemId: '__proto__' }, { itemId: null }, { stage: 'x' }, { sendId: '' }, { sendId: 'a:b:c:d:e:f' }, { response: null }, { response: [] }, { response: { sel: {} } }, { response: { sel: { __proto__: 1 } } }, { response: { sel: 'x'.repeat(20000) } }]) {
    await assert.rejects(send(b), (e) => { assert.ok([400, 404, 413].includes(e.status), JSON.stringify(b) + e); assert.match(e.message, /^[A-Z].*\.$/); return true; });
  }
  await assert.rejects(E.ctx.recordAnswer(u, undefined), (e) => e.status === 400);
  // extra fields and claims are not kept
  await send({ response: { ...ok, correct: true, note: 'x' }, attempt: 9, at: '2020-01-01', correct: true });
  const [r] = await E.store.find('answers', {}); assert.deepEqual(Object.keys(r.response), ['sel']); assert.equal(r.attempt, 1); assert.equal(r.at, new Date(E.now).toISOString());
});

test('the summary can be made again from the answers, exactly', async () => {
  const E = await engine({ now: '2027-04-20T12:00:00-04:00', store: await sqlite(), bank: { 'w06-stretch': { kind: 'stretch', data: { idea: 'An idea' } } } }), u = await E.user('u1');
  for (const w of [1, 6, 11, 13]) await E.doWeek(u, w, { wrong: w % 2 === 1, skip: w === 11 ? ['say'] : [] });
  E.at('2027-04-25T12:00:00-04:00'); await E.doWeek(u, 14);
  const kept = await E.store.get('progress', 'u1');
  assert.equal(kept.weeks[14].credited, true); assert.equal(kept.weeks[1].late, true);
  await E.store.del('progress', 'u1');
  assert.deepEqual(await E.ctx.rebuildProgress('u1'), kept); assert.deepEqual(await E.store.get('progress', 'u1'), kept);
});

test('no student page, in any week, holds a key, early feedback or someone else\'s work', async () => {
  const bank = {}; for (let w = 1; w <= 14; w++) {
    bank[`w${NN(w)}-creative`] = { kind: 'item', data: { q: `Creative ${w}`, o: ['Red one', 'Blue one', 'Green one'], a: 1, w: 'SECRET-w', hint: 'SECRET-hint', no: ['SECRET-n0', null, 'SECRET-n2'] } };
    bank[`w${NN(w)}-matched`] = { kind: 'matched', data: { q: `Matched ${w}`, o: ['Up', 'Down'], a: 0, w: 'SECRET-w', feedback: 'SECRET-f' } };
    bank[`w${NN(w)}-stretch`] = { kind: 'stretch', data: { idea: 'SECRET-idea' } };
  }
  const E = await engine({ now: '2027-04-20T12:00:00-04:00', bank }), u = await E.user('u1'), other = await E.user('OTHERID');
  const KEYS = new Set(['a', 'w', 'n', 'no', 'ai', 'trap', 'debrief', 'example', 'hint', 'why', 'best', 'replies', 'pairs', 'was', 'correct', 'who', 'reveals', 'feedback', 'idea']);
  const walk = (x, at) => { if (Array.isArray(x)) x.forEach((y, i) => walk(y, `${at}[${i}]`)); else if (x && typeof x === 'object') for (const [k, y] of Object.entries(x)) { assert.ok(!KEYS.has(k) || (k === 'hint' && /\.calc$/.test(at)), `${at}.${k}`); walk(y, `${at}.${k}`); } };
  const secrets = (it) => [it.w, it.hint, it.trap, it.example, it.ai?.say, it.k === 'teach' ? it.fix : null, ...(it.no || []), ...(it.debrief ? [it.debrief.look, ...it.debrief.errors] : []), it.calc?.w, it.calc?.miss, ...(it.pick?.why || []), ...(it.stress?.why || []), ...(it.fix?.why || []), ...(it.replies || []).map((r) => r.fb)].filter((s) => typeof s === 'string' && s.length > 12);
  let orders = 0;
  for (let w = 1; w <= 14; w++) {
    await E.send(other, `w${NN(w)}-say`, 'only', { text: 'OTHERSTUDENT ' + WORDS });
    const V = await E.view(u, w), text = JSON.stringify(V), theirs = await E.view(other, w);
    assert.ok(!/SECRET|OTHERSTUDENT|OTHERID/.test(text), `week ${w}`);
    for (const x of [...V.items, ...Object.values(V.written)]) { walk(x.item, x.id); assert.deepEqual([x.hint, x.ai, x.reveal, x.attempts], [null, null, null, []], x.id); }
    const M = WEEK_MOVES[w]; for (const s of [M.design.example.user, M.say.example, M.boss?.example, M.stretch.sample]) if (s) assert.ok(!text.includes(JSON.stringify(s).slice(1, -1)), `week ${w}: an example`);
    for (const x of V.items) {
      const it = BY_ID[x.id]?.item; if (!it) continue;
      for (const s of secrets(it)) assert.ok(!text.includes(JSON.stringify(s).slice(1, -1)), `${x.id}: ${s}`);
      // order gives nothing away: steps never start solved, and each student has their own order
      if (it.k === 'order') assert.notDeepEqual(x.item.steps.map((s) => s.t), it.steps, x.id);
      if (it.k === 'order' || it.k === 'match') { const f = (y) => (y.item.steps || y.item.right).map((s) => s.t).join('|'); if (f(x) !== f(theirs.items.find((y) => y.id === x.id))) orders += 1; }
      const [one] = bodies(it, true), out = await E.send(u, one.itemId, one.stage, one.response);
      assert.equal(out.view.done, it.k === 'prompt', x.id);
      if (out.view.done) continue;
      assert.equal(out.view.reveal, null); walk(out.view.item, x.id); assert.deepEqual(out.answer.detail, {}); assert.ok(out.view.attempts.every((r) => JSON.stringify(r.detail) === '{}'));
      const early = JSON.stringify(out), allowed = [out.view.hint, out.view.ai?.say, out.view.ai?.fb];
      if (staged(it.k)) assert.equal(out.answer.correct, null, x.id);
      for (const s of secrets(it)) if (!allowed.includes(s)) assert.ok(!early.includes(JSON.stringify(s).slice(1, -1)), `${x.id} early: ${s}`);
    }
  }
  assert.ok(orders > 10, 'orders differ between students');
});

/* ---------- over HTTP, through the whole app ---------- */
const site = fs.mkdtempSync(path.join(os.tmpdir(), 'cls-ans-'));
fs.writeFileSync(path.join(site, 'studio.html'), '<!doctype html><html><head><title>S</title></head><body>studio</body></html>');
fs.writeFileSync(path.join(site, 'login.html'), '<!doctype html><title>login</title>');
const PW = 'pw-' + Math.random().toString(36).slice(2, 12) + '-long', servers = [];
after(() => { servers.forEach((s) => s.close()); });
function client(base) {
  let cookie = '';
  const call = async (method, p, body) => {
    const r = await fetch(base + p, { method, redirect: 'manual', headers: { 'content-type': 'application/json', 'x-cai-csrf': '1', ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
    for (const c of r.headers.getSetCookie()) { const m = /cai_s=([^;]*)/.exec(c); if (m) cookie = `cai_s=${m[1]}`; }
    const text = await r.text(); let data = text; try { data = JSON.parse(text); } catch { /* a page */ } return { status: r.status, data, text };
  };
  return { page: () => call('GET', '/'), get: (p) => call('GET', '/api/c' + p), post: (p, b) => call('POST', '/api/c' + p, b || {}) };
}
async function klass(newClass = NEW_CLASS) {
  const K = { store: createMemoryDocStore(), now: T('2027-01-13T12:00:00-05:00') };
  const app = createClassroomApp({ store: K.store, llm: null, env: { COOKIE_SECURE: 'off', NODE_ENV: 'test' }, siteDir: site, setupToken: 'code', logger: { error() {} }, newClass, clock: () => K.now });
  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); }); servers.push(server);
  const base = `http://127.0.0.1:${server.address().port}`;
  K.fac = client(base); const s = await K.fac.post('/setup', { setupToken: 'code', name: 'Dr. Ada Quinn', email: 'quinn@example.edu', password: PW, termStart: '2027-01-11', breakStart: '2027-03-15' });
  K.cls = s.data.class;
  K.join = async (name) => { const c = client(base), r = await c.post('/join', { code: K.cls.joinCode, name, email: name.toLowerCase().replace(/\s/g, '.') + '@example.edu', password: PW, consent: true, section: '001' }); assert.equal(r.status, 201, r.text); c.id = r.data.user.id; return c; };
  const link = (await K.fac.post('/class/ta-invite', { all: true })).data.link; K.ta = client(base); await K.ta.post('/link/use', { token: link.split('#')[1], name: 'Tee One', email: 'tee@example.edu', password: PW });
  K.stu = await K.join('Maya Ortiz');
  return K;
}

test('the three calls exist only for classes with server marking', async () => {
  const K = await klass(LEGACY);
  for (const r of [await K.stu.get('/me/weeks/1'), await K.stu.get('/me/progress'), await K.stu.post('/me/answers', {}), await K.fac.post(`/students/${K.stu.id}/credit`, { week: 1, credited: true, reason: 'Power cut' })]) assert.equal(r.status, 404);
  await K.stu.post('/me/events', { events: [{ verb: 'completed', object: 'w1-practice', week: 1, score: 1 }] });
  assert.deepEqual((await K.store.get('stats', K.stu.id)).weeks, { 1: ['w1-practice'] }, 'an old class keeps working as before');
});

test('over HTTP: a forged "completed" earns nothing, saved answers do, and staff figures follow them', async () => {
  const K = await klass(), other = await K.join('Riley Morgan');
  await K.stu.post('/me/events', { events: [{ verb: 'completed', object: 'w1-practice', week: 1, score: 1 }, { verb: 'completed', object: 'w1-made-up', week: 1 }, { verb: 'answered', object: 'lesson-x', week: 1, score: 1 }] });
  assert.ok(!JSON.stringify(await K.store.get('stats', K.stu.id)).includes('practice')); assert.ok(!JSON.stringify(await K.store.find('evlog', {})).includes('"score":1'));
  const seen = async (who) => (await K.fac.get('/class/snapshot')).data.students.find((s) => s.id === who.id);
  assert.deepEqual([(await seen(K.stu)).weeks, (await seen(K.stu)).quiz, (await K.stu.get('/me/participation')).data.weeks[0].checked], [[0], {}, false]);
  const V = (await K.stu.get('/me/weeks/1')).data; assert.equal(V.credited, false);
  for (const [i, x] of V.items.entries()) for (const b of bodies(BY_ID[x.id].item, i > 3)) { const r = await K.stu.post('/me/answers', { ...b, sendId: sid() }); assert.equal(r.status, 200, r.text); }
  await K.stu.post('/me/answers', { itemId: 'w01-design', stage: 'only', response: written.design, sendId: sid() });
  await K.stu.post('/me/answers', { itemId: 'w01-say', stage: 'only', response: written.say, sendId: sid() });
  const last = await K.stu.post('/me/answers', { itemId: 'w01-stretch', stage: 'before', response: written.own, sendId: sid() });
  assert.equal(last.data.credited, true);
  const again = await K.stu.post('/me/answers', { itemId: 'w01-stretch', stage: 'before', response: written.own, sendId: sid() }); assert.equal(again.status, 409); assert.equal(again.data.view.locked, true); assert.ok(again.data.message);
  await K.fac.post('/class/settings', { instructor: 'Dr. Ada Quinn' }); // clears the staff copy
  const s = await seen(K.stu); assert.deepEqual(s.weeks, [1]); assert.equal(s.quiz['w1-practice'], Math.round(4 / V.items.length * 1000) / 1000);
  assert.equal((await K.stu.get('/me/participation')).data.weeks[0].checked, true);
  const p = (await K.stu.get('/me/progress')).data;
  assert.equal(p.lines.length, 8); assert.ok(p.lines.every((l) => l.shown === false && l.right === null)); assert.equal(p.weeks.length, 1); assert.equal(p.weeks[0].credited, true); assert.equal(Object.values(p.ai).reduce((a, b) => a + b), 1);
  assert.match((await K.stu.page()).text, /"practice":\{"1":\{"done":true,"score":0\.\d+\}\}/);
  const theirs = await other.get('/me/progress'); assert.ok(theirs.data.lines.every((l) => l.answered === 0));
  for (const r of [await other.get('/me/weeks/1'), theirs, await other.page()]) assert.ok(!r.text.includes(K.stu.id) && !r.text.includes('Maya'));
});

test('turning on server marking keeps the participation points students already had', async () => {
  const K = await klass({ ...NEW_CLASS, serverMarking: false }), points = async () => (await K.stu.get('/me/participation')).data, id = K.stu.id;
  await K.store.put('stats', id, { userId: id, classId: K.cls.id, weeks: { 1: ['w1-practice', 'w1-read'], 2: ['w2-practice'], 3: ['w3-practice'] }, quiz: { 'w1-practice': 0.8 }, tutorQ: 0, lastTs: null });
  K.now = T('2027-01-20T12:00:00-05:00'); // week 2
  const before = await points();
  assert.equal((await K.fac.post('/class/features', { serverMarking: true })).status, 200);
  assert.deepEqual(await points(), before);
  const row = () => K.fac.get('/class/snapshot').then((r) => r.data.students.find((s) => s.id === id)); assert.equal((await row()).part.total, before.total); assert.deepEqual((await row()).quiz, { 'w1-practice': 0.8 });
  assert.equal((await K.stu.get('/me/weeks/1')).data.credited, false, 'credit still comes from marked answers only');
  await weekOne(K, K.stu); assert.equal((await points()).total, before.total, 'practice counts once');
  // a later week needs marked answers, and a class that switched before this was recorded stays as it was
  K.now = T('2027-01-27T12:00:00-05:00'); const w3 = (await points()).weeks[2]; assert.equal(w3.pts, 0);
  const { markedFrom, ...old } = await K.store.get('classes', K.cls.id); assert.equal(markedFrom, 2); await K.store.put('classes', K.cls.id, old);
  assert.ok((await points()).total < before.total);
});

test('credit by hand: faculty only, with a reason, logged, and undone by going back to the rule', async () => {
  const K = await klass(), url = `/students/${K.stu.id}/credit`, body = { week: 1, credited: true, reason: 'Hurricane outage on Sunday' };
  for (const who of [K.ta, K.stu]) assert.equal((await who.post(url, body)).status, 403);
  for (const b of [{ ...body, reason: ' ' }, { ...body, week: 15 }, { ...body, credited: 'yes' }]) assert.equal((await K.fac.post(url, b)).status, 400);
  assert.equal((await K.fac.post('/students/usr_nobody/credit', body)).status, 404);
  const on = await K.fac.post(url, body); assert.deepEqual([on.status, on.data.credited, on.data.corrected, on.data.changes.length], [200, true, true, 1]);
  const mine = (await K.stu.get('/me/weeks/1')).data; assert.deepEqual([mine.credited, mine.corrected, mine.moves.say.done], [true, true, false]); assert.ok(!JSON.stringify(mine).includes('Hurricane'));
  await K.fac.post(url, { week: 1, credited: false, reason: 'Pasted nonsense' });
  assert.equal((await K.stu.get('/me/progress')).data.weeks[0].credited, false);
  const off = await K.fac.post(url, { week: 1, credited: null, reason: 'Checked again' }); assert.deepEqual([off.data.corrected, off.data.changes.length], [false, 3]);
  assert.equal((await K.store.find('creditfixes', {})).length, 3);
  const log = (await K.store.find('accesslog', {})).filter((x) => x.action === 'correct credit'); assert.ok(log.some((x) => x.allowed && x.studentId === K.stu.id)); assert.ok(log.some((x) => !x.allowed), 'refused tries are logged too');
});

test('end to end: a student answers, the deadline passes, and the Canvas credit file shows 1 for that student', async () => {
  const K = await klass(), other = await K.join('Riley Morgan');
  const people = [['Ortiz, Maya', '500001', 'U1', 'maya1', K.stu.id], ['Morgan, Riley', '500002', 'U2', 'riley2', other.id]];
  for (const [name, canvasId, sisUserId, sisLoginId, userId] of people) await K.store.put('roster', `${K.cls.id}:${sisLoginId}`, { classId: K.cls.id, name, canvasId, sisUserId, sisLoginId, section: '001', status: 'active', userId });
  const csv = ['Student,ID,SIS User ID,SIS Login ID,Section,Studio practice week 1 (12345)', '    Points Possible,,,,,1', ...people.map((p) => `"${p[0]}",${p.slice(1, 4).join(',')},CAI3801-001,`)].join('\n');
  const up = await K.fac.post('/canvas-files/gradebook', { text: csv, apply: true }); assert.equal(up.status, 200, up.text);
  K.now = T('2027-01-17T23:40:00-05:00');
  const send = async (c, b) => { const r = await c.post('/me/answers', { ...b, sendId: sid() }); assert.equal(r.status, 200, r.text); return r.data; };
  for (const x of (await K.stu.get('/me/weeks/1')).data.items) for (const b of bodies(BY_ID[x.id].item, true)) await send(K.stu, b);
  await send(K.stu, { itemId: 'w01-design', stage: 'only', response: written.design }); await send(K.stu, { itemId: 'w01-say', stage: 'only', response: written.say });
  K.now = T('2027-01-18T00:10:00-05:00');
  assert.equal((await send(K.stu, { itemId: 'w01-stretch', stage: 'before', response: written.own })).credited, true, 'inside the 15 minutes');
  await send(other, { itemId: 'w01-say', stage: 'only', response: written.say });
  assert.equal((await K.fac.post('/canvas-files/credit/preview', { week: 1 })).data.error, 'too_early');
  K.now = T('2027-01-18T00:16:00-05:00');
  const scores = async () => { const p = await K.fac.post('/canvas-files/credit/preview', { week: 1 }); assert.equal(p.status, 200, p.text); assert.deepEqual(p.data.problems, []); const f = await K.fac.post('/canvas-files/credit/file', { week: 1, stamp: p.data.stamp }); assert.equal(f.status, 200, f.text); return f.data.text.trim().split(/\r?\n/).slice(2).map((l) => [/"(.*?)"/.exec(l)[1], l.split(',').pop()]); };
  assert.deepEqual(await scores(), [['Ortiz, Maya', '1'], ['Morgan, Riley', '0']]);
  await K.fac.post(`/students/${other.id}/credit`, { week: 1, credited: true, reason: 'Campus network was down' });
  assert.deepEqual(await scores(), [['Ortiz, Maya', '1'], ['Morgan, Riley', '1']]);
});

/** All four moves of week 1, over HTTP. */
async function weekOne(K, c) {
  const send = async (b) => { const r = await c.post('/me/answers', { ...b, sendId: sid() }); assert.equal(r.status, 200, r.text); };
  for (const x of (await c.get('/me/weeks/1')).data.items) for (const b of bodies(BY_ID[x.id].item, true)) await send(b);
  await send({ itemId: 'w01-design', stage: 'only', response: written.design }); await send({ itemId: 'w01-say', stage: 'only', response: written.say });
  await send({ itemId: 'w01-stretch', stage: 'before', response: written.own });
}
const PRIVATE = { week: 1, entries: [{ id: 'w01-creative', kind: 'item', data: { q: 'Which idea is new?', o: ['One', 'Two', 'Three'], a: 2, w: 'It is new.' } }] };

test('credit from a moved due date stays when a private file, a quick check or an earlier date comes later', async () => {
  const K = await klass(), riley = await K.join('Riley Morgan'), sam = await K.join('Sam Reed'), set = (b) => K.fac.post('/class/settings', b);
  const credit = async (c) => (await c.get('/me/weeks/1')).data.credited, id = K.stu.id;
  K.now = T('2027-01-20T12:00:00-05:00'); // two days late
  await weekOne(K, K.stu); await weekOne(K, riley);
  assert.equal(await credit(K.stu), false);
  await K.fac.post(`/students/${riley.id}/credit`, { week: 1, credited: false, reason: 'Pasted nonsense' });
  const moved = await set({ dues: { 1: '2027-01-24' } });
  assert.deepEqual([moved.status, moved.data.credited], [200, [{ week: 1, n: 2 }]]);
  assert.equal(await credit(K.stu), true);
  const row = await K.fac.post('/bank', PRIVATE);
  assert.equal(row.status, 201, row.text);
  assert.equal((await K.stu.get('/me/weeks/1')).data.moves.judge.done, false, 'the new question is not done');
  assert.equal(await credit(K.stu), true);
  assert.deepEqual((await set({ dues: {} })).data.credited, []);
  assert.equal(await credit(K.stu), true, 'the date went back, and the credit stays');
  await set({ termStart: '2027-01-04' }); assert.equal(await credit(K.stu), true, 'so does an earlier term start');
  // also when the summary is made again from the answers
  await K.store.del('progress', id); assert.equal(await credit(K.stu), true);
  // a correction by hand wins, and going back to the rule finds the credit
  assert.equal(await credit(riley), false);
  await K.fac.post(`/students/${riley.id}/credit`, { week: 1, credited: null, reason: 'Checked again' }); assert.equal(await credit(riley), true);
  await K.fac.post(`/students/${id}/credit`, { week: 1, credited: false, reason: 'Copied work' }); assert.equal(await credit(K.stu), false);
  assert.equal(await credit(sam), false, 'nothing for someone who did nothing');
  // deleted with the account, and a later change does not bring it back
  await K.fac.post(`/students/${id}/delete`, { confirm: 'maya.ortiz@example.edu', email: 'maya.ortiz@example.edu' });
  await set({ dues: { 1: '2027-02-01' } });
  for (const c of ['answers', 'progress']) assert.ok((await K.store.find(c, {})).every((x) => x.userId !== id), c);
});

test('a quick check added later takes no credit away, and an old late credit is kept when a credit file is made', async () => {
  const K = await klass(), credit = async () => (await K.stu.get('/me/weeks/1')).data.credited;
  K.now = T('2027-01-20T12:00:00-05:00'); await weekOne(K, K.stu);
  // a date that moved before this rule existed: credited by the rule, with nothing saved
  await K.store.put('classes', K.cls.id, { ...await K.store.get('classes', K.cls.id), dues: { 1: '2027-01-21' } });
  assert.equal(await credit(), true);
  const r = await K.fac.post('/class/activities', { acts: { 'w1-practice': { quiz: { q: 'Pick two', o: ['one', 'two'], a: 1, w: 'Because.' } } } }); assert.equal(r.status, 200, r.text);
  assert.equal((await K.stu.get('/me/weeks/1')).data.moves.judge.done, false); assert.equal(await credit(), true);

  const L = await klass(); L.now = T('2027-01-20T12:00:00-05:00'); await weekOne(L, L.stu);
  await L.store.put('classes', L.cls.id, { ...await L.store.get('classes', L.cls.id), dues: { 1: '2027-01-21' } });
  await L.store.put('roster', `${L.cls.id}:maya1`, { classId: L.cls.id, name: 'Ortiz, Maya', canvasId: '500001', sisUserId: 'U1', sisLoginId: 'maya1', section: '001', status: 'active', userId: L.stu.id });
  await L.fac.post('/canvas-files/gradebook', { apply: true, text: 'Student,ID,SIS User ID,SIS Login ID,Section,Studio practice week 1 (12345)\n    Points Possible,,,,,1\n"Ortiz, Maya",500001,U1,maya1,CAI3801-001,\n' });
  L.now = T('2027-01-23T12:00:00-05:00');
  const p = await L.fac.post('/canvas-files/credit/preview', { week: 1 }), f = await L.fac.post('/canvas-files/credit/file', { week: 1, stamp: p.data.stamp });
  assert.match(f.data.text, /,1\s*$/);
  await L.store.put('classes', L.cls.id, { ...await L.store.get('classes', L.cls.id), dues: {} });
  assert.equal((await L.stu.get('/me/weeks/1')).data.credited, true, 'Canvas was told 1');
});

test('keeping credit for a big class: one read when there is nothing to keep, and work only for those who need it', async () => {
  const E = await engine({ now: '2027-01-20T12:00:00-05:00' }), cls = async (dues) => { const c = { ...await E.store.get('classes', 'c1'), dues, id: 'c1' }; await E.store.put('classes', 'c1', c); return c; };
  const u = await E.user('u0'); await E.doWeek(u, 1);
  const [answers, progress] = [await E.store.find('answers', { userId: 'u0' }), await E.store.get('progress', 'u0')];
  for (let i = 1; i < 60; i += 1) { await E.user('u' + i); await E.store.put('progress', 'u' + i, { ...structuredClone(progress), userId: 'u' + i }); for (const a of answers) await E.store.put('answers', a.id.replace('u0', 'u' + i), { ...a, userId: 'u' + i }); }
  const calls = {}; for (const k of ['find', 'get', 'put']) { const f = E.store[k].bind(E.store); E.store[k] = (...a) => { calls[k] = (calls[k] || 0) + 1; return f(...a); }; }
  assert.deepEqual(await E.ctx.keepCredit(await cls({})), []); assert.equal(calls.find, 1, JSON.stringify(calls));
  const c = await cls({ 1: '2027-01-21' }); assert.deepEqual(await E.ctx.keepCredit(c), [{ week: 1, n: 60 }]);
  calls.find = 0; assert.deepEqual(await E.ctx.keepCredit(c), []); assert.equal(calls.find, 1, 'the second time there is nothing left to do');
  await cls({}); assert.equal((await E.ctx.rebuildProgress('u7')).weeks[1].credited, true);
});

test('a class with no start date has no deadlines: work is saved, nothing is late or ended, and credit is not decided', async () => {
  const E = await engine({ cls: { termStart: null }, now: '2027-09-01T12:00:00-04:00' }), u = await E.user('u1');
  const v = await E.view(u, 1); assert.deepEqual([v.open, v.opensAt, v.dueAt, v.late, v.ended, v.credited], [true, null, null, false, false, null]);
  assert.equal((await E.view(u, 2)).open, false, 'without a date the course is in week 1');
  await assert.rejects(E.send(u, 'w02-say', 'only', written.say), fails('not_open'));
  assert.equal((await E.doWeek(u, 1)).credited, null);
  const c = await E.ctx.creditFor('u1', 1); assert.deepEqual([c.credited, c.late, c.moves.judge.done], [null, false, true]);
  const set = async (termStart) => { await E.store.put('classes', 'c1', { ...await E.store.get('classes', 'c1'), termStart }); return (await E.ctx.creditFor('u1', 1)).credited; };
  assert.equal(await set('2027-08-30'), true, 'decided from the saved times once there is a date');
  assert.equal(await set('2027-08-02'), false);
});

test('a summary that missed an answer is made again, even when another server gave two answers the same number', async () => {
  const E = await engine(), u = await E.user('u1'); await E.send(u, 'w01-say', 'only', written.say);
  const a = (await E.store.find('answers', { userId: 'u1' }))[0]; await E.store.put('answers', 'u1:w01-design:only:1', { ...a, itemId: 'w01-design', move: 'design', comp: 'design', response: written.design, sendId: sid() });
  assert.equal((await E.view(u, 1)).moves.design.done, true); assert.equal((await E.ctx.progressOf('u1')).n, 2);
});

test('the student\'s own download has their answers in full, and an account that is off can\'t save any', async () => {
  const K = await klass();
  const call = PUBLIC.find((x) => x.week === 1 && x.item.k === 'call').item;
  assert.equal((await K.stu.post('/me/answers', { itemId: call.id, stage: 'before', response: response(call, 'before', true), sendId: sid() })).status, 200);
  await K.stu.post('/me/answers', { itemId: 'w01-stretch', stage: 'before', response: written.own, sendId: sid() });
  const x = (await K.stu.get('/me/export')).data, own = x.answers.find((r) => r.itemId === 'w01-stretch');
  assert.deepEqual(own.response.ideas, written.own.ideas); assert.equal(x.answers.find((r) => r.itemId === call.id).correct, null, 'nothing about a first call before the second'); assert.equal(x.progress.length, 1);
  await K.store.put('users', K.stu.id, { ...await K.store.get('users', K.stu.id), disabled: true });
  assert.equal((await K.stu.post('/me/answers', { itemId: 'w01-say', stage: 'only', response: written.say, sendId: sid() })).status, 401);
  assert.equal((await K.store.find('answers', {})).length, 2);
});

test('deleting an account takes its answers, progress and corrections with it', async () => {
  const K = await klass(); await K.stu.post('/me/answers', { itemId: 'w01-say', stage: 'only', response: written.say, sendId: sid() });
  await K.fac.post(`/students/${K.stu.id}/credit`, { week: 1, credited: true, reason: 'Testing this' });
  const r = await K.fac.post(`/students/${K.stu.id}/delete`, { confirm: 'maya.ortiz@example.edu', email: 'maya.ortiz@example.edu' }); assert.equal(r.status, 200, r.text);
  for (const c of ['answers', 'progress', 'creditfixes']) assert.equal((await K.store.find(c, {})).length, 0, c);
});

test('the key of an instructor\'s own question is not in the student\'s page', async () => {
  const K = await klass(); await K.fac.post('/class/activities', { activities: { 'w1-practice': { quiz: { q: 'Which one?', o: 'One\nTwo', a: 1, w: 'CANARY-OWN' } } }, acts: { 'w1-practice': { quiz: { q: 'Which one?', o: 'One\nTwo', a: 1, w: 'CANARY-OWN' } } } });
  assert.ok((await K.fac.page()).text.includes('CANARY-OWN'));
  for (const r of [await K.stu.page(), await K.stu.get('/me/weeks/1'), await K.stu.get('/me')]) { assert.ok(!r.text.includes('CANARY-OWN')); }
  assert.equal((await K.stu.get('/me/weeks/1')).data.items[0].id, 'w01-own');
});
