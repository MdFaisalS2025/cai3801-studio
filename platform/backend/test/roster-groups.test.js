// The class roster, account links, TA groups, the one access rule and the access log.
// Fictional people, made-up logins and @example.edu emails.
import '../scripts/account-fetch.mjs';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createMemoryDocStore, createSqliteDocStore } from '../classroom/store.js';
import { createClassroomApp } from '../classroom/app.js';
import { NEW_CLASS } from '../classroom/settings.js';
import { parseCsv, readGradebook, readComfort, guessSection } from '../classroom/roster.js';
import { suggestQuotas, quotaProblems, assignGroups, placeLate, rng } from '../classroom/groups.js';
import { coverActive, dayStart, LOG_WINDOW } from '../classroom/scope.js';

const site = fs.mkdtempSync(path.join(os.tmpdir(), 'cls-rg-'));
fs.writeFileSync(path.join(site, 'studio.html'), '<!doctype html><html><head><title>S</title></head><body>studio</body></html>');
fs.writeFileSync(path.join(site, 'login.html'), '<!doctype html><title>login</title>');
const PW = 'pw-' + Math.random().toString(36).slice(2, 12) + '-long';
const SETUP = 'roster-setup';
let time = Date.parse('2027-02-01T15:00:00Z');
const open = [];
after(() => open.forEach((s) => s.close()));

async function world(o = {}) {
  const store = o.store || createMemoryDocStore();
  const faults = { coll: null };
  const db = { ...store, create: async (c, i, d) => { if (faults.coll === c) throw new Error('disk full'); return store.create(c, i, d); }, put: async (c, i, d) => { if (faults.coll === c) throw new Error('disk full'); return store.put(c, i, d); } };
  const app = createClassroomApp({ store: db, llm: null, env: { COOKIE_SECURE: 'off', NODE_ENV: 'test', STUDENT_EMAIL_DOMAIN: 'example.edu', ...o.env }, siteDir: site, setupToken: SETUP, logger: { error() {} }, clock: () => time, ...(o.legacy ? {} : { newClass: NEW_CLASS }) });
  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  open.push(server);
  const base = `http://127.0.0.1:${server.address().port}`;
  const client = () => {
    let cookie = '';
    const call = async (method, p, body) => {
      const headers = { ...(body ? { 'content-type': 'application/json' } : {}), ...(method !== 'GET' ? { 'x-cai-csrf': '1' } : {}), ...(cookie ? { cookie } : {}) };
      const r = await fetch(base + (p.startsWith('/') && !p.startsWith('/page') ? '/api/c' + p : '/'), { method, headers, body: body ? JSON.stringify(body) : undefined, redirect: 'manual' });
      const m = /cai_s=([^;]*)/.exec(r.headers.get('set-cookie') || ''); if (m) cookie = m[1] ? `cai_s=${m[1]}` : '';
      const text = await r.text();
      let data = text; try { data = JSON.parse(text); } catch { /* csv or a page */ }
      return { status: r.status, data, text };
    };
    return { get: (p) => call('GET', p), post: (p, b) => call('POST', p, b || {}), call };
  };
  const prof = client();
  const made = await prof.post('/setup', { setupToken: SETUP, email: 'prof@example.edu', name: 'Prof Roster', password: PW, sections: ['001'] });
  assert.equal(made.status, 201, made.text);
  const cid = made.data.class.id;
  const addTa = async (n, extra = { all: true }) => {
    const c = client(), inv = await prof.post('/class/ta-invite', extra);
    const r = await c.post('/link/use', { token: inv.data.link.split('#')[1], name: `Tia Number${n}`, email: `tia${n}@example.edu`, password: PW });
    assert.equal(r.status, 200, r.text);
    return { c, id: r.data.user.id };
  };
  const importRoster = async (text, map) => { const p = await prof.post('/class/roster/preview', { text, map }); assert.equal(p.status, 200, p.text); const r = await prof.post('/class/roster/import', { text, map, stamp: p.data.stamp }); assert.equal(r.status, 200, r.text); return { p: p.data, r: r.data }; };
  const links = async (who) => { const r = await prof.post('/class/roster/links', { who }); return { ...r, by: Object.fromEntries(parseCsv(r.text).slice(1).map((x) => [x[2].split('@')[0], x[4]?.split('#')[1]])) }; };
  const claim = async (token, netid, extra = {}) => { const c = client(), r = await c.post('/claim/use', { token, netid, password: PW, consent: true, ...extra }); return { c, ...r, id: r.data.user?.id }; };
  return { app, store, db, faults, base, client, prof, cid, code: made.data.class.joinCode, addTa, importRoster, links, claim, log: () => store.find('accesslog') };
}
const HEAD = 'Student,ID,SIS User ID,SIS Login ID,Section,Quiz 1 (101),Final Score\r\n    Points Possible,,,,,10,(read only)\r\n';
const line = (login, name, section, id = '9') => `"${name}",${id},U${id},${login},${section},7.77,88.88\r\n`;
const gradebook = (rows) => '\uFEFF' + HEAD + rows.map((r) => line(...r)).join('') + '"Student, Test",999,,,CAI3801.001S27,,\r\n';
/** Group two TAs over four students, two per section, with groups on and both TAs trained. */
async function twoGroups(o) {
  const w = await world(o), a = await w.addTa(1), b = await w.addTa(2);
  await w.importRoster(gradebook([['ann', 'Ames, Ann', 'CAI3801.001S27', 1], ['bob', 'Boyd, Bob', 'CAI3801.001S27', 2], ['cat', 'Cole, Cat', 'CAI3801.002S27', 3], ['dan', 'Dunn, Dan', 'CAI3801.002S27', 4]]));
  const { by } = await w.links('all'), S = {};
  for (const k of ['ann', 'bob', 'cat', 'dan']) { S[k] = await w.claim(by[k], k); assert.equal(S[k].status, 201, S[k].text); }
  const quotas = { '001': { [a.id]: 2, [b.id]: 0 }, '002': { [a.id]: 0, [b.id]: 2 } };
  const p = await w.prof.post('/class/groups/preview', { quotas });
  assert.equal((await w.prof.post('/class/groups/save', { quotas, seed: p.data.seed, stamp: p.data.stamp })).status, 200);
  for (const t of [a, b]) assert.equal((await w.prof.post(`/class/staff/${t.id}/training`, { date: '2027-01-05' })).status, 200);
  await w.prof.post('/class/groups/fix', {});
  const on = await w.prof.post('/class/features', { groups: true, gradebook: 'studio' }); // work is handed in here, so there is something to protect
  assert.equal(on.status, 200, on.text);
  const G = (await w.prof.get('/class/groups')).data;
  return { ...w, a, b, S, gA: G.groups.find((g) => g.ownerTaId === a.id), gB: G.groups.find((g) => g.ownerTaId === b.id) };
}
const names = async (who) => (await who.get('/class/snapshot')).data.students?.map((s) => s.name).sort();

