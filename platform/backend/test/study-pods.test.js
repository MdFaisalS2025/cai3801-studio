// Study Pods: Pod XP reaches the student, and the "solved" bonus goes only to a podmate who replied.
// Fictional people and @example.edu emails.
import '../scripts/account-fetch.mjs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createMemoryDocStore } from '../classroom/store.js';
import { createClassroomApp } from '../classroom/app.js';

const site = fs.mkdtempSync(path.join(os.tmpdir(), 'cls-pods-'));
fs.writeFileSync(path.join(site, 'studio.html'), '<!doctype html><html><head><title>S</title></head><body>studio</body></html>');
fs.writeFileSync(path.join(site, 'login.html'), '<!doctype html><title>login</title>');
const SETUP = 'pods-setup-code';
const PW = 'pw-' + Math.random().toString(36).slice(2, 12) + '-long';
const SHOT = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const LONG = 'This week I learned that a forecast is only useful when it comes with a range and a clear assumption, '
  + 'so I compared the discount cap scenarios against the break-even volume and wrote down which assumption worries me most and why it matters for the store.';
let server, base;
before(async () => {
  const app = createClassroomApp({ store: createMemoryDocStore(), llm: null, env: { COOKIE_SECURE: 'off', NODE_ENV: 'test' }, siteDir: site, setupToken: SETUP, logger: { error() {} } });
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
    return { status: r.status, data: type.includes('json') ? await r.json() : await r.text() };
  }
  return { get: (p) => call('GET', p), post: (p, b) => call('POST', p, b || {}) };
}
const boot = (html) => JSON.parse(/window\.CAI_BOOT=(.*?);<\/script>/.exec(html)[1]);

test('Pod XP is credited to students, and only real helpers get the solved bonus', async () => {
  const prof = client();
  const s = await prof.post('/api/c/setup', { setupToken: SETUP, email: 'prof@example.edu', name: 'Prof Pods', password: PW, termStart: '2026-08-24' });
  assert.equal(s.status, 201);
  const code = s.data.class.joinCode;
  const kids = [];
  for (let i = 1; i <= 4; i += 1) {
    const c = client();
    const r = await c.post('/api/c/join', { code, email: `pod${i}@example.edu`, name: `Pod Student ${i}`, password: PW, consent: true });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    kids.push(c);
  }
  const [a, b, c3] = kids;
  const W = '/api/c/me/discuss/3';

  // three check-ins with screenshots unlock +25 for each of them
  for (const k of [a, b, c3]) assert.equal((await k.post(W, { text: LONG, screenshot: SHOT })).status, 201);
  assert.equal((await a.get(W)).data.podXp, 25);
  assert.equal(boot((await a.get('/')).data).podXp, 25, 'the Studio gets Pod XP on first load');

  // a ping, one helpful reply from b; c3 never replied
  const ping = (await a.post(W, { kind: 'ping', text: 'My Tableau calculated field shows null for every row after the join' })).data.post;
  const reply = (await b.post(W, { replyTo: ping.id, text: 'Check the join type, try a left join' })).data.post;
  assert.equal((await b.get(W)).data.podXp, 25 + 15);
  const posts = (await a.get(W)).data;
  assert.ok(!posts.posts.some((p) => 'userId' in p), 'students do not receive other students\' ids');

  // the asker cannot award the bonus to someone who did not reply
  const c3id = (await a.get(W)).data.podMembers.find((m) => m.name === 'Pod Student 3').id;
  assert.equal((await a.post(`${W}/status`, { postId: ping.id, action: 'solve', helperUserId: c3id })).status, 400);
  assert.equal((await c3.get(W)).data.podXp, 25);

  // choosing b's reply pays b, once
  assert.equal((await a.post(`${W}/status`, { postId: ping.id, action: 'solve', replyId: reply.id })).status, 200);
  assert.equal((await b.get(W)).data.podXp, 25 + 15 + 10);
  assert.equal((await a.post(`${W}/status`, { postId: ping.id, action: 'solve', replyId: reply.id })).status, 400);

  // at most two open questions at a time
  for (let i = 0; i < 2; i += 1) assert.equal((await a.post(W, { kind: 'ping', text: `Question number ${i} about the forecast interval width in Tableau` })).status, 201);
  assert.equal((await a.post(W, { kind: 'ping', text: 'A third open question about the forecast interval width today' })).status, 400);
});
