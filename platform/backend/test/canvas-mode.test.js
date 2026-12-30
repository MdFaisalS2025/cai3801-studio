// Canvas mode: Canvas is the only place for submissions and grades. Fictional people and @example.edu emails.
import '../scripts/account-fetch.mjs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createMemoryDocStore } from '../classroom/store.js';
import { createClassroomApp, CASE as C } from '../classroom/app.js';
import { NEW_CLASS } from '../classroom/settings.js';
import { canvasUrlOk, cleanActivity } from '../classroom/participation.js';

const site = fs.mkdtempSync(path.join(os.tmpdir(), 'cls-canvas-'));
fs.writeFileSync(path.join(site, 'studio.html'), '<!doctype html><html><head><title>S</title></head><body>studio</body></html>');
fs.writeFileSync(path.join(site, 'login.html'), '<!doctype html><title>login</title>');
const PW = 'pw-' + Math.random().toString(36).slice(2, 12) + '-long';
const servers = [];
async function start(newClass) {
  const store = createMemoryDocStore();
  const app = createClassroomApp({ store, llm: null, env: { COOKIE_SECURE: 'off', NODE_ENV: 'test' }, siteDir: site, setupToken: 'canvas-setup', logger: { error() {} }, ...(newClass ? { newClass } : {}) });
  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  servers.push(server);
  const base = `http://127.0.0.1:${server.address().port}`;
  const client = () => {
    let cookie = '';
    const call = async (method, p, body) => {
      const r = await fetch(base + p, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(method !== 'GET' ? { 'x-cai-csrf': '1' } : {}), ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined, redirect: 'manual' });
      const m = /cai_s=([^;]*)/.exec(r.headers.get('set-cookie') || ''); if (m) cookie = m[1] ? `cai_s=${m[1]}` : '';
      return { status: r.status, data: (r.headers.get('content-type') || '').includes('json') ? await r.json() : await r.text() };
    };
    return { get: (p) => call('GET', '/api/c' + p), post: (p, b) => call('POST', '/api/c' + p, b || {}), page: () => call('GET', '/') };
  };
  const prof = client(), ta = client(), stu = client();
  const s = await prof.post('/setup', { setupToken: 'canvas-setup', email: 'prof@example.edu', name: 'Prof Fiction', password: PW });
  assert.equal(s.status, 201);
  const inv = await prof.post('/class/ta-invite', { all: true });
  await ta.post('/link/use', { token: inv.data.link.split('#')[1], name: 'Tia Assistant', email: 'tia@example.edu', password: PW });
  const j = await stu.post('/join', { code: s.data.class.joinCode, email: 'avery@example.edu', name: 'Avery Brooks', password: PW, section: '001', consent: true });
  assert.equal(j.status, 201);
  return { store, prof, ta, stu, uid: j.data.user.id, features: s.data.class.features, mode: (gradebook) => prof.post('/class/features', { gradebook }) };
}
let S, N; // S: a class in studio mode. N: a class made now, in Canvas mode
before(async () => { S = await start(); N = await start(NEW_CLASS); });
after(() => servers.forEach((s) => s.close()));
const WORK = { key: 'w4-build', text: 'A fictional answer that is long enough to submit.' };
const REVIEW = { scores: { c1: 4, c2: 4, c3: 4 }, comment: 'Clear work with good evidence.' };

function perfect(st, name) {
  const ev = C.evidence(st), cid = C.caseIdFor(name, st), qs = C.requests(st, cid);
  return { name, section: '001', letter: name.split(' ').pop()[0], state: st, caseId: cid, practice: false,
    rec: { pick: 'true', entry: String(Math.round(ev.tot[0])), verified: true, skipped: false }, fc: { pred: 1, mase: '0.7', typ: String(Math.round(ev.fc.typ)), q4: 'It only extends past patterns.' },
    wi: { picks: [ev.p1.sub, ev.p2.sub], guess: {}, checked: {}, q7: 'Customers may buy less.' }, gd: { agent: 'scripted', proposals: {}, final: Object.fromEntries(qs.map((q) => [q.id, { d: C.truthFor(q, st).d }])) },
    memo: { drill: 0, text: `${name} recommends a pilot. `.repeat(8) }, reflect: 'The agent was overruled twice.', done: { 0: 1, 1: 1, 2: 1, 3: 1, 4: 1, 5: 1 }, submittedAt: null };
}

