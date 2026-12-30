// Class activities and private files, end to end: who can see what, and when.
import '../scripts/account-fetch.mjs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMemoryDocStore, createSqliteDocStore, selectFor } from '../classroom/store.js';
import { createClassroomApp } from '../classroom/app.js';
import { register } from '../classroom/moments.js';
import { COLLECTIONS } from '../classroom/collections.js';
import { readBankDir } from '../classroom/bank.js';
import { M } from '../classroom/moments-core.js';

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'bank');
const site = fs.mkdtempSync(path.join(os.tmpdir(), 'cls-moments-'));
fs.writeFileSync(path.join(site, 'studio.html'), '<!doctype html><html><head><title>S</title></head><body>studio</body></html>');
fs.writeFileSync(path.join(site, 'login.html'), '<!doctype html><title>login</title>');
const PW = 'correct horse battery', SETUP = 'moments-setup', N = 14;
let server, base, skew = 0, store, heard = []; // heard: every response a student got
const taHeard = []; // and a TA, before any answer may be shown
const boot = async (env, st) => {
  const app = createClassroomApp({ store: st, llm: null, env: { COOKIE_SECURE: 'off', NODE_ENV: 'test', ...env }, siteDir: site, setupToken: SETUP, logger: { error() {} }, clock: () => Date.now() + skew });
  return new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
};
before(async () => { store = createMemoryDocStore(); server = await boot({ CLASS_BANK_DIR: fixtures }, store); base = `http://127.0.0.1:${server.address().port}`; });
after(() => server.close());

function client(listen) { // true: a student. An array: keep the responses there.
  let cookie = '';
  async function call(method, p, body, at = base) {
    const headers = { ...(body ? { 'content-type': 'application/json' } : {}), ...(method !== 'GET' ? { 'x-cai-csrf': '1' } : {}), ...(cookie ? { cookie } : {}) };
    const r = await fetch(at + p, { method, headers, body: body ? JSON.stringify(body) : undefined, redirect: 'manual' });
    const m = /cai_s=([^;]*)/.exec(r.headers.get('set-cookie') || ''); if (m) cookie = m[1] ? `cai_s=${m[1]}` : '';
    const text = await r.text(); if (listen) (Array.isArray(listen) ? listen : heard).push({ p: `${method} ${p}`, text });
    let data = text; try { data = JSON.parse(text); } catch { /* a page */ }
    return { status: r.status, data };
  }
  return { get: (p, at) => call('GET', p, null, at), post: (p, b, at) => call('POST', p, b || {}, at) };
}
const prof = client(), ta = client(taHeard), stu = Array.from({ length: N }, () => client(true));
/** Staff routes sit at /moments, a student's own at /me/moments. */
const m = (w, x = '') => `/api/c${/^\/(state|staff|tas|tournament)$/.test(x) ? '' : '/me'}/moments/${w}${x}`;
const state = async (w, action, who = prof) => (await who.post(m(w, '/state'), { action }));
const LOCKED = /hasn't opened this yet/;
/** No student response so far holds a forbidden string, except those named. */
function clean(...allowed) {
  for (const h of heard) {
    const found = (h.text.match(/CANARY-[\w-]+/g) || []).filter((c) => !allowed.some((a) => c.startsWith(a)));
    assert.deepEqual(found, [], h.p);
    assert.ok(!/7010[123]|722(11|33|55)|"staff"|"answers"|"flaw"|"runs"/.test(h.text), h.p);
  }
}

test('set up a class', async () => {
  const s = await prof.post('/api/c/setup', { setupToken: SETUP, email: 'prof@example.edu', name: 'Prof Moments', password: PW, sections: ['001', '002'] });
  assert.equal(s.status, 201);
  await Promise.all(stu.map(async (c, i) => { const r = await c.post('/api/c/join', { code: s.data.class.joinCode, email: `m${i}@example.edu`, name: `Zed${i} Quill`, password: PW, section: i < 12 ? '001' : '002', consent: true }); assert.equal(r.status, 201); }));
  const inv = await prof.post('/api/c/class/ta-invite', { sections: ['001'] });
  const r = await ta.post('/api/c/link/use', { token: inv.data.link.split('#')[1], email: 'ta@example.edu', name: 'Tee Ay', password: PW });
  assert.ok(r.status < 300, JSON.stringify(r.data));
});

test('who may use which route', async () => {
  for (const [p, b] of [[m(3, '/state'), { action: 'open' }], [m(10, '/tournament'), {}], ['/api/c/bank', { week: 3, entries: [] }], ['/api/c/bank/remove', { id: 'w03-vote' }]]) assert.equal((await stu[0].post(p, b)).status, 403, p);
  for (const p of [m(3, '/staff'), '/api/c/bank']) assert.equal((await stu[0].get(p)).status, 403, p);
  assert.equal((await ta.get('/api/c/bank')).status, 403);
  assert.equal((await ta.post('/api/c/bank', { week: 3, entries: [] })).status, 403);
  assert.equal((await prof.get(m(3))).status, 403, 'a student view is for students');
  assert.equal((await client().get(m(3))).status, 401);
  for (const w of [0, 15, 'x', '1.5']) assert.equal((await stu[0].get(m(w))).status, 404);
});

/** Nothing a TA has been sent holds an answer, a reveal, a debrief or a staff note. */
function taClean() { for (const h of taHeard) assert.ok(!/CANARY-(?!pending-(?:title|prompt|text))|722(11|33|55)|7010[123]|"flaw"|"reveal"|"debrief"/.test(h.text), h.p); }

test('an ordinary TA can not change a week, and faculty can name TAs for one week', async () => {
  for (const action of ['open', 'online', 'close', 'lock']) for (const w of [3, 7, 8]) assert.equal((await state(w, action, ta)).status, 403, `${action} ${w}`);
  assert.equal((await stu[0].get(m(3))).data.state.status, 'locked');
  const id = (await store.find('users', { role: 'ta' }))[0].id;
  assert.equal((await ta.post(m(3, '/tas'), { ids: [id] })).status, 403, 'a TA can not name themselves');
  assert.equal((await prof.post(m(12, '/tas'), { ids: ['nobody'] })).status, 400);
  const student = (await store.find('users', { role: 'student' }))[0].id;
  assert.equal((await prof.post(m(12, '/tas'), { ids: [student] })).status, 400, 'only TAs of this class');
  assert.deepEqual((await prof.post(m(12, '/tas'), { ids: [id] })).data.tas.map((t) => t.on), [true]);
  assert.equal((await ta.get(m(12, '/staff'))).data.canRun, true); assert.equal((await ta.get(m(3, '/staff'))).data.canRun, false);
  assert.equal((await state(12, 'open', ta)).status, 200); assert.equal((await state(3, 'open', ta)).status, 403, 'that week only');
  assert.equal((await prof.post(m(12, '/tas'), { ids: [] })).status, 200); assert.equal((await state(12, 'close', ta)).status, 403, 'and only while named');
  assert.equal((await state(12, 'lock')).status, 200);
  taClean();
});

