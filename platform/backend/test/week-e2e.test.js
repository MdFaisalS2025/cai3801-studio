// One course week end to end, as four people with their own sessions: the professor, the TA for
// section 001, the TA for section 002, and two students in different sections. Each step checks what
// the API returns to each person and what the store holds. Fictional people and @example.edu emails.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMemoryDocStore } from '../classroom/store.js';
import { createClassroomApp, weekOf } from '../classroom/app.js';
import { createRequire } from 'node:module';
const C = createRequire(import.meta.url)('../../../core/case-core.js');

const site = fs.mkdtempSync(path.join(os.tmpdir(), 'cls-week-'));
fs.writeFileSync(path.join(site, 'studio.html'), '<!doctype html><html><head><title>S</title></head><body>studio</body></html>');
fs.writeFileSync(path.join(site, 'login.html'), '<!doctype html><title>login</title>');

// The store, with switches to make a save slow or fail, like a database under load or a dropped connection.
const db = createMemoryDocStore();
const faults = { slow: 0, failNext: 0, coll: null };
const store = {
  ...db,
  kind: 'memory',
  async put(coll, id, doc) {
    if (faults.coll === coll) {
      if (faults.slow) await new Promise((r) => setTimeout(r, faults.slow));
      if (faults.failNext > 0) { faults.failNext -= 1; throw new Error('database write failed'); }
    }
    return db.put(coll, id, doc);
  },
};

const SETUP = 'week-setup-code';
const PW = 'pw-' + Math.random().toString(36).slice(2, 12) + '-long';
// Term start 11 weeks and 2 days ago, so this is week 12 (the Discount Desk lab week).
const termStart = new Date(Date.now() - (11 * 7 + 2) * 86400000).toISOString().slice(0, 10);
let server, base;
const llm = { id: 'fake', answer: null, async complete() { return { json: this.answer, text: '{}' }; } };
async function start() {
  const app = createClassroomApp({ store, llm, env: { COOKIE_SECURE: 'off', NODE_ENV: 'test' }, siteDir: site, setupToken: SETUP, logger: { error() {} } });
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;
}
before(start);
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
  return { get: (p) => call('GET', p), post: (p, b) => call('POST', p, b || {}), put: (p, b) => call('PUT', p, b) };
}
const prof = client(), ta1 = client(), ta2 = client(), riley = client(), jordan = client();
const P = {}; // ids

function labCase(name, section) {
  const st = C.stateForLetter(name.split(' ').pop()[0]);
  const ev = C.evidence(st), cid = C.caseIdFor(name, st), qs = C.requests(st, cid);
  return C.exportCase({ name, section, letter: name.split(' ').pop()[0], state: st, caseId: cid, practice: false,
    rec: { pick: 'true', entry: String(Math.round(ev.tot[0])), verified: true, skipped: false },
    fc: { pred: C.predBucket(ev.fc.meet), mase: '0.8', typ: String(Math.round(ev.fc.typ)), q4: 'A forecast only extends the past.' },
    wi: { picks: [ev.p1.sub, ev.p2.sub], guess: { [ev.p1.sub]: String(ev.c1), [ev.p2.sub]: String(ev.c2) }, checked: {}, q7: 'Customers may buy less at a lower discount.' },
    gd: { agent: 'scripted', proposals: Object.fromEntries(qs.map((q) => [q.id, C.scriptedAgent(q, st)])), final: Object.fromEntries(qs.map((q) => [q.id, { d: C.truthFor(q, st).d }])) },
    memo: { drill: null, text: 'Cap the two loss-making products and pilot the caps for a quarter first.' }, reflect: 'I overruled the agent on the near-match name.', done: { 0: 1, 1: 1, 2: 1, 3: 1, 4: 1, 5: 1 }, submittedAt: null });
}
const boot = (html) => JSON.parse(/window\.CAI_BOOT=(.*?);<\/script>/.exec(html)[1]);
const subIds = (snap) => snap.subs.map((s) => s.id).sort();