test('a new class uses Canvas, and the server refuses work and grading', async () => {
  assert.equal(N.features.gradebook, 'canvas');
  const refused = async (who, p, body) => { const r = await who.post(p, body); assert.deepEqual([r.status, r.data.error], [409, 'canvas_mode'], p); };
  await refused(N.stu, '/me/submissions', WORK);
  await refused(N.stu, '/me/submissions/w4-build/appeal', { note: 'x' });
  // work that is left over from before the class moved to Canvas
  const id = `${N.uid}:w4-build`, u = await N.store.get('users', N.uid);
  await N.store.put('subs', id, { userId: N.uid, classId: u.classId, name: u.name, section: '001', ...WORK, week: 4, status: 'submitted', rubricVer: 3 });
  for (const who of [N.ta, N.prof]) { await refused(who, `/subs/${id}/ai`, { json: {} }); await refused(who, `/subs/${id}/review`, REVIEW); }
  await refused(N.prof, `/subs/${id}/signoff`);
  await refused(N.prof, `/subs/${id}/appeal-done`);
  const x = await N.prof.get('/class/export-canvas.csv');
  assert.deepEqual([x.status, x.data.error], [409, 'canvas_mode']);
  assert.equal((await N.store.get('subs', id)).status, 'submitted');
  await N.store.del('subs', id);
});

test('studio mode still submits, grades and releases', async () => {
  assert.equal(S.features.gradebook, 'studio');
  assert.equal((await S.stu.post('/me/submissions', WORK)).status, 201);
  assert.equal((await S.ta.post(`/subs/${S.uid}:w4-build/review`, REVIEW)).data.sub.status, 'released');
  assert.equal((await S.prof.get('/class/export-canvas.csv')).status, 200);
});

test('a class with open work cannot move to Canvas until faculty release or close it', async () => {
  await S.stu.post('/me/submissions', { ...WORK, key: 'w5-build' });
  await S.stu.post('/me/submissions/w4-build/appeal', { note: 'Please look again.' });
  let r = await S.mode('canvas');
  assert.deepEqual([r.status, r.data.error], [409, 'open_work']);
  assert.match(r.data.message, /^2 submissions are still open here\. Release or close them first/);
  assert.equal((await S.prof.get('/session')).data.class.features.gradebook, 'studio');

  assert.equal((await S.ta.post('/class/submissions/close', { count: 2 })).status, 403);
  assert.equal((await S.prof.post('/class/submissions/close', { count: 1 })).data.error, 'changed', 'faculty close only what they were shown');
  r = await S.prof.post('/class/submissions/close', { count: 2 });
  assert.deepEqual([r.status, r.data.closed], [200, 2]);
  const subs = (await S.stu.get('/me/grades')).data.subs;
  const by = Object.fromEntries(subs.map((x) => [x.key, x]));
  assert.equal(by['w4-build'].status, 'released'); assert.equal(by['w4-build'].appeal.done, true); assert.match(by['w4-build'].appeal.reply, /Canvas/);
  assert.equal(by['w5-build'].stage, 'closed'); assert.equal(by['w5-build'].scores, undefined);

  r = await S.mode('canvas');
  assert.deepEqual([r.status, r.data.class.features.gradebook], [200, 'canvas']);
  assert.equal((await S.stu.post('/me/submissions', { ...WORK, key: 'w6-build' })).data.error, 'canvas_mode');
  assert.deepEqual((await S.stu.get('/me/grades')).data.subs.find((x) => x.key === 'w4-build').scores, REVIEW.scores, 'released grades stay readable');
  const file = await S.prof.get('/class/export-canvas.csv'); assert.equal(file.status, 200, 'and can still go to Canvas');
  const [top, , ...lines] = file.data.trim().split(/\r?\n/); assert.ok(top.includes('Studio W4 assignment')); assert.ok(!/W5|participation/.test(top), 'only what was released'); assert.match(lines.find((l) => l.split(',').length > 4 && /\d$/.test(l)), /,\d+$/);
  assert.equal((await S.prof.get('/canvas-files')).data.released, 1); assert.equal((await S.ta.get('/class/export-canvas.csv')).status, 403);

  assert.equal((await S.mode('studio')).status, 200);
  assert.equal((await S.stu.post('/me/submissions', { ...WORK, key: 'w5-build' })).status, 201, 'a closed submission can be sent again');
});

test('only faculty change class settings, and unknown values are dropped', async () => {
  assert.equal((await N.ta.post('/class/features', { gradebook: 'studio' })).status, 403);
  const r = await N.prof.post('/class/features', { gradebook: 'paper', firstWeek: 4, nonsense: true });
  assert.deepEqual([r.data.class.features.gradebook, r.data.class.features.firstWeek, r.data.class.features.nonsense], ['canvas', 4, undefined]);
});

