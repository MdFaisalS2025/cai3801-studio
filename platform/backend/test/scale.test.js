// Speed at full class size, checked by counting database reads, never by timing. Also: nothing that is kept in memory
// or compressed ahead of time may show one person's data to another, or a group to someone else's TA.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import zlib from 'node:zlib';
import { createMemoryDocStore } from '../classroom/store.js';
import { createClassroomApp } from '../classroom/app.js';
import { sha256, hashSlots } from '../classroom/security.js';
import { BY_ID } from '../classroom/core-files.js';
import { seedTerm } from '../scripts/seed-term.mjs';
import { loopback } from '../scripts/load-class.mjs';
import { bodies, sid } from './answers-kit.mjs';

const site = fs.mkdtempSync(path.join(os.tmpdir(), 'cls-scale-'));
const PAGE = '<!doctype html><html><head><title>S</title></head><body>' + 'studio é page '.repeat(4000) + '</body></html>';
fs.writeFileSync(path.join(site, 'studio.html'), PAGE);
let server, port, base, cls, users, seen = [], hold = null;
const by = (role) => users.filter((u) => u.role === role && !u.disabled);
before(async () => {
  base = createMemoryDocStore();
  await seedTerm(base, { students: 40, tas: 2, sections: 2, groups: true, screenshots: [], screenshotBytes: 100 });
  [cls] = await base.find('classes'); users = await base.find('users');
  for (const u of users) await base.put('sessions', sha256('t-' + u.id), { userId: u.id, exp: Date.now() + 3600_000 });
  // what a reload tells: { coll, where, n } for every read that goes through many records
  const store = { ...base, find: async (coll, where, o) => { const out = await base.find(coll, where, o); seen.push({ coll, where, n: out.length }); if (hold && coll === 'subs') await hold; return out; } };
  const app = createClassroomApp({ store, llm: null, env: { COOKIE_SECURE: 'off', NODE_ENV: 'test' }, siteDir: site, setupToken: null, logger: { error(...a) { throw new Error(a.join(' ')); } } });
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); }); port = server.address().port;
});
after(() => { server.close(); server.closeAllConnections(); });
/** One request as someone, with the bytes as they were sent. */
const ask = (user, method, p, body, gzip = false) => new Promise((ok, no) => {
  const data = body ? JSON.stringify(body) : null;
  const q = http.request({ host: '127.0.0.1', port, method, path: p, headers: { cookie: 'cai_s=t-' + user.id, 'x-cai-csrf': '1', 'x-cai-user': user.id, ...(gzip ? { 'accept-encoding': 'gzip' } : {}), ...(data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {}) } }, (r) => {
    const c = []; r.on('data', (d) => c.push(d)); r.on('end', () => { const raw = Buffer.concat(c); ok({ status: r.statusCode, headers: r.headers, raw, json: () => JSON.parse(raw) }); });
  }); q.on('error', no); q.end(data);
});
const snap = async (u) => { const r = await ask(u, 'GET', '/api/c/class/snapshot'); assert.equal(r.status, 200); return r.json(); };
const w14 = Object.values(BY_ID).filter((x) => x.week === 14).map((x) => x.item);
const answer = async (u, item = w14[0]) => { const r = await ask(u, 'POST', '/api/c/me/answers', { ...bodies(item)[0], sendId: sid() }); assert.equal(r.status, 200, String(r.raw)); };
const handIn = async (u, text) => { const r = await ask(u, 'POST', '/api/c/me/submissions', { key: 'w14-build', text, aiuse: 'None' }); assert.equal(r.status, 201, String(r.raw)); };
const wholeClass = () => seen.filter((x) => ['subs', 'progress', 'stats', 'prompts', 'users'].includes(x.coll) && x.where?.classId && !x.where.section);
const memberOf = async (gid) => new Set((await base.find('tamembers')).filter((m) => m.groupId === gid).map((m) => m.userId));