test('setup: faculty, two sections, a TA for each, a student in each', async () => {
  const r = await prof.post('/api/c/setup', { setupToken: SETUP, name: 'Dr. Ada Quinn', email: 'quinn@example.edu', password: PW, termStart, sections: '001, 002' });
  assert.equal(r.status, 201);
  assert.equal(weekOf(termStart), 12);
  P.code = r.data.class.joinCode;
  for (const [c, name, email] of [[ta1, 'Casey Lin', 'casey@example.edu'], [ta2, 'Drew Patel', 'drew@example.edu']]) {
    const link = (await prof.post('/api/c/class/ta-invite', { all: true })).data.link;
    assert.equal((await c.post('/api/c/token/' + link.split('#').pop(), { email, name, password: PW })).status, 200);
  }
  const staff = (await prof.get('/api/c/class/snapshot')).data.staff;
  P.ta1 = staff.find((s) => s.name === 'Casey Lin').id; P.ta2 = staff.find((s) => s.name === 'Drew Patel').id;
  assert.equal((await prof.post(`/api/c/students/${P.ta1}/section`, { sections: ['001'] })).status, 200);
  assert.equal((await prof.post(`/api/c/students/${P.ta2}/section`, { sections: ['002'] })).status, 200);
  const j1 = await riley.post('/api/c/join', { code: P.code, name: 'Riley Morgan', email: 'riley@example.edu', password: PW, consent: true, section: '001' });
  const j2 = await jordan.post('/api/c/join', { code: P.code, name: 'Jordan Avery', email: 'jordan@example.edu', password: PW, consent: true, section: '002' });
  assert.equal(j1.status, 201); assert.equal(j2.status, 201);
  P.riley = j1.data.user.id; P.jordan = j2.data.user.id;
  // database: the right roles, sections and class on every account
  const users = await db.find('users', { classId: r.data.class.id });
  assert.deepEqual(users.map((u) => [u.name, u.role, u.section || u.sections?.join('+') || '']).sort(), [
    ['Casey Lin', 'ta', '001'], ['Dr. Ada Quinn', 'faculty', ''], ['Drew Patel', 'ta', '002'], ['Jordan Avery', 'student', '002'], ['Riley Morgan', 'student', '001']]);
  // each TA sees only their own section's student
  assert.deepEqual((await ta1.get('/api/c/class/snapshot')).data.students.map((s) => s.name), ['Riley Morgan']);
  assert.deepEqual((await ta2.get('/api/c/class/snapshot')).data.students.map((s) => s.name), ['Jordan Avery']);
  assert.equal((await riley.get('/api/c/class/snapshot')).status, 403, 'students have no staff data');
});

test("the week's steps: reading, practice set and lab progress are saved to the right account", async () => {
  const ev = [{ verb: 'read', object: 'r-12a', week: 12, score: 30 }, { verb: 'completed', object: 'w12-read', week: 12 }, { verb: 'completed', object: 'w12-practice', week: 12, score: 1 }];
  assert.equal((await riley.post('/api/c/me/events', { events: ev, bid: 'b-riley-1' })).data.n, 3);
  assert.equal((await riley.post('/api/c/me/events', { events: ev, bid: 'b-riley-1' })).data.dup, true, 'a resent batch is not counted twice');
  assert.equal((await jordan.post('/api/c/me/events', { events: ev.slice(1), bid: 'b-jordan-1' })).data.n, 2);
  assert.deepEqual((await db.get('stats', P.riley)).weeks['12'], ['w12-read', 'w12-practice']);
  const s = await riley.put('/api/c/me/state/lab', { data: { step: 3, name: 'Riley Morgan' }, baseRev: 0 });
  assert.equal(s.status, 200);
  assert.equal((await db.get('state', `${P.riley}:lab`)).userId, P.riley);
  assert.equal((await jordan.get('/api/c/me/state/lab')).data.data, null, "one student can't read another's progress");
});

