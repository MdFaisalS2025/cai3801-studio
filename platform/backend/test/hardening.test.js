// Races, database errors, limits and shutdown, on a store that can be slowed down or made to fail. Fictional people only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { boot, later, PW, WORK } from './helpers.mjs';
import { rateLimiter, parseCookies, passwordQueue, hashPassword } from '../classroom/security.js';
import { createShutdown } from '../classroom/shutdown.js';
import { createMemoryDocStore } from '../classroom/store.js';
import { createClassroomApp } from '../classroom/app.js';

const score = (sub) => Object.fromEntries(sub.rubric.map((c) => [c.id, 4]));
const GOOD = { criteria: ['c1', 'c2', 'c3'].map((id) => ({ id, score: 4, evidence: 'sales forecast', confidence: 0.9 })), flag: '' };
async function submitted(x, section = '001') {
  const s = await x.join('Ann Example', section);
  assert.equal((await s('POST', '/api/c/me/submissions', { key: 'w1-build', text: WORK })).s, 201);
  s.sub = `${s.id}:w1-build`;
  s.open = async () => (await x.fac('GET', '/api/c/subs/' + s.sub)).d.sub;
  return s;
}

test('moving a student to another section never undoes a grade saved at the same moment', async () => {
  const x = await boot();
  for (let i = 0; i < 8; i += 1) {
    x.ctl.delay = 0;
    const s = await submitted(x), g = await s.open();
    x.ctl.delay = 8;
    const mv = x.fac('POST', `/api/c/students/${s.id}/section`, { section: '002' });
    await later(i * 9);
    const rv = await x.fac('POST', `/api/c/subs/${s.sub}/review`, { scores: score(g), comment: 'good work here', rev: g.rev });
    await mv;
    const f = await x.db.get('subs', s.sub);
    assert.equal(f.section, '002');
    if (rv.s === 200) assert.equal(f.status, 'released', `a confirmed grade was lost (try ${i})`);
    else assert.equal(rv.s, 409);
    assert.ok(f.rev > g.rev);
  }
  await x.close();
});

test('a database error while reading the email list is tried again, and the list is read once', async () => {
  const x = await boot(); await x.close();
  await x.db.del('meta', 'emails-ready');
  const y = await boot({ inner: x.db, skipSetup: true });
  let blip = true;
  y.ctl.fail = (op, coll, a) => op === 'find' && coll === 'users' && !Object.keys(a[1] || {}).length && blip && !(blip = false);
  const join = (i) => y.client()('POST', '/api/c/join', { code: x.code, name: 'Bo Example', email: `n${i}@example.test`, password: PW, consent: true, section: '001' });
  assert.equal((await join(0)).s, 500);
  assert.equal((await join(1)).s, 201);
  assert.ok(await x.db.get('meta', 'emails-ready'));
  y.ctl.calls = {};
  const z = await boot({ inner: x.db, skipSetup: true });
  const r = await z.client()('POST', '/api/c/join', { code: x.code, name: 'Cy Example', email: 'n2@example.test', password: PW, consent: true, section: '001' });
  assert.equal(r.s, 201);
  assert.equal(z.ctl.calls['find:users'], 1, 'only the lookup of this one email');
  await y.close(); await z.close();
});

test('the limiter keeps hashes, forgets expired keys, and has a ceiling', () => {
  let t = 0;
  const l = rateLimiter({ max: 2, windowMs: 100, maxKeys: 50, now: () => t });
  assert.deepEqual([l.hit('a'), l.hit('a'), l.hit('a')], [true, true, false]);
  for (let i = 0; i < 30; i += 1) l.hit('k' + i);
  t = 201; l.hit('b');
  assert.equal(l.size, 1, 'expired keys go when a new one arrives');
  for (let i = 0; i < 500; i += 1) l.hit('z' + i);
  assert.ok(l.size <= 50);
  l.reset('z499'); assert.equal(l.hit('z499'), true);
});