test('answers and handed-in work do not make staff pages read the class again', async () => {
  const [fac] = by('faculty'), [ta] = by('ta'); await snap(fac); await snap(ta); seen = [];
  for (const u of by('student').slice(0, 12)) { await answer(u); await handIn(u, 'Hold the discount for four more weeks and check again.'); await ask(ta, 'GET', '/api/c/class/queue'); await ask(fac, 'GET', '/api/c/class/snapshot?view=lite'); }
  assert.deepEqual(wholeClass(), []);
});
test('the updated class view is the same as one built from scratch', async () => {
  const [fac] = by('faculty'), [s1, s2, s3] = by('student').slice(12); await snap(fac);
  await answer(s1); await handIn(s2, 'First version of the memo.'); await handIn(s2, 'Second version of the memo.');
  const row = (await base.find('subs', { userId: s2.id })).find((x) => x.key === 'w14-build');
  await ask(fac, 'POST', `/api/c/subs/${encodeURIComponent(row.id)}/review`, { scores: Object.fromEntries((await ask(fac, 'GET', `/api/c/subs/${encodeURIComponent(row.id)}`)).json().sub.rubric.map((c) => [c.id, c.max])), comment: 'Clear decision and a good reason.' });
  const kept = await snap(fac); assert.equal(kept.subs.find((x) => x.id === row.id).status, 'released');
  await ask(fac, 'POST', `/api/c/students/${s3.id}/active`, { active: true }); // empties the kept view
  const fresh = await snap(fac), sort = (l) => [...l].sort((a, b) => (a.id < b.id ? -1 : 1));
  // last seen and activity times may be up to a minute old in a kept view
  const plain = (l) => sort(l).map(({ lastSeen, lastActive, ...x }) => x); // eslint-disable-line no-unused-vars
  assert.deepEqual(plain(kept.students), plain(fresh.students)); assert.deepEqual(sort(kept.subs), sort(fresh.subs));
});
test('work that arrives while the class view is being built is in it, and the build is kept', async () => {
  const [fac] = by('faculty'), [s] = by('student').slice(16); await ask(fac, 'POST', `/api/c/students/${s.id}/active`, { active: true });
  seen = []; let go; hold = new Promise((r) => { go = r; }); const building = snap(fac);
  while (!seen.some((x) => x.coll === 'subs' && x.where.classId)) await new Promise((r) => setTimeout(r, 5));
  hold = null; await handIn(s, 'Handed in during the build.'); go();
  assert.ok((await building).subs.some((x) => x.userId === s.id && x.text === 'Handed in during the build.'));
  seen = []; await snap(fac); assert.deepEqual(wholeClass(), []);
});
test('a TA never gets another group\'s student from the kept view, before or after a change', async () => {
  const [a, b] = by('ta'), groups = await base.find('tagroups'), mine = await memberOf(groups.find((g) => g.ownerTaId === a.id).id), s = by('student').slice(20).find((u) => mine.has(u.id));
  await snap(by('faculty')[0]); await handIn(s, 'ONLY-FOR-GROUP-A'); await answer(s);
  const [forA, forB] = await Promise.all([ask(a, 'GET', '/api/c/class/snapshot'), ask(b, 'GET', '/api/c/class/snapshot')]);
  assert.ok(String(forA.raw).includes('ONLY-FOR-GROUP-A')); assert.ok(!String(forB.raw).includes('ONLY-FOR-GROUP-A')); assert.ok(!String(forB.raw).includes(s.id));
  for (const x of [...forB.json().students, ...forB.json().subs.map((y) => ({ id: y.userId }))]) assert.ok(!mine.has(x.id));
  // a student who moves leaves the old TA's view at once
  const [fac] = by('faculty'); const moved = await ask(fac, 'POST', '/api/c/class/groups/move', { login: s.sisLoginId || s.email.split('@')[0], groupId: groups.find((g) => g.ownerTaId === b.id).id }); assert.equal(moved.status, 200);
  assert.ok(!String((await ask(a, 'GET', '/api/c/class/snapshot')).raw).includes(s.id)); assert.ok(String((await ask(b, 'GET', '/api/c/class/snapshot')).raw).includes('ONLY-FOR-GROUP-A'));
});
test('the page: every person gets their own data in a valid gzip stream, also when many load at once', async () => {
  const people = [...by('student').slice(0, 15), ...by('ta'), ...by('faculty')];
  const pages = await Promise.all(people.flatMap((u) => [ask(u, 'GET', '/', null, true), ask(u, 'GET', '/', null, false)]));
  people.forEach((u, i) => {
    const [gz, plain] = [pages[2 * i], pages[2 * i + 1]]; assert.equal(gz.headers['content-encoding'], 'gzip'); assert.equal(plain.headers['content-encoding'], undefined); assert.match(gz.headers['cache-control'], /no-store/);
    const text = zlib.gunzipSync(gz.raw).toString('utf8'); assert.ok(text.startsWith('<!doctype html><html><head><script>window.CAI_BOOT={') && text.endsWith(PAGE.slice(PAGE.indexOf('<title>'))));
    const boot = JSON.parse(/CAI_BOOT=(.*?);<\/script>/s.exec(text)[1]); assert.equal(boot.user.id, u.id); assert.equal(JSON.parse(/CAI_BOOT=(.*?);<\/script>/s.exec(String(plain.raw))[1]).user.id, u.id);
    if (u.role === 'student') for (const o of people) if (o !== u) assert.ok(!text.includes(o.id) && !text.includes(o.email));
  });
});
test('a student\'s requests read their own few records, however big the class is', async () => {
  const u = by('student')[1]; await snap(by('faculty')[0]);
  for (const [m, p, b] of [['GET', '/'], ['GET', '/api/c/me/notes'], ['GET', '/api/c/me/participation'], ['POST', '/api/c/me/events', { events: [{ verb: 'completed', object: 'w14-read', week: 14 }] }], ['PUT', '/api/c/me/state/studio', { data: { done: {} } }]]) {
    seen = []; const r = await ask(u, m, p, b); assert.equal(r.status, 200, p);
    assert.deepEqual(seen.filter((x) => !x.where?.userId && !['momentstate', 'bank'].includes(x.coll)), [], p);
  }
});
test('the full export is read a page at a time and still has every record', async () => {
  const [fac] = by('faculty'); seen = [];
  const out = (await ask(fac, 'GET', '/api/c/class/export.json')).json();
  assert.deepEqual(seen.filter((x) => ['evlog', 'subs', 'posts', 'progress'].includes(x.coll) && x.where?.classId), []);
  for (const c of ['evlog', 'subs', 'progress', 'tamembers']) assert.deepEqual(out[c].map((d) => d.id).sort(), (await base.find(c, { classId: cls.id })).map((d) => d.id).sort(), c);
});
test('a class that opens the closing screen or the discussion together does not read the whole class each time', async () => {
  // Only these pages are asked here, so every other setting stays as the class has it.
  const group = by('student').slice(0, 12); seen = [];
  const closing = await Promise.all(group.map((u) => ask(u, 'GET', '/api/c/me/closing')));
  assert.deepEqual([...new Set(closing.map((r) => r.status + ' ' + r.json().open + ' ' + JSON.stringify(r.json().total)))].length, 1);
  assert.deepEqual(wholeClass().map((x) => x.coll).sort(), closing[0].json().open ? ['progress', 'users'] : []);
  assert.equal(closing[0].json().open, true, 'the seeded class is in week 14');
  const was = await base.get('classes', cls.id); await base.put('classes', cls.id, { ...was, features: { ...was.features, pods: true } });
  seen = []; for (const u of group.slice(0, 4)) assert.equal((await ask(u, 'GET', '/api/c/me/discuss/14')).status, 200);
  assert.deepEqual(wholeClass(), [], 'a pod is read from its own section');
  await base.put('classes', cls.id, was);
});
test('password hashing leaves a worker thread free for everything else', () => {
  assert.deepEqual([1, 2, 3, 4, 16].map(hashSlots), [1, 1, 2, 3, 3]);
});
test('the load script refuses any host but this machine', () => {
  for (const u of ['http://127.0.0.1:8080', 'http://localhost:1', 'http://[::1]:9']) assert.equal(loopback(u), u);
  for (const u of ['https://example.com', 'http://example.com', 'http://127.0.0.1.example.com', 'http://localhost.example.com', 'http://user@localhost', 'https://localhost', 'http://10.0.0.5', 'http://0.0.0.0']) assert.throws(() => loopback(u), /this machine/, u);
});