test('a slow save and a failed save: nothing is lost, an old tab cannot overwrite, the retry lands once', async () => {
  // slow: two saves from one page at once, built on the same revision; exactly one wins, the other is told
  faults.coll = 'state'; faults.slow = 150;
  const rev = (await riley.get('/api/c/me/state/lab')).data.rev;
  const [a, b] = await Promise.all([riley.put('/api/c/me/state/lab', { data: { step: 4 }, baseRev: rev }), riley.put('/api/c/me/state/lab', { data: { step: 5 }, baseRev: rev })]);
  assert.deepEqual([a.status, b.status].sort(), [200, 409]);
  faults.slow = 0;
  // failed: the database write throws; the student gets an error, and the saved copy is unchanged
  const before = await db.get('state', `${P.riley}:lab`);
  faults.failNext = 1;
  const bad = await riley.put('/api/c/me/state/lab', { data: { step: 6 }, baseRev: before.rev });
  assert.equal(bad.status, 500);
  assert.deepEqual(await db.get('state', `${P.riley}:lab`), before);
  // the retry, with the same base revision, saves
  const ok = await riley.put('/api/c/me/state/lab', { data: { step: 6 }, baseRev: before.rev });
  assert.equal(ok.status, 200); assert.equal(ok.data.rev, before.rev + 1);
  faults.coll = null;
});

test('lab submissions: a failed submit can be retried, and a retry or double click is one submission', async () => {
  // the submission write fails: the student is told, and nothing half-saved shows up anywhere
  faults.coll = 'subs'; faults.failNext = 1;
  const text = 'Cap the two loss-making products and pilot the caps for a quarter first.\n\nReflection: I overruled the agent on the near-match name.';
  const kase = labCase('Riley Morgan', '001');
  const fail = await riley.post('/api/c/me/submissions', { key: 'w12-lab', text: 'An earlier draft of the memo that never saved.', aiuse: 'See lab', case: kase });
  assert.equal(fail.status, 500);
  assert.equal(await db.get('subs', `${P.riley}:w12-lab`), null);
  assert.equal((await riley.get('/api/c/me/grades')).data.subs.length, 0);
  faults.coll = null;
  // the student edits and retries. The failed try left a version record behind; it must not stand in for this one.
  const r1 = await riley.post('/api/c/me/submissions', { key: 'w12-lab', text, aiuse: 'See lab', case: kase });
  assert.equal(r1.status, 201);
  const stored = await db.get('subs', `${P.riley}:w12-lab`);
  assert.equal(stored.version, r1.data.version);
  const ver = await db.get('subver', `${P.riley}:w12-lab:v${stored.version}`);
  assert.equal(ver.text, text, 'the version record holds what was submitted');
  // a double click or a retry after a lost answer: same work again, while it waits for review, is not a new version
  const [d1, d2] = await Promise.all([1, 2].map(() => riley.post('/api/c/me/submissions', { key: 'w12-lab', text, aiuse: 'See lab', case: kase })));
  assert.equal(d1.status, 201); assert.equal(d2.status, 201);
  const after = await db.get('subs', `${P.riley}:w12-lab`);
  assert.equal(after.version, stored.version, 'resending identical work does not make a new version');
  assert.equal(after.rev, stored.rev);
  assert.equal((await db.find('subver', { userId: P.riley })).length, after.version);
  assert.equal(after.history.filter((h) => h.action === 'submitted').length, after.version);
  // Jordan, section 002
  const j = await jordan.post('/api/c/me/submissions', { key: 'w12-lab', text: 'Cap both products at the break-even discount and test it in one region.', aiuse: 'See lab', case: labCase('Jordan Avery', '002') });
  assert.equal(j.status, 201);
  // database: each submission belongs to its student, class and section
  const subs = await db.find('subs', {});
  assert.deepEqual(subs.map((s) => [s.name, s.userId, s.section, s.status]).sort(), [['Jordan Avery', P.jordan, '002', 'submitted'], ['Riley Morgan', P.riley, '001', 'submitted']]);
});

test('reload after submitting: the page boots with the submission and the saved lab progress', async () => {
  const page = await riley.get('/');
  assert.equal(page.status, 200);
  const b = boot(page.data);
  assert.equal(b.user.id, P.riley);
  assert.equal(b.snapshot, null, 'students get no class data');
  assert.deepEqual(b.grades.map((g) => [g.key, g.status]), [['w12-lab', 'pending']]);
  // the page marks the step done and shows the text from the server, even if the last progress save was lost
  assert.match(b.grades[0].text, /^Cap the two loss-making products/);
  assert.equal(b.state.lab.step, 6);
  assert.equal(b.revs.lab, (await db.get('state', `${P.riley}:lab`)).rev);
  assert.ok(!JSON.stringify(b).includes('Jordan'), "nothing about the other student's work");
});