test('sign-in: an oversized email is refused, one network can hold a whole class, a full queue says so', async (t) => {
  const x = await boot(); t.after(() => x.close()); // also when it fails: an open server would keep the run waiting
  const s = await x.join('Real Person');
  assert.equal((await x.client()('POST', '/api/c/login', { email: 'y'.repeat(5000) + '@example.test', password: PW })).s, 400);
  assert.equal((await x.client()('POST', '/api/c/reset-request', { email: 'y'.repeat(5000) })).s, 400);
  const max = passwordQueue.max;
  try {
    passwordQueue.max = 0;
    const busy = Array.from({ length: passwordQueue.slots }, () => hashPassword(PW));
    const r = await x.client()('POST', '/api/c/login', { email: s.email, password: PW });
    assert.equal(r.s, 503);
    assert.equal(r.d.error, 'busy');
    assert.match(r.d.message, /try again/);
    assert.equal(r.h.get('retry-after'), '10');
    await Promise.all(busy);
  } finally { passwordQueue.max = max; }
  assert.equal((await x.client()('POST', '/api/c/login', { email: s.email, password: PW })).s, 200, 'being told to wait costs no tries');
  assert.equal((await x.client()('POST', '/api/c/login')).s, 401, 'no body at all is a failed sign-in, not a crash');
});

test('two class settings saved at once are both kept; a refused change saves nothing', async () => {
  const x = await boot();
  x.ctl.delay = 15;
  const rs = await Promise.all([
    x.fac('POST', '/api/c/class/settings', { joinOpen: false }), x.fac('POST', '/api/c/class/activities', { acts: { 'w1-build': { points: 50 } } }),
    x.fac('POST', '/api/c/class/discuss', { week: 2, prompt: 'What surprised you this week?' })]);
  assert.deepEqual(rs.map((r) => r.s), [200, 200, 200]);
  const c = await x.db.get('classes', x.cid);
  assert.equal(c.joinOpen, false); assert.equal(c.acts['w1-build'].points, 50); assert.equal(c.discuss[2], 'What surprised you this week?');
  assert.equal((await x.fac('POST', '/api/c/class/settings', { name: 'New name', sections: ' , ' })).s, 400);
  assert.notEqual((await x.db.get('classes', x.cid)).name, 'New name');
  await x.close();
});

test('the staff page never keeps a copy older than the last grade, and shares one build', async () => {
  const x = await boot();
  const s = await submitted(x), g = await s.open();
  x.ctl.delay = 20;
  const p = x.fac('POST', `/api/c/subs/${s.sub}/review`, { scores: score(g), comment: 'good work here' });
  const reads = [];
  for (let i = 0; i < 8; i += 1) { await later(15); reads.push(x.fac('GET', '/api/c/class/queue')); }
  assert.equal((await p).s, 200); await Promise.all(reads);
  assert.equal((await x.fac('GET', '/api/c/class/queue')).d.items[0].status, 'released');
  await x.fac('POST', '/api/c/class/settings', { joinOpen: true });
  x.ctl.calls = {};
  await Promise.all(Array.from({ length: 6 }, () => x.fac('GET', '/api/c/class/snapshot')));
  assert.equal(x.ctl.calls['find:subs'], 1, 'six people at once, one read');
  await x.close();
});

test('a failed build is not kept', async () => {
  const x = await boot();
  x.ctl.fail = (op, coll) => op === 'find' && coll === 'subs';
  assert.equal((await x.fac('GET', '/api/c/class/snapshot')).s, 500);
  x.ctl.fail = null;
  assert.equal((await x.fac('GET', '/api/c/class/snapshot')).s, 200);
  await x.close();
});

test("another site's broken cookie does not lock anyone out", async () => {
  assert.deepEqual(parseCookies('a=%E0%A4%A; b=50%; c=x%20y'), { a: '%E0%A4%A', b: '50%', c: 'x y' });
  const x = await boot();
  const r = await x.client()('GET', '/api/c/whoami', undefined, { cookie: `other=50%; ${x.fac.cookie()}` });
  assert.equal(r.d.user.id, x.facId);
  await x.close();
});