/** Every place an answer, reveal, debrief, twist or class result could show, whatever its value. */
const LEAK = /CANARY-(?!pending-(?:title|prompt|text))|722(11|33|55)|7010[123]|"(?:flaw|reveal|debrief|twist|answers|hits|missed|falseAlarms|found|alarms|right|reasons|rows|tagged|dealRate|staff)"|"(?:error|baseline)":\d|"result":(?!null)/;
test('a TA closing early releases nothing, to any role, in any week; then faculty release it', async () => {
  const s2 = await boot({ CLASS_BANK_DIR: fixtures }, createMemoryDocStore()), at = `http://127.0.0.1:${s2.address().port}`, f = client(), t = client(), c = client(), idle = client();
  try {
    const s = await f.post('/api/c/setup', { setupToken: SETUP, email: 'p4@example.edu', name: 'Prof Four', password: PW }, at), join = (who, i) => who.post('/api/c/join', { code: s.data.class.joinCode, email: `j${i}@example.edu`, name: `Joiner ${i}`, password: PW, consent: true }, at);
    await join(c, 1); await join(idle, 2);
    const inv = await f.post('/api/c/class/ta-invite', { all: true }, at), made = await t.post('/api/c/link/use', { token: inv.data.link.split('#')[1], email: 't4@example.edu', name: 'Tee Four', password: PW }, at);
    const looks = async (w) => { const out = []; for (const [who, ps] of [[t, [m(w, '/staff'), '/api/c/me/moments', '/api/c/me/moments/closing', '/']], [c, [m(w), '/api/c/me/moments', '/api/c/me/moments/closing', '/api/c/me/moment-pieces', '/']], [idle, [m(w), '/']]]) for (const p of ps) out.push([p, JSON.stringify((await who.get(p, at)).data)]); return out; };
    const words = 'Totals hide the store count here. Sales per store is a fairer number to use. Check one full year before anyone acts on it.', act = {
      3: ['/vote', { id: 'w03-vote', option: 'a' }], 7: ['/flaws', { id: 'w07-flaws-1', tags: [{ id: 'f2', why: 'the math is off', fix: 'use ten percent' }] }], 8: ['/contest', { id: 'w08-contest', values: [1, 2, 3], why: 'I carried on the trend of two more mugs every month.' }], 10: ['/agent', { settings: {}, plan: 'I stay calm and leave when the price passes what the whole lot is worth to me.' }] };
    for (let w = 1; w <= 14; w++) {
      await f.post(m(w, '/tas'), { ids: [made.data.user.id] }, at); assert.equal((await t.post(m(w, '/state'), { action: 'open' }, at)).status, 200);
      const [p, b] = act[w] || ['/text', { part: 'teach', text: words }]; assert.equal((await c.post(m(w, p), b, at)).status, 200, `week ${w}`);
      const shut = await t.post(m(w, '/state'), { action: 'close' }, at); assert.equal(shut.data.state.status, 'closed'); assert.equal(shut.data.state.released, false);
      for (const [q, text] of [['close', JSON.stringify(shut.data)], ...await looks(w)]) assert.ok(!LEAK.test(text), `week ${w} ${q}: ${LEAK.exec(text)?.[0]}`);
      assert.equal((await t.get(m(w, '/staff'), at)).data.note, 'Closed. Faculty can release the answers.');
      assert.equal((await t.post(m(w, '/state'), { action: 'release' }, at)).status, 403, 'only faculty release');
      assert.equal((await t.post(m(w, '/state'), { action: 'everyone' }, at)).status, 403); assert.equal((await f.post(m(w, '/state'), { action: 'everyone' }, at)).status, 409, 'not before release');
      assert.equal((await c.post(m(w, '/state'), { action: 'release' }, at)).status, 403);
    }
    // Late online entries after an unreleased close don't open it up either.
    await t.post(m(3, '/state'), { action: 'online' }, at); await idle.post(m(3, '/vote'), { id: 'w03-vote', option: 'b' }, at); for (const [q, text] of await looks(3)) assert.ok(!LEAK.test(text), q);
    assert.equal((await f.post(m(3, '/state'), { action: 'release' }, at)).status, 409, 'close it first');
    skew += 5 * 86400000 + 1000; for (const [q, text] of await looks(3)) assert.ok(!LEAK.test(text), `ran out by itself: ${q}`);
    for (const w of [3, 7, 8]) assert.equal((await f.post(m(w, '/state'), { action: 'release' }, at)).data.state.released, true);
    assert.equal((await c.get(m(3), at)).data.votes[0].debrief, 'CANARY-vote-debrief'); assert.deepEqual((await c.get(m(7), at)).data.flaws[0].mine.hits, ['f2']); assert.ok((await c.get(m(7), at)).data.flaws[0].reasons.f5); assert.equal((await idle.get(m(7), at)).data.flaws[0].reasons, undefined); assert.equal((await c.get(m(8), at)).data.contest.debrief.length, 2);
    assert.match(JSON.stringify((await t.get(m(7, '/staff'), at)).data), /CANARY-f2-why/);
    assert.equal((await f.post(m(8, '/state'), { action: 'open' }, at)).status, 409, 'the contest answers are out');
  } finally { s2.close(); }
});
test('no student route holds a private field or an exact score before release: open, closed, and entries saved in the old shape', async () => {
  const st = createMemoryDocStore(), s2 = await boot({ CLASS_BANK_DIR: fixtures }, st), at = `http://127.0.0.1:${s2.address().port}`, f = client(), t = client(), c = client();
  try {
    const s = await f.post('/api/c/setup', { setupToken: SETUP, email: 'p5@example.edu', name: 'Prof Five', password: PW }, at);
    const me = (await c.post('/api/c/join', { code: s.data.class.joinCode, email: 's5@example.edu', name: 'Solo Five', password: PW, consent: true }, at)).data.user.id;
    const inv = await f.post('/api/c/class/ta-invite', { all: true }, at), made = await t.post('/api/c/link/use', { token: inv.data.link.split('#')[1], email: 't5@example.edu', name: 'Tee Five', password: PW }, at);
    // Every GET a signed-in student has, read from the router, so a new one is covered without touching this test.
    const app = createClassroomApp({ store: createMemoryDocStore(), llm: null, env: { NODE_ENV: 'test' }, siteDir: site, setupToken: SETUP, logger: { error() {} } });
    const gets = app.locals.api.stack.filter((l) => l.route?.methods.get && l.route.path.startsWith('/me')).map((l) => '/api/c' + l.route.path);
    assert.ok(gets.includes('/api/c/me/export') && gets.includes('/api/c/me/moments/:week') && gets.length > 8, gets.join());
    const words = 'Totals hide the store count here. Sales per store is a fairer number to use. Check one full year before anyone acts on it.', why = 'I carried on the trend of two more mugs every month.';
    const vals = [70000, 71000, 72000], exact = M.scoreContest(JSON.parse(fs.readFileSync(path.join(fixtures, 'week-08.json'), 'utf8')).entries[0].data, vals), acts = {
      3: ['/vote', { id: 'w03-vote', option: 'a' }], 7: ['/flaws', { id: 'w07-flaws-1', tags: [{ id: 'f2', why: 'the math is off', fix: 'use ten percent' }] }], 8: ['/contest', { id: 'w08-contest', values: vals, why }], 10: ['/agent', { settings: {}, plan: 'I stay calm and leave when the price passes what the whole lot is worth to me.' }] };
    const look = async (when) => {
      for (let w = 1; w <= 14; w++) for (const p of [...gets.map((g) => g.replace(':week', w).replace(/:\w+/g, 'studio')), '/', '/studio.html']) {
        const text = JSON.stringify((await c.get(p, at)).data).replace('"answers":[]', ''); assert.ok(!LEAK.test(text), `${when}: ${p} has ${LEAK.exec(text)?.[0]}`);
        for (const n of [exact.error, exact.baseline]) assert.ok(!text.includes(String(n)), `${when}: ${p} has the score ${n}`);
      }
    };
    for (let w = 1; w <= 14; w++) {
      await f.post(m(w, '/tas'), { ids: [made.data.user.id] }, at); await t.post(m(w, '/state'), { action: 'open' }, at);
      const [p, b] = acts[w] || ['/text', { part: 'teach', text: words }]; assert.equal((await c.post(m(w, p), b, at)).status, 200, `week ${w}`);
    }
    await look('open');
    for (const e of await st.find('momententries', { userId: me })) assert.ok(!LEAK.test(JSON.stringify(e)), `stored in week ${e.week}: ${LEAK.exec(JSON.stringify(e))?.[0]}`);
    // Their own words are in their own file, with the reasons they gave.
    const mine = JSON.stringify((await c.get('/api/c/me/export', at)).data.momententries); for (const x of [words, why, 'the math is off', 'use ten percent']) assert.ok(mine.includes(x), x);
    for (let w = 1; w <= 14; w++) assert.equal((await t.post(m(w, '/state'), { action: 'close' }, at)).data.state.released, false);
    await look('closed');
    // An entry saved before scores were left out of the record.
    const old = await st.get('momententries', `w08:${me}`), band = 'Ahead of the simple guess';
    await st.put('momententries', old.id, { ...old, contest: { 'w08-contest': { used: 2, why, best: { ...exact, values: vals, band }, last: { error: exact.error, band } } } });
    await look('old shape'); assert.equal((await c.get(m(8), at)).data.contest.mine.band, band);
    assert.ok(!LEAK.test(JSON.stringify((await f.get('/api/c/class/export.json', at)).data.momententries)), 'the class export too');
    await f.post(m(8, '/state'), { action: 'release' }, at);
    const out = (await c.get(m(8), at)).data.contest.mine; assert.deepEqual([out.error, out.baseline, out.values], [exact.error, exact.baseline, vals]);
  } finally { s2.close(); }
});
test('only faculty are sent the class code', async () => {
  const code = (await prof.get('/api/c/class/snapshot')).data.class.joinCode; assert.ok(code);
  for (const who of [ta, stu[0]]) for (const p of ['/', '/api/c/me', '/api/c/class/snapshot']) assert.ok(!JSON.stringify((await who.get(p)).data).includes(code), p);
  assert.ok(JSON.stringify((await prof.get('/')).data).includes(code));
});

