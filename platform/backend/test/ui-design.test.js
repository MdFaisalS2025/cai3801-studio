// Server behavior behind the redesigned Studio: instructor-set due dates, and what each role gets on
// first load. Fictional people and @example.edu emails.
import '../scripts/account-fetch.mjs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createMemoryDocStore } from '../classroom/store.js';
import { createClassroomApp } from '../classroom/app.js';

const site = fs.mkdtempSync(path.join(os.tmpdir(), 'cls-ui-'));
fs.writeFileSync(path.join(site, 'studio.html'), '<!doctype html><html><head><title>S</title></head><body>studio</body></html>');
for (const f of ['index.html', 'waypoint.html']) fs.writeFileSync(path.join(site, f), '<!doctype html><title>Canvas demo</title>');
fs.writeFileSync(path.join(site, 'blueprint.html'), '<!doctype html><title>Blueprint</title>');
fs.writeFileSync(path.join(site, 'login.html'), '<!doctype html><title>login</title>');
const store = createMemoryDocStore();
const SETUP = 'ui-setup-code';
const PW = 'pw-' + Math.random().toString(36).slice(2, 12) + '-long';
const termStart = new Date(Date.now() - (6 * 7 + 2) * 86400000).toISOString().slice(0, 10);
let server, base;
before(async () => {
  const app = createClassroomApp({ store, llm: null, env: { COOKIE_SECURE: 'off', NODE_ENV: 'test' }, siteDir: site, setupToken: SETUP, logger: { error() {} } });
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

function client() {
  let cookie = '';
  async function call(method, p, body) {
    const headers = { ...(body ? { 'content-type': 'application/json' } : {}), ...(method !== 'GET' ? { 'x-cai-csrf': '1' } : {}), ...(cookie ? { cookie } : {}) };
    const r = await fetch(base + p, { method, headers, body: body ? JSON.stringify(body) : undefined, redirect: 'manual' });
    const sc = r.headers.get('set-cookie');
    if (sc) { const m = /cai_s=([^;]*)/.exec(sc); if (m) cookie = m[1] ? `cai_s=${m[1]}` : ''; }
    const type = r.headers.get('content-type') || '';
    return { status: r.status, location: r.headers.get('location'), data: type.includes('json') ? await r.json() : await r.text() };
  }
  return { get: (p) => call('GET', p), post: (p, b) => call('POST', p, b || {}) };
}
const boot = (html) => JSON.parse(/window\.CAI_BOOT=(.*?);<\/script>/.exec(html)[1]);
const prof = client(), stu = client();

test('due dates: none until the instructor sets them; only real dates for weeks 1 to 14 are kept', async () => {
  const r = await prof.post('/api/c/setup', { setupToken: SETUP, name: 'Dr. Ada Quinn', email: 'quinn@example.edu', password: PW, termStart, sections: '001' });
  assert.equal(r.status, 201);
  assert.deepEqual(r.data.class.dues, {}, 'a new class has no due dates');
  const j = await stu.post('/api/c/join', { code: r.data.class.joinCode, name: 'Riley Morgan', email: 'riley@example.edu', password: PW, consent: true, section: '001' });
  assert.equal(j.status, 201);
  assert.deepEqual(boot((await stu.get('/')).data).class.dues, {}, 'students see no due dates yet');

  const [day7, day10] = [7, 10].map((w) => new Date(Date.parse(termStart) + (w * 7 - 1) * 86400000).toISOString().slice(0, 10));
  const s = await prof.post('/api/c/class/settings', { dues: { 7: day7, 8: '2026-02-30', 15: day10, x: day10, 9: 'Oct 18', 10: day10 } });
  assert.equal(s.status, 200);
  assert.deepEqual(s.data.class.dues, { 7: day7, 10: day10 }, 'impossible dates, unknown weeks and free text are dropped');
  assert.deepEqual(boot((await stu.get('/')).data).class.dues, { 7: day7, 10: day10 }, 'students get the dates the instructor set');

  assert.equal((await stu.post('/api/c/class/settings', { dues: { 7: '2026-12-31' } })).status, 403, 'students cannot set due dates');
  assert.deepEqual((await prof.post('/api/c/class/settings', { dues: {} })).data.class.dues, {}, 'the instructor can clear them');
});

test('a submission moves through received, review and released, and the student sees each stage', async () => {
  const sub = await stu.post('/api/c/me/submissions', { key: 'w7-build', text: 'My what-if model compares two prices and checks the control total before the recommendation.', aiuse: 'None' });
  assert.equal(sub.status, 201, JSON.stringify(sub.data));
  const stage = async () => (await stu.get('/api/c/me/grades')).data.subs.map((g) => [g.key, g.status, g.stage]);
  assert.deepEqual(await stage(), [['w7-build', 'pending', 'received']]);
  const id = (await prof.get('/api/c/class/snapshot')).data.subs.find((s) => s.key === 'w7-build').id;
  const full = (await prof.get('/api/c/subs/' + id)).data.sub;
  const scores = Object.fromEntries(full.rubric.map((c) => [c.id, c.max]));
  // the AI first pass (or a TA) has picked it up: the student sees it is being reviewed
  const doc = await store.get('subs', id); await store.put('subs', id, { ...doc, status: 'ai_suggested' });
  assert.deepEqual(await stage(), [['w7-build', 'pending', 'review']]);
  const again = (await prof.get('/api/c/subs/' + id)).data.sub;
  const done = await prof.post(`/api/c/subs/${id}/review`, { scores, comment: 'Clear what-if and a checked total.', rev: again.rev || 0 });
  assert.equal(done.status, 200, JSON.stringify(done.data));
  assert.deepEqual(await stage(), [['w7-build', 'released', 'released']]);
});

test('the static demo pages are not served by the live classroom', async () => {
  const anon = client();
  const root = await anon.get('/');
  assert.equal(root.status, 302, 'signed out, the front page goes to sign-in');
  assert.equal(root.location, '/login');
  const mine = await stu.get('/');
  assert.equal(mine.status, 200); assert.match(String(mine.data), /window\.CAI_BOOT=/);
  for (const p of ['/index.html', '/waypoint.html', '/blueprint.html']) {
    const r = await anon.get(p);
    assert.equal(r.status, 302, p);
    assert.doesNotMatch(String(r.data), /Canvas demo|Blueprint/);
  }
});