test('names lose control characters; CSV cells with odd whitespace are quoted', async () => {
  const x = await boot();
  const s = await x.join('Ann\r\n=HYPERLINK("http://e.test")\u0000');
  assert.equal((await x.db.get('users', s.id)).name, 'Ann =HYPERLINK("http://e.test")');
  await x.db.put('users', 'old', { classId: x.cid, role: 'student', name: 'Bob\r=1+1', email: 'old@example.test', section: '001', createdAt: new Date().toISOString() });
  await x.db.put('users', 'sp', { classId: x.cid, role: 'student', name: 'Cy\tDee ', email: 'sp@example.test', section: '001', createdAt: new Date().toISOString() });
  await x.fac('POST', '/api/c/class/settings', { joinOpen: true }); // a fresh page
  const csv = (await x.fac('GET', '/api/c/class/export-canvas.csv')).text;
  assert.ok(csv.includes('"Bob\r=1+1"')); assert.ok(csv.includes('"Cy\tDee "'));
  assert.ok(/^ {4}Points Possible,/m.test(csv), 'the cell Canvas looks for is unchanged');
  await x.close();
});

test('an announcement answers quickly, and sending it twice tells people once', async () => {
  const x = await boot();
  for (let i = 0; i < 200; i += 1) await x.db.put('users', 'u' + i, { classId: x.cid, role: 'student', name: 'N', section: '001' });
  x.ctl.delay = 20;
  const t = performance.now();
  const both = await Promise.all([1, 2].map(() => x.fac('POST', '/api/c/class/announce', { text: 'Hello class', sendId: 'a-1' })));
  assert.ok(performance.now() - t < 2000, '200 notes one at a time would take 4 seconds');
  assert.deepEqual(both.map((r) => [r.s, r.d.sent]), [[200, 200], [200, 200]]);
  assert.equal((await x.db.find('notes', { kind: 'announce' })).length, 200);
  // the first try stops after some notes were saved; one person has already read theirs
  x.ctl.delay = 0;
  const n0 = (await x.db.find('notes', { userId: 'u0' }))[0];
  let boom = true;
  x.ctl.fail = (op, coll, a) => boom && op === 'putMany' && coll === 'notes' && (x.db.putMany(coll, a[1].slice(0, 50)), true);
  assert.equal((await x.fac('POST', '/api/c/class/announce', { text: 'Second one', sendId: 'a-2' })).s, 500);
  boom = false;
  const mine = (await x.db.find('notes', { userId: 'u0' })).find((n) => n.id !== n0.id);
  await x.db.put('notes', mine.id, { ...mine, read: true });
  assert.equal((await x.fac('POST', '/api/c/class/announce', { text: 'Second one', sendId: 'a-2' })).d.sent, 200);
  assert.equal((await x.db.find('notes', { kind: 'announce' })).length, 400);
  assert.equal((await x.db.get('notes', mine.id)).read, true);
  await x.close();
});

test('AI first pass: an answer without scores is an error, and a slow model gives up', async () => {
  let answer = { json: null };
  const x = await boot({ llm: { id: 'f', complete: () => answer }, env: { AI_TIMEOUT_MS: '60' }, setup: { features: { aiSource: 'usf' } } });
  const s = await submitted(x);
  const ask = () => x.fac('POST', `/api/c/subs/${s.sub}/ai`, {});
  assert.equal((await ask()).s, 502);
  answer = { json: { criteria: [{ id: 'nope', score: 4 }, { id: 'c1', score: null }] } };
  assert.equal((await ask()).s, 502);
  answer = new Promise(() => {});
  assert.equal((await ask()).s, 502);
  assert.equal((await x.db.get('subs', s.sub)).status, 'submitted', 'nothing was saved');
  answer = { json: GOOD };
  assert.equal((await ask()).d.sub.status, 'ai_suggested');
  await x.close();
});