test('a TA named for a week gets no answers by opening and closing it at once', async () => {
  const s2 = await boot({ CLASS_BANK_DIR: fixtures }, createMemoryDocStore()), at = `http://127.0.0.1:${s2.address().port}`, f = client(), t = client(taHeard), c = client();
  try {
    const s = await f.post('/api/c/setup', { setupToken: SETUP, email: 'p3@example.edu', name: 'Prof Three', password: PW }, at);
    await c.post('/api/c/join', { code: s.data.class.joinCode, email: 's3@example.edu', name: 'Solo Three', password: PW, consent: true }, at);
    const inv = await f.post('/api/c/class/ta-invite', { all: true }, at), made = await t.post('/api/c/link/use', { token: inv.data.link.split('#')[1], email: 't3@example.edu', name: 'Tee Three', password: PW }, at);
    for (const w of [3, 7, 8]) {
      await f.post(m(w, '/tas'), { ids: [made.data.user.id] }, at);
      assert.equal((await t.post(m(w, '/state'), { action: 'open' }, at)).status, 200);
      if (w === 3) await c.post(m(3, '/vote'), { id: 'w03-vote', option: 'a' }, at); // one entry is not a class
      assert.equal((await t.post(m(w, '/state'), { action: 'close' }, at)).status, 200);
      await t.get(m(w, '/staff'), at);
    }
    taClean();
    // Faculty closing it is enough, even in a small class.
    await f.post(m(7, '/state'), { action: 'open' }, at); await f.post(m(7, '/state'), { action: 'close' }, at);
    assert.match(JSON.stringify((await client().get('/', at)).status), /\d+/);
    const seen = await t.get(m(7, '/staff'), at); taHeard.pop(); assert.match(JSON.stringify(seen.data), /CANARY-f2-why/);
  } finally { s2.close(); }
});

