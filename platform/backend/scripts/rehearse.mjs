// Week 12 rehearsal on a FRESH, throwaway classroom server: setup -> TA invite -> student joins ->
// saves -> submits the Discount Desk case -> TA opens it with its checks -> reviews -> faculty signs
// off -> the student sees the grade -> Canvas import file.
//
//   SETUP_TOKEN=some-code CLASS_STORE=memory node classroom/server.js      (in one window)
//   node scripts/rehearse.mjs http://localhost:8080 some-code              (in another)
//
// It creates test accounts and work, so it refuses to run on a server that is already set up.

import './account-fetch.mjs';
import { createRequire } from 'node:module';
const C = createRequire(import.meta.url)('../../../core/case-core.js');
const base = (process.argv[2] || 'http://localhost:8080').replace(/\/+$/, '');
const setupToken = process.argv[3] || process.env.SETUP_TOKEN;
const pw = process.env.REHEARSAL_PASSWORD || 'rehearsal-' + Math.random().toString(36).slice(2, 12);

function client() {
  let cookie = '';
  return async (method, p, body) => {
    const r = await fetch(base + '/api/c' + p, { method, headers: { 'content-type': 'application/json', 'x-cai-csrf': '1', ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc) { const m = /cai_s=([^;]*)/.exec(sc); if (m) cookie = `cai_s=${m[1]}`; }
    const type = r.headers.get('content-type') || '';
    return { status: r.status, data: type.includes('json') ? await r.json() : await r.text() };
  };
}
let step = 0;
async function must(name, fn) { step += 1; try { const v = await fn(); console.log(`ok    ${step}. ${name}`); return v; } catch (e) { console.log(`FAIL  ${step}. ${name}: ${e.message}`); process.exit(1); } }
const ok = (c, m) => { if (!c) throw new Error(m); };

const fac = client(), ta = client(), stu = client();
await must('server is fresh', async () => { const r = await fac('GET', '/setup'); ok(r.data.needsSetup, 'already set up: this script only runs on a throwaway server'); ok(setupToken, 'pass the setup code'); });
const cls = await must('faculty sets up the class', async () => { const r = await fac('POST', '/setup', { setupToken, features: { gradebook: 'studio' }, email: 'prof@rehearsal.test', name: 'Rehearsal Prof', password: pw, className: 'Rehearsal' }); ok(r.status === 201, JSON.stringify(r.data)); return r.data.class; });
await must('faculty invites a TA; the TA accepts', async () => {
  const inv = await fac('POST', '/class/ta-invite', { all: true }); const token = inv.data.link.split('#').pop();
  const r = await ta('POST', '/token/' + token, { email: 'ta@rehearsal.test', name: 'Rehearsal TA', password: pw }); ok(r.status === 200, JSON.stringify(r.data));
  ok((await ta('POST', '/token/' + token, { email: 'ta2@rehearsal.test', name: 'Second Use', password: pw })).status === 404, 'link worked twice');
});
const name = 'Riley Morgan';
await must('a student joins with the class code', async () => { const r = await stu('POST', '/join', { code: cls.joinCode, name, email: 'riley@rehearsal.test', password: pw, consent: true, section: cls.sections[0] }); ok(r.status === 201, JSON.stringify(r.data)); });
await must('progress saves; an older tab is refused', async () => {
  const a = await stu('PUT', '/me/state/lab', { data: { step: 1 }, baseRev: 0 }); ok(a.status === 200, 'first save ' + a.status);
  ok((await stu('PUT', '/me/state/lab', { data: { step: 2 }, baseRev: a.data.rev })).status === 200, 'second save');
  ok((await stu('PUT', '/me/state/lab', { data: { step: 'old' }, baseRev: a.data.rev })).status === 409, 'stale save was accepted');
});
const st = 'New York', ev = C.evidence(st), cid = C.caseIdFor(name, st), qs = C.requests(st, cid);
const S = { name, section: cls.sections[0], letter: 'M', state: st, caseId: cid, practice: false,
  rec: { pick: 'true', entry: String(Math.round(ev.tot[0])), verified: true, skipped: false },
  fc: { pred: C.predBucket(ev.fc.meet), mase: '0.8', typ: String(Math.round(ev.fc.typ)), q4: 'A forecast only extends the past.' },
  wi: { picks: [ev.p1.sub, ev.p2.sub], guess: { [ev.p1.sub]: String(ev.c1), [ev.p2.sub]: String(ev.c2) }, checked: {}, q7: 'Customers may buy less at a lower discount.' },
  gd: { agent: 'scripted', proposals: Object.fromEntries(qs.map((q) => [q.id, C.scriptedAgent(q, st)])), final: Object.fromEntries(qs.map((q) => [q.id, { d: C.truthFor(q, st).d }])) },
  memo: { drill: null, text: 'Cap the two loss-making products and pilot the caps for a quarter before rolling them out.' }, reflect: 'I overruled the agent on the near-match name.', done: { 0: 1, 1: 1, 2: 1, 3: 1, 4: 1, 5: 1 }, submittedAt: null };
const subId = await must('the student submits the lab with its case', async () => {
  const r = await stu('POST', '/me/submissions', { key: 'w12-lab', text: S.memo.text + '\n\nReflection: ' + S.reflect, aiuse: 'See lab', case: C.exportCase(S) });
  ok(r.status === 201, JSON.stringify(r.data)); ok(r.data.checks && r.data.checks.objective.max > 0, 'no checks'); return null;
});
const sub = await must('the TA sees it with the recomputed checks', async () => {
  const snap = (await ta('GET', '/class/snapshot')).data; const row = snap.subs.find((x) => x.key === 'w12-lab'); ok(row, 'not in the queue');
  const full = (await ta('GET', '/subs/' + encodeURIComponent(row.id))).data.sub; ok(full.case && full.checks.items.length, 'no case or checks');
  ok(full.checks.objective.pts >= 50, `objective ${full.checks.objective.pts}/${full.checks.objective.max}`);
  console.log(`      automatic checks: ${full.checks.objective.pts} of ${full.checks.objective.max} (this test case skips the memo drill)`); return full;
});
await must('the TA reviews; it goes to faculty or is released', async () => {
  const scores = Object.fromEntries(sub.rubric.map((c) => [c.id, 4]));
  const r = await ta('POST', '/subs/' + encodeURIComponent(sub.id) + '/review', { scores, comment: 'Clear memo, numbers trace to the case.', rev: sub.rev }); ok(r.status === 200, JSON.stringify(r.data));
  if (r.data.sub.status === 'faculty') { const s2 = await fac('POST', '/subs/' + encodeURIComponent(sub.id) + '/signoff', { rev: r.data.sub.rev }); ok(s2.status === 200, 'sign-off ' + JSON.stringify(s2.data)); }
});
await must('the student sees the released grade', async () => { const g = (await stu('GET', '/me/grades')).data.subs.find((x) => x.key === 'w12-lab'); ok(g && g.status === 'released' && g.scores, JSON.stringify(g)); });
await must('the Canvas import file has the student and the grade', async () => {
  const r = await fac('GET', '/class/export-canvas.csv'); ok(r.status === 200, 'status ' + r.status);
  const line = String(r.data).split(/\r?\n/).find((l) => l.startsWith(name)); ok(line && /,\d+\s*$/.test(line), 'row: ' + line);
});
void subId;
console.log('\nRehearsal passed: join, save, submit, review, release and export all work on ' + base);