test('AI first pass: work that may mean someone is in danger goes to a person, not to the model', async () => {
  let calls = 0; const x = await boot({ llm: { id: 'f', complete: async () => { calls += 1; return { json: GOOD }; } }, setup: { features: { aiSource: 'usf' } } });
  const s = await submitted(x); await s('POST', '/api/c/me/submissions', { key: 'w1-build', text: WORK + ' I don\u2019t want to be alive.' });
  const r = await x.fac('POST', `/api/c/subs/${s.sub}/ai`, {}); assert.equal(r.s, 409); assert.equal(r.d.error, 'read_first'); assert.match(r.d.message, /read it yourself now/); assert.equal(calls, 0);
  // the text is read only while the per-minute limit allows it
  const more = []; for (let i = 0; i < 40; i++) more.push((await x.fac('POST', `/api/c/subs/${s.sub}/ai`, {})).d.error); assert.equal(more[0], 'read_first'); assert.equal(more.at(-1), 'slow_down');
  assert.equal((await x.db.get('subs', s.sub)).status, 'submitted'); await x.close();
});

test('AI first pass: the student can resubmit while the model thinks, and the old answer is dropped', async () => {
  let go; const x = await boot({ llm: { id: 'f', complete: () => new Promise((r) => { go = () => r({ json: GOOD }); }) }, setup: { features: { aiSource: 'usf' } } });
  const s = await submitted(x);
  const p = x.fac('POST', `/api/c/subs/${s.sub}/ai`, {});
  while (!go) await later(5);
  const again = await s('POST', '/api/c/me/submissions', { key: 'w1-build', text: WORK + ' Second version.' });
  assert.equal(again.s, 201, 'the submission is not locked');
  go();
  assert.equal((await p).s, 409);
  const f = await x.db.get('subs', s.sub);
  assert.equal(f.ai, null); assert.equal(f.version, 2);
  await x.close();
});

test('review requests: one open at a time, two in all, and the written answer is kept', async () => {
  const x = await boot();
  const s = await submitted(x), g = await s.open();
  await x.fac('POST', `/api/c/subs/${s.sub}/review`, { scores: score(g), comment: 'good work here' });
  const ask = (note) => s('POST', '/api/c/me/submissions/w1-build/appeal', { note });
  const answer = (note) => x.fac('POST', `/api/c/subs/${s.sub}/appeal-done`, { note });
  assert.equal((await ask('one')).s, 200);
  assert.equal((await ask('again')).s, 409);
  assert.equal((await answer('my written decision')).s, 200);
  assert.equal((await ask('two')).s, 200);
  let f = await x.db.get('subs', s.sub);
  assert.equal(f.appeals[0].reply, 'my written decision'); assert.equal(f.appeal.note, 'two');
  await answer('final');
  const r = await ask('three');
  assert.equal(r.s, 409); assert.equal(r.d.error, 'no_appeals');
  f = await x.db.get('subs', s.sub);
  assert.equal(f.appeal.reply, 'final');
  assert.equal((await s('GET', '/api/c/me/grades')).d.subs[0].pastAppeals.length, 1);
  await x.close();
});

test('nothing is written for a student after their account is deleted', async () => {
  const x = await boot();
  const s = await x.join('Ann Example', '001', 'ann@example.test');
  x.ctl.delay = 8;
  const del = x.fac('POST', `/api/c/students/${s.id}/delete`, { confirm: 'ann@example.test' });
  const saves = [];
  for (let i = 0; i < 25; i += 1) {
    await later(8);
    saves.push(s('PUT', '/api/c/me/state/studio', { data: { a: i } }), s('POST', '/api/c/me/events', { events: [{ verb: 'completed', object: 'w1-read', week: 1 }] }), s('POST', '/api/c/me/submissions', { key: `w${1 + (i % 14)}-build`, text: WORK }));
  }
  assert.equal((await del).s, 200);
  await Promise.all(saves);
  for (const coll of ['state', 'stats', 'evlog', 'subs', 'subver', 'users']) assert.deepEqual((await x.db.find(coll)).filter((d) => d.userId === s.id || d.id === s.id), [], coll);
  await x.close();
});