test('who sees what before the transfer', async () => {
  const s1 = (await ta1.get('/api/c/class/snapshot')).data, s2 = (await ta2.get('/api/c/class/snapshot')).data, sf = (await prof.get('/api/c/class/snapshot')).data;
  assert.deepEqual(s1.subs.map((s) => s.name), ['Riley Morgan']);
  assert.deepEqual(s2.subs.map((s) => s.name), ['Jordan Avery']);
  assert.equal(sf.subs.length, 2);
  const rid = encodeURIComponent(`${P.riley}:w12-lab`);
  assert.equal((await ta1.get('/api/c/subs/' + rid)).status, 200);
  assert.equal((await ta2.get('/api/c/subs/' + rid)).status, 404, 'the other TA cannot open it');
  assert.equal((await ta2.get(`/api/c/students/${P.riley}/state/lab`)).status, 404);
  assert.equal((await riley.get('/api/c/subs/' + rid)).status, 403);
  assert.equal((await jordan.get('/api/c/subs/' + rid)).status, 403);
});

test('a section transfer after submitting: the work follows the student to the new TA', async () => {
  // Casey (TA for 001) can't move a student into 002; the professor can
  assert.equal((await ta1.post(`/api/c/students/${P.riley}/section`, { section: '002' })).status, 403);
  // Casey opens Riley's work first, then the professor moves Riley
  const opened = (await ta1.get('/api/c/subs/' + encodeURIComponent(`${P.riley}:w12-lab`))).data.sub;
  assert.equal((await prof.post(`/api/c/students/${P.riley}/section`, { section: '002' })).status, 200);
  // database: the account and the submission moved; the version records are unchanged
  assert.equal((await db.get('users', P.riley)).section, '002');
  assert.equal((await db.get('subs', `${P.riley}:w12-lab`)).section, '002');
  // Casey lost access: queue, roster, the submission, the student's progress, and grading what was open
  const s1 = (await ta1.get('/api/c/class/snapshot')).data;
  assert.deepEqual(s1.subs, []); assert.deepEqual(s1.students, []);
  const rid = encodeURIComponent(`${P.riley}:w12-lab`);
  assert.equal((await ta1.get('/api/c/subs/' + rid)).status, 404);
  assert.equal((await ta1.get(`/api/c/students/${P.riley}/state/lab`)).status, 404);
  const scores = Object.fromEntries(opened.rubric.map((c) => [c.id, 4]));
  assert.equal((await ta1.post(`/api/c/subs/${rid}/review`, { scores, comment: 'Grading from a stale page.', rev: opened.rev })).status, 404);
  assert.equal((await ta1.post(`/api/c/students/${P.riley}/reset-link`)).status, 404);
  // Drew gained it
  const s2 = (await ta2.get('/api/c/class/snapshot')).data;
  assert.deepEqual(s2.students.map((s) => s.name).sort(), ['Jordan Avery', 'Riley Morgan']);
  assert.deepEqual(subIds(s2), [`${P.jordan}:w12-lab`, `${P.riley}:w12-lab`].sort());
  assert.equal((await ta2.get('/api/c/subs/' + rid)).status, 200);
  assert.equal((await ta2.get(`/api/c/students/${P.riley}/state/lab`)).data.data.step, 6);
  // grades CSVs: Casey's has no rows; Drew's has both students in 002
  const csv1 = (await ta1.get('/api/c/class/export.csv')).data.trim().split(/\r?\n/);
  assert.equal(csv1.length, 1, 'only the header: ' + csv1.join(' | '));
  const csv2 = (await ta2.get('/api/c/class/export.csv')).data.trim().split(/\r?\n/).slice(1).map((l) => l.split(',').slice(0, 3));
  assert.deepEqual(csv2.sort(), [['Jordan Avery', 'jordan@example.edu', '002'], ['Riley Morgan', 'riley@example.edu', '002']]);
});