test('a locked week shows a plain note and takes nothing', async () => {
  for (let w = 1; w <= 14; w++) { const r = await stu[0].get(m(w)); assert.equal(r.status, 200); assert.equal(r.data.state.status, 'locked'); assert.deepEqual([r.data.votes, r.data.flaws, r.data.contest], [[], [], null]); assert.match(r.data.note, LOCKED); }
  const r = await stu[0].post(m(3, '/vote'), { id: 'w03-vote', option: 'a' }); assert.equal(r.status, 409); assert.match(r.data.error?.message || JSON.stringify(r.data), LOCKED);
  clean();
});

test('votes: one each, reveals and results only after staff close, unready votes stay hidden', async () => {
  assert.equal((await state(3, 'open')).status, 200);
  const v = (await stu[0].get(m(3))).data; assert.deepEqual(v.votes.map((x) => x.id), ['w03-vote']);
  assert.match((await stu[0].post(m(3, '/vote'), { id: 'w03-vote-wait', option: 'a' })).data.error?.message || 'hasn\'t opened this yet', LOCKED);
  assert.equal((await stu[0].post(m(3, '/vote'), { id: 'w03-vote-wait', option: 'a' })).status, 404);
  for (const id of ['w03-item', 'w07-flaws-1', 'nope', '__proto__']) assert.equal((await stu[0].post(m(3, '/vote'), { id, option: 'a' })).status, 404);
  assert.equal((await stu[0].post(m(3, '/vote'), { id: 'w03-vote', option: 'zz' })).status, 400);
  await Promise.all(stu.slice(0, 11).map(async (c, i) => assert.equal((await c.post(m(3, '/vote'), { id: 'w03-vote', option: i < 6 ? 'a' : i < 9 ? 'b' : 'c' })).status, 200)));
  const two = await Promise.all([stu[12], stu[12]].map((c) => c.post(m(3, '/vote'), { id: 'w03-vote', option: 'b' })));
  assert.deepEqual(two.map((r) => r.status).sort(), [200, 409], 'two at once count once');
  assert.equal((await stu[0].post(m(3, '/vote'), { id: 'w03-vote', option: 'b' })).status, 409);
  const st = (await prof.get(m(3, '/staff'))).data;
  assert.equal(st.votes[0].result, null, 'staff see no counts before closing'); assert.ok(st.missing.length, 'staff see what is missing');
  await ta.get(m(3, '/staff')); taClean();
  clean();

  assert.equal((await state(3, 'close')).data.state.status, 'closed');
  const c = (await stu[0].get(m(3))).data.votes[0];
  assert.deepEqual(c.result.rows, [{ id: 'a', n: 6 }, { id: 'other', of: ['b', 'c'], n: 6 }]);
  assert.equal(c.options[0].reveal, 'CANARY-reveal-a'); assert.equal(c.debrief, 'CANARY-vote-debrief');
  clean('CANARY-reveal-', 'CANARY-vote-debrief');
  assert.equal((await stu[13].post(m(3, '/vote'), { id: 'w03-vote', option: 'c' })).status, 409, 'closed');
  assert.equal((await state(3, 'open')).status, 409, 'a counted vote is not run twice');
  assert.equal((await state(3, 'lock')).status, 409);
});

test('the online window: vote first, totals never move, and it closes by itself', async () => {
  const before = (await stu[0].get(m(3))).data.votes[0].result;
  assert.equal((await state(3, 'online')).status, 200);
  heard = []; const late = (await stu[13].get(m(3))).data.votes[0]; assert.equal(late.result, undefined); clean();
  const r = await stu[13].post(m(3, '/vote'), { id: 'w03-vote', option: 'c' }); assert.equal(r.status, 200);
  assert.deepEqual(r.data.votes[0].result, before, 'a late vote is not added');
  skew += 5 * 86400000 + 1000;
  assert.equal((await stu[0].get(m(3))).data.state.status, 'closed');
  assert.deepEqual((await stu[0].get(m(3))).data.votes[0].result, before);
  assert.equal((await stu[1].post(m(3, '/vote'), { id: 'w03-vote', option: 'c' })).status, 409);
});

test('planted errors: no count before release; then reasons for those who sent flags, and for the rest only when faculty say so', async () => {
  heard = []; await state(7, 'open');
  assert.equal((await stu[0].get(m(7))).data.flaws.length, 2);
  const send = (c, id, body) => c.post(m(7, '/flaws'), { id, ...body }), tag = (...ids) => ({ tags: ids.map((x) => ({ id: x, why: 'the math is off here', fix: 'write ten percent' })) });
  assert.equal((await send(stu[0], 'w07-flaws-1', { tags: [{ id: 'f2' }] })).status, 400);
  const r = (await send(stu[0], 'w07-flaws-1', tag('f2', 'f3', 'f1'))).data.flaws[0].mine;
  assert.deepEqual(Object.keys(r).sort(), ['at', 'tags', 'why'], 'their own flags, and no count that classmates could put together');
  assert.equal((await send(stu[0], 'w07-flaws-1', tag('f5'))).status, 409, 'one try');
  await state(7, 'lock'); await state(7, 'open'); assert.equal((await send(stu[0], 'w07-flaws-1', tag('f5'))).status, 409, 'also after it was hidden and opened again');
  const c = (await send(stu[0], 'w07-flaws-2', { tags: [], clean: true, why: 'both counts match the source table' })).data.flaws[1].mine; assert.equal(c.right, undefined);
  for (let i = 1; i < 11; i++) await send(stu[i], 'w07-flaws-1', tag('f2', 'f5'));
  clean(); assert.equal((await state(7, 'everyone')).status, 409, 'release first'); await state(7, 'close'); heard = [];
  const f = (await stu[0].get(m(7))).data.flaws[0], d = f.mine; assert.deepEqual([d.found, d.of, d.alarms, d.right, d.hits, d.missed, d.falseAlarms], [2, 3, 1, true, ['f2', 'f3'], ['f5'], ['f1']]);
  assert.deepEqual(Object.keys(f.reasons).sort(), ['f2', 'f3', 'f5']); assert.match(f.reasons.f2.why, /CANARY-f2-why/); assert.deepEqual(Object.keys(f.reasons.f2), ['why', 'fix']);
  clean('CANARY-f'); heard = [];
  // Someone who sent nothing: the text and the class result, no reasons.
  const none = (await stu[12].get(m(7))).data.flaws[0]; assert.equal(none.reasons, undefined); assert.equal(none.mine, null); assert.equal(none.result.ready, true); assert.ok(none.result.tagged.f2.label); clean();
  // Online days after the release: they take part first.
  await state(7, 'online'); const wait = (await stu[12].get(m(7))).data.flaws[0]; assert.deepEqual([wait.reasons, wait.result], [undefined, undefined]); await state(7, 'close');
  for (const who of [ta, stu[0]]) assert.equal((await state(7, 'everyone', who)).status, 403);
  assert.equal((await stu[12].get(m(7))).data.flaws[0].reasons, undefined);
  assert.equal((await state(3, 'everyone')).status, 400, 'a vote has nothing more to show');
  assert.equal((await state(7, 'everyone')).status, 200); assert.equal((await prof.get(m(7, '/staff'))).data.everyone, true);
  heard = []; assert.match((await stu[12].get(m(7))).data.flaws[0].reasons.f5.why, /CANARY/); clean('CANARY-f');
  for (const x of ['open', 'online', 'lock']) assert.equal((await state(7, x)).status, 409, x);
  const s = (await prof.get(m(7, '/staff'))).data.flaws; assert.equal(s[0].result.ready, true); assert.equal(s[0].result.tagged.f3.pct, null, 'one person is never shown'); assert.equal(s[1].result.ready, false);
  assert.match(JSON.stringify((await ta.get(m(7, '/staff'))).data), /CANARY-f2-why/);
});