test('feature hooks run during a deletion; one that fails leaves it visibly unfinished, and it can be run again', async () => {
  const x = await boot();
  const s = await x.join('Ann Example', '001', 'ann@example.test');
  await s('PUT', '/api/c/me/state/studio', { data: { a: 1 } });
  const seen = []; let broken = true;
  x.app.locals.onErase.push(
    async (u) => { seen.push([u.id, (await x.db.get('users', u.id)).disabled]); },
    async function tournament() { if (broken) throw new Error('job is locked'); },
    async () => { seen.push('last'); return { canvasdata: 2 }; });
  const del = () => x.fac('POST', `/api/c/students/${s.id}/delete`, { confirm: 'ann@example.test' });
  const r = await del();
  assert.equal(r.s, 500); assert.equal(r.d.error, 'incomplete'); assert.deepEqual(r.d.failed, ['tournament']);
  assert.deepEqual(seen, [[s.id, true], 'last'], 'off before the hooks run, and one failure does not stop the others');
  assert.ok(x.logs.some((l) => l.includes('job is locked')));
  assert.equal((await x.db.get('users', s.id)).disabled, true); assert.equal(await x.db.get('state', `${s.id}:studio`), null);
  broken = false;
  const again = await del();
  assert.equal(again.s, 200); assert.equal(again.d.removed.canvasdata, 2, 'what a hook counted is in the report');
  assert.equal(await x.db.get('users', s.id), null); assert.equal(await x.db.get('emails', 'ann@example.test'), null);
  assert.deepEqual((await x.db.find('audit')).map((a) => a.action), ['account deletion incomplete', 'account deleted']);
  await x.close();
});

test('the setup check does not read every account', async () => {
  const x = await boot({ skipSetup: true });
  assert.equal((await x.client()('GET', '/api/c/setup')).d.needsSetup, true);
  await x.fac('POST', '/api/c/setup', { setupToken: 's', name: 'Prof', email: 'prof@example.test', password: PW });
  await x.close();
  const y = await boot({ inner: x.db, skipSetup: true });
  assert.equal((await y.client()('GET', '/api/c/setup')).d.needsSetup, false);
  assert.equal(y.ctl.calls['find:users'], undefined);
  y.ctl.fail = () => true;
  assert.equal((await y.client()('GET', '/api/c/setup')).d.needsSetup, false, 'remembered');
  await y.close();
  await x.db.del('meta', 'setup'); // a database from before meta/setup existed
  const z = await boot({ inner: x.db, skipSetup: true });
  assert.equal((await z.client()('GET', '/api/c/setup')).d.needsSetup, false);
  await z.close();
});

test('one feature failing to load does not keep anyone out', async () => {
  const x = await boot();
  x.app.locals.bootParts.push(async function pods() { throw new Error('no such table'); }, async () => ({ extra: 7 }));
  const r = await x.fac('GET', '/');
  assert.equal(r.s, 200);
  const data = JSON.parse(/window\.CAI_BOOT=(.*?);<\/script>/s.exec(r.text)[1]);
  assert.deepEqual(data.bootErrors, ['pods']);
  assert.equal(data.extra, 7);
  assert.ok(x.logs.some((l) => l.includes('no such table')));
  await x.close();
});

test('readyz asks the database, healthz does not', async () => {
  const x = await boot();
  assert.equal((await x.client()('GET', '/readyz')).s, 200);
  await x.close();
  const y = await boot({ inner: x.db, skipSetup: true });
  y.ctl.fail = () => true;
  assert.equal((await y.client()('GET', '/readyz')).s, 503);
  assert.equal((await y.client()('GET', '/healthz')).s, 200);
  await y.close();
});

