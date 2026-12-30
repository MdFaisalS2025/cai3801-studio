// The weekly contact list, what TAs record, the reminders, the instructor's counts, and freeing a taken email.
// Fictional people and made-up logins. Practice records are written the way the answers module saves them.
import '../scripts/account-fetch.mjs';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createMemoryDocStore, createSqliteDocStore } from '../classroom/store.js';
import { createClassroomApp } from '../classroom/app.js';
import { NEW_CLASS } from '../classroom/settings.js';
import { reasonsFor, pickList, waitedOf, weekFrom, RULES } from '../classroom/caseload.js';
import { parseCsv } from '../classroom/roster.js';

const site = fs.mkdtempSync(path.join(os.tmpdir(), 'cls-con-'));
fs.writeFileSync(path.join(site, 'studio.html'), '<!doctype html><html><head><title>S</title></head><body>studio</body></html>');
const PW = 'pw-' + Math.random().toString(36).slice(2, 12) + '-long', DAY = 86400_000;
let time = Date.parse('2027-02-15T15:00:00Z'); // Monday 10:00 Eastern, week 6
const WEEK6 = time, open = [];
after(() => open.forEach((s) => s.close()));

/** A class with groups on. sizes: students per TA. claimed: how many of each group have an account (made in week 1). */
async function world({ sizes = [3, 2], claimed = 99, base: store = createMemoryDocStore(), features = {} } = {}) {
  time = WEEK6;
  const calls = { n: 0 }, db = Object.fromEntries(Object.entries(store).map(([k, f]) => [k, ['get', 'find', 'put', 'create', 'del'].includes(k) ? (...a) => { calls.n += 1; return f.apply(store, a); } : f]));
  const app = createClassroomApp({ store: db, llm: null, env: { COOKIE_SECURE: 'off', NODE_ENV: 'test', STUDENT_EMAIL_DOMAIN: 'example.edu', CRON_TOKEN: 'tick' }, siteDir: site, setupToken: 'setup-c', logger: { error(...a) { throw new Error(a.join(' ')); } }, clock: () => time, newClass: { ...NEW_CLASS, ...features } });
  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); }); open.push(server);
  const url = `http://127.0.0.1:${server.address().port}`;
  const client = () => {
    let cookie = '';
    const call = async (method, p, body) => {
      const r = await fetch(url + (p === 'page' ? '/' : '/api/c' + p), { method, redirect: 'manual', headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(method !== 'GET' ? { 'x-cai-csrf': '1' } : {}), ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
      const m = /cai_s=([^;]*)/.exec(r.headers.get('set-cookie') || ''); if (m) cookie = `cai_s=${m[1]}`;
      const text = await r.text(); let data = text; try { data = JSON.parse(text); } catch { /* a page */ }
      return { status: r.status, data, text };
    };
    return { get: (p) => call('GET', p), post: (p, b) => call('POST', p, b || {}) };
  };
  const prof = client(), cls = (await prof.post('/setup', { setupToken: 'setup-c', email: 'prof@example.edu', name: 'Prof Contact', password: PW, sections: ['001'] })).data.class, cid = cls.id;
  await store.put('classes', cid, { ...(await store.get('classes', cid)), termStart: '2027-01-11', breakStart: '2027-03-15' });
  const tas = [], st = {};
  for (let i = 0; i < sizes.length; i++) {
    const c = client(), inv = await prof.post('/class/ta-invite', { all: true });
    const id = (await c.post('/link/use', { token: inv.data.link.split('#')[1], name: `Tia ${i + 1}`, email: `tia${i + 1}@example.edu`, password: PW })).data.user.id;
    await store.put('users', id, { ...(await store.get('users', id)), ferpaTrainedAt: '2027-01-05' });
    const gid = `grp_${i + 1}`; await store.put('tagroups', gid, { classId: cid, name: `Group ${i + 1}`, ownerTaId: id, cover: null, rev: 1 });
    tas.push({ c, id, gid });
    for (let k = 0; k < sizes[i]; k++) {
      const login = `s${i + 1}x${k}`, name = `Stu${i + 1}x${k} Last`, has = k < claimed, userId = has ? `usr_${login}` : null;
      st[login] = { login, userId };
      if (has) await store.put('users', userId, { classId: cid, role: 'student', name, email: `${login}@example.edu`, section: '001', sisLoginId: login, createdAt: '2027-01-12T15:00:00Z', lastSeen: new Date(time - DAY).toISOString() });
      await store.put('roster', `${cid}:${login}`, { classId: cid, sisLoginId: login, name, section: '001', status: 'active', userId });
      await store.put('tamembers', `${cid}:${login}`, { classId: cid, sisLoginId: login, groupId: gid, active: true, userId, comfort: null });
    }
  }
  /** steps(login, [n in week 1, n in week 2, ...]) */
  const steps = (login, list) => store.put('progress', st[login].userId, { classId: cid, userId: st[login].userId, items: {}, weeks: Object.fromEntries(list.map((n, i) => [i + 1, done(n)])) });
  for (const s of Object.values(st)) if (s.userId) await steps(s.login, [4, 4, 4, 4, 4]);
  await store.put('classes', cid, { ...(await store.get('classes', cid)), groupsState: { status: 'fixed' } });
  assert.equal((await prof.post('/class/features', { groups: true })).status, 200);
  const cron = () => fetch(url + '/api/c/cron/nudges', { method: 'POST', headers: { 'x-cron-token': 'tick' } }).then((r) => r.json());
  const list = async (c = tas[0].c, g = '') => (await c.get('/class/contacts' + (g ? '?group=' + g : ''))).data;
  const signIn = async (login) => { // a session for a student made straight in the store
    const link = (await prof.post(`/students/${st[login].userId}/reset-link`)).data.link.split('#')[1], c = client();
    assert.equal((await c.post('/link/use', { token: link, password: PW })).status, 200); return c;
  };
  return { store, calls, app, client, prof, cid, tas, st, steps, cron, list, signIn };
}
const done = (n, credited = n === 4) => ({ judge: n > 0, design: n > 1, say: n > 2, stretch: n > 3, credited });
const logins = (l) => l.list.map((x) => x.login);

// ---------- the rules ----------
const full = { n: 4, finished: true }, none = { n: 0, finished: false };
const S = (o = {}) => ({ userId: 'u', since: 1, weeks: { 1: full, 2: full, 3: full, 4: full, 5: full }, lastActive: WEEK6 - DAY, missing: [], asked: null, ...o });
const codes = (s, o = {}) => reasonsFor(s, { week: 6, now: WEEK6, ...o }).map((r) => r.code);
test('each rule fires for the plain fact behind it, and only then', () => {
  assert.deepEqual(codes(S()), []);
  assert.deepEqual(codes(S({ userId: null, lastActive: NaN, weeks: {} })), ['noaccount'], 'no account: nothing else can be known');
  assert.deepEqual(codes(S({ weeks: { 3: full, 4: none, 5: { n: 3, finished: false } } })), ['twoweeks']);
  assert.deepEqual(codes(S({ weeks: { 3: none, 4: none, 5: full } })), [], 'they came back last week');
  assert.deepEqual(codes(S({ weeks: {}, since: 5 })), [], 'weeks before the account existed are not held against anyone');
  assert.deepEqual(codes(S({ weeks: {} }), { firstWeek: 5 }), [], 'nor weeks that ran in Canvas');
  assert.deepEqual(codes(S({ weeks: null })), [], 'no practice record in this class yet: nothing is claimed');
  assert.deepEqual(codes(S({ lastActive: WEEK6 - 9.9 * DAY })), []); assert.deepEqual(codes(S({ lastActive: WEEK6 - 10 * DAY })), ['quiet']);
  assert.deepEqual(codes(S({ weeks: { 3: full, 4: full, 5: { n: 2, finished: false } } })), ['drop']); assert.deepEqual(codes(S({ weeks: { 3: full, 4: full, 5: { n: 3, finished: false } } })), []);
  assert.deepEqual(codes(S({ missing: ['Lab 2'], asked: 5 })), ['canvas', 'asked']);
});
const wk = (answered, right, o = {}) => ({ n: 4, finished: true, answered, right, ...o });
test('few first tries right: only with enough answers, over two weeks, and never from weeks before the account', () => {
  const c = (a, b, o) => codes(S({ weeks: { 3: full, 4: a, 5: b }, ...o }));
  assert.deepEqual(c(wk(5, 1), wk(5, 2)), ['firsttry']); assert.deepEqual(c(wk(5, 2), wk(5, 2)), [], '4 of 10 is not fewer than 40%');
  assert.deepEqual(c(wk(3, 0), wk(4, 0)), [], '7 answers say little'); assert.deepEqual(c(wk(8, 0), full), ['firsttry'], 'one week can be enough');
  assert.deepEqual(c(wk(8, 0), wk(3, 1), { since: 5 }), []); assert.deepEqual(c(full, full), [], 'a class without marking on the server');
  assert.equal(reasonsFor(S({ weeks: { 4: wk(5, 1), 5: wk(5, 2) } }), { week: 6, now: WEEK6 })[0].text, 'Got 3 of 10 questions right on the first try in weeks 4 and 5');
});
test('started in the last hours: from the first saved answer, up to the deadline and not after it', () => {
  const due = WEEK6 - 10 * 3600_000, c = (h, o = {}) => codes(S({ weeks: { 4: full, 5: { ...full, startedAt: due - h * 3600_000 } } }), { due, ...o });
  assert.deepEqual(c(2), ['lasthours']); assert.deepEqual(c(6), ['lasthours']); assert.deepEqual(c(6.1), []); assert.deepEqual(c(-1), [], 'after the deadline is something else');
  assert.deepEqual(c(2, { due: null }), [], 'no dates, no claim'); assert.deepEqual(codes(S(), { due }), [], 'never started');
});
test('late work is finished work: it earns no credit, but nobody is told it was not done', () => {
  const late = { judge: true, design: true, say: true, stretch: true, credited: false, late: true }; // as credit.js saves it
  assert.deepEqual(weekFrom(late), { n: 4, finished: true, credited: false });
  assert.deepEqual(codes(S({ weeks: { 3: full, 4: weekFrom(late), 5: weekFrom(late) } })), []);
  assert.deepEqual(weekFrom({ judge: true, credited: true }), { n: 1, finished: true, credited: true }, 'credited by the instructor');
  assert.deepEqual(weekFrom(undefined), { n: 0, finished: false, credited: false });
});
test('the words are facts: no score, risk, prediction or label', () => {
  const all = [S({ userId: null }), S({ weeks: { 4: none, 5: none }, lastActive: WEEK6 - 20 * DAY, missing: ['A', 'B', 'C', 'D'], asked: 6 }), S({ weeks: { 3: full, 4: full, 5: none } }), S({ weeks: { 4: wk(9, 1), 5: wk(9, 1, { startedAt: WEEK6 - 3600_000 }) } })].flatMap((s) => reasonsFor(s, { week: 6, now: WEEK6, due: WEEK6 }));
  assert.deepEqual([...new Set(all.map((r) => r.code))].sort(), [...RULES].sort());
  for (const r of all) assert.ok(!/risk|score|predict|likely|danger|weak|struggl|behind|poor|%/i.test(r.text), r.text);
  assert.ok(all.some((r) => r.text === '4 assignments missing in Canvas: A, B, C and more')); assert.ok(all.some((r) => r.text === 'Did not finish the weekly steps in weeks 4 and 5'));
});
const row = (id, code, o = {}) => ({ sisLoginId: id, userId: id, reasons: code ? [].concat(code).map((c) => ({ code: c, text: c })) : [], done: 0, waited: 0, recent: false, snoozed: false, ...o });
test('order: the rules in turn, then more reasons, then fewer steps; recent contacts last; three weeks of waiting first', () => {
  const ids = (l) => l.map((x) => x.sisLoginId);
  const people = [row('asked', 'asked'), row('drop', 'drop'), row('fine', null), row('late', 'twoweeks', { done: 5 }), row('nothing', 'twoweeks', { done: 0 }), row('two', ['twoweeks', 'asked'], { done: 7 }), row('new', 'noaccount'), row('talked', 'noaccount', { recent: true }), row('later', 'noaccount', { snoozed: true }), row('waited', 'asked', { waited: 3 })];
  assert.deepEqual(ids(pickList(people, 20).list), ['waited', 'new', 'two', 'nothing', 'late', 'drop', 'asked', 'talked']);
  const cut = pickList(people, 2); assert.deepEqual(ids(cut.list), ['waited', 'new']); assert.deepEqual(ids(cut.waiting), ['two', 'nothing', 'late', 'drop', 'asked'], 'someone just contacted is not waiting');
});
test('week after week, nobody who qualifies waits more than four weeks while four lists can hold everyone', () => {
  const lists = [], seen = new Map(), N = 48, size = 12;
  for (let w = 1; w <= 14; w++) {
    const all = Array.from({ length: N }, (_, i) => row('p' + i, i < 30 ? 'noaccount' : 'asked', { waited: waitedOf('p' + i, w, lists) }));
    const { list, waiting } = pickList(all, size, 'w' + w); lists.push({ week: w, list, waiting });
    for (const r of list) seen.set(r.sisLoginId, w);
    if (w >= 5) for (const s of all) assert.ok(w - (seen.get(s.sisLoginId) || 0) <= 5, `${s.sisLoginId} last listed in week ${seen.get(s.sisLoginId)}, now ${w}`);
  }
  assert.equal(waitedOf('x', 6, [{ week: 5, list: [], waiting: [{ sisLoginId: 'x' }] }, { week: 3, list: [], waiting: [{ sisLoginId: 'x' }] }]), 2, 'a week with no list neither counts nor resets');
});

// ---------- the list in a class ----------
test('a TA gets their own group, with reasons, and the list stays the same all week', async () => {
  const w = await world({ sizes: [5, 2], claimed: 4 }), [a, b] = w.tas;
  await w.steps('s1x0', [4, 4, 4, 0, 0]); await w.steps('s1x1', [4, 4, 4, 4, 1]); await w.steps('s2x0', [4, 4, 4, 0, 0]);
  await w.store.put('pulse', 'usr_s1x2:w5', { classId: w.cid, userId: 'usr_s1x2', week: 5, help: true });
  await w.store.put('canvasdata', w.cid + ':missing', { classId: w.cid, kind: 'missing', at: 'x', rows: [{ login: 's1x3', sisLoginId: 's1x3', week: 4, title: 'Lab 2' }] });
  const l = await w.list();
  assert.deepEqual([l.week, l.group, l.counts], [6, a.gid, { students: 5, listed: 5, contacted: 0, replied: 0 }]);
  assert.deepEqual(l.list.map((x) => [x.login, x.code]), [['s1x4', 'noaccount'], ['s1x0', 'twoweeks'], ['s1x1', 'drop'], ['s1x3', 'canvas'], ['s1x2', 'asked']]);
  assert.deepEqual([l.list[0].name, l.list[0].email, l.list[0].userId], ['Stu1x4 Last', 's1x4@example.edu', null]);
  assert.deepEqual((await w.list(b.c)).list.map((x) => x.login), ['s2x0']);
  await w.steps('s1x0', [4, 4, 4, 4, 4]); time += 3 * DAY;
  assert.deepEqual(logins(await w.list()), logins(l)); assert.equal((await w.store.find('contactlists')).length, 2);
  // not this group, by any route, and each refusal is logged
  assert.equal((await a.c.get('/class/contacts?group=' + b.gid)).status, 404);
  for (const [p, body] of [['/class/contacts/log', { login: 's2x0', how: 'Email' }], ['/class/contacts/row', { login: 's2x0', do: 'add' }], ['/class/contacts/log', { login: 'nobody', how: 'Email' }]]) assert.equal((await a.c.post(p, body)).status, 404);
  assert.equal((await a.c.get('/class/contacts/overview')).status, 403);
  const no = (await w.store.find('accesslog')).filter((x) => x.staffId === a.id && !x.allowed); assert.equal(no.length, 5);
  // someone who moves to another TA goes with their history
  const id = (await a.c.post('/class/contacts/log', { login: 's1x1', how: 'Email', note: 'Wrote on Monday.' })).data.id;
  await w.prof.post('/class/groups/move', { login: 's1x1', groupId: b.gid });
  assert.ok(!logins(await w.list()).includes('s1x1')); assert.equal((await a.c.post(`/class/contacts/${id}/update`, { replied: true })).status, 404);
  await b.c.post('/class/contacts/row', { login: 's1x1', do: 'add' });
  assert.equal((await w.list(b.c)).list.find((x) => x.login === 's1x1').contacts[0].note, 'Wrote on Monday.');
});
test('missing work that arrives after Monday joins this week\'s lists, and nothing a TA did is lost', async () => {
  const w = await world({ sizes: [9, 2], features: { contactSize: 5 } }), [a] = w.tas;
  for (const k of [0, 1, 2]) await w.steps(`s1x${k}`, [4, 4, 4, 0, 0]);
  const gb = 'Student,ID,SIS User ID,SIS Login ID,Section,Week 5 lab (71)\n' + Object.keys(w.st).map((l, i) => `${l},${i + 1},,${l},001,\n`).join('');
  assert.equal((await w.prof.post('/canvas-files/gradebook', { text: gb, apply: true })).data.saved, true);
  const first = await w.list(); assert.equal(first.list.length, 3);
  const [x, y, z] = logins(first);
  await a.c.post('/class/contacts/log', { login: x, how: 'Email', note: 'Wrote on Monday.' });
  await a.c.post('/class/contacts/row', { login: y, do: 'snooze', weeks: 2 });
  await a.c.post('/class/contacts/row', { login: z, do: 'remove', reason: 'Not needed' });
  await a.c.post('/class/contacts/row', { login: 's1x8', do: 'add' });
  time += DAY;
  const send = (...who) => w.prof.post('/canvas-files/missing', { text: 'login,Assignment\n' + who.map((l) => l + ',Week 5 lab (71)\n').join(''), apply: true });
  const r = await send(x, 's1x3', 's1x4', 's1x5', 's2x0');
  assert.deepEqual(r.data.lists, { added: 3, updated: 1 });
  const l = await w.list(), row = (k) => l.list.find((q) => q.login === k);
  assert.deepEqual(logins(l).slice(0, 4), [x, y, z, 's1x8'], 'the rows that were there keep their place');
  assert.equal(l.list.length, 6, 'five from the rules, and one a TA added by hand');
  assert.deepEqual([row(x).reasons.length, /1 assignment missing in Canvas: Week 5 lab/.test(row(x).reasons[1]), row(x).contacts[0].note], [2, true, 'Wrote on Monday.']);
  assert.ok(row(y).snoozeUntil && row(z).removed.reason === 'Not needed');
  const doc = await w.store.get('contactlists', `${a.gid}:w6`); assert.equal(doc.waiting.length, 1, 'no room: this student waits');
  assert.deepEqual(logins(await w.list(w.tas[1].c)), ['s2x0']);
  // the same file again changes nothing; a newer one without them says so, and nobody is taken off
  assert.deepEqual((await send(x, 's1x3', 's1x4', 's1x5', 's2x0')).data.lists, { added: 0, updated: 0 });
  await send('s1x3');
  const after = await w.list(); assert.equal(after.list.length, 6);
  assert.match(after.list.find((q) => q.login === x).reasons[1], /newest file shows none/);
  // before any list exists nothing is made early
  time += 7 * DAY; assert.deepEqual((await send('s1x3')).data.lists, { added: 0, updated: 0 });
  assert.equal(await w.store.get('contactlists', `${a.gid}:w7`), null);
  assert.ok(logins(await w.list()).includes('s1x3'));
});

test('recording: contact, reply, outcome, note, undo, snooze, remove, put back and add', async () => {

  const w = await world({ sizes: [4], claimed: 3 }), t = w.tas[0].c, at = async (login) => (await w.list()).list.find((x) => x.login === login);
  await w.steps('s1x0', [4, 4, 4, 0, 0]);
  assert.deepEqual(logins(await w.list()), ['s1x3', 's1x0']);
  const log = (login, how) => t.post('/class/contacts/log', { login, how });
  assert.equal((await log('s1x0', 'Carrier pigeon')).status, 400);
  const [one, two] = await Promise.all([log('s1x0', 'Email'), log('s1x0', 'Email')]); assert.equal(one.data.id, two.data.id, 'a double click is one contact');
  const up = (b) => t.post(`/class/contacts/${one.data.id}/update`, b);
  assert.equal((await up({ outcome: 'Hopeless' })).status, 400);
  await up({ replied: true }); await up({ outcome: 'Has a plan', note: 'x'.repeat(400) });
  const c = (await at('s1x0')).contacts[0]; assert.deepEqual([c.how, !!c.repliedAt, c.outcome, c.note.length, c.by, c.mine], ['Email', true, 'Has a plan', 280, 'Tia 1', true]);
  assert.deepEqual((await w.list()).counts, { students: 4, listed: 2, contacted: 1, replied: 1 });
  // a student with no account can be recorded too, and the log says so without a name
  assert.equal((await log('s1x3', 'In person')).status, 201);
  const row = (await w.store.find('accesslog')).filter((x) => x.action === 'record contact').pop(); assert.deepEqual([row.studentId, row.noAccount, row.allowed], [null, true, true]);
  assert.equal((await t.post(`/class/contacts/${one.data.id}/undo`)).status, 200); assert.equal((await at('s1x0')).contacts.length, 0);
  const change = (login, b) => t.post('/class/contacts/row', { login, ...b });
  assert.equal((await change('s1x0', { do: 'remove', reason: 'He is lazy' })).status, 400);
  await change('s1x0', { do: 'remove', reason: 'Already in touch' }); assert.equal((await at('s1x0')).removed.reason, 'Already in touch'); assert.equal((await w.list()).counts.listed, 1);
  await change('s1x0', { do: 'restore' }); assert.equal((await at('s1x0')).removed, null);
  assert.equal((await change('s1x0', { do: 'snooze', weeks: 9 })).status, 400);
  await change('s1x0', { do: 'snooze', weeks: 2 }); assert.equal((await at('s1x0')).snoozeUntil, '2027-03-01');
  assert.equal((await change('s1x1', { do: 'remove', reason: 'Not needed' })).status, 404);
  await change('s1x1', { do: 'add' }); assert.equal((await at('s1x1')).added, 'Tia 1');
  // next week: the snoozed student stays off, the one contacted a week ago is still last
  time += 7 * DAY; await w.steps('s1x2', [4, 4, 4, 4, 0, 0]); await w.steps('s1x1', [4, 4, 4, 4, 4, 4]);
  assert.deepEqual(logins(await w.list()), ['s1x2', 's1x3']);
  time += 7 * DAY; assert.ok(logins(await w.list()).includes('s1x0'), 'back after the snooze');
});
// ---------- whose words they are ----------
/** Group 1 covered by TA b, with one contact by TA a on s1x0. A third TA has another group. */
async function covered() {
  const w = await world({ sizes: [2, 1, 1] }), [a, b, c] = w.tas;
  await w.steps('s1x0', [4, 4, 4, 0, 0]); await w.list();
  await w.prof.post(`/class/groups/${a.gid}/cover`, { taId: b.id, from: '2027-02-15', until: '2027-02-21' });
  const { id } = (await a.c.post('/class/contacts/log', { login: 's1x0', how: 'Email', note: 'Wrote on Monday.' })).data;
  const up = (who, body) => who.post(`/class/contacts/${id}/update`, body), saved = () => w.store.get('contacts', id);
  const shown = async (who = a.c) => (await w.list(who, a.gid)).list.find((x) => x.login === 's1x0').contacts.find((x) => x.id === id);
  return { ...w, a, b, c, id, up, saved, shown };
}
test('a note and how the contact was made belong to the author: the author may change both', async () => {
  const w = await covered();
  assert.equal((await w.up(w.a.c, { note: 'Wrote on Monday, twice.', how: 'In person' })).status, 200);
  const s = await w.saved(); assert.deepEqual([s.note, s.how, s.updatedBy], ['Wrote on Monday, twice.', 'In person', w.a.id]);
  assert.equal((await w.up(w.a.c, { how: 'Carrier pigeon' })).status, 400);
  assert.deepEqual((await w.shown()).edits, [], 'their own edits are not shown as somebody else\'s');
});
test('a cover TA records the reply and outcome but cannot touch the note, and a mixed request saves nothing', async () => {
  const w = await covered(), before = await w.saved();
  for (const body of [{ note: 'Changed' }, { note: '' }, { how: 'In person' }, { note: 'Changed', outcome: 'Has a plan' }, { how: 'In person', replied: true, outcome: 'Has a plan' }]) {
    assert.equal((await w.up(w.b.c, body)).status, 403, JSON.stringify(body)); assert.deepEqual(await w.saved(), before);
  }
  assert.equal((await w.b.c.post(`/class/contacts/${w.id}/undo`)).status, 403);
  await w.up(w.a.c, { outcome: 'No reply yet' });
  assert.equal((await w.up(w.b.c, { replied: true, outcome: 'Has a plan' })).status, 200);
  const s = await w.saved(); assert.deepEqual([s.note, s.outcome, !!s.repliedAt, s.updatedBy, !!s.updatedAt, s.taId], ['Wrote on Monday.', 'Has a plan', true, w.b.id, true, w.a.id]);
  assert.deepEqual((await w.shown()).edits.map((e) => [e.field, e.from, e.by]), [['repliedAt', null, 'Tia 2'], ['outcome', 'No reply yet', 'Tia 2']]);
  const n = s.changes.length; await w.up(w.b.c, { outcome: 'Has a plan', replied: true }); assert.equal((await w.saved()).changes.length, n, 'the same value again is not a change');
  // their own words go in their own contact
  assert.equal((await w.b.c.post('/class/contacts/log', { login: 's1x0', how: 'Email', note: 'Covering this week.' })).status, 201);
  assert.deepEqual((await w.list()).list[0].contacts.map((x) => [x.by, x.note]).sort(), [['Tia 1', 'Wrote on Monday.'], ['Tia 2', 'Covering this week.']]);
});
test('faculty may change a note: the author\'s own text is kept and the edit is shown', async () => {
  const w = await covered();
  await w.up(w.a.c, { note: 'Wrote on Monday, by email.' });
  assert.equal((await w.up(w.prof, { note: 'Shortened.' })).status, 200); await w.up(w.prof, { note: 'Shortened again.' });
  const s = await w.saved(); assert.deepEqual([s.note, s.originalNote, s.taId], ['Shortened again.', 'Wrote on Monday, by email.', w.a.id]);
  const x = await w.shown(); assert.equal(x.originalNote, 'Wrote on Monday, by email.'); assert.deepEqual(x.edits.map((e) => [e.field, e.from, e.by]), [['note', 'Wrote on Monday, by email.', 'Prof Contact'], ['note', 'Shortened.', 'Prof Contact']]);
});
test('after a group move the author is out of scope and the new TA is not the author; another group\'s TA sees nothing', async () => {
  const w = await covered(), all = [{ note: 'Changed' }, { outcome: 'Has a plan' }];
  for (const body of all) assert.equal((await w.up(w.c.c, body)).status, 404);
  assert.equal((await w.c.c.post(`/class/contacts/${w.id}/undo`)).status, 404);
  await w.prof.post('/class/groups/move', { login: 's1x0', groupId: w.c.gid });
  for (const body of all) assert.equal((await w.up(w.a.c, body)).status, 404);
  assert.equal((await w.a.c.post(`/class/contacts/${w.id}/undo`)).status, 404);
  assert.equal((await w.up(w.c.c, { note: 'Changed' })).status, 403); assert.equal((await w.up(w.c.c, { outcome: 'Has a plan' })).status, 200);
  assert.equal((await w.saved()).note, 'Wrote on Monday.');
});
test('faculty undoing a contact keeps it as withdrawn: out of the counts, seen by its author and faculty only', async () => {
  const w = await covered(), undo = (who, id = w.id) => who.post(`/class/contacts/${id}/undo`), row = async (who) => (await w.list(who, w.a.gid)).list.find((x) => x.login === 's1x0');
  assert.equal((await undo(w.prof)).status, 200); assert.equal((await undo(w.prof)).status, 200, 'safe to repeat');
  const s = await w.saved(); assert.deepEqual([s.note, s.withdrawn.by, !!s.withdrawn.at], ['Wrote on Monday.', s.updatedBy, true]);
  assert.deepEqual((await w.list(w.a.c, w.a.gid)).counts, { students: 2, listed: 1, contacted: 0, replied: 0 }); assert.equal((await w.prof.get('/class/contacts/overview')).data.groups[0].contacted, 0);
  for (const who of [w.a.c, w.prof]) { const r = await row(who); assert.equal(r.contacts.length, 0); assert.deepEqual(r.withdrawn.map((x) => [x.note, x.withdrawn.by]), [['Wrote on Monday.', 'Prof Contact']]); }
  const cover = await row(w.b.c); assert.deepEqual([cover.contacts, cover.withdrawn], [[], []]);
  assert.equal((await w.up(w.b.c, { outcome: 'Has a plan' })).status, 404, 'not there for anyone else'); assert.equal((await w.up(w.a.c, { note: 'Again' })).status, 409);
  assert.equal((await w.prof.get('/class/export.json')).data.contacts[0].note, 'Wrote on Monday.');
  const again = await w.a.c.post('/class/contacts/log', { login: 's1x0', how: 'Email' }); assert.notEqual(again.data.id, w.id, 'a withdrawn contact is not the same contact');
  time += 7 * DAY; assert.ok((await w.list(w.a.c, w.a.gid)).list.length); // still builds
  assert.equal((await w.prof.post('/students/usr_s1x0/delete', { confirm: 's1x0@example.edu' })).status, 200); assert.equal((await w.store.find('contacts')).length, 0);
});
test('a TA deletes their own contact while it is fresh and nobody else has touched it; later it is withdrawn', async () => {
  const w = await covered(), undo = () => w.a.c.post(`/class/contacts/${w.id}/undo`);
  assert.equal((await undo()).status, 200); assert.equal(await w.saved(), null);
  const v = await covered(); await v.up(v.b.c, { replied: true }); await v.a.c.post(`/class/contacts/${v.id}/undo`); assert.ok((await v.saved()).withdrawn, 'someone else recorded the reply on it');
  const x = await covered(); time += 2 * DAY; await x.a.c.post(`/class/contacts/${x.id}/undo`); assert.ok((await x.saved()).withdrawn, 'two days old');
});
test('a refused change to someone else\'s contact is logged as refused, never as an opening', async () => {
  const w = await covered(), log = async (action) => (await w.store.find('accesslog')).filter((r) => r.action === action).map((r) => [r.staffId, r.allowed, r.why ?? null, r.studentId]);
  await w.up(w.b.c, { note: 'x' }); await w.b.c.post(`/class/contacts/${w.id}/undo`);
  assert.deepEqual(await log('update contact'), [[w.b.id, false, 'rule', 'usr_s1x0']]); assert.deepEqual(await log('undo contact'), [[w.b.id, false, 'rule', 'usr_s1x0']]);
  await w.up(w.b.c, { outcome: 'Has a plan' }); assert.deepEqual((await log('update contact'))[1], [w.b.id, true, null, 'usr_s1x0']);
});
test('a list row is shared by the group\'s TAs, so each change keeps who made it and what was there before', async () => {
  const w = await covered(), change = (who, b) => who.post('/class/contacts/row', { login: 's1x0', ...b }), row = async () => (await w.list()).list.find((x) => x.login === 's1x0');
  await change(w.a.c, { do: 'remove', reason: 'Already in touch' });
  await change(w.b.c, { do: 'snooze', weeks: 1 });
  const r = await row(); assert.equal(r.removed, null); assert.deepEqual(r.edits.map((e) => [e.field, e.by]), [['removed', 'Tia 1'], ['removed', 'Tia 2'], ['snoozeUntil', 'Tia 2']]);
  assert.equal(r.edits[1].from.reason, 'Already in touch');
  await change(w.b.c, { do: 'restore' }); await change(w.b.c, { do: 'restore' }); assert.equal((await row()).edits.length, 4);
  assert.equal((await change(w.c.c, { do: 'restore' })).status, 404);
});
test('cover: the covering TA can use the list for those days; an untrained TA gets nothing', async () => {
  const w = await world(), [a, b] = w.tas;
  await w.prof.post(`/class/groups/${a.gid}/cover`, { taId: b.id, from: '2027-02-15', until: '2027-02-16' });
  assert.deepEqual((await w.list(b.c)).groups.map((g) => g.id), [a.gid, b.gid]);
  time += 3 * DAY; assert.deepEqual((await w.list(b.c)).groups.map((g) => g.id), [b.gid]);
  await w.prof.post(`/class/staff/${a.id}/training`, { date: null }); assert.equal((await a.c.get('/class/contacts')).status, 403);
});
test('lists wait for TA groups and for the first Studio week', async () => {
  const w = await world({ features: { firstWeek: 7 } });
  const l = await w.list(); assert.deepEqual([l.on, l.open, l.firstWeek, l.list], [true, false, 7, undefined]);
  assert.equal((await w.tas[0].c.post('/class/contacts/log', { login: 's1x0', how: 'Email' })).status, 409); assert.deepEqual(await w.cron(), { sent: 0 });
  await w.prof.post('/class/features', { groups: false }); assert.deepEqual(await w.list(), { on: false });
  assert.equal((await w.store.find('contactlists')).length, 0);
});

// ---------- students ----------
test('students see none of it: not on their page, in their notes or in their download; the class export has it', async () => {
  const w = await world({ sizes: [2] }), t = w.tas[0].c;
  await w.steps('s1x0', [4, 4, 4, 0, 0]); await w.list();
  await t.post('/class/contacts/log', { login: 's1x0', how: 'Email', note: 'SECRETNOTE' });
  const s = await w.signIn('s1x0');
  for (const p of ['page', '/me/export', '/me/notes', '/session']) { const r = await s.get(p); assert.equal(r.status, 200, p); assert.ok(!/SECRETNOTE|Did not finish|contactlists|"contacts"/.test(r.text), p); }
  for (const p of ['/class/contacts', '/class/contacts/overview']) assert.equal((await s.get(p)).status, 403);
  const all = (await w.prof.get('/class/export.json')).data; assert.equal(all.contacts[0].note, 'SECRETNOTE'); assert.equal(all.contactlists.length, 1);
});
test('deleting an account removes the contacts and every row about the student', async () => {
  const w = await world({ sizes: [3] });
  for (const k of ['s1x0', 's1x1']) await w.steps(k, [4, 4, 4, 0, 0]);
  await w.list(); for (const k of ['s1x0', 's1x1']) await w.tas[0].c.post('/class/contacts/log', { login: k, how: 'Email' });
  const [doc] = await w.store.find('contactlists'); await w.store.put('contactlists', 'old', { ...doc, week: 4, list: [], waiting: [{ sisLoginId: 's1x0', userId: 'usr_s1x0' }] });
  assert.equal((await w.prof.post('/students/usr_s1x0/delete', { confirm: 's1x0@example.edu' })).status, 200);
  const left = JSON.stringify([await w.store.find('contacts'), await w.store.find('contactlists')]);
  assert.ok(!left.includes('s1x0')); assert.ok(left.includes('s1x1'));
});

// ---------- reminders ----------
test('Monday: one note per TA; Thursday: a note only when nothing is recorded; choices and quiet weeks respected', async () => {
  const w = await world({ sizes: [2, 2, 2] }), [a, b, c] = w.tas, bell = async (t) => (await w.store.find('notes', { userId: t.id })).map((n) => n.template);
  await w.steps('s1x0', [4, 4, 4, 0, 0]); await w.steps('s2x0', [4, 4, 4, 0, 0]); // nobody in group 3 needs a hand
  time = Date.parse('2027-02-15T12:30:00Z'); assert.equal((await w.cron()).sent, 0, '7:30 in the morning');
  time = WEEK6; assert.equal((await w.cron()).sent, 2); assert.equal((await w.cron()).sent, 0, 'once');
  time += DAY; assert.equal((await w.cron()).sent, 0);
  const [n] = await w.store.find('notes', { userId: a.id }); assert.ok(!/Stu\d+x|s1x0/.test(JSON.stringify(n)), 'no student name in a note'); assert.deepEqual(n.view, { view: 'contacts' });
  await a.c.post('/class/contacts/log', { login: 's1x0', how: 'Email' });
  time = WEEK6 + 3 * DAY; assert.equal((await w.cron()).sent, 1);
  assert.deepEqual([await bell(a), await bell(b), await bell(c)], [['contactlist'], ['contactlist', 'contactnudge'], []]);
  await b.c.post('/me/notify-prefs', { mute: ['staff', 'reminders'] });
  time = WEEK6 + 7 * DAY; await w.cron(); assert.equal((await bell(b)).length, 2, 'turned off');
  time = Date.parse('2027-01-04T15:00:00Z'); assert.equal((await w.cron()).sent, 0, 'before the term');
});

// ---------- the instructor's view ----------
test('the overview is counts in group order; small groups have no percentage', async () => {
  const w = await world({ sizes: [12, 3] }), [a, b] = w.tas;
  for (const k of [0, 1, 2]) await w.steps('s1x' + k, [4, 4, 4, 0, 0]); await w.steps('s2x0', [4, 4, 4, 0, 0]);
  await w.store.put('progress', 'usr_s1x3', { classId: w.cid, userId: 'usr_s1x3', items: {}, weeks: { 5: done(4, false) } }); // late: not counted as credited
  await w.list(); const { id } = (await a.c.post('/class/contacts/log', { login: 's1x0', how: 'Email' })).data; await a.c.post(`/class/contacts/${id}/update`, { replied: true }); await b.c.post('/class/contacts/log', { login: 's2x1', how: 'In person' });
  const o = (await w.prof.get('/class/contacts/overview')).data;
  assert.equal(o.lastWeek, 5); const none0 = { asked: 0, waiting: 0, replyDays: null, markDays: null, marked: 0, toMark: 5 };
  assert.deepEqual(o.groups, [
    { id: a.gid, name: 'Group 1', ta: 'Tia 1', students: 12, listed: 3, contacted: 1, replied: 1, credited: 8, creditedPct: 67, ...none0 },
    { id: b.gid, name: 'Group 2', ta: 'Tia 2', students: 3, listed: 1, contacted: 1, replied: 0, credited: 2, creditedPct: null, ...none0 },
  ]);
  assert.deepEqual(logins(await w.list(w.prof, b.gid)), ['s2x0'], 'faculty can open any group');
});

test('how long things take: a request to its answer, and the due date to the tick; a middle value needs three', async () => {
  const w = await world({ sizes: [5, 2] }), [a, b] = w.tas, over = async () => (await w.prof.get('/class/contacts/overview')).data.groups;
  const ask = (login, days, help = true) => w.store.put('pulse', `usr_${login}:w5:contact`, { classId: w.cid, userId: 'usr_' + login, week: 5, help, at: new Date(time - days * DAY).toISOString() });
  await ask('s1x0', 1); await ask('s1x1', 2); await ask('s1x2', 4); await ask('s1x3', 3); await ask('s1x4', 3, false);
  await w.store.put('contacts', 'con_old', { classId: w.cid, sisLoginId: 's1x3', userId: 'usr_s1x3', groupId: a.gid, taId: a.id, week: 5, contactedAt: new Date(time - 9 * DAY).toISOString(), how: 'Email' });
  for (const l of ['s1x0', 's1x1']) await a.c.post('/class/contacts/log', { login: l, how: 'Email' });
  assert.deepEqual([(await over())[0].asked, (await over())[0].waiting, (await over())[0].replyDays], [4, 2, null], 'an earlier contact is not an answer');
  await a.c.post('/class/contacts/log', { login: 's1x2', how: 'Email' });
  assert.deepEqual([(await over())[0].waiting, (await over())[0].replyDays], [1, 2]);
  // marking
  const m = (g, week, on = true, c = a.c) => c.post('/class/contacts/marked', { group: g, week, on });
  assert.deepEqual((await w.list()).marking, [1, 2, 3, 4, 5].map((week) => ({ week, at: null })));
  for (const n of [3, 4, 5]) assert.equal((await m(a.gid, n)).status, 200);
  const g = (await over())[0]; assert.deepEqual([g.marked, g.toMark], [3, 5]); assert.ok(g.markDays > 7 && g.markDays < 8, 'week 4, the middle one: ' + g.markDays);
  const first = (await w.list()).marking[4].at; time += DAY; await m(a.gid, 5); assert.equal((await w.list()).marking[4].at, first, 'a second tick keeps the first time'); time -= DAY;
  await m(a.gid, 5, false); assert.equal((await over())[0].marked, 2); assert.equal((await over())[0].markDays, null);
  assert.equal((await m(a.gid, 6)).status, 400, 'this week is still open'); assert.equal((await m(a.gid, '5')).status, 400); assert.equal((await m(b.gid, 5)).status, 404, 'another group'); assert.equal((await m('grp_none', 5, true, w.prof)).status, 404);
  assert.equal((await (await w.signIn('s1x0')).post('/class/contacts/marked', { group: a.gid, week: 5, on: true })).status, 403);
  // a class that grades here: from hand-in to review
  await w.store.put('classes', w.cid, { ...(await w.store.get('classes', w.cid)), features: { ...(await w.store.get('classes', w.cid)).features, gradebook: 'studio' } });
  for (const [i, d] of [1, 2, 6].entries()) await w.store.put('subs', 'sub' + i, { classId: w.cid, userId: 'usr_s1x' + i, week: 5, submittedAt: new Date(time - 7 * DAY).toISOString(), reviewedAt: new Date(time - (7 - d) * DAY).toISOString() });
  await w.store.put('subs', 'again', { classId: w.cid, userId: 'usr_s1x3', week: 5, submittedAt: new Date(time - DAY).toISOString(), reviewedAt: new Date(time - 3 * DAY).toISOString() });
  const s = (await over())[0]; assert.deepEqual([s.markDays, s.marked, s.toMark], [2, 3, undefined], 'work handed in again after its review is waiting, not marked'); assert.equal((await w.list()).marking, null);
});

// ---------- the real size ----------
test('650 students and 5 TAs: a fixed number of reads, however many students', async () => {
  const count = async (per) => {
    const w = await world({ sizes: Array(5).fill(per), claimed: per - 5 }); w.calls.n = 0;
    assert.equal((await w.list()).list.length, Math.min(12, 5)); const built = w.calls.n; w.calls.n = 0; await w.list(); const again = w.calls.n; w.calls.n = 0; await w.prof.get('/class/contacts/overview');
    return [built, again, w.calls.n];
  };
  const small = await count(10), big = await count(130);
  assert.deepEqual(big, small); assert.ok(big[0] <= 40 && big[1] <= 16 && big[2] <= 16, String(big));
});
test('650 students on SQLite: building all five lists is quick', async () => {
  const base = await createSqliteDocStore(path.join(site, 'big.db')), w = await world({ sizes: Array(5).fill(130), base });
  for (let i = 0; i < 40; i++) await w.steps('s1x' + i, [4, 4, 4, 0, 0]);
  const t = Date.now(); assert.equal((await w.list()).list.length, 12); const ms = Date.now() - t;
  assert.ok(ms < 3000, ms + ' ms'); assert.equal((await base.find('contactlists')).length, 5); await base.close();
});

// ---------- an email someone else took ----------
test('freeing an email: the real student can use their link, the other account keeps its work, and matching undoes it', async () => {
  const w = await world({ sizes: [2], claimed: 1 });
  const fake = { classId: w.cid, role: 'student', name: 'Someone', email: 's1x1@example.edu', section: '001', createdAt: '2027-01-12T15:00:00Z' };
  await w.store.put('users', 'usr_fake', fake); await w.store.put('emails', fake.email, { userId: 'usr_fake' }); await w.store.put('state', 'usr_fake:studio', { userId: 'usr_fake', classId: w.cid, data: { kept: 1 } }); await w.store.put('sessions', 'sess', { userId: 'usr_fake', exp: time * 2 });
  const token = parseCsv((await w.prof.post('/class/roster/links', { who: 's1x1' })).text)[1][4].split('#')[1], claim = () => w.client().post('/claim/use', { token, netid: 's1x1', password: PW, consent: true });
  assert.equal((await claim()).status, 409);
  const free = (c, userId, confirm = 's1x1@example.edu') => c.post('/class/roster/free-email', { userId, confirm });
  assert.equal((await free(w.tas[0].c, 'usr_fake')).status, 403); assert.equal((await free(w.prof, 'usr_fake', 'old@example.edu')).status, 400);
  assert.equal((await free(w.prof, 'usr_s1x0', 's1x0@example.edu')).status, 409, 'not for a matched account');
  assert.equal((await free(w.prof, 'usr_fake')).status, 200); assert.equal((await free(w.prof, 'usr_fake')).status, 200, 'safe to repeat');
  const u = await w.store.get('users', 'usr_fake'); assert.deepEqual([u.disabled, u.email.includes('s1x1')], [true, false]);
  assert.ok(await w.store.get('state', 'usr_fake:studio')); assert.equal(await w.store.get('sessions', 'sess'), null);
  assert.ok((await w.store.find('accesslog')).some((x) => x.action === 'free email' && x.allowed && x.studentId === 'usr_fake'));
  const seen = (await w.prof.get('/class/roster')).data.unmatched[0]; assert.deepEqual([seen.freed, seen.email], [true, null]);
  assert.equal((await claim()).status, 201);
  assert.equal((await w.prof.post('/class/roster/match', { login: 's1x1', userId: 'usr_fake' })).status, 409);
  // freed by mistake: the account was theirs after all
  const v = await world({ sizes: [2], claimed: 1 }); await v.store.put('users', 'usr_fake', { ...fake, classId: v.cid }); await v.store.put('emails', fake.email, { userId: 'usr_fake' });
  await free(v.prof, 'usr_fake'); assert.equal((await v.prof.post('/class/roster/match', { login: 's1x1', userId: 'usr_fake' })).status, 200);
  const back = await v.store.get('users', 'usr_fake'); assert.deepEqual([back.email, back.disabled, back.sisLoginId, back.emailFreedAt], ['s1x1@example.edu', false, 's1x1', undefined]);
});