test('week 12: the case check stores nothing and gives no score', async () => {
  const kase = C.exportCase(perfect(C.stateForLetter('B'), 'Avery Brooks'));
  let r = await N.stu.post('/me/case-check', { case: kase });
  assert.deepEqual([r.status, r.data], [200, { ok: true, problems: [] }]);
  r = await N.stu.post('/me/case-check', { case: C.exportCase({ ...perfect('Texas', 'Someone Else'), reflect: '', fc: { pred: null, mase: '', typ: '', q4: '' }, gd: { agent: 'scripted', proposals: {}, final: {} } }) });
  assert.equal(r.data.ok, false);
  const said = r.data.problems.join('\n');
  assert.match(said, /name/i); assert.match(said, /Question 4/); assert.match(said, /reflection/i); assert.match(said, /request/i);
  assert.doesNotMatch(JSON.stringify(r.data), /pts|objective|flags/);
  for (const c of [null, 'x', { schema: 'nope' }]) assert.equal((await N.stu.post('/me/case-check', { case: c })).status, 400);
  assert.equal((await N.ta.post('/me/case-check', { case: kase })).status, 403);
  assert.deepEqual([await N.store.find('subs'), await N.store.find('subver')], [[], []]);
});

test('the Canvas link of an activity must be a Canvas address', async () => {
  for (const ok of ['https://usflearn.instructure.com/courses/1/assignments/2', 'https://canvas.example.edu/courses/1', 'https://my.usf.edu/x']) assert.ok(canvasUrlOk(ok), ok);
  for (const no of ['http://x.instructure.com/', 'https://instructure.com.evil.example/', 'https://evilinstructure.com/', 'https://user:pw@x.instructure.com/', 'https://x.instructure.com:8443/', 'javascript:alert(1)', 'https://canvas.evil.com/', 'https://notusf.edu/', 'https://canvas.edu.evil.example/', '', null, 7, 'https://x.instructure.com/' + 'a'.repeat(600)]) assert.ok(!canvasUrlOk(no), String(no).slice(0, 60));
  assert.deepEqual(cleanActivity({ canvasUrl: ' https://x.instructure.com/a"b ' }), { canvasUrl: 'https://x.instructure.com/a%22b' });
  assert.deepEqual(cleanActivity({ canvasUrl: 'https://evil.example/' }), {});
  const bad = await N.prof.post('/class/activities', { acts: { 'w4-build': { canvasUrl: 'https://evil.example/' } } });
  assert.equal(bad.status, 400); assert.match(bad.data.message, /week 4/i);
  assert.equal((await N.prof.post('/class/activities', { acts: { 'w4-build': { canvasUrl: 'https://x.instructure.com/courses/1' } } })).status, 200);
  assert.equal((await N.stu.get('/session')).data.class.acts['w4-build'].canvasUrl, 'https://x.instructure.com/courses/1');
});

test('the Canvas files routes are on the server, and a large gradebook fits', async () => {
  assert.equal((await N.ta.get('/canvas-files')).status, 403);
  assert.equal((await N.prof.get('/canvas-files')).data.gradebook, 'canvas');
  const cols = Array.from({ length: 120 }, (_, i) => `A long assignment title number ${i} (${i + 1})`), blank = cols.map(() => '10.00').join(',');
  const text = ['Student,ID,SIS User ID,SIS Login ID,Section,' + cols.join(','), ...Array.from({ length: 1700 }, (_, i) => `"Fict, ${i}",${i + 1},U${i},f${i},001,${blank}`)].join('\n');
  assert.ok(text.length > 1_100_000);
  assert.equal((await N.prof.post('/canvas-files/gradebook', { text })).data.students, 1700);
  assert.equal((await N.stu.post('/canvas-files/gradebook', { text: 'x' })).status, 403);
});

test('deleting an account runs the feature modules\' own clean-up', async () => {
  await N.prof.post('/canvas-files/missing', { text: 'login,Assignment\navery,Week 4 lab\n', apply: true });
  // The roster says avery is this account's login. The name in the email alone would not be enough.
  const { classId } = await N.store.get('users', N.uid); await N.store.put('roster', `${classId}:avery`, { classId, sisLoginId: 'avery', name: 'Example, Avery', section: '001', status: 'active', userId: N.uid });
  const r = await N.prof.post(`/students/${N.uid}/delete`, { confirm: 'avery@example.edu' });
  assert.deepEqual([r.status, r.data.removed.canvasdata], [200, 1]);
});