test('contest: limited tries, best kept, words not ranks, no debrief until it closes', async () => {
  heard = []; await state(8, 'open');
  const why = 'Each month grew by two mugs so I carried that on.';
  const send = (values, w = why) => stu[0].post(m(8, '/contest'), { id: 'w08-contest', values, why: w });
  const view = (await stu[0].get(m(8))).data.contest; assert.deepEqual(view.periods, ['M7', 'M8', 'M9']); assert.equal(view.left, 2);
  assert.equal((await send([1, 2])).status, 400); assert.equal((await send([1, 2, 'x'])).status, 400); assert.equal((await send([1, 2, 3], 'short')).status, 400);
  const a = (await send([72000, 72000, 72000])).data.contest; assert.equal(a.left, 1); assert.match(a.mine.band, /ahead/i); assert.deepEqual([Object.keys(a.mine).sort(), Object.keys(a.mine.last)], [['band', 'last', 'why'], ['band']], 'words, no numbers');
  const b = (await send([1, 2, 3])).data.contest; assert.equal(b.left, 0); assert.equal(b.mine.band, a.mine.band, 'the best try counts'); assert.match(b.mine.last.band, /behind/i);
  await state(8, 'lock'); await state(8, 'open'); assert.equal((await stu[0].get(m(8))).data.contest.left, 0, 'tries do not come back');
  assert.equal((await send([1, 2, 3])).status, 409);
  // Forecasts built to measure one hidden month: the answer never says more than one of four phrases.
  const told = new Set(); let i = 1;
  for (const probe of [[1e12, 0, 0], [0, 1e12, 0], [-1e12, 0, 0], [72000, 1e9, 1e9], [72211, 0, 0], [72212, 0, 0]]) {
    const r = await stu[i].post(m(8, '/contest'), { id: 'w08-contest', values: probe, why }); i += 1;
    const { why: _, ...said } = r.data.contest.mine; told.add(JSON.stringify(said));
  }
  assert.equal(told.size, 1, [...told].join());
  clean(); for (const h of heard) assert.ok(!LEAK.test(h.text), h.p); await state(8, 'close'); heard = [];
  const end = (await stu[0].get(m(8))).data.contest.mine; assert.ok(end.error > 0 && end.baseline > 0 && end.values.length === 3); heard = [];
  assert.deepEqual((await stu[0].get(m(8))).data.contest.debrief, ['CANARY-contest-debrief', 'CANARY-contest-twist']);
  clean('CANARY-contest-debrief', 'CANARY-contest-twist');
  for (const x of ['open', 'online', 'lock']) assert.equal((await state(8, x)).status, 409, x);
});

