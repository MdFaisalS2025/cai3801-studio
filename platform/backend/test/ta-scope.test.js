// TA reach is explicit: the invite says which sections, "all sections" is its own choice, and a TA
// with no sections sees no students. Invite tokens travel after '#' and in request bodies, never in
// a URL path the host logs. Fictional people and @example.edu emails.
import '../scripts/account-fetch.mjs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createMemoryDocStore } from '../classroom/store.js';
import { createClassroomApp } from '../classroom/app.js';

const site = fs.mkdtempSync(path.join(os.tmpdir(), 'cls-ta-'));
fs.writeFileSync(path.join(site, 'studio.html'), '<!doctype html><html><head><title>S</title></head><body>studio</body></html>');
fs.writeFileSync(path.join(site, 'login.html'), '<!doctype html><title>login</title>');
const store = createMemoryDocStore();
const SETUP = 'ta-scope-setup';
const PW = 'pw-' + Math.random().toString(36).slice(2, 12) + '-long';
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
    return { status: r.status, data: type.includes('json') ? await r.json() : await r.text() };
  }
  return { get: (p) => call('GET', p), post: (p, b) => call('POST', p, b || {}) };
}
const prof = client(), anon = client();
const seen = async (who) => (await who.get('/api/c/class/snapshot')).data.students.map((s) => s.section).sort();