// ---------- the file ----------
test('the CSV reader handles quotes, commas, line breaks, CRLF, a BOM and semicolons', () => {
  assert.deepEqual(parseCsv('\uFEFFa,"b, ""c""",d\r\n1,"two\r\nlines",\r\n\r\n'), [['a', 'b, "c"', 'd'], ['1', 'two\r\nlines', '']]);
  assert.deepEqual(parseCsv('a;b\n1;"2;3"'), [['a', 'b'], ['1', '2;3']]);
  assert.deepEqual(parseCsv('a,b\n5\' 2" tall,x'), [['a', 'b'], ['5\' 2" tall', 'x']]);
});
test('a Canvas gradebook gives names, IDs and sections only; no score comes out', () => {
  const g = readGradebook(HEAD + line('MOrtiz', 'Ortiz, Maya', '"CAI3801.001S27 and CAI3801.901S27"', 5) + line('jlee', 'Lee, Jo', 'AI and Analytics 001', 6)
    + '"No, Login",7,,,CAI3801.001S27,1,1\r\n' + line('jlee', 'Lee, Jo', 'CAI3801.901S27', 6) + '"Student, Test",9,,x,CAI3801.001S27,1,1\r\n');
  assert.deepEqual(g.students, [
    { name: 'Maya Ortiz', canvasId: '5', sisUserId: 'U5', login: 'mortiz', sections: ['CAI3801.001S27', 'CAI3801.901S27'] },
    { name: 'Jo Lee', canvasId: '6', sisUserId: 'U6', login: 'jlee', sections: ['AI and Analytics 001', 'CAI3801.901S27'] },
  ]);
  assert.deepEqual(g.skipped, { test: 1, noLogin: ['Login No'], twice: ['Jo Lee'] });
  assert.ok(!JSON.stringify(g).includes('7.77'));
  assert.throws(() => readGradebook('a,b\n1,2'), /Canvas gradebook/);
  assert.throws(() => readGradebook('Student,ID,Section\nx,1,2'), /SIS Login ID/);
  assert.equal(guessSection('CAI3801.902S27.12345'), '902'); assert.equal(guessSection('Morning 001', ['001', '002']), '001');
});
test('comfort levels: a NetID or a Canvas quiz report, 1 to 3 only', () => {
  assert.deepEqual(readComfort('NetID,Comfort\nAnn,2\nbob,7\ncat,').map((x) => [x.login, x.comfort]), [['ann', 2], ['bob', null], ['cat', null]]);
  assert.deepEqual(readComfort('name,id,sis_id,"55: How much comfort, 1 to 3?",1.0\nX,12,U1,3 - high,1').map((x) => [x.canvasId, x.sisUserId, x.comfort]), [['12', 'u1', 3]]);
  assert.throws(() => readComfort('NetID,Level\na,1'), /comfort/);
});