test('vote again: one more vote each, the first is kept, and nobody sees a count before release', async () => {
  const s2 = await boot({ CLASS_BANK_DIR: fixtures }, createMemoryDocStore()), at = `http://127.0.0.1:${s2.address().port}`, f = client(), t = client(), kids = Array.from({ length: 30 }, () => client());
  try {
    const s = await f.post('/api/c/setup', { setupToken: SETUP, email: 'p6@example.edu', name: 'Prof Six', password: PW }, at);
    await Promise.all(kids.map((c, i) => c.post('/api/c/join', { code: s.data.class.joinCode, email: `v${i}@example.edu`, name: `Voter ${i}`, password: PW, consent: true }, at)));
    const inv = await f.post('/api/c/class/ta-invite', { all: true }, at), made = await t.post('/api/c/link/use', { token: inv.data.link.split('#')[1], email: 't6@example.edu', name: 'Tee Six', password: PW }, at);
    const act = (who, w, action) => who.post(m(w, '/state'), { action }, at), vote = (i, option, round) => kids[i].post(m(3, '/vote'), { id: 'w03-vote', option, ...(round ? { round } : {}) }, at);
    const quiet = async (when) => { for (const [who, ps] of [[kids[0], [m(3), '/api/c/me/moments', '/api/c/me/export', '/']], [kids[29], [m(3)]], [t, [m(3, '/staff'), '/']]]) for (const p of ps) { const text = JSON.stringify((await who.get(p, at)).data).replace('"answers":[]', ''); assert.ok(!LEAK.test(text) && !/"rounds"|"pct"|"rows"/.test(text), `${when} ${p}: ${LEAK.exec(text)?.[0]}`); } };
    assert.equal((await act(f, 3, 'again')).status, 409, 'not open yet');
    await act(f, 7, 'open'); assert.equal((await act(f, 7, 'again')).status, 400, 'only the weeks with two votes');
    await f.post(m(3, '/tas'), { ids: [made.data.user.id] }, at); assert.equal((await act(t, 3, 'open')).status, 200);
    assert.equal((await kids[0].get(m(3), at)).data.state.round, 1);
    for (let i = 0; i < 28; i++) assert.equal((await vote(i, i < 20 ? 'a' : 'b', 1)).status, 200);
    assert.equal((await vote(0, 'b')).status, 409); await quiet('first vote');
    assert.equal((await act(kids[0], 3, 'again')).status, 403); await f.post(m(3, '/tas'), { ids: [] }, at); assert.equal((await act(t, 3, 'again')).status, 403, 'a TA who is not named');
    await f.post(m(3, '/tas'), { ids: [made.data.user.id] }, at); assert.equal((await t.get(m(3, '/staff'), at)).data.canVoteAgain, true);
    assert.equal((await act(t, 3, 'again')).data.state.round, 2); assert.equal((await act(f, 3, 'again')).status, 409, 'once');
    await quiet('second vote open');
    assert.equal((await vote(28, 'a', 1)).status, 409, 'a first vote that arrives late is not taken as the second');
    for (let i = 0; i < 28; i++) assert.equal((await vote(i, i < 8 ? 'a' : 'b', 2)).status, 200);
    assert.equal((await vote(28, 'b', 2)).status, 200, 'missed the first, votes in the second'); assert.equal((await vote(5, 'c', 2)).status, 409, 'one second vote');
    const own = (await kids[8].get(m(3), at)).data.votes[0]; assert.deepEqual([own.mine, own.again], ['a', 'b'], 'the first vote did not change');
    const missed = (await kids[28].get(m(3), at)).data.votes[0]; assert.deepEqual([missed.mine, missed.again], [null, 'b']);
    await quiet('both votes in'); const live = (await f.get(m(3, '/staff'), at)).data.votes[0]; assert.equal(live.result, null, 'faculty see how many voted, not how');
    assert.equal((await act(t, 3, 'close')).data.state.released, true); const end = (await f.get(m(3, '/staff'), at)).data.votes[0]; assert.deepEqual([end.taken, end.again], [{ n: 28 }, { n: 29 }]);
    const out = (await kids[8].get(m(3), at)).data.votes[0]; assert.deepEqual([out.mine, out.again], ['a', 'b']);
    assert.deepEqual(out.result.rounds.map((r) => r.rows.find((x) => x.id === 'a').label), ['about 70%', 'about 30%']); assert.match(out.result.changed, /about/); assert.equal(JSON.stringify(out.result).includes('"n"'), false);
    // Later online days: one vote, never added.
    await act(f, 3, 'online'); assert.equal((await kids[29].get(m(3), at)).data.state.round, 1); assert.equal((await kids[29].get(m(3), at)).data.votes[0].result, undefined);
    assert.equal((await vote(29, 'c')).status, 200); assert.equal((await vote(29, 'c')).status, 409); assert.equal((await vote(28, 'c')).status, 409); assert.deepEqual((await kids[29].get(m(3), at)).data.votes[0].result, out.result);
    assert.equal((await act(f, 3, 'again')).status, 409, 'not in the online version');
  } finally { s2.close(); }
});

test('vote again: a TA closing with too few people shows neither vote until faculty release it', async () => {
  const s2 = await boot({ CLASS_BANK_DIR: fixtures }, createMemoryDocStore()), at = `http://127.0.0.1:${s2.address().port}`, f = client(), t = client(), c = client();
  try {
    const s = await f.post('/api/c/setup', { setupToken: SETUP, email: 'p7@example.edu', name: 'Prof Seven', password: PW }, at); await c.post('/api/c/join', { code: s.data.class.joinCode, email: 's7@example.edu', name: 'Solo Seven', password: PW, consent: true }, at);
    const inv = await f.post('/api/c/class/ta-invite', { all: true }, at), made = await t.post('/api/c/link/use', { token: inv.data.link.split('#')[1], email: 't7@example.edu', name: 'Tee Seven', password: PW }, at);
    await f.post(m(3, '/tas'), { ids: [made.data.user.id] }, at); await t.post(m(3, '/state'), { action: 'open' }, at); await c.post(m(3, '/vote'), { id: 'w03-vote', option: 'a' }, at);
    await t.post(m(3, '/state'), { action: 'again' }, at); await c.post(m(3, '/vote'), { id: 'w03-vote', option: 'b' }, at); assert.equal((await t.post(m(3, '/state'), { action: 'close' }, at)).data.state.released, false);
    for (const [who, p] of [[c, m(3)], [c, '/api/c/me/export'], [c, '/'], [t, m(3, '/staff')]]) { const text = JSON.stringify((await who.get(p, at)).data).replace('"answers":[]', ''); assert.ok(!LEAK.test(text) && !/"rounds"|"pct"/.test(text), p); }
    await f.post(m(3, '/state'), { action: 'release' }, at);
    const v = (await c.get(m(3), at)).data.votes[0]; assert.equal(v.debrief, 'CANARY-vote-debrief'); assert.deepEqual([v.mine, v.again, v.result.ready], ['a', 'b', false]); assert.ok(!/"pct"/.test(JSON.stringify(v)), 'and no numbers from one person');
  } finally { s2.close(); }
});

test('a staff refresh reads the open week only: 650 students, a full term, SQLite', async () => {
  const raw = await createSqliteDocStore(':memory:'), read = {}, st = new Proxy(raw, { get(o, k) { if (k !== 'find') return typeof o[k] === 'function' ? o[k].bind(o) : o[k]; return async (coll, ...a) => { const r = await o.find(coll, ...a); read[coll] = (read[coll] || 0) + r.length; return r; }; } });
  const s2 = await boot({ CLASS_BANK_DIR: fixtures }, st), at = `http://127.0.0.1:${s2.address().port}`, f = client();
  try {
    const cid = (await f.post('/api/c/setup', { setupToken: SETUP, email: 'p8@example.edu', name: 'Prof Eight', password: PW }, at)).data.class.id;
    const rows = []; for (const [c, n] of [[cid, 650], ['cls_other', 40]]) for (let w = 1; w <= 14; w++) for (let i = 0; i < n; i++) rows.push({ id: `w${String(w).padStart(2, '0')}:${c}-${i}`, classId: c, userId: `${c}-${i}`, week: w, votes: { 'w03-vote': { option: 'a', round: 'open' } } });
    await raw.putMany('momententries', rows);
    for (const w of [1, 3, 14]) {
      read.momententries = 0; const r = await f.get(m(w, '/staff'), at); assert.deepEqual(r.data.taken, { n: 650 }, `week ${w}`); assert.equal(read.momententries, 650, 'this week, this class, once');
    }
    // What the database itself goes through: a range of ids in the primary key, so one week and no class scan.
    const { sql, args } = selectFor('momententries', { classId: cid, week: 3 }, { prefix: 'w03:' }), { DatabaseSync } = await import('node:sqlite'), db = new DatabaseSync(':memory:');
    db.exec('CREATE TABLE docs (coll TEXT NOT NULL, id TEXT NOT NULL, class_id TEXT, user_id TEXT, data TEXT NOT NULL, seq INTEGER, PRIMARY KEY (coll, id)); CREATE INDEX docs_class ON docs (coll, class_id)');
    assert.match(db.prepare('EXPLAIN QUERY PLAN ' + sql).all(...args)[0].detail, /coll=\? AND id>\? AND id<\?/); db.close();
  } finally { s2.close(); }
});