test('TA reach follows the invite and the professor, never defaults to the whole class', async () => {
  const s = await prof.post('/api/c/setup', { setupToken: SETUP, email: 'prof@example.edu', name: 'Prof Scope', password: PW, sections: ['001', '002'] });
  assert.equal(s.status, 201);
  for (const [i, sec] of [[1, '001'], [2, '002']]) {
    const c = client();
    assert.equal((await c.post('/api/c/join', { code: s.data.class.joinCode, email: `stu${i}@example.edu`, name: `Student ${i}`, password: PW, section: sec, consent: true })).status, 201);
  }

  // an invite has to say who the TA can see
  assert.equal((await prof.post('/api/c/class/ta-invite', {})).status, 400);
  const inv = await prof.post('/api/c/class/ta-invite', { sections: ['002'] });
  assert.equal(inv.status, 200);
  assert.match(inv.data.link, /\/invite#[\w-]+$/, 'the token is after #, not in the path');
  const token = inv.data.link.split('#')[1];

  // pending invites are listed, and the sign-in page reads them through the request body
  const pending = (await prof.get('/api/c/class/ta-invites')).data.invites;
  assert.equal(pending.length, 1);
  assert.deepEqual([pending[0].all, pending[0].sections], [false, ['002']]);
  assert.equal((await anon.post('/api/c/link/info', { token })).data.kind, 'ta-invite');

  const ta = client();
  const made = await ta.post('/api/c/link/use', { token, name: 'Tia Assistant', email: 'tia@example.edu', password: PW });
  assert.equal(made.status, 200);
  assert.deepEqual([made.data.user.allSections, made.data.user.sections], [false, ['002']]);
  assert.deepEqual(await seen(ta), ['002']);
  assert.equal((await prof.get('/api/c/class/ta-invites')).data.invites.length, 0, 'a used invite is no longer pending');

  const taId = made.data.user.id;
  const stu1 = (await prof.get('/api/c/class/snapshot')).data.students.find((x) => x.section === '001');
  assert.equal((await ta.post(`/api/c/students/${stu1.id}/reset-link`)).status, 404, 'no reset links outside their sections');

  // clearing the last section means no students, not the whole class
  assert.equal((await prof.post(`/api/c/students/${taId}/section`, { sections: [] })).status, 200);
  assert.deepEqual(await seen(ta), []);
  assert.equal((await ta.post('/api/c/class/announce', { text: 'Office hours moved to Friday.' })).status, 400);
  assert.equal((await ta.post(`/api/c/students/${stu1.id}/reset-link`)).status, 404);
  assert.equal(Object.keys((await ta.get('/api/c/class/discuss/1')).data.groups).length, 0);

  // "All sections" is its own choice
  assert.equal((await prof.post(`/api/c/students/${taId}/section`, { all: true })).status, 200);
  assert.deepEqual(await seen(ta), ['001', '002']);
});

test('a pending invite can be canceled', async () => {
  const inv = await prof.post('/api/c/class/ta-invite', { all: true });
  const token = inv.data.link.split('#')[1];
  const [p] = (await prof.get('/api/c/class/ta-invites')).data.invites;
  assert.equal(p.all, true);
  assert.equal((await prof.post('/api/c/class/ta-invites/revoke', { id: p.id })).status, 200);
  assert.equal((await anon.post('/api/c/link/info', { token })).status, 404);
  assert.equal((await client().post('/api/c/link/use', { token, name: 'Late Comer', email: 'late@example.edu', password: PW })).status, 404);
});

test('TAs made before this setting keep their class-wide reach', async () => {
  const token = (await prof.post('/api/c/class/ta-invite', { sections: ['001'] })).data.link.split('#')[1];
  const ta = client();
  const u = (await ta.post('/api/c/link/use', { token, name: 'Legacy TA', email: 'legacy@example.edu', password: PW })).data.user;
  // what an account from before the setting looks like: no allSections field and no sections
  const doc = await store.get('users', u.id); delete doc.allSections; doc.sections = []; await store.put('users', u.id, doc);
  assert.deepEqual(await seen(ta), ['001', '002']);
});

test('STUDENT_EMAIL_DOMAIN keeps joins on the school email', async () => {
  const st = createMemoryDocStore();
  const app = createClassroomApp({ store: st, llm: null, env: { COOKIE_SECURE: 'off', NODE_ENV: 'test', STUDENT_EMAIL_DOMAIN: 'example.edu' }, siteDir: site, setupToken: SETUP, logger: { error() {} } });
  const srv = await new Promise((r) => { const x = app.listen(0, '127.0.0.1', () => r(x)); });
  const b = `http://127.0.0.1:${srv.address().port}`;
  const post = (p, body, cookie) => fetch(b + p, { method: 'POST', headers: { 'content-type': 'application/json', 'x-cai-csrf': '1', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
  const s = await post('/api/c/setup', { setupToken: SETUP, email: 'prof@example.edu', name: 'Prof Domain', password: PW });
  const code = (await s.json()).class.joinCode;
  assert.equal((await post('/api/c/join', { code, email: 'someone@gmail.example', name: 'Pat Person', password: PW, consent: true })).status, 400);
  assert.equal((await post('/api/c/join', { code, email: 'pat@example.edu', name: 'Pat Person', password: PW, consent: true })).status, 201);
  srv.close();
});

test('a rule that stops a TA after the scope check is logged as refused, not as an opening', async () => {
  const [ta0] = (await store.find('users')).filter((u) => u.role === 'ta'), cid = ta0.classId, stu = (await store.find('users')).find((u) => u.role === 'student' && u.section === '002');
  const ta = client(), inv = await prof.post('/api/c/class/ta-invite', { sections: ['002'] });
  const id = (await ta.post('/api/c/link/use', { token: inv.data.link.split('#')[1], name: 'Rae Refused', email: 'rae@example.edu', password: PW })).data.user.id;
  const sub = { userId: stu.id, classId: cid, name: stu.name, key: 'w1-build', week: 1, section: '002', text: 'x'.repeat(80), rev: 0, submittedAt: '2026-01-20T00:00:00Z' };
  await store.put('subs', 'sub_f', { ...sub, status: 'faculty' }); await store.put('subs', 'sub_r', { ...sub, status: 'released' });
  const tries = [
    ['change section', `/api/c/students/${stu.id}/section`, { section: '001' }, 403, stu.id],
    ['change section', `/api/c/students/${id}/section`, { all: true }, 403, id],
    ['grade', '/api/c/subs/sub_f/review', { scores: {} }, 409, stu.id], ['grade', '/api/c/subs/sub_r/review', { scores: {} }, 409, stu.id],
    ['AI first pass', '/api/c/subs/sub_f/ai', {}, 409, stu.id],
    ['announce', '/api/c/class/announce', { text: 'Hello class', section: '001' }, 400, undefined],
  ];
  for (const [action, p, body, status, about] of tries) {
    const before = new Set((await store.find('accesslog')).map((r) => r.id));
    assert.equal((await ta.post(p, body)).status, status, p);
    const rows = (await store.find('accesslog')).filter((r) => !before.has(r.id));
    assert.deepEqual(rows.map((r) => [r.action, r.staffId, r.allowed, r.why, r.studentId]), [[action, id, false, 'rule', about]], p);
  }
  assert.equal((await store.get('users', id)).allSections, false);
});
