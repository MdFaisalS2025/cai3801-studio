// How alike the week's ideas are, and the "common idea" note. Fictional people and ideas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wordsOf, alikeness, alikeTo, commonOnes } from '../classroom/ideas.js';
import { NEW_CLASS } from '../classroom/settings.js';
import { boot } from './helpers.mjs';

const DAY = 86400_000, MON_W6 = Date.parse('2027-02-15T15:00:00Z'), set = (t) => wordsOf(t);
const SAME = 'Bundle slow chairs beside popular desks, then refund delivery during quiet mornings';
const ODD = ['Lend empty showrooms to local painters', 'Invite retired carpenters for repair clinics', 'Rent forklifts overnight to bakeries', 'Swap brochures against audio postcards', 'Photograph customer kitchens every spring'];

test('alikeness is the average of every pair: 0 for nothing shared, 100 for the same words', () => {
  assert.equal(alikeness([set(SAME), set(SAME), set(SAME)]), 100); assert.equal(alikeness([set(ODD[0]), set(ODD[1])]), 0);
  assert.equal(alikeness([set(SAME)]), null); assert.equal(alikeness([]), null);
  const l = [...ODD, SAME, SAME, SAME + ' ' + ODD[1]].map(set); let sum = 0, n = 0;
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { sum += [...l[i]].filter((x) => l[j].has(x)).length / Math.sqrt(l[i].size * l[j].size); n++; }
  assert.equal(alikeness(l), Math.round((100 * sum) / n), 'the short sum gives the same answer as every pair');
  assert.equal(alikeTo([set(SAME), set(ODD[0])], set(SAME)), 50); assert.equal(alikeTo([set(SAME)], new Set()), null);
  assert.deepEqual([...wordsOf("Dana's chairs, the CHAIR", new Set(['dana']))], ['chair']);
});
test('common: enough classmates with a similar idea, and at least 5% of a large class', () => {
  const l = [...Array(11).fill(SAME), ...ODD].map(set); assert.deepEqual(commonOnes(l, 10), [...Array(11).keys()]);
  assert.deepEqual(commonOnes(l.slice(1), 10), [], 'nine others are not ten');
  const big = [...Array(12).fill(SAME), ...Array.from({ length: 388 }, (_, i) => `unique${i} other${i} plain${i} word${i}`)].map(set); assert.deepEqual(commonOnes(big, 10), [], '11 of 400 is not common');
  const t = Date.now(); commonOnes(Array(650).fill(0).map((_, i) => set(SAME + ' extra' + i)), 10); assert.ok(Date.now() - t < 1500);
});