test('security headers: no plug-ins, and a report-only script policy with somewhere to report', async () => {
  const x = await boot();
  const r = await x.client()('GET', '/login');
  assert.match(r.h.get('content-security-policy'), /object-src 'none'/);
  assert.match(r.h.get('content-security-policy-report-only'), /script-src 'self' 'unsafe-inline'/);
  const p = await fetch(x.base + '/api/csp-report', { method: 'POST', headers: { 'content-type': 'application/csp-report' }, body: JSON.stringify({ 'csp-report': { 'violated-directive': 'script-src', 'blocked-uri': 'https://evil.test/a.js?who=ann', 'document-uri': 'https://x.test/?secret=1' } }) });
  assert.equal(p.status, 204);
  assert.ok(x.logs.some((l) => l === 'csp report script-src https://evil.test'));
  assert.ok(!x.logs.join().includes('secret'));
  await x.close();
});

test('AI counts restart on the course calendar day, and old days are dropped', async () => {
  let now = Date.parse('2027-02-02T04:00:00Z'); // Feb 1, 11 pm in Florida
  const x = await boot({ llm: { id: 'f', complete: async () => ({ text: 'hi' }) }, clock: () => now });
  await x.fac('POST', '/api/c/class/settings', { aiDailyLimit: 1 });
  await x.fac('POST', '/api/c/class/features', { aiSource: 'usf' });
  const s = await x.join();
  const ask = async () => (await s('POST', '/api/c/ai/task', { task: 'general', fields: { question: 'hi' } })).s;
  assert.deepEqual([await ask(), await ask()], [200, 429]);
  now += 50 * 60_000; assert.equal(await ask(), 429, 'still Feb 1 in the course');
  now += 20 * 60_000; assert.equal(await ask(), 200);
  await x.close();
});

test('a clean stop: running requests finish, then the lease, then the database', async () => {
  const order = [];
  let finish;
  const server = http.createServer((req, res) => { finish = () => { order.push('answered'); res.end('ok'); }; });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const got = fetch(`http://127.0.0.1:${server.address().port}`).then((r) => r.text());
  while (!finish) await later(5);
  const stop = createShutdown({ server, lease: { release: async () => order.push('lease') }, store: { close: async () => order.push('store') }, background: () => [later(20).then(() => order.push('push'))], exit: () => order.push('exit'), logger: { warn() {}, error() {} } });
  const p = stop(); assert.equal(stop(), p, 'a second signal changes nothing');
  await later(30); assert.deepEqual(order, []);
  finish(); assert.equal(await got, 'ok'); await p;
  assert.deepEqual(order, ['answered', 'push', 'lease', 'store', 'exit']);
});

test('a clean stop does not wait forever', async () => {
  const order = [];
  const server = http.createServer(() => {});
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  fetch(`http://127.0.0.1:${server.address().port}`).catch(() => {});
  await new Promise((r) => server.once('request', r));
  await createShutdown({ server, limitMs: 50, lease: { release: async () => { throw new Error('gone'); } }, store: { close: async () => order.push('store') }, exit: () => order.push('exit'), logger: { warn: () => order.push('warned'), error() {} } })();
  assert.deepEqual(order, ['warned', 'store', 'exit']);
});

test('limits on activity, prompts and submissions are per person and far above real use', async () => {
  const x = await boot();
  const [a, b] = [await x.join(), await x.join()];
  // ten minutes of nonstop work, with a batch every 5 seconds, is 120
  for (let i = 0; i < 130; i += 1) assert.equal((await a('POST', '/api/c/me/events', { events: [{ verb: 'asked', object: 'tutor', week: 1 }] })).s, 200);
  let last; for (let i = 0; i < 61; i += 1) last = await a('POST', '/api/c/me/submissions', { key: 'w1-build', text: WORK });
  assert.equal(last.s, 429);
  assert.equal((await b('POST', '/api/c/me/submissions', { key: 'w1-build', text: WORK })).s, 201);
  await x.close();
});

test('an unknown COURSE_TZ falls back instead of failing', () => {
  const said = [];
  createClassroomApp({ store: createMemoryDocStore(), env: { NODE_ENV: 'test', COURSE_TZ: 'Mars/Base' }, siteDir: '.', logger: { error: (m) => said.push(m) } });
  assert.match(said[0], /not a time zone/);
});