test('texts stay with their writer', async () => {
  await state(6, 'open'); heard = [];
  const text = 'Quokka totals hid the number of stores here. Sales per store is the fairer number to use. Check a full year of data before anyone acts.';
  assert.equal((await stu[0].post(m(6, '/text'), { part: 'teach', text: 'Too short.' })).status, 400);
  assert.equal((await stu[0].post(m(6, '/text'), { part: 'constructor', text })).status, 400);
  assert.equal((await stu[0].post(m(6, '/text'), { part: 'teach', text })).data.texts.teach.text, text);
  for (const [who, p] of [[stu[1], m(6)], [stu[1], '/api/c/me/moment-pieces'], [prof, m(6, '/staff')], [ta, m(6, '/staff')], [stu[1], '/api/c/me/moments']]) assert.ok(!/Quokka/.test(JSON.stringify((await who.get(p)).data)), p);
  assert.equal((await stu[0].get('/api/c/me/moment-pieces')).data.pieces.find((x) => x.kind === 'teach').text, text);
  assert.equal((await prof.get(m(6, '/staff'))).data.taken.n, null, 'one writer is not counted out loud');
});

test('tournament: staff start it, each student gets only their own result, and a restart carries on', async () => {
  const plan = 'I start low and move slowly but stay past the first no because the lot is worth more to me.';
  const enter = (c, tone = 'even') => c.post(m(10, '/agent'), { settings: { first: 1800, max: 2400, pace: 0.2, tone, walk: 8, userId: 'x' }, plan });
  assert.equal((await enter(stu[0])).status, 409); assert.equal((await prof.post(m(10, '/tournament'))).status, 409);
  await state(10, 'open'); assert.equal((await prof.post(m(10, '/tournament'))).status, 409, 'no one has entered');
  assert.equal((await stu[0].post(m(10, '/agent'), { settings: {}, plan: 'win' })).status, 400);
  await Promise.all(stu.map((c, i) => enter(c, M.TONES[i % 3])));
  heard = [];
  assert.equal((await ta.post(m(10, '/tournament'), { group: 'sec-002' })).status, 404, 'not this TA\'s section');
  assert.deepEqual((await ta.get(m(10, '/staff'))).data.tournament.groups.map((g) => g.name), ['Section 001']);
  assert.equal((await prof.post(m(10, '/tournament'))).data.started, 2);
  const wait = async () => { for (let i = 0; i < 100; i++) { const g = (await prof.get(m(10, '/staff'))).data.tournament; if (g.groups.every((x) => x.status === 'done')) return g; await new Promise((r) => setTimeout(r, 20)); } throw new Error('never finished'); };
  const t = await wait(); assert.deepEqual(t.groups.map((g) => [g.name, g.entered, g.matches]), [['Section 001', 12, 60], ['Section 002', 2, 60]]);
  assert.equal(t.summary.ready, true); assert.ok(t.summary.tone.every((x) => x.perMatch === null), 'under ten in each tone');
  const a = (await stu[0].get(m(10))).data.agent; assert.equal(a.result.matches, 10); assert.ok(a.result.band); assert.equal(a.running, false);
  const other = (await store.find('users')).filter((u) => u.role === 'student').map((u) => u.id);
  const text = JSON.stringify(a); assert.ok(other.every((id) => !text.includes(id))); assert.ok(!/rank|place|Zed\d/.test(text));
  assert.ok(!JSON.stringify(await store.find('momentjobs')).includes(other[0]), 'a finished job names no one');

  // A job cut off halfway (as after a crash) is picked up by the next look and ends the same way.
  const id = (await store.find('momentjobs')).find((j) => j.group === 'sec-001').id, job = M.stepTournament(M.newTournament(other.slice(0, 12).map((userId) => ({ userId, s: {} })), 5), 17);
  const doc = await store.get('momentjobs', id); await store.put('momentjobs', id, { ...doc, run: 9, status: 'running', job });
  const seen = (await stu[0].get(m(10))).data.agent; assert.equal(seen.running, true); assert.equal((await wait()).groups[0].matches, 60);
  const e = await store.get('momententries', `w10:${other[0]}`); assert.equal(e.agent.result.run, 9);
  assert.equal((await stu[13].post(m(10, '/leave'))).data.agent, null);
});

test('the closing total needs enough people and is rounded down', async () => {
  // Twelve students with 7 final calls each: 84, shown as 80. Entries in class activities are not counted, so the two week 14 screens agree.
  const people = (await store.find('users')).filter((u) => u.role === 'student').slice(0, 12); for (const u of people) await store.put('progress', u.id, { userId: u.id, classId: u.classId, items: Object.fromEntries(Array.from({ length: 7 }, (_, i) => ['c' + i, { week: 1, ai: 'caught' }])) });
  const early = async (why) => { await prof.post('/api/c/class/features', { serverMarking: true }); assert.equal((await stu[0].get('/api/c/me/moments/closing')).data.ready, false, why); await prof.post('/api/c/class/features', { serverMarking: false }); };
  await early('not before it opens'); await state(14, 'open'); await early('not before it closes');
  await state(14, 'close'); assert.equal((await stu[0].get('/api/c/me/moments/closing')).data.ready, false, 'a class whose answers are not marked on the server has no total');
  assert.equal((await prof.post('/api/c/class/features', { serverMarking: true })).status, 200); const r = (await stu[0].get('/api/c/me/moments/closing')).data;
  await prof.post('/api/c/class/features', { serverMarking: false }); for (const u of people) await store.del('progress', u.id);
  assert.equal(r.ready, true); assert.equal(r.total, 80); assert.deepEqual(Object.keys(r).sort(), ['ready', 'total']);
});