async function world(features = {}) {
  const t = { now: MON_W6 }, x = await boot({ clock: () => t.now });
  const set = async (f) => x.db.put('classes', x.cid, { ...await x.db.get('classes', x.cid), termStart: '2027-01-11', breakStart: '2027-03-15', features: { ...NEW_CLASS, ...f } });
  await set(features);
  const idea = async (id, own, at = MON_W6 - 3 * DAY) => {
    await x.db.put('answers', `${id}:w05-stretch:before:1`, { userId: id, classId: x.cid, itemId: 'w05-stretch', stage: 'before', attempt: 1, week: 5, move: 'stretch', response: { own }, at: new Date(at).toISOString(), seq: 1 });
    await x.db.put('progress', id, { classId: x.cid, userId: id, seq: 1, n: 1, weeks: {}, items: { 'w05-stretch': { week: 5, move: 'stretch', before: 1, tries: 0 } } });
  };
  for (let i = 0; i < 16; i += 1) { await x.db.put('users', 'usr_' + i, { classId: x.cid, role: 'student', name: 'Student ' + i, email: `p${i}@example.test`, section: '001' }); await idea('usr_' + i, i < 11 ? SAME : ODD[i - 11]); }
  await x.db.put('tagroups', 'g1', { classId: x.cid, name: 'Group 1' }); await x.db.put('tagroups', 'g2', { classId: x.cid, name: 'Group 2' });
  for (let i = 0; i < 16; i += 1) await x.db.put('tamembers', `${x.cid}:p${i}`, { classId: x.cid, sisLoginId: 'p' + i, userId: 'usr_' + i, groupId: i < 11 ? 'g1' : 'g2', active: true });
  return { ...x, t, set, idea, ideas: async (c = x.fac) => c('GET', '/api/c/class/ideas') };
}
test('faculty see one figure for each group, set once; small groups, open weeks and other people get nothing', async () => {
  const w = await world(), r = await w.ideas(); assert.equal(r.s, 200, r.text);
  const five = r.d.weeks.find((x) => x.week === 5); assert.deepEqual(five.groups.map((g) => [g.name, g.alike]), [['Group 1', 100]], 'five people in group 2 are too few');
  assert.ok(five.alike > 40 && five.alike < 60, String(five.alike)); assert.deepEqual(r.d.weeks.find((x) => x.week === 6), { week: 6, open: true }); assert.deepEqual(r.d.weeks[0], { week: 1, few: true });
  assert.ok(!/usr_|Student \d|Bundle|chair/i.test(r.text), 'no names and no words from an idea');
  await w.idea('usr_12', SAME); await w.db.del('answers', 'usr_1:w05-stretch:before:1'); assert.deepEqual((await w.ideas()).d, r.d);
  const s = await w.join('Riley Morgan'); assert.equal((await w.ideas(s)).s, 403);
  const link = (await w.fac('POST', '/api/c/class/ta-invite', { all: true })).d.link.split('#')[1], ta = w.client(); await ta('POST', '/api/c/link/use', { token: link, name: 'Tia Example', email: 'tia@example.test', password: 'fictional pass phrase 2' });
  assert.equal((await w.ideas(ta)).s, 403); await w.close();
});
test('the note: off by default, only after the week closes, only for an idea in time, and it never changes', async () => {
  const w = await world(), s = await w.join('Riley Morgan'), me = (await w.db.find('users', { classId: w.cid })).find((u) => u.name === 'Riley Morgan').id;
  const seen = async (n = 5) => (await s('GET', '/api/c/me/weeks/' + n)).d; await w.idea(me, SAME);
  assert.ok(!('commonIdea' in await seen()), 'off'); assert.equal(await w.db.get('commonideas', w.cid + ':w5'), null, 'nothing is worked out while it is off');
  await w.set({ commonIdea: true }); w.t.now = MON_W6 - 2 * DAY; assert.ok(!('commonIdea' in await seen()), 'the week is open');
  w.t.now = MON_W6; assert.equal((await seen()).commonIdea, true); assert.ok(!('commonIdea' in await seen(4)), 'no idea that week');
  await w.idea(me, ODD[0]); assert.equal((await seen()).commonIdea, true, 'worked out once');
  await w.idea(me, SAME, MON_W6 - 1000); assert.ok(!('commonIdea' in await seen()), 'a late idea was not compared');
  const doc = await w.db.get('commonideas', w.cid + ':w5'); assert.deepEqual(Object.keys(doc.list[0]), ['userId']);
  const mine = await s('GET', '/api/c/me/export'); assert.ok(!/commonideas/.test(mine.text)); await w.close();
  const v = await world({ commonIdea: true }), r = await v.join('Riley Morgan'), id = (await v.db.find('users', { classId: v.cid })).find((u) => u.name === 'Riley Morgan').id; await v.idea(id, ODD[2] + ' beside harbor cranes');
  assert.equal((await r('GET', '/api/c/me/weeks/5')).d.commonIdea, false); await v.close();
});
test('likeness to the AI idea: a figure when the week has one, nothing when it does not', async () => {
  const none = await world(); assert.equal((await none.ideas()).d.weeks[4].ai, null); await none.close();
  const w = await world(); await w.db.put('bank', w.cid + ':w05-ai', { classId: w.cid, v: 1, kind: 'stretch', week: 5, data: { idea: SAME } });
  const five = (await w.ideas()).d.weeks[4]; assert.equal(five.ai, 69, '11 of 16 are the same as the AI idea'); assert.equal(five.groups[0].ai, 100); await w.close();
});
test('deleting an account takes the student off the common list', async () => {
  const w = await world({ commonIdea: true }), s = await w.join('Riley Morgan'), u = (await w.db.find('users', { classId: w.cid })).find((x) => x.name === 'Riley Morgan');
  await w.idea(u.id, SAME); await s('GET', '/api/c/me/weeks/5'); const n = (await w.db.get('commonideas', w.cid + ':w5')).list.length;
  const d = await w.fac('POST', '/api/c/students/' + u.id + '/delete', { confirm: u.email }); assert.ok(d.s < 300, d.text);
  const left = (await w.db.get('commonideas', w.cid + ':w5')).list; assert.equal(left.length, n - 1); assert.ok(!left.some((x) => x.userId === u.id)); await w.close();
});
