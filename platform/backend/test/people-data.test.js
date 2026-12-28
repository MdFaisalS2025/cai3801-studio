// "Download my data", deleting an account and the class export follow collections.js. Fictional people only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { COLLECTIONS } from '../classroom/collections.js';
import { eraseRecords, unlinkPerson } from '../classroom/people-data.js';
import { createMemoryDocStore } from '../classroom/store.js';
import { boot, WORK } from './helpers.mjs';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'classroom');
const byName = new Map(COLLECTIONS.map((c) => [c.name, c]));
// Holds nothing about one person: the class record, server state, and "this link was used" marks that expire.
const TECHNICAL = new Set(['meta', 'classes', 'tokenuse']);

test('every collection the server writes is in collections.js', () => {
  const missing = [], unclear = [];
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js'))) {
    const text = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const m of text.matchAll(/\bstore\.(?:put|create|putIf|putMany)\(\s*(?:['"`]([A-Za-z_]+)['"`]|([\w.]+))/g)) {
      let name = m[1];
      if (!name) { const v = new RegExp(`const ${m[2]}\\s*=\\s*['"\`](\\w+)['"\`]`).exec(text); name = v && v[1]; }
      if (!name) { if (!(f === 'people-data.js' && m[2] === 'c.name')) unclear.push(`${f}: ${m[0]}`); continue; }
      if (!byName.has(name) && !TECHNICAL.has(name)) missing.push(`${f}: ${name}`);
    }
  }
  assert.deepEqual(missing, [], 'add these to collections.js');
  assert.deepEqual(unclear, [], 'write the collection name in the call, so this test can read it');
  assert.equal(byName.size, COLLECTIONS.length, 'no name twice');
});

const ME = 'usr_me', OTHER = 'usr_other', CLS = 'cls_1', LOGIN = 'annexample';
/** One record per collection that ties to the person the way the list says, and one that ties to someone else. */
async function fill(store) {
  for (const c of COLLECTIONS) {
    if (c.owner === 'account') continue;
    for (const [who, login] of [[ME, LOGIN], [OTHER, 'boexample']]) {
      const id = `${c.name}-${who}`;
      if (c.owner === 'user') await store.put(c.name, id, { classId: CLS, userId: who, v: 1 });
      if (c.owner === 'login') await store.put(c.name, id, { classId: CLS, sisLoginId: login, userId: c.name === 'roster' ? who : null, name: who });
      for (const k of c.also || []) await store.put(c.name, `${id}-${k}`, { classId: CLS, userId: OTHER, [k]: who });
    }
    if (c.unlink) await store.put(c.name, c.name + '-shared', { classId: CLS, userId: OTHER, [c.unlink]: [{ userId: ME, name: 'Ann Example' }, { userId: OTHER, name: 'Bo' }] });
    if (c.owner === 'list') await store.put(c.name, c.name + '-shared', { classId: CLS, rev: 3, by: 'usr_ta', list: [{ userId: ME, name: 'Ann Example' }, { userId: OTHER, name: 'Bo' }, { sisLoginId: LOGIN, missing: 2 }] });
  }
}

test('deleting an account covers every collection the list names, and all that was covered before the list', async () => {
  const store = createMemoryDocStore(); await fill(store);
  await eraseRecords(store, { id: ME, classId: CLS });
  for (const c of COLLECTIONS) {
    if (c.owner === 'account') continue;
    if (c.by) { assert.equal((await store.find(c.name)).length, 2, `${c.name} is left to ctx.${c.by}`); continue; } // roster-groups.test.js covers it
    const all = await store.find(c.name), text = JSON.stringify(all);
    if (c.erase === 'keep') { if (c.owner === 'list') assert.ok(text.includes(ME)); continue; }
    for (const mark of [ME, LOGIN, 'Ann Example']) assert.ok(!text.includes(mark), `${c.name} still has ${mark}`);
    assert.ok(text.includes(OTHER), `${c.name}: other people's records stay`);
  }
  // What the hand-written version removed, kept here so the list can't lose one.
  for (const n of ['state', 'evlog', 'prompts', 'subs', 'subver', 'sessions', 'checks', 'posts', 'reports', 'tokens', 'notes', 'pushsubs', 'nudgelog', 'podevents', 'stats', 'resetreq']) assert.equal(byName.get(n)?.erase, 'delete', n);
  assert.deepEqual(byName.get('tokens').also, ['by']); assert.deepEqual(byName.get('notes').also, ['about']); assert.equal(byName.get('posts').unlink, 'tags');
  assert.equal(byName.get('audit').erase, 'keep');
});

test("a TA's deleted account: contact records keep who made the contact", async () => {
  const store = createMemoryDocStore();
  await store.put('contacts', 'k1', { classId: CLS, userId: OTHER, taId: ME });
  await store.put('contactlists', 'g:w1', { classId: CLS, by: ME, list: [{ userId: OTHER }] });
  await eraseRecords(store, { id: ME, classId: CLS });
  assert.equal((await store.get('contacts', 'k1')).taId, ME);
  assert.equal((await store.get('contactlists', 'g:w1')).by, ME);
});

test('unlinking takes out rows, map keys, fields and record ids, and leaves the rest alone', () => {
  const doc = { id: 'x', classId: CLS, userId: ME, name: 'Ann Example', by: ME, from: 'g1', people: [ME, OTHER], subId: ME + ':w1-build', map: { [ME]: 1, [OTHER]: 2 }, rows: [{ sisLoginId: LOGIN, n: 1 }, { sisLoginId: 'boexample', n: 2 }] };
  const before = structuredClone(doc);
  const r = unlinkPerson(doc, ME, new Set([LOGIN]));
  assert.deepEqual(doc, before, 'the input is not changed');
  assert.deepEqual(r.doc, { id: 'x', classId: CLS, userId: null, name: null, by: ME, from: 'g1', people: [OTHER], subId: null, map: { [OTHER]: 2 }, rows: [{ sisLoginId: 'boexample', n: 2 }] });
  assert.equal(r.changed, true);
  assert.equal(unlinkPerson({ id: 'y', list: [{ userId: OTHER }] }, ME).changed, false);
});

test('an edit to a shared list during a deletion is not lost', async () => {
  const store = createMemoryDocStore();
  await store.put('contactlists', 'g:w1', { classId: CLS, rev: 1, list: [{ userId: ME }] });
  let once = true;
  const racing = { ...store, async putIf(...a) { if (once) { once = false; const d = await store.get('contactlists', 'g:w1'); await store.put('contactlists', 'g:w1', { ...d, rev: 2, list: [...d.list, { userId: OTHER, note: 'added' }] }); } return store.putIf(...a); } };
  await eraseRecords(racing, { id: ME, classId: CLS });
  const d = await store.get('contactlists', 'g:w1');
  assert.deepEqual(d.list, [{ userId: OTHER, note: 'added' }]); assert.equal(d.rev, 3);
});

test("a student's download: every collection marked for it, and no staff notes, keys or unreleased scores", async () => {
  const x = await boot();
  const s = await x.join('Ann Example');
  for (const c of COLLECTIONS) if (c.owner !== 'account' && c.name !== 'sessions') await x.db.put(c.name, 'mine-' + c.name, { classId: x.cid, userId: s.id, mark: 'mark-' + c.name, staffNote: 'SECRET', answerKey: 'SECRET', nested: { taNote: 'SECRET' } });
  await s('POST', '/api/c/me/submissions', { key: 'w1-build', text: WORK });
  const id = `${s.id}:w1-build`, sub = await x.db.get('subs', id);
  await x.db.put('subs', id, { ...sub, status: 'faculty', why: 'SECRET', ta: { c1: 2 }, comment: 'SECRET', reviewedBy: 'SECRET', ai: { crit: 'SECRET' }, checks: { objective: { pts: 1, max: 2 }, flags: ['SECRET'], identity: ['SECRET'] }, history: [...sub.history, { at: 'x', role: 'ta', name: 'SECRET', action: 'sent to faculty: SECRET' }] });
  const r = await s('GET', '/api/c/me/export');
  assert.equal(r.s, 200);
  assert.ok(!r.text.includes('SECRET'));
  for (const c of COLLECTIONS) if (!['account'].includes(c.owner) && c.name !== 'sessions') assert.equal(r.text.includes(`mark-${c.name}"`), c.student, c.name);
  const mine = r.d.submissions.find((d) => d.id === id);
  assert.equal(mine.status, 'pending'); assert.equal(mine.text, WORK); assert.equal(mine.ta, undefined);
  await x.db.put('subs', id, { ...(await x.db.get('subs', id)), status: 'released', comment: 'Nice work' });
  assert.equal((await s('GET', '/api/c/me/export')).d.submissions.find((d) => d.id === id).comment, 'Nice work');
  await x.close();
});

test('the class export: the collections the list marks, one at a time, and a failure is visible', async () => {
  const x = await boot();
  await x.join();
  for (const c of COLLECTIONS) if (c.owner !== 'account') for (let i = 0; i < 3; i += 1) await x.db.put(c.name, `${c.name}${i}`, { classId: x.cid, v: 'x' });
  let now = 0, most = 0; const reads = [];
  x.ctl.before = async (op, coll, a) => { if (op !== 'find' || !a[1]?.classId) return; now += 1; most = Math.max(most, now); reads.push(coll); await new Promise((r) => setTimeout(r, 2)); now -= 1; };
  const r = await x.fac('GET', '/api/c/class/export.json');
  assert.deepEqual(Object.keys(r.d), ['exportedAt', 'class', ...COLLECTIONS.filter((c) => c.klass).map((c) => c.name)]);
  assert.equal(most, 1); assert.equal(r.d.answers.length, 3); assert.equal(r.d.users.length, 2);
  assert.ok(!r.text.includes('scrypt'));
  assert.match(r.h.get('content-disposition'), /cai3801-class-data-\d{4}-\d\d-\d\d\.json/);
  x.ctl.fail = (op, coll) => op === 'find' && coll === 'posts';
  await assert.rejects(x.fac('GET', '/api/c/class/export.json'), 'a cut-off file is a failed download');
  await x.close();
});
