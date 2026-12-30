// Staff pages on a seeded late-term class: the paged grading queue, server counts with filters,
// TA section limits, the lite snapshot and the grade exports. Uses scripts/seed-term.mjs on a memory store.
import '../scripts/account-fetch.mjs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createMemoryDocStore } from '../classroom/store.js';
import { createClassroomApp } from '../classroom/app.js';
import { rubricFor } from '../classroom/rubrics.js';
import { queueFilters } from '../classroom/staff-views.js';
import { seedTerm, SEED_PASSWORDS } from '../scripts/seed-term.mjs';

const site = fs.mkdtempSync(path.join(os.tmpdir(), 'cls-scale-'));
fs.writeFileSync(path.join(site, 'studio.html'), '<!doctype html><html><head><title>S</title></head><body>studio</body></html>');
fs.writeFileSync(path.join(site, 'login.html'), '<!doctype html><title>login</title>');

let server, base, store, seeded;
const isTodo = (s) => s.status === 'submitted' || s.status === 'ai_suggested';
before(async () => {
  store = createMemoryDocStore();
  seeded = await seedTerm(store, { students: 150, sections: 6, tas: 3, screenshots: [14], screenshotBytes: 400, seed: 11 });
  const app = createClassroomApp({ store, llm: null, env: { COOKIE_SECURE: 'off', NODE_ENV: 'test' }, siteDir: site, setupToken: null, logger: { error() {} } });
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

function client() {
  let cookie = '';
  async function call(method, p, body) {
    const headers = { ...(body ? { 'content-type': 'application/json' } : {}), ...(method !== 'GET' ? { 'x-cai-csrf': '1' } : {}), ...(cookie ? { cookie } : {}) };
    const r = await fetch(base + p, { method, headers, body: body ? JSON.stringify(body) : undefined, redirect: 'manual' });
    const m = /cai_s=([^;]*)/.exec(r.headers.get('set-cookie') || ''); if (m) cookie = `cai_s=${m[1]}`;
    const type = r.headers.get('content-type') || '';
    return { status: r.status, data: type.includes('json') ? await r.json() : await r.text(), headers: r.headers };
  }
  return { get: (p) => call('GET', p), post: (p, b) => call('POST', p, b || {}) };
}
const fac = client(), ta = client();
let taUser, subs, users;
const login = async (c, email, password) => assert.equal((await c.post('/api/c/login', { email, password })).status, 200);
const mine = (s) => taUser.sections.includes(s.section);

test('the seeded class looks like the end of term', async () => {
  subs = await store.find('subs'); users = await store.find('users');
  taUser = users.find((u) => u.email === seeded.logins.tas[0].email);
  assert.equal(users.filter((u) => u.role === 'student').length, 150);
  assert.deepEqual(taUser.sections, ['001', '004']);
  const st = (x) => subs.filter((s) => s.status === x).length;
  assert.ok(st('released') > subs.length / 2, 'most work is released');
  for (const x of ['faculty', 'ai_suggested', 'submitted']) assert.ok(st(x) > 0, 'some work is ' + x);
  assert.ok(subs.some((s) => s.appeal && !s.appeal.done), 'open review requests');
  assert.ok(new Set(subs.map((s) => s.week)).size === 14);
  await assert.rejects(seedTerm(store), /already has accounts/);
  await login(fac, seeded.logins.faculty, SEED_PASSWORDS.faculty);
  await login(ta, taUser.email, SEED_PASSWORDS.ta);
});

test('the queue pages through every submission once, in order, with the text left out', async () => {
  const seen = []; let cursor = '0', pages = 0, total;
  while (cursor != null) {
    const r = await fac.get(`/api/c/class/queue?sort=date&limit=37&cursor=${cursor}`);
    assert.equal(r.status, 200);
    total = r.data.total; seen.push(...r.data.items); cursor = r.data.nextCursor; pages += 1;
    assert.ok(r.data.items.length <= 37);
    assert.ok(r.data.items.every((x) => x.text === null && x.history === undefined && (!x.ai || x.ai.crit.every((c) => c.evidence === ''))));
  }
  assert.equal(total, subs.length);
  assert.equal(seen.length, subs.length);
  assert.equal(new Set(seen.map((x) => x.id)).size, subs.length, 'no row twice');
  assert.equal(pages, Math.ceil(subs.length / 37));
  const dates = seen.map((x) => x.submittedAt);
  assert.deepEqual(dates, [...dates].sort(), 'oldest first');
  // the full record still comes with the row when it is opened
  const one = (await fac.get('/api/c/subs/' + encodeURIComponent(seen[0].id))).data.sub;
  assert.ok(one.text.length > 20 && Array.isArray(one.history));
  assert.equal(seen[0].rubricRef, /-lab$/.test(seen[0].key) ? 'lab' : 'skills-' + seen[0].week);
});

test('filters and counts are worked out on the server', async () => {
  const f = { section: '003', week: 14 };
  const r = (await fac.get('/api/c/class/queue?section=003&week=14&status=todo&limit=500')).data;
  const want = subs.filter((s) => s.section === f.section && s.week === f.week && isTodo(s));
  assert.equal(r.limit, 200, 'limit is capped');
  assert.equal(r.total, want.length);
  assert.deepEqual(r.items.map((x) => x.id).sort(), want.map((s) => s.id).sort());
  // each count ignores its own filter and keeps the others
  const notStatus = subs.filter((s) => s.section === '003' && s.week === 14);
  assert.deepEqual(r.counts.status, {
    all: notStatus.length, todo: notStatus.filter(isTodo).length, faculty: notStatus.filter((s) => s.status === 'faculty').length,
    released: notStatus.filter((s) => s.status === 'released').length, appeal: notStatus.filter((s) => s.appeal && !s.appeal.done).length,
  });
  for (const sec of ['001', '002', '003', '004', '005', '006']) assert.equal(r.counts.section[sec] || 0, subs.filter((s) => s.section === sec && s.week === 14 && isTodo(s)).length);
  for (let w = 1; w <= 14; w++) assert.equal(r.counts.week[w] || 0, subs.filter((s) => s.section === '003' && s.week === w && isTodo(s)).length);
  assert.equal(r.counts.scope.total, subs.length);
  assert.equal(r.counts.scope.reviewed, subs.filter((s) => !isTodo(s)).length);
  // open review requests, name search and sort by name
  const ap = (await fac.get('/api/c/class/queue?status=appeal&limit=200')).data;
  assert.equal(ap.total, subs.filter((s) => s.appeal && !s.appeal.done).length);
  const name = subs[5].name.split(' ')[1].toLowerCase();
  const byName = (await fac.get(`/api/c/class/queue?q=${encodeURIComponent(name.toUpperCase())}&sort=name&limit=200`)).data;
  assert.equal(byName.total, subs.filter((s) => s.name.toLowerCase().includes(name)).length);
  assert.ok(byName.items.every((x, i, a) => !i || a[i - 1].name.localeCompare(x.name) <= 0));
  // the TA filter means that TA's sections
  const byTa = (await fac.get(`/api/c/class/queue?ta=${encodeURIComponent(taUser.name)}&limit=1`)).data;
  assert.equal(byTa.total, subs.filter(mine).length);
  // nonsense filters fall back to safe values
  assert.deepEqual({ ...queueFilters({ status: 'drop', sort: 'x', limit: '-5', cursor: 'abc', week: '99', section: 'all' }) },
    { section: null, week: null, status: 'all', q: '', ta: null, sort: 'conf', limit: 1, cursor: 0 });
});

test('a TA with sections never receives other sections', async () => {
  const all = (await ta.get('/api/c/class/queue?limit=200&cursor=0')).data;
  assert.equal(all.total, subs.filter(mine).length);
  assert.equal(all.counts.scope.total, subs.filter(mine).length);
  assert.deepEqual(Object.keys(all.counts.section).sort(), ['001', '004']);
  assert.ok(all.items.every(mine));
  const other = (await ta.get('/api/c/class/queue?section=002')).data;
  assert.equal(other.total, 0); assert.deepEqual(other.items, []);
  assert.equal((await ta.get('/api/c/class/queue?ta=' + encodeURIComponent('nobody'))).data.total, 0);
  const foreign = subs.find((s) => !mine(s));
  assert.equal((await ta.get('/api/c/subs/' + encodeURIComponent(foreign.id))).status, 404);
  const lite = (await ta.get('/api/c/class/snapshot?view=lite')).data;
  assert.equal(lite.subs, undefined);
  assert.ok(lite.students.every((s) => taUser.sections.includes(s.section)));
  assert.ok(lite.waiting.every(mine) && lite.appeals.every(mine));
  assert.equal(lite.subStats.total, subs.filter(mine).length);
  const studentIds = new Set(lite.students.map((s) => s.id));
  assert.ok(lite.prompts.every((p) => studentIds.has(p.userId)));
  // Study Pod: no image data in the list; images one at a time, own sections only
  const week = (await ta.get('/api/c/class/discuss/14')).data;
  const posts = Object.values(week.groups).flat();
  assert.ok(posts.length && posts.every((p) => p.screenshot === null));
  const withShot = posts.find((p) => p.hasScreenshot);
  assert.match((await ta.get('/api/c/class/discuss/shot/' + withShot.id)).data.screenshot, /^data:image\/jpeg;base64,/);
  const foreignShot = (await store.find('posts')).find((p) => p.screenshot && !taUser.sections.includes(p.section));
  assert.equal((await ta.get('/api/c/class/discuss/shot/' + foreignShot.id)).status, 404);
});

test('the lite snapshot keeps the counts, short lists and calibration of the full one', async () => {
  const full = (await fac.get('/api/c/class/snapshot')).data;
  const lite = (await fac.get('/api/c/class/snapshot?view=lite')).data;
  assert.equal(full.subs.length, subs.length, 'the full shape still works for older callers');
  assert.ok(JSON.stringify(lite).length < JSON.stringify(full).length / 3);
  assert.deepEqual(lite.students, full.students);
  assert.equal(lite.subStats.todo, subs.filter(isTodo).length);
  assert.deepEqual(lite.waiting.map((x) => x.id).sort(), subs.filter((s) => s.status === 'faculty').map((s) => s.id).sort());
  assert.deepEqual(lite.appeals.map((x) => x.id).sort(), subs.filter((s) => s.appeal && !s.appeal.done).map((s) => s.id).sort());
  // calibration pairs add up to every criterion both the AI and a TA scored
  const pairs = lite.calib.flatMap((g) => Object.values(g.pairs).flat()).reduce((a, [, , n]) => a + n, 0);
  const want = subs.filter((s) => s.ai && s.ta).reduce((a, s) => a + rubricFor(s).filter((c) => s.ai.crit.some((x) => x.id === c.id) && s.ta[c.id] != null).length, 0);
  assert.equal(pairs, want);
  // the page embeds the lite snapshot
  const page = await fac.get('/');
  const boot = JSON.parse(/window\.CAI_BOOT=(.*?);<\/script>/.exec(page.data)[1]);
  assert.equal(boot.snapshot.lite, true); assert.equal(boot.snapshot.subs, undefined);
});

test('grading keeps queue counts and the lists in step', async () => {
  const before = (await fac.get('/api/c/class/queue?status=todo&limit=1')).data;
  const row = before.items[0];
  const full = (await fac.get('/api/c/subs/' + encodeURIComponent(row.id))).data.sub;
  const scores = Object.fromEntries(full.rubric.map((c) => [c.id, c.max]));
  assert.equal((await fac.post(`/api/c/subs/${encodeURIComponent(row.id)}/review`, { scores, comment: 'Clear and well supported.', rev: full.rev })).status, 200);
  const after = (await fac.get('/api/c/class/queue?status=todo&limit=1')).data;
  assert.equal(after.total, before.total - 1);
  assert.equal(after.counts.status.released, before.counts.status.released + 1);
  const w = (await fac.get('/api/c/class/snapshot?view=lite')).data.waiting[0];
  assert.equal((await fac.post(`/api/c/subs/${encodeURIComponent(w.id)}/signoff`, { rev: w.rev })).status, 200);
  const lite = (await fac.get('/api/c/class/snapshot?view=lite')).data;
  assert.equal(lite.waiting.some((x) => x.id === w.id), false);
});

test('grade exports match the released work, for faculty and for a TA', async () => {
  subs = await store.find('subs'); users = await store.find('users');
  const students = users.filter((u) => u.role === 'student');
  const pct = (s) => { const R = rubricFor(s), lab = /-lab$/.test(s.key); const max = R.reduce((a, c) => a + c.max, 0) + (lab ? 69 : 0); const got = R.reduce((a, c) => a + (s.ta?.[c.id] || 0), 0) + (lab ? s.checks?.objective?.pts || 0 : 0); return Math.round((got / max) * 100); };
  const rows = (csv) => csv.trim().split('\r\n').map((l) => l.split(','));
  const canvas = rows((await fac.get('/api/c/class/export-canvas.csv')).data);
  const head = canvas[0];
  assert.equal(canvas.length - 2, students.filter((u) => !u.disabled).length, 'one row per active student');
  assert.equal(head.length, 6 + 14);
  const someone = students.find((u) => !u.disabled && subs.some((s) => s.userId === u.id && s.status === 'released'));
  const line = canvas.find((r) => r[3] === someone.email.split('@')[0]);
  for (const s of subs.filter((x) => x.userId === someone.id)) {
    const col = head.findIndex((h) => h === `Studio W${s.week} ${/-lab$/.test(s.key) ? 'lab' : 'assignment'}`);
    assert.equal(line[col], s.status === 'released' ? String(pct(s)) : '', `${s.key} ${s.status}`);
  }
  const cells = canvas.slice(2).reduce((a, r) => a + r.slice(6).filter(Boolean).length, 0);
  const active = new Set(students.filter((u) => !u.disabled).map((u) => u.id));
  assert.equal(cells, subs.filter((s) => s.status === 'released' && active.has(s.userId)).length);
  assert.equal((await ta.get('/api/c/class/export-canvas.csv')).status, 403);
  const taCsv = rows((await ta.get('/api/c/class/export.csv')).data);
  assert.equal(taCsv.length - 1, students.filter((u) => taUser.sections.includes(u.section)).length);
  assert.ok(taCsv.slice(1).every((r) => taUser.sections.includes(r[2])));
});
