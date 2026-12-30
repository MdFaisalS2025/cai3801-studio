// "Repair one skill" and the value ledger: ungraded, shown to the student only, and never part of credit or progress. Fictional people.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from './helpers.mjs';
import { NEW_CLASS } from '../classroom/settings.js';
import { BY_ID, IMPROVE as I, MARK, WEEK_REPAIRS } from '../classroom/core-files.js';

const WEEK7 = Date.parse('2027-02-24T15:00:00Z'), DAY = 86400_000;
async function world(T, features = {}) {
  const t = { now: WEEK7 }, x = await boot({ clock: () => t.now }); T.after(x.close);
  const set = async (f) => x.db.put('classes', x.cid, { ...await x.db.get('classes', x.cid), termStart: '2027-01-11', breakStart: '2027-03-15', features: { ...NEW_CLASS, firstWeek: 4, ...f } });
  await set(features); const s = await x.join('Riley Morgan');
  return { ...x, t, set, s, get: async () => (await s('GET', '/api/c/me/improve')).d, fix: (b) => s('POST', '/api/c/me/improve', b), led: (b) => s('POST', '/api/c/me/ledger', b) };
}
const key = (w, comp) => { const it = WEEK_REPAIRS[w].find((x) => x.comp === comp), a = MARK.revealItem(it).a; return { it, a, wrong: MARK.redactItem(it, 'x').o.map((o) => o.id).find((x) => x !== a) }; };
const ROW = { who: 'Store managers', number: 'Texas margin up 2 points', cost: 'Two days of work', risk: 'Fewer people buy', sure: 'some' };

test('the weakest skill is one of the four that already has a line, and next week always has a recheck', () => {
  const line = (id, right, shown = true) => ({ id, right, shown });
  assert.equal(I.weakest([line('analytics', 0.1), line('critical', 0.6), line('design', 0.4), line('communication', 0.2, false)]), 'design');
  assert.equal(I.weakest([line('analytics', 0.1), line('critical', null, false)]), null);
  for (const w of I.REPAIR_WEEKS) for (const c of I.IMPROVE_SKILLS) { const b = I.recheckOf(c, Object.values(BY_ID).filter((x) => x.week === w + 1)); assert.ok(b && (b.move || BY_ID[b.itemId].comp === c), `week ${w} ${c}`); }
});

test('a repair: no key before the tries are over, two tries, then a rule of their own', async (T) => {
  const w = await world(T), k = key(7, 'design'), before = await w.get();
  assert.deepEqual(Object.keys(before.improve.items), ['5', '6', '7']); assert.equal(before.improve.weakest, null);
  for (const it of Object.values(WEEK_REPAIRS).filter(Boolean).flat()) assert.ok(!JSON.stringify(before).includes(it.w), it.id);
  assert.equal((await w.fix({ week: 7, rule: 'Compare the same months with each other' })).s, 409, 'the exercise comes first');
  assert.equal((await w.fix({ week: 7, itemId: k.it.id, pick: 'nonsense' })).s, 400);
  let r = (await w.fix({ week: 7, itemId: k.it.id, pick: k.wrong })).d.improve.records[0];
  assert.deepEqual([r.tries, r.right, r.reveal], [1, null, null]);
  assert.equal((await w.fix({ week: 7, itemId: key(7, 'critical').it.id, pick: 'x' })).s, 409, 'one skill a week');
  r = (await w.fix({ week: 7, itemId: k.it.id, pick: k.a })).d.improve.records[0];
  assert.equal(r.right, true); assert.equal(r.reveal.w, k.it.w); assert.equal(BY_ID[r.back.itemId].week, 8);
  assert.equal((await w.fix({ week: 7, itemId: k.it.id, pick: k.a })).s, 409);
  assert.equal((await w.fix({ week: 7, rule: 'be careful' })).s, 400);
  r = (await w.fix({ week: 7, rule: 'Compare the same months with each other' })).d.improve.records[0]; assert.equal(r.text, 'Compare the same months with each other');
  const me = (await w.db.find('users', { classId: w.cid })).find((u) => u.name === 'Riley Morgan').id;
  assert.equal(await w.db.get('progress', me), null, 'nothing reaches progress'); assert.deepEqual(await w.db.find('answers', { userId: me }), []);
  // next week the recheck is their first try on that question
  w.t.now += 7 * DAY; await w.db.put('progress', me, { classId: w.cid, userId: me, seq: 1, n: 1, weeks: {}, items: { [r.back.itemId]: { week: 8, comp: 'design', move: 'judge', first: 1, wk: 8 } } });
  assert.equal((await w.get()).improve.records[0].seen, 'right');
});

test('weeks 4, 9 and 12 have a short note; closed weeks, other weeks and an ended class are refused', async (T) => {
  const w = await world(T), note = { hard: 'The join doubled my rows twice', next: 'Count rows before and after joining' };
  assert.equal((await w.fix({ week: 4, note: { hard: 'x', next: note.next } })).s, 400);
  assert.deepEqual((await w.fix({ week: 4, note })).d.improve.records[0].note, note);
  assert.equal((await w.fix({ week: 3, note })).s, 403, 'before the first Studio week'); assert.equal((await w.fix({ week: 9, note })).s, 403, 'not open yet'); assert.equal((await w.fix({ week: 99, note })).s, 400);
  w.t.now = Date.parse('2027-05-01T15:00:00Z'); assert.equal((await w.fix({ week: 14, note })).s, 404, 'week 14 has none'); assert.equal((await w.led({ week: 7, ...ROW })).s, 200);
  w.t.now = Date.parse('2027-07-20T15:00:00Z'); assert.equal((await w.led({ week: 7, ...ROW })).s, 403); assert.equal((await w.get()).ledger.length, 1, 'still readable');
});

test('the ledger keeps one row a week, for the student only', async (T) => {
  const w = await world(T);
  for (const k of ['who', 'number', 'cost', 'risk']) assert.equal((await w.led({ week: 6, ...ROW, [k]: 'one' })).s, 400, k);
  assert.equal((await w.led({ week: 6, ...ROW, sure: 'toString' })).s, 400);
  await w.led({ week: 7, ...ROW }); await w.led({ week: 6, ...ROW }); const d = (await w.led({ week: 6, ...ROW, who: 'Ohio <b>stores</b>' })).d;
  assert.deepEqual(d.ledger.map((r) => [r.week, r.who]), [[6, 'Ohio <b>stores</b>'], [7, 'Store managers']]);
  const other = await w.join('Sam Rivera'); assert.deepEqual((await other('GET', '/api/c/me/improve')).d.ledger, []);
  assert.equal((await w.fac('GET', '/api/c/me/improve')).s, 403);
  assert.ok(!(await w.fac('GET', '/api/c/class/export')).text.includes('Ohio <b>stores')); assert.ok((await w.s('GET', '/api/c/me/export')).text.includes('Texas margin up 2 points'));
  await w.set({ ledger: false }); assert.equal((await w.led({ week: 6, ...ROW })).s, 404); assert.equal((await w.get()).ledger, null);
  await w.set({ improve: false }); assert.equal((await w.fix({ week: 7, rule: 'x' })).s, 404); assert.equal((await w.get()).improve, null);
});