test('TA review, faculty signoff, and the student sees the feedback and a note in the bell', async () => {
  const rid = encodeURIComponent(`${P.riley}:w12-lab`);
  let sub = (await ta2.get('/api/c/subs/' + rid)).data.sub;
  // Drew asked the course AI for a first pass; it was unsure, so the review goes to the professor
  const crit = sub.rubric.map((c) => ({ id: c.id, score: 3, evidence: 'pilot the caps', confidence: 0.4 }));
  llm.answer = { criteria: crit, flag: '' };
  const ai = await ta2.post(`/api/c/subs/${rid}/ai`, { rev: sub.rev });
  assert.equal(ai.status, 200);
  sub = ai.data.sub;
  const scores = Object.fromEntries(sub.rubric.map((c) => [c.id, Math.min(c.max, 6)]));
  const rv = await ta2.post(`/api/c/subs/${rid}/review`, { scores, comment: 'Clear memo. Your numbers trace to the case.', rev: sub.rev });
  assert.equal(rv.status, 200);
  assert.equal(rv.data.sub.status, 'faculty');
  // not released yet: Riley sees it pending, with no scores and no note
  assert.deepEqual((await riley.get('/api/c/me/grades')).data.subs.map((g) => [g.status, g.scores]), [['pending', undefined]]);
  assert.equal((await riley.get('/api/c/me/notes')).data.unread, 0);
  // the professor signs off; a stale revision is refused first
  assert.equal((await prof.post(`/api/c/subs/${rid}/signoff`, { rev: sub.rev })).status, 409);
  const so = await prof.post(`/api/c/subs/${rid}/signoff`, { rev: rv.data.sub.rev });
  assert.equal(so.status, 200);
  const g = (await riley.get('/api/c/me/grades')).data.subs[0];
  assert.equal(g.status, 'released'); assert.deepEqual(g.scores, scores); assert.match(g.comment, /trace to the case/);
  assert.ok(g.auto && g.auto.max === 69);
  const n = (await riley.get('/api/c/me/notes')).data;
  assert.equal(n.unread, 1); assert.equal(n.notes[0].kind, 'grades'); assert.match(n.notes[0].title, /Week 12/);
  assert.equal((await jordan.get('/api/c/me/notes')).data.unread, 0, 'only Riley is told');
  // the stored note belongs to Riley
  const notes = await db.find('notes', {});
  assert.deepEqual(notes.map((x) => x.userId), [P.riley]);
  // Jordan's work: Drew reviews with no AI, so it is released straight away
  const jid = encodeURIComponent(`${P.jordan}:w12-lab`);
  const js = (await ta2.get('/api/c/subs/' + jid)).data.sub;
  const jr = await ta2.post(`/api/c/subs/${jid}/review`, { scores: Object.fromEntries(js.rubric.map((c) => [c.id, c.max - 1])), comment: 'Good test design. Say how long the pilot runs.', rev: js.rev });
  assert.equal(jr.data.sub.status, 'released');
  assert.equal((await jordan.get('/api/c/me/notes')).data.unread, 1);
  // once released, the student can't replace it, and the TA can't change it
  assert.equal((await riley.post('/api/c/me/submissions', { key: 'w12-lab', text: 'A late rewrite after the grade came out.', case: labCase('Riley Morgan', '002') })).status, 409);
  assert.equal((await ta2.post(`/api/c/subs/${jid}/review`, { scores: Object.fromEntries(js.rubric.map((c) => [c.id, 0])), comment: 'Changing a released grade.', rev: jr.data.sub.rev })).status, 409);
});