// ---------- the draw ----------
test('the starting table fits any section sizes, keeps totals within one and a small section whole', () => {
  const r = rng('sizes');
  for (let i = 0; i < 400; i++) {
    const tas = Array.from({ length: 1 + Math.floor(r() * 8) }, (_, k) => 't' + k);
    const sizes = Object.fromEntries(Array.from({ length: 1 + Math.floor(r() * 6) }, (_, k) => ['00' + k, Math.floor(r() * (r() < 0.3 ? 5 : 420))]));
    const q = suggestQuotas(sizes, tas), totals = tas.map((t) => Object.values(q).reduce((a, row) => a + row[t], 0));
    assert.deepEqual(quotaProblems(sizes, q, tas), [], JSON.stringify(sizes));
    assert.ok(Math.max(...totals) - Math.min(...totals) <= 1, JSON.stringify([sizes, totals]));
  }
  const q = suggestQuotas({ '001': 400, '002': 200, 901: 26 }, ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(Object.values(q['901']).filter(Boolean), [26], 'the 26 online students stay together');
  assert.equal(quotaProblems({ '001': 3 }, { '001': { a: 2 }, '002': { a: 1 } }, ['a']).length, 2);
  assert.equal(quotaProblems({ '001': 3 }, { '001': { a: 4, b: -1 } }, ['a', 'b']).length, 1);
});
test('a draw fills any table exactly, spreads every comfort level within one of its fair share, and repeats from its seed', () => {
  const r = rng('draws');
  for (let i = 0; i < 300; i++) {
    const tas = Array.from({ length: 1 + Math.floor(r() * 6) }, (_, k) => 't' + k), quotas = {}, students = [];
    for (let s = 0; s < 1 + Math.floor(r() * 4); s++) {
      quotas['00' + s] = Object.fromEntries(tas.map((t) => [t, Math.floor(r() * (r() < 0.2 ? 1 : 40))]));
      const n = Object.values(quotas['00' + s]).reduce((a, b) => a + b, 0), skew = r();
      for (let k = 0; k < n; k++) students.push({ login: `s${s}x${k}`, section: '00' + s, comfort: r() < skew ? null : 1 + Math.floor(r() * 3) });
    }
    const to = assignGroups(students, quotas, 'seed' + i);
    assert.equal(Object.keys(to).length, students.length);
    for (const [sec, row] of Object.entries(quotas)) {
      const here = students.filter((s) => s.section === sec);
      for (const [t, want] of Object.entries(row)) {
        const mine = here.filter((s) => to[s.login] === t);
        assert.equal(mine.length, want);
        for (const c of [1, 2, 3, null]) { const all = here.filter((s) => s.comfort === c).length; assert.ok(Math.abs(mine.filter((s) => s.comfort === c).length - (all * want) / (here.length || 1)) < 1); }
      }
    }
    assert.deepEqual(assignGroups([...students].reverse(), quotas, 'seed' + i), to, 'the same seed, in any order');
  }
  const s = Array.from({ length: 40 }, (_, k) => ({ login: 'q' + k, section: '1', comfort: 2 }));
  assert.notDeepEqual(assignGroups(s, { 1: { a: 20, b: 20 } }, 'x'), assignGroups(s, { 1: { a: 20, b: 20 } }, 'y'));
});
test('a late student goes to the smallest group with the same section and comfort level', () => {
  const m = (groupId, section, comfort, n) => Array.from({ length: n }, () => ({ groupId, section, comfort }));
  const members = [...m('g1', '001', 1, 3), ...m('g1', '001', 2, 1), ...m('g2', '001', 1, 2), ...m('g2', '001', 2, 9), ...m('g3', '002', 1, 1)];
  assert.equal(placeLate({ section: '001', comfort: 1 }, ['g1', 'g2', 'g3'], members), 'g2');
  assert.equal(placeLate({ section: '001', comfort: 2 }, ['g1', 'g2', 'g3'], members), 'g1');
  assert.equal(placeLate({ section: '001', comfort: null }, ['g1', 'g2', 'g3'], members), 'g1', 'a tie goes to the smaller group');
  assert.equal(placeLate({ section: '901', comfort: 1 }, ['g1', 'g2', 'g3'], members), 'g3', 'a new section goes to the smallest group');
});
test('cover runs whole days in the course time zone, across the clock change', () => {
  assert.equal(new Date(dayStart('2027-03-14')).toISOString(), '2027-03-14T05:00:00.000Z');
  assert.equal(new Date(dayStart('2027-03-15')).toISOString(), '2027-03-15T04:00:00.000Z');
  const c = { taId: 't', from: '2027-03-13', until: '2027-03-14' }, at = (t) => coverActive(c, Date.parse(t));
  assert.deepEqual([at('2027-03-13T04:59:59Z'), at('2027-03-13T05:00:00Z'), at('2027-03-15T03:59:59Z'), at('2027-03-15T04:00:00Z')], [false, true, true, false]);
  assert.equal(coverActive({ taId: 't', from: 'x', until: null }, Date.now()), false, 'a broken date gives nothing');
});

// ---------- the roster ----------
test('import: preview first, scores never saved, dropped students keep their accounts, class codes turn off', async () => {
  const w = await world();
  const j = w.client();
  assert.equal((await j.post('/join', { code: w.code, name: 'Eve Early', email: 'eve@example.edu', password: PW, consent: true })).status, 201, 'open until a roster is imported');
  const odd = w.client();
  await odd.post('/join', { code: w.code, name: 'Someone Else', email: 'aames@example.edu', password: PW, consent: true });
  const first = gradebook([['ann', 'Ames, Ann', 'CAI3801.001S27'], ['eve', 'Early, Eve', 'CAI3801.002S27'], ['two', 'Tate, Two', '"CAI3801.001S27 and CAI3801.002S27"']]);
  const p = (await w.prof.post('/class/roster/preview', { text: first })).data;
  assert.equal((await w.store.find('roster')).length, 0, 'a preview saves nothing');
  assert.deepEqual([p.total, p.added.length, p.possible.map((x) => [x.login, x.email]), p.unmatched.map((x) => x.name), p.twoSections.map((x) => x.sections)], [3, 3, [['eve', 'eve@example.edu']], ['Eve Early', 'Someone Else'], [['001', '002']]]);
  assert.equal((await w.prof.post('/class/roster/import', { text: first, stamp: 'old' })).status, 409);
  const done = await w.prof.post('/class/roster/import', { text: first, stamp: p.stamp });
  assert.equal(done.status, 200, done.text);
  assert.deepEqual([done.data.class.sections, done.data.class.rosterOnly], [['001', '002'], true]);
  assert.ok(!/7\.77|88\.88|Quiz/.test(JSON.stringify(await w.store.find('roster'))), 'no score was saved');
  const eve = (await w.store.find('users', { classId: w.cid })).find((u) => u.email === 'eve@example.edu');
  assert.deepEqual([eve.section, eve.sisLoginId], ['001', undefined], 'an import never links an account, however well it matches');
  assert.equal((await w.store.get('roster', `${w.cid}:eve`)).userId, null);
  const maybe = (await w.prof.get('/class/roster')).data.unmatched.find((x) => x.id === eve.id);
  assert.deepEqual([maybe.maybe.login, maybe.maybe.name], ['eve', 'Eve Early']);
  assert.equal((await w.prof.post('/class/roster/match', { login: 'eve', userId: eve.id })).status, 200);
  assert.deepEqual([(await w.store.get('users', eve.id)).section, (await w.store.get('users', eve.id)).sisLoginId], ['002', 'eve'], 'a confirmed account follows the roster');
  // not on the roster: refused, with or without an account link
  const late = await w.client().post('/join', { code: w.code, name: 'Not Listed', email: 'nl@example.edu', password: PW, consent: true });
  assert.deepEqual([late.status, late.data.error], [403, 'roster_only']);
  assert.equal((await w.client().get('/join/' + w.code)).status, 403);
  // faculty can match the other account by hand, once
  const other = p.unmatched.find((x) => x.name === 'Someone Else').id;
  assert.equal((await w.prof.post('/class/roster/match', { login: 'ann', userId: other })).status, 200);
  assert.equal((await w.store.get('users', other)).name, 'Ann Ames');
  assert.equal((await w.prof.post('/class/roster/match', { login: 'two', userId: other })).status, 400);
  // the next file: Eve is gone, Ann moved, one new
  const { p: q, r } = await w.importRoster(gradebook([['ann', 'Ames, Ann', 'CAI3801.002S27'], ['two', 'Tate, Two', 'CAI3801.001S27'], ['new', 'Nash, New', 'CAI3801.001S27']]));
  assert.deepEqual([q.added.map((x) => x.login), q.dropped.map((x) => x.login), q.changed.map((x) => [x.login, x.what])], [['new'], ['eve'], [['ann', [{ field: 'section', from: '001', to: '002' }]]]]);
  assert.equal(r.dropped, 1);
  assert.equal((await w.store.get('users', eve.id)).disabled, undefined, 'never turned off by an import');
  assert.equal((await w.store.get('users', other)).section, '002');
  assert.equal((await w.store.get('roster', `${w.cid}:eve`)).status, 'dropped');
  // back on the roster
  assert.equal((await w.importRoster(gradebook([['eve', 'Early, Eve', 'CAI3801.002S27'], ['ann', 'Ames, Ann', 'CAI3801.002S27']]))).p.added[0].back, true);
  // a TA or a student can't open any of it
  const ta = await w.addTa(1);
  for (const c of [ta.c, j]) assert.equal((await c.get('/class/roster')).status, 403);
});
test('a section can be renamed or left out of an import', async () => {
  const w = await world();
  const text = gradebook([['ann', 'Ames, Ann', 'Master'], ['bob', 'Boyd, Bob', 'Night class']]);
  const { p } = await w.importRoster(text, { Master: '', 'Night class': '777' });
  assert.deepEqual([p.total, p.added[0].section], [1, '777']);
});
test('a class from before these rules keeps its class code after an import, until faculty choose', async () => {
  const w = await world({ legacy: true });
  const join = (n) => w.client().post('/join', { code: w.code, name: 'Person ' + n, email: `p${n}@example.edu`, password: PW, consent: true, section: '001' });
  assert.equal((await w.prof.post('/class/roster/require', { on: true })).status, 400, 'no roster yet');
  await w.importRoster(gradebook([['ann', 'Ames, Ann', 'CAI3801.001S27']]));
  assert.equal((await join(1)).status, 201);
  assert.equal((await w.prof.post('/class/roster/require', { on: true })).status, 200);
  assert.equal((await join(2)).status, 403);
});

// ---------- account links ----------
test('an account link works once, says nothing about the student, and locks after five wrong tries', async () => {
  const w = await world();
  await w.importRoster(gradebook([['ann', 'Ames, Ann', 'CAI3801.001S27'], ['bob', 'Boyd, Bob', 'CAI3801.002S27'], ['cat', 'Cole, Cat', 'CAI3801.001S27']]));
  const one = await w.links('all');
  assert.equal(one.status, 200);
  assert.ok(!JSON.stringify(await w.store.find('tokens')).includes(one.by.ann), 'only the hash is stored');
  const info = await w.client().post('/claim/info', { token: one.by.ann });
  assert.deepEqual(Object.keys(info.data), ['className', 'savePrompts']); assert.ok(!/ann|ames|example/i.test(info.text));
  assert.ok(!/ann|ames/i.test((await w.client().post('/link/info', { token: one.by.ann })).text), 'nor does the older link page');
  // a weak password or no consent never uses a try and never says whether the NetID was right
  for (const id of ['ann', 'bob']) assert.equal((await w.claim(one.by.ann, id, { password: 'short' })).data.message, 'Use at least 10 characters.');
  assert.equal((await w.claim(one.by.ann, 'ann', { consent: false })).status, 400);
  assert.match((await w.claim(one.by.ann, 'bob')).data.message, /4 tries left/);
  const ok = await w.claim(one.by.ann, ' ANN@example.edu ');
  assert.equal(ok.status, 201);
  assert.deepEqual([ok.data.user.name, ok.data.user.section, ok.data.user.email], ['Ann Ames', '001', 'ann@example.edu']);
  assert.equal((await ok.c.get('/session')).status, 200, 'signed in');
  const again = await w.claim(one.by.ann, 'ann'); assert.equal(again.status, 404);
  // wrong merge row: Cat's link locks, even for the right NetID afterward, with the same words as any dead link
  for (let i = 0; i < 4; i++) assert.equal((await w.claim(one.by.cat, 'dan')).status, 403);
  const fifth = await w.claim(one.by.cat, 'dan'), right = await w.claim(one.by.cat, 'cat'), junk = await w.claim('nonsense', 'cat');
  assert.deepEqual([fifth.status, right.status], [404, 404]); assert.deepEqual([right.data, again.data], [junk.data, junk.data]);
  let r = (await w.prof.get('/class/roster')).data;
  assert.deepEqual([r.active, r.claimed, r.links], [3, 1, { live: 1, none: 0, locked: 1, expired: 0 }]);
  // "new" makes a link for Cat and leaves Bob's alone; "all" cancels the old ones
  const two = await w.links('new'); assert.deepEqual(Object.keys(two.by), ['cat']);
  assert.equal((await w.client().post('/claim/info', { token: one.by.bob })).status, 200);
  const three = await w.links('all');
  for (const t of [one.by.bob, two.by.cat]) assert.equal((await w.client().post('/claim/info', { token: t })).status, 404);
  // seven days, then cancel all
  time += 7 * 86400_000 + 1000; assert.equal((await w.claim(three.by.bob, 'bob')).status, 404); time -= 7 * 86400_000 + 1000;
  assert.equal((await w.prof.post('/class/roster/links/revoke')).data.canceled, 2);
  assert.equal((await w.claim(three.by.bob, 'bob')).status, 404);
});
test('two claims at once make one account, a dropped student cannot claim, and a failed save leaves the link working', async () => {
  const w = await world();
  await w.importRoster(gradebook([['ann', 'Ames, Ann', 'CAI3801.001S27'], ['bob', 'Boyd, Bob', 'CAI3801.001S27']]));
  const { by } = await w.links('all');
  w.faults.coll = 'users'; assert.equal((await w.claim(by.ann, 'ann')).status, 500); w.faults.coll = null;
  const rs = await Promise.all([w.claim(by.ann, 'ann'), w.claim(by.ann, 'ann'), w.claim(by.ann, 'ann')]);
  assert.deepEqual(rs.map((r) => r.status).sort(), [201, 404, 404]);
  assert.equal((await w.store.find('users', { classId: w.cid })).filter((u) => u.role === 'student').length, 1);
  await w.importRoster(gradebook([['ann', 'Ames, Ann', 'CAI3801.001S27']]));
  assert.equal((await w.claim(by.bob, 'bob')).status, 404);
  assert.equal((await w.prof.post('/class/roster/remove', { login: 'ann' })).status, 400, 'still on the roster');
  assert.equal((await w.prof.post('/class/roster/remove', { login: 'bob' })).status, 200);
  assert.ok(!JSON.stringify([await w.store.find('roster'), await w.store.find('tamembers'), await w.store.find('tokens'), await w.store.find('groupevents')]).includes('bob'));
});

// ---------- every staff route ----------
const PUBLIC = new Set(['GET /setup', 'POST /setup', 'POST /login', 'POST /logout', 'GET /whoami', 'GET /session', 'GET /join/:code', 'POST /join', 'GET /token/:t', 'POST /token/:t', 'POST /link/info', 'POST /link/use',
  'POST /reset-request', 'GET /my-address', 'POST /claim/info', 'POST /claim/use', 'GET /push/key', 'POST /report', 'POST /ai', 'POST /ai/task']);
const routesOf = (router) => router.stack.filter((l) => l.route).flatMap((l) => Object.keys(l.route.methods).map((m) => ({ key: `${m.toUpperCase()} ${l.route.path}`, method: m.toUpperCase(), path: l.route.path, stack: l.route.stack.map((x) => x.handle) })));
test('every route is public, about the signed-in person, or added with staffRoute', async () => {
  const w = await world(), all = routesOf(w.app.locals.api);
  assert.ok(all.length > 60);
  const bad = all.filter((r) => {
    if (r.stack.some((h) => h.staffAction)) return false;
    const staffOnly = r.stack.some((h) => h.roles?.length && !h.roles.includes('student'));
    return staffOnly || !(PUBLIC.has(r.key) || /^\w+ \/me\//.test(r.key));
  });
  assert.deepEqual(bad.map((r) => r.key), [], 'add these with ctx.staffRoute (or list a truly public one in PUBLIC)');
  for (const r of routesOf(w.app.router).filter((x) => ['/', '/studio.html'].includes(x.path))) assert.ok(r.stack.every((h) => h.staffAction), r.key + ' carries the class list');
  assert.ok(!all.some((r) => r.path === '/students/:uid/state/:app'));
});
test('every staff route refuses a TA from another group or shows none of its students, and leaves a log row', async (t) => {
  const was = time; t.after(() => { time = was; }); // each route moves the clock, and the next test needs the first day
  const w = await twoGroups(), ann = w.S.ann, ta = w.b.c;
  assert.equal((await ann.c.post('/me/submissions', { key: 'w3-build', text: 'Ann wrote this forecast note for the class.' })).status, 201);
  await ann.c.post('/report', { text: 'Ann says the menu is stuck.' });
  await w.store.put('posts', 'pst_ann', { classId: w.cid, userId: ann.id, name: 'Ann Ames', section: '001', group: '001-1', week: 3, kind: 'checkin', text: 'Ann post', screenshot: 'data:image/png;base64,AAAA', ts: new Date().toISOString() });
  const rep = (await w.store.find('reports'))[0].id;
  const fill = (p) => p.replace(/:(uid|userId)\b/, ann.id).replace('/subs/:id', '/subs/' + encodeURIComponent(ann.id + ':w3-build')).replace('/reports/:id', '/reports/' + rep).replace('/shot/:id', '/shot/pst_ann').replace('/groups/:id', '/groups/' + w.gA.id).replace(':week', '3').replace(/:\w+/g, 'x');
  let n = 0;
  for (const r of routesOf(w.app.locals.api)) {
    const h = r.stack.find((x) => x.staffAction); if (!h) continue;
    n += 1;
    time += LOG_WINDOW; const before = new Set((await w.log()).map((x) => x.id));
    const res = await ta.call(r.method, fill(r.path), r.method === 'GET' ? undefined : { id: 'pst_ann', userId: ann.id, login: 'ann', section: '002', text: 'Hello from the wrong TA' });
    assert.ok(!/Ann Ames|ann@example|Ann wrote|Ann post/.test(res.text), `${r.key} shows Ann: ${res.text.slice(0, 200)}`);
    const rows = (await w.log()).filter((x) => !before.has(x.id));
    assert.equal(rows.length, 1, `${r.key} wrote ${rows.length} log rows`);
    assert.deepEqual([rows[0].staffId, rows[0].action, rows[0].route], [w.b.id, h.staffAction, r.path]);
    if (!h.staffRoles.includes('ta')) { assert.equal(res.status, 403, r.key); assert.equal(rows[0].allowed, false, r.key); }
    else if (/^\/(subs|students|reports)\/|\/shot\/|discuss\/remove/.test(r.path)) { assert.ok([403, 404].includes(res.status), `${r.key} ${res.status}`); assert.equal(rows[0].allowed, false, r.key); }
    // and a student is refused everywhere
    assert.equal((await w.S.cat.c.call(r.method, fill(r.path), r.method === 'GET' ? undefined : {})).status, 403, r.key);
  }
  assert.ok(n > 40, 'walked ' + n);
  assert.ok(await w.store.get('posts', 'pst_ann'), 'the post is still there');
  const logText = JSON.stringify(await w.log());
  assert.ok(!/Ann Ames|Ann post|Tia Number|ann@|example\.edu/.test(logText), 'the log holds ids, not names');
});

// ---------- groups in use ----------
test('a student with an account who drops does not stop groups from being turned off and on again', async () => {
  const w = await twoGroups();
  await w.importRoster(gradebook([['ann', 'Ames, Ann', 'CAI3801.001S27', 1], ['cat', 'Cole, Cat', 'CAI3801.002S27', 3], ['dan', 'Dunn, Dan', 'CAI3801.002S27', 4]]));
  assert.equal((await w.store.get('roster', `${w.cid}:bob`)).status, 'dropped');
  assert.equal((await w.prof.post('/class/features', { groups: false })).status, 200);
  const on = await w.prof.post('/class/features', { groups: true });
  assert.equal(on.status, 200, on.text);
  assert.deepEqual(await names(w.a.c), ['Ann Ames'], 'the dropped student is still in nobody\'s group');
  // an account nobody has matched still stops it
  await w.prof.post('/class/features', { groups: false });
  await w.store.put('users', 'usr_loose', { classId: w.cid, role: 'student', name: 'Lou Loose', email: 'lou@example.edu' });
  assert.match((await w.prof.post('/class/features', { groups: true })).data.message, /1 student account is not matched/);
});
test('groups on: a TA sees their group, the page included, and the CSV holds only that group', async () => {

  const w = await twoGroups();
  assert.deepEqual(await names(w.a.c), ['Ann Ames', 'Bob Boyd']); assert.deepEqual(await names(w.b.c), ['Cat Cole', 'Dan Dunn']);
  assert.equal((await names(w.prof)).length, 4);
  const page = (await w.a.c.get('/page')).text;
  assert.ok(page.includes('Ann Ames') && !page.includes('Cat Cole'));
  assert.equal(JSON.parse(/CAI_BOOT=(.*?);<\/script>/.exec(page)[1]).snapshot.groups[0].name, w.gA.name);
  const csv = (await w.a.c.get('/class/export.csv')).text;
  assert.ok(csv.includes('Ann Ames') && csv.includes('Bob Boyd') && !/Cat Cole|Dan Dunn/.test(csv)); assert.equal(csv.trim().split('\r\n').length, 3);
  // access follows the group now, not the section saved with old work
  await w.S.ann.c.post('/me/submissions', { key: 'w3-build', text: 'Ann wrote this forecast note for the class.' });
  const sub = '/subs/' + encodeURIComponent(w.S.ann.id + ':w3-build');
  assert.equal((await w.a.c.get(sub)).status, 200);
  assert.equal((await w.prof.post('/class/groups/move', { login: 'ann', groupId: w.gB.id })).status, 200);
  assert.equal((await w.a.c.get(sub)).status, 404); assert.equal((await w.b.c.get(sub)).status, 200);
  assert.deepEqual((await w.b.c.get('/class/queue')).data.items.map((x) => x.name), ['Ann Ames']);
  assert.equal((await w.prof.get('/class/queue?ta=Tia%20Number1')).data.total, 0); assert.equal((await w.prof.get('/class/queue?ta=Tia%20Number2')).data.total, 1);
  // announcements stay inside the group
  assert.equal((await w.a.c.post('/class/announce', { text: 'Office hours moved.' })).data.sent, 1);
  // a TA gets no reset link and no list of who asked; faculty do
  await w.client().post('/reset-request', { email: 'bob@example.edu' });
  assert.equal((await w.a.c.get('/class/snapshot')).data.resets.length, 0); assert.equal((await w.prof.get('/class/snapshot')).data.resets.length, 1);
  assert.equal((await w.a.c.post(`/students/${w.S.bob.id}/reset-link`)).status, 403);
  assert.match((await w.prof.post(`/students/${w.S.bob.id}/reset-link`)).data.link, /reset#/);
  // one step moves a whole group
  assert.equal((await w.prof.post(`/class/groups/${w.gB.id}/owner`, { taId: w.a.id })).status, 200);
  assert.equal((await names(w.a.c)).length, 4); assert.deepEqual(await names(w.b.c), []);
  // off again: sections decide, and these TAs were invited for all sections
  await w.prof.post('/class/features', { groups: false });
  assert.equal((await names(w.b.c)).length, 4);
});
test('a TA reset link made before groups were turned on stops working', async () => {
  const w = await twoGroups();
  await w.prof.post('/class/features', { groups: false });
  const link = (await w.a.c.post(`/students/${w.S.cat.id}/reset-link`)).data.link.split('#')[1];
  assert.equal((await w.client().post('/link/info', { token: link })).status, 200);
  await w.prof.post('/class/features', { groups: true });
  assert.equal((await w.client().post('/link/info', { token: link })).status, 404);
});
test('cover opens a group for its days and ends by itself on the next request', async () => {
  const w = await twoGroups(), was = time;
  const cover = (body) => w.prof.post(`/class/groups/${w.gA.id}/cover`, body);
  for (const b of [{ taId: w.a.id, from: '2027-02-02', until: '2027-02-03' }, { taId: w.b.id, from: '2027-02-05', until: '2027-02-03' }, { taId: w.b.id, from: '2027-02-31', until: '2027-03-03' }, { taId: w.b.id, from: '2027-01-02', until: '2027-01-03' }]) assert.equal((await cover(b)).status, 400);
  assert.equal((await cover({ taId: w.b.id, from: '2027-02-02', until: '2027-02-03' })).status, 200);
  assert.equal((await names(w.b.c)).length, 2, 'not yet');
  time = Date.parse('2027-02-03T23:00:00Z'); assert.equal((await names(w.b.c)).length, 4);
  assert.equal((await w.b.c.get('/class/snapshot')).data.groups.find((g) => g.via === 'cover').until, '2027-02-03');
  time = Date.parse('2027-02-04T05:00:00Z'); assert.equal((await names(w.b.c)).length, 2, 'midnight Eastern, with no action by anyone');
  await cover({ taId: w.b.id, from: '2027-02-04', until: '2027-02-09' }); assert.equal((await names(w.b.c)).length, 4);
  await cover({ end: true }); assert.equal((await names(w.b.c)).length, 2);
  time = was;
});
test('no training date, no students: checked on every request while groups are on', async () => {
  const w = await twoGroups();
  assert.equal((await w.prof.post(`/class/staff/${w.a.id}/training`, { date: '2027-02-09' })).status, 400, 'not a future date');
  await w.prof.post(`/class/staff/${w.a.id}/training`, { date: null });
  const r = await w.a.c.get('/class/snapshot'); assert.deepEqual([r.status, r.data.error], [403, 'training']);
  const page = await w.a.c.get('/page'); assert.equal(page.status, 200); assert.ok(!/Ann Ames|Cat Cole/.test(page.text), 'the page opens with no students');
  assert.ok((await w.log()).some((x) => x.why === 'training' && x.staffId === w.a.id && x.allowed === false));
  await w.prof.post('/class/features', { groups: false }); assert.equal((await w.a.c.get('/class/snapshot')).status, 200, 'not enforced without groups');
});
test('late, dropped and returning students: the groups follow the roster the same day', async () => {
  const w = await twoGroups();
  await w.prof.post('/class/groups/fix', {});
  assert.equal((await w.prof.post('/class/groups/save', {})).status, 409, 'fixed groups are not drawn again');
  const base = [['ann', 'Ames, Ann', 'CAI3801.001S27'], ['cat', 'Cole, Cat', 'CAI3801.002S27'], ['dan', 'Dunn, Dan', 'CAI3801.002S27']];
  const { r } = await w.importRoster(gradebook([...base, ['zed', 'Zane, Zed', 'CAI3801.002S27']]));
  assert.deepEqual(r.groups, { placed: 1, inactive: 1, back: 0 });
  assert.deepEqual(await names(w.a.c), ['Ann Ames'], 'Bob dropped');
  const zed = await w.claim((await w.links('new')).by.zed, 'zed');
  assert.deepEqual(await names(w.b.c), ['Cat Cole', 'Dan Dunn', 'Zed Zane']);
  assert.equal((await w.store.get('tamembers', `${w.cid}:zed`)).userId, zed.id);
  assert.equal((await w.importRoster(gradebook([...base, ['bob', 'Boyd, Bob', 'CAI3801.001S27']]))).r.groups.back, 1);
  assert.deepEqual(await names(w.a.c), ['Ann Ames', 'Bob Boyd'], 'back in the same group');
  const types = (await w.store.find('groupevents')).map((e) => e.type);
  for (const t of ['drawn', 'assigned', 'fixed', 'late', 'inactive', 'active', 'access on']) assert.ok(types.includes(t), t);
});

// ---------- the log ----------
test('the log: a page that refreshes itself adds one row per 10 minutes and a count, single records always add one', async () => {
  const w = await twoGroups();
  time = Math.ceil(time / LOG_WINDOW) * LOG_WINDOW;
  const rows = async () => (await w.log()).filter((x) => x.staffId === w.a.id && x.action === 'class list');
  for (let i = 0; i < 5; i++) { await w.a.c.get('/class/snapshot?view=lite'); time += 90_000; }
  const [first, ...more] = await rows();
  assert.equal(more.length, 0); assert.deepEqual([first.count, first.basis, first.groups], [2, 'groups', [{ id: w.gA.id, rev: 1, n: 2, via: 'owner' }]]);
  assert.equal((await w.store.get('accessrepeats', first.id)).n, 4);
  await w.prof.post('/class/groups/move', { login: 'cat', groupId: w.gA.id }); await w.a.c.get('/class/snapshot');
  assert.equal((await rows()).length, 2, 'a new version of the group is a new row');
  time += LOG_WINDOW; await w.a.c.get('/class/snapshot'); assert.equal((await rows()).length, 3);
  assert.deepEqual((await rows())[0], first, 'the first row never changes');
  await w.S.ann.c.post('/me/submissions', { key: 'w3-build', text: 'Ann wrote this forecast note for the class.' });
  for (let i = 0; i < 2; i++) await w.a.c.get('/subs/' + encodeURIComponent(w.S.ann.id + ':w3-build'));
  assert.deepEqual((await w.log()).filter((x) => x.action === 'open submission').map((x) => x.studentId), [w.S.ann.id, w.S.ann.id]);
  // faculty read it by TA, and that is logged too
  const seen = (await w.prof.get('/class/accesslog?staff=' + w.a.id + '&limit=3')).data;
  assert.equal(seen.rows.length, 3); assert.ok(seen.next); assert.ok(seen.rows.every((x) => x.staff === 'Tia Number1')); assert.equal(seen.rows[0].student, 'Ann Ames');
  const all = (await w.prof.get('/class/accesslog?limit=200')).data.rows;
  assert.ok(all.some((x) => x.action === 'read access log')); assert.ok(all.some((x) => x.times === 5));
  await w.a.c.post(`/students/${w.S.dan.id}/reset-link`);
  assert.ok((await w.prof.get('/class/accesslog?refused=1')).data.rows.every((x) => x.allowed === false));
});
test('if the log cannot be written, nothing is shown or changed', async () => {
  const w = await twoGroups();
  w.faults.coll = 'accesslog'; time += LOG_WINDOW;
  for (const p of ['/class/snapshot', '/class/export.csv', '/class/queue']) { const r = await w.a.c.get(p); assert.equal(r.status, 503, p); assert.ok(!r.text.includes('Ann')); }
  const page = await w.a.c.get('/page'); assert.equal(page.status, 503); assert.ok(!page.text.includes('Ann'));
  assert.equal((await w.prof.post(`/students/${w.S.ann.id}/active`, { active: false })).status, 503);
  assert.notEqual((await w.store.get('users', w.S.ann.id)).disabled, true);
});
test('a new class never treats a TA without a choice as class-wide; staff reset requests stay with faculty', async () => {
  const w = await world(), a = await w.addTa(1);
  await w.importRoster(gradebook([['ann', 'Ames, Ann', 'CAI3801.001S27']])); await w.claim((await w.links('all')).by.ann, 'ann');
  assert.equal((await names(a.c)).length, 1);
  await w.client().post('/reset-request', { email: 'prof@example.edu' });
  assert.deepEqual((await a.c.get('/class/snapshot')).data.resets, []);
  const u = await w.store.get('users', a.id); delete u.allSections; await w.store.put('users', a.id, u);
  assert.deepEqual(await names(a.c), []);
});

// ---------- the real size ----------
test('626 students, 400/200/26, five TAs, on the database the class uses', async () => {
  const file = path.join(site, 'big.db'), store = await createSqliteDocStore(file), w = await world({ store }), tas = [];
  for (let i = 1; i <= 5; i++) tas.push(await w.addTa(i));
  const rows = Array.from({ length: 626 }, (_, i) => [`stu${i}`, `Last${i}, First${i}`, i < 400 ? 'CAI3801.001S27' : i < 600 ? 'CAI3801.002S27' : 'CAI3801.901S27', i + 1]);
  await w.importRoster(gradebook(rows));
  const c = await w.prof.post('/class/roster/comfort', { text: 'NetID,Comfort\n' + rows.slice(0, 600).map((r, i) => `${r[0]},${1 + (i % 3)}`).join('\n') });
  assert.deepEqual([c.data.set, c.data.missing], [600, 26]);
  const p = (await w.prof.post('/class/groups/preview', {})).data;
  assert.deepEqual(p.groups.map((g) => g.n).sort(), [125, 125, 125, 125, 126]);
  assert.equal(p.groups.filter((g) => g.bySection['901']).length, 1);
  assert.equal((await w.prof.post('/class/groups/save', { quotas: p.quotas, seed: 'other', stamp: p.stamp })).status, 409, 'only the previewed draw is saved');
  const s = await w.prof.post('/class/groups/save', { quotas: p.quotas, seed: p.seed, stamp: p.stamp });
  assert.equal(s.data.students, 626);
  const g = (await w.prof.get('/class/groups')).data;
  assert.equal(g.groups.reduce((a, x) => a + x.n, 0), 626); assert.equal(g.unplaced, 0); assert.equal(g.state, 'draft');
  assert.deepEqual(g.groups.map((x) => [x.ownerTaId, x.n, x.bySection]), p.groups.map((x) => [x.taId, x.n, x.bySection]), 'saved as previewed');
  assert.equal((await store.find('tamembers', { classId: w.cid, groupId: g.groups[0].id })).length, g.groups[0].n);
  assert.equal((await w.links('all')).text.trim().split('\r\n').length, 627);
  await store.close();
});

// ---------- after the security review ----------
test('someone who signs up with a classmate\'s email and name gets nothing from the roster', async () => {
  const w = await twoGroups(), was = await w.store.get('classes', w.cid);
  await w.store.put('classes', w.cid, { ...was, rosterOnly: false });
  const fake = w.client();
  assert.equal((await fake.post('/join', { code: w.code, name: 'Zed Zane', email: 'zed@example.edu', password: PW, consent: true, section: '001' })).status, 201);
  await w.importRoster(gradebook([['ann', 'Ames, Ann', 'CAI3801.001S27'], ['zed', 'Zane, Zed', 'CAI3801.002S27']]));
  const u = (await w.store.find('users', { classId: w.cid })).find((x) => x.email === 'zed@example.edu');
  assert.deepEqual([u.sisLoginId, u.section], [undefined, '001']);
  assert.equal((await w.store.get('tamembers', `${w.cid}:zed`)).userId, null);
  assert.ok((await w.links('new')).by.zed, 'the real student still gets a link');
});
test('deleting an account clears the roster, the group, the links and the group history', async () => {
  const w = await twoGroups();
  await w.importRoster(gradebook([['ann', 'Ames, Ann', 'CAI3801.001S27'], ['cat', 'Cole, Cat', 'CAI3801.002S27'], ['dan', 'Dunn, Dan', 'CAI3801.002S27']])); // Bob dropped
  await w.prof.post('/class/roster/comfort', { text: 'NetID,Comfort\nann,2\nbob,1' });
  await w.store.put('tokens', 'old-claim', { kind: 'claim', classId: w.cid, login: 'ann', exp: time + 1e9, tries: 0 });
  await w.store.put('tokens', 'bob-claim', { kind: 'claim', classId: w.cid, login: 'bob', exp: time + 1e9, tries: 0 });
  const del = (k) => w.prof.post(`/students/${w.S[k].id}/delete`, { confirm: k + '@example.edu' });
  for (const k of ['ann', 'bob']) assert.equal((await del(k)).status, 200);
  const everything = async () => JSON.stringify(await Promise.all(['users', 'roster', 'tamembers', 'tokens', 'groupevents'].map((c) => w.store.find(c, { classId: w.cid }))));
  assert.ok(!/\bbob\b|Boyd/i.test(await everything()), 'a student who left the roster is gone from all of it');
  const row = await w.store.get('roster', `${w.cid}:ann`), place = await w.store.get('tamembers', `${w.cid}:ann`);
  assert.deepEqual([row.status, row.userId, row.claimedAt], ['active', null, null], 'still enrolled, so the roster keeps the row');
  assert.deepEqual([place.groupId, place.userId, place.comfort], [w.gA.id, null, null]);
  assert.ok(!(await everything()).includes(w.S.ann.id));
  assert.equal(await w.store.get('tokens', 'old-claim'), null);
  assert.ok(!(await w.store.find('groupevents', { classId: w.cid })).some((e) => e.sisLoginId === 'ann'));
  // they can set up a fresh account
  assert.equal((await w.claim((await w.links('new')).by.ann, 'ann')).status, 201);
});
test('Study Pod: a TA sees their students\' tags and only a count of the others; faculty see all', async () => {
  const w = await twoGroups();
  await w.prof.post('/class/features', { pods: true });
  const tag = (s, name) => ({ userId: w.S[s].id, name, tag: 'Clear', ts: 't' });
  await w.store.put('posts', 'pst_t', { classId: w.cid, userId: w.S.ann.id, name: 'Ann Ames', section: '001', group: '001-1', week: 3, kind: 'ping', status: 'escalated', text: 'Help', tags: [tag('bob', 'Bob Boyd'), tag('cat', 'Cat Cole'), tag('dan', 'Dan Dunn')], ts: new Date().toISOString() });
  const r = await w.a.c.get('/class/discuss/3'), p = r.data.groups['001-1'][0];
  for (const x of ['Cat Cole', 'Dan Dunn', w.S.cat.id, w.S.dan.id]) assert.ok(!r.text.includes(x), x);
  for (const q of [p, r.data.escalated[0]]) assert.deepEqual([q.tags.map((x) => x.name), q.hiddenTags], [['Bob Boyd'], 2]);
  const all = (await w.prof.get('/class/discuss/3')).data.groups['001-1'][0];
  assert.deepEqual([all.tags.length, all.hiddenTags], [3, 0]);
});
test('a group TA can close a report from their own student, whatever the section', async () => {
  const w = await twoGroups();
  await w.S.ann.c.post('/report', { text: 'The menu is stuck.' });
  const id = (await w.store.find('reports'))[0].id;
  assert.equal((await w.b.c.post(`/reports/${id}/done`)).status, 404);
  assert.equal((await w.a.c.post(`/reports/${id}/done`)).status, 200);
});
test('changes to the class that arrive together are all kept', async () => {
  const mem = createMemoryDocStore(), slow = { ...mem, get: async (c, i) => { const d = await mem.get(c, i); if (c === 'classes') await new Promise((r) => setTimeout(r, 15)); return d; } };
  const w = await world({ store: slow });
  await w.prof.post('/class/features', { pods: true });
  await w.importRoster(gradebook([['ann', 'Ames, Ann', 'CAI3801.001S27']]));
  const sent = await Promise.all([
    w.prof.post('/class/settings', { name: 'New name' }), w.prof.post('/class/settings', { aiDailyLimit: 7 }), w.prof.post('/class/features', { goalTarget: 70 }),
    w.prof.post('/class/activities', { acts: { 'w3-build': { points: 5 } } }), w.prof.post('/class/discuss', { week: 3, prompt: 'What did you check?' }), w.prof.post('/class/roster/require', { on: false }),
  ]);
  assert.deepEqual(sent.map((r) => r.status), Array(6).fill(200));
  const c = await mem.get('classes', w.cid);
  assert.deepEqual([c.name, c.aiDailyLimit, c.features.goalTarget, c.features.pods, c.discuss[3], c.rosterOnly, !!c.acts], ['New name', 7, 70, true, 'What did you check?', false, true]);
  assert.equal((await w.prof.post('/class/settings', { name: 'Half saved', sections: [] })).status, 400);
  assert.equal((await mem.get('classes', w.cid)).name, 'New name', 'a refused change saves nothing');
});
test('class records are written through editClass only', () => {
  const dir = new URL('../classroom/', import.meta.url), found = [];
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js'))) for (const l of fs.readFileSync(new URL(f, dir), 'utf8').split('\n')) if (/(put|create)\('classes'/.test(l)) found.push(f + ': ' + l.trim().slice(0, 60));
  assert.equal(found.length, 2, 'one in editClass and one in first-run setup: ' + found.join(' | '));
});
test('groups turn on only when they are fixed, each has a TA, and every student is in one; a refusal saves nothing', async () => {
  const w = await world(), a = await w.addTa(1), text = gradebook([['ann', 'Ames, Ann', 'CAI3801.001S27'], ['bob', 'Boyd, Bob', 'CAI3801.001S27']]);
  const no = async (why) => { const r = await w.prof.post('/class/features', { groups: true, goalTarget: 60 }); assert.equal(r.status, 409, r.text); assert.match(r.data.message, why); const f = (await w.store.get('classes', w.cid)).features; assert.deepEqual([f.groups, f.goalTarget], [false, 80]); };
  await no(/Draw them and fix them/);
  await w.importRoster(text); await no(/Draw them/);
  const p = (await w.prof.post('/class/groups/preview', {})).data; await w.prof.post('/class/groups/save', { quotas: p.quotas, seed: p.seed, stamp: p.stamp });
  await no(/fix them/); await w.prof.post('/class/groups/fix', {});
  const id = `${w.cid}:bob`, m = await w.store.get('tamembers', id);
  await w.store.put('tamembers', id, { ...m, groupId: null }); await no(/^1 student is not in a TA group/); await w.store.put('tamembers', id, m);
  await w.store.put('users', a.id, { ...(await w.store.get('users', a.id)), disabled: true }); await no(/has no TA/); await w.store.put('users', a.id, { ...(await w.store.get('users', a.id)), disabled: false });
  await w.store.put('users', 'usr_loose', { classId: w.cid, role: 'student', name: 'Lou Loose', email: 'lou@example.edu', section: '001' }); await no(/not matched to the roster/); await w.store.del('users', 'usr_loose');
  const ok = await w.prof.post('/class/features', { groups: true, goalTarget: 60 });
  assert.deepEqual([ok.status, ok.data.settings.groups, ok.data.settings.goalTarget], [200, true, 60]);
  assert.equal((await w.prof.post('/class/features', { groups: true })).status, 200, 'already on');
});
test('groups on: the report list and the right to close a report are the same reports', async () => {
  const w = await twoGroups();
  for (const k of ['ann', 'cat']) await w.S[k].c.post('/report', { text: 'Report from ' + k });
  for (const c of [w.a.c, w.b.c, w.prof]) await c.post('/report', { text: 'Report from staff' });
  await w.store.put('users', w.a.id, { ...(await w.store.get('users', w.a.id)), allSections: true });
  const all = await w.store.find('reports'), mine = async (c) => (await c.get('/class/snapshot')).data.reports.map((r) => r.id).sort();
  assert.deepEqual(await mine(w.a.c), all.filter((r) => [w.S.ann.id, w.a.id].includes(r.userId)).map((r) => r.id).sort());
  for (const t of [w.a, w.b]) { const seen = await mine(t.c); for (const r of all) { if ((await w.store.get('reports', r.id)).done) continue; assert.equal((await t.c.post(`/reports/${r.id}/done`)).status, seen.includes(r.id) ? 200 : 404); } }
});