test('the page a student is served holds no key either', async () => { heard = []; assert.equal((await stu[0].get('/')).status, 200); await stu[0].get('/api/c/me/moments'); clean(); });

test('private files: faculty upload, bad files store nothing, uploads win over the folder', async () => {
  const list = (await prof.get('/api/c/bank')).data; assert.equal(list.total, 8); assert.ok(!/CANARY-(item|staff|reveal|f\d|matched|vote)/.test(JSON.stringify(list)), 'names and counts only');
  const file = JSON.parse(fs.readFileSync(path.join(fixtures, 'week-07.json'), 'utf8'));
  const bad = await prof.post('/api/c/bank', { files: [file, { week: 9, entries: [{ id: 'x', kind: 'vote', data: { title: 'CANARY-leak' } }] }] });
  assert.equal(bad.status, 400); assert.ok(!/CANARY/.test(JSON.stringify(bad.data))); assert.equal((await prof.get('/api/c/bank')).data.items.filter((i) => i.source === 'uploaded').length, 0);
  file.entries[0].data.title = 'Mug returns, new'; const ok = await prof.post('/api/c/bank', file); assert.equal(ok.status, 201); assert.equal(ok.data.count, 3); assert.equal(ok.data.total, 8);
  assert.equal((await stu[0].get(m(7))).data.flaws[0].title, 'Mug returns, new');
  assert.equal((await prof.post('/api/c/bank/remove', { id: 'w03-vote' })).status, 404, 'folder files are removed on the server');
  assert.equal((await prof.post('/api/c/bank/remove', { id: 'w07-flaws-1' })).status, 200);
  assert.equal((await stu[0].get(m(7))).data.flaws[0].title, 'Mug returns', 'back to the folder copy');
});

test('a class with no private files still works', async () => {
  const s2 = await boot({}, createMemoryDocStore()), at = `http://127.0.0.1:${s2.address().port}`, f = client(), c = client();
  try {
    const s = await f.post('/api/c/setup', { setupToken: SETUP, email: 'p2@example.edu', name: 'Prof Two', password: PW }, at);
    await c.post('/api/c/join', { code: s.data.class.joinCode, email: 's2@example.edu', name: 'Solo', password: PW, consent: true }, at);
    for (let w = 1; w <= 14; w++) { assert.equal((await f.post(m(w, '/state'), { action: 'open' }, at)).status, 200); const r = await c.get(m(w), at); assert.equal(r.status, 200); assert.match(r.data.note, LOCKED); assert.equal((await f.get(m(w, '/staff'), at)).status, 200); assert.equal((await f.post(m(w, '/state'), { action: 'close' }, at)).status, 200); }
  } finally { s2.close(); }
});
test('deleting an account takes the student out of a running tournament and removes their entries', async () => {
  const st = createMemoryDocStore(), on = { get() {}, post() {} }, locks = (k, f) => f();
  const ctx = { store: st, clock: Date.now, auth: () => null, HttpError: Error, bad: Error, classOf() {}, settingsOf: () => ({ minCell: 10 }), withLock: locks, bootParts: [], rateLimiter: () => ({ hit: () => true }), logger: console, staffRoute() {}, onErase: [] };
  register(on, ctx); assert.equal(ctx.onErase.length, 1);
  const job = M.stepTournament(M.newTournament([{ userId: 'gone', s: {} }, { userId: 'stays', s: {} }], 1), 5);
  await st.put('momentjobs', 'c:w10:g', { classId: 'c', status: 'running', job }); await st.put('momententries', 'w10:gone', { classId: 'c', userId: 'gone', week: 10, agent: {} }); await st.put('momententries', 'w10:stays', { classId: 'c', userId: 'stays', week: 10, agent: {} });
  await ctx.onErase[0]({ id: 'gone', classId: 'c' });
  const left = await st.get('momentjobs', 'c:w10:g'); assert.ok(!JSON.stringify(left).includes('gone')); assert.equal(left.job.agents.length, job.agents.length, 'the draw stays the same'); assert.ok(JSON.stringify(left).includes('stays'));
  assert.equal(await st.get('momententries', 'w10:gone'), null); assert.ok(await st.get('momententries', 'w10:stays'));
});
test('deleting an account through the real route clears entries and unfinished tournaments', async () => {
  const u = (await store.find('users', { email: 'm5@example.edu' }))[0], job = M.stepTournament(M.newTournament([{ userId: u.id, s: {} }], 1), 3);
  await store.put('momentjobs', 'x:w10:real', { classId: u.classId, week: 10, group: 'real', status: 'running', job });
  assert.ok((await store.find('momententries', { userId: u.id })).length);
  assert.equal((await prof.post(`/api/c/students/${u.id}/delete`, { confirm: u.email })).status, 200);
  assert.equal((await store.find('momententries', { userId: u.id })).length, 0); assert.ok(!JSON.stringify(await store.find('momentjobs')).includes(u.id));
});
test('the collections are registered for download, export and deletion', () => {
  const by = Object.fromEntries(COLLECTIONS.map((c) => [c.name, c]));
  assert.deepEqual(by.momententries, { name: 'momententries', owner: 'user', student: true, klass: true, erase: 'delete' });
  assert.deepEqual([by.momentjobs.owner, by.momentjobs.erase, by.momentjobs.klass], ['list', 'unlink', false]); assert.equal(by.momentstate.student, false); assert.equal(by.bank.klass, false);
});
test('a broken folder never stops the server', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bank-')), said = [], log = { error: (x) => said.push(x) };
  fs.writeFileSync(path.join(dir, 'week-01.json'), '{ CANARY not json'); fs.writeFileSync(path.join(dir, 'week-02.json'), JSON.stringify({ week: 2, entries: [{ id: 'ok', kind: 'stretch', data: { idea: 'x' } }, { id: 'bad', kind: 'zzz', data: {} }] })); fs.writeFileSync(path.join(dir, 'other.json'), 'x');
  assert.deepEqual([...readBankDir(dir, log).keys()], ['ok']); assert.equal(said.length, 2); assert.ok(!said.join().includes('CANARY'));
  assert.equal(readBankDir(path.join(dir, 'nope'), log).size, 0);
});