test('the Canvas import file has both students, their current sections and grades out of 100', async () => {
  assert.equal((await ta2.get('/api/c/class/export-canvas.csv')).status, 403, 'faculty only');
  const r = await prof.get('/api/c/class/export-canvas.csv');
  assert.equal(r.status, 200);
  const rows = r.data.trim().split(/\r\n/).map((l) => l.split(','));
  assert.deepEqual(rows[0], ['Student', 'ID', 'SIS User ID', 'SIS Login ID', 'Section', 'Studio participation', 'Studio W12 lab']);
  assert.equal(rows[1][0], '    Points Possible'); assert.equal(rows[1][6], '100');
  const subs = await db.find('subs', {});
  const expect = (s) => { const lab = s.checks.objective.pts, ta = Object.values(s.ta).reduce((a, b) => a + b, 0); return String(Math.round(((lab + ta) / (69 + 31)) * 100)); };
  const byName = Object.fromEntries(rows.slice(2).map((x) => [x[0], x]));
  assert.deepEqual(Object.keys(byName).sort(), ['Jordan Avery', 'Riley Morgan']);
  for (const s of subs) {
    const row = byName[s.name];
    assert.equal(row[3], s.name.split(' ')[0].toLowerCase(), 'SIS Login ID is the email before the @');
    assert.equal(row[4], '002');
    assert.equal(row[6], expect(s), `${s.name}'s grade`);
  }
});

test('after a restart, everything is still there for everyone', async () => {
  await new Promise((r) => server.close(r));
  await start();
  // sessions are in the database, so nobody has to sign in again
  assert.equal((await riley.get('/api/c/me/grades')).data.subs[0].status, 'released');
  assert.equal((await ta2.get('/api/c/class/snapshot')).data.subs.length, 2);
  assert.equal((await ta1.get('/api/c/class/snapshot')).data.subs.length, 0);
  assert.equal((await riley.get('/api/c/me/notes')).data.unread, 1);
  assert.equal((await riley.post('/api/c/me/notes/read')).status, 200);
  assert.equal((await riley.get('/api/c/me/notes')).data.unread, 0);
});

test('the built Studio carries the fixes from the browser walk-through', () => {
  const html = fs.readFileSync(fileURLToPath(new URL('../../../studio.html', import.meta.url)), 'utf8');
  // reload after submitting: work the server has counts as submitted, with its text, on this page
  assert.ok(html.includes("Work the server has is submitted"), 'boot marks server-confirmed work done');
  // a TA whose student moved away: the page reloads class data instead of offering work it can no longer open
  assert.ok(html.includes('function staleQueue()'), 'stale queue refresh');
  // the course cover title is white on green (it was dark green on green, about 1.9 to 1 contrast)
  assert.ok(html.includes('.course-cover h2{color:#fff;'), 'cover title contrast');
  // on a phone, a long page title gives way so the bell stays on screen
  assert.ok(/\.bar h1\{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis\}/.test(html), 'narrow top bar');
});

test('export files are named by the course calendar date, not the UTC date', async () => {
  const { createClassroomApp } = await import('../classroom/app.js');
  const { createMemoryDocStore } = await import('../classroom/store.js');
  // Pick a zone whose date differs from UTC right now (UTC+14 or UTC-11; one of them always does).
  const utc = new Date().toISOString().slice(0, 10);
  const tz = ['Pacific/Kiritimati', 'Pacific/Pago_Pago'].find((z) => new Date().toLocaleDateString('en-CA', { timeZone: z }) !== utc);
  const app = createClassroomApp({ store: createMemoryDocStore(), env: { NODE_ENV: 'test', COURSE_TZ: tz }, siteDir: '.', setupToken: 'tz-setup' });
  const server = app.listen(0); await new Promise((r) => server.once('listening', r));
  const base = 'http://127.0.0.1:' + server.address().port + '/api/c';
  try {
    const r = await fetch(base + '/setup', { method: 'POST', headers: { 'content-type': 'application/json', 'x-cai-csrf': '1' }, body: JSON.stringify({ setupToken: 'tz-setup', email: 'tz@example.edu', name: 'Tz Prof', password: 'tz-' + Math.random().toString(36).slice(2, 12), className: 'Tz' }) });
    assert.equal(r.status, 201);
    const cookie = /cai_s=[^;]*/.exec(r.headers.get('set-cookie'))[0];
    const csv = await fetch(base + '/class/export-canvas.csv', { headers: { cookie, 'x-cai-csrf': '1' } });
    assert.equal(csv.status, 200);
    const day = new Date().toLocaleDateString('en-CA', { timeZone: tz });
    assert.match(csv.headers.get('content-disposition'), new RegExp('cai3801-canvas-import-' + day + '\\.csv'));
  } finally { server.close(); }
});
