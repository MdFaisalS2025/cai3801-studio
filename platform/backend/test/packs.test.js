// Study packs, the weekly summary, tutor topics and the change log. Fictional people only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { missedItems, topicTotals, TOPIC } from '../classroom/packs.js';
import { NEW_CLASS } from '../classroom/settings.js';
import { BY_ID } from '../classroom/core-files.js';
import { boot } from './helpers.mjs';

const MON_W6 = Date.parse('2027-02-15T15:00:00Z'), DAY = 86400_000;
const W5 = Object.values(BY_ID).filter((i) => i.week === 5 && i.item.measured).map((i) => i.id);
async function world({ students = 14 } = {}) {
  const t = { now: MON_W6 }, x = await boot({ clock: () => t.now });
  await x.db.put('classes', x.cid, { ...await x.db.get('classes', x.cid), termStart: '2027-01-11', breakStart: '2027-03-15', features: { ...NEW_CLASS } });
  const link = (await x.fac('POST', '/api/c/class/ta-invite', { all: true })).d.link.split('#')[1], ta = x.client();
  ta.id = (await ta('POST', '/api/c/link/use', { token: link, name: 'Tia Example', email: 'tia@example.test', password: 'fictional pass phrase 2' })).d.user.id;
  await x.db.put('users', ta.id, { ...await x.db.get('users', ta.id), ferpaTrainedAt: '2027-01-05' });
  const wrong = (i, first) => x.db.put('progress', 'usr_' + i, { classId: x.cid, userId: 'usr_' + i, weeks: {}, items: { [W5[0]]: { week: 5, first, wk: 5 }, [W5[1]]: { week: 5, first: 1, wk: 5 } } });
  for (let i = 0; i < students; i += 1) { await x.db.put('users', 'usr_' + i, { classId: x.cid, role: 'student', name: 'Student ' + i, email: `p${i}@example.test`, section: '001' }); await wrong(i, i < 8 ? 0 : 1); }
  const s = await x.join('Riley Morgan');
  const week = async (n = 5, c = ta) => (await c('GET', '/api/c/class/weekly/' + n)).d;
  return { ...x, t, ta, s, week, wrong, save: (b, c = ta) => c('POST', '/api/c/class/packs/5', { title: 'Week 5 review', points: 'Check the total first.', items: [W5[0]], reads: ['4a'], rev: 0, ...b }), sign: (rev, on = true, c = ta) => c('POST', '/api/c/class/packs/5/sign', { rev, on }) };
}

test('most missed: only questions with enough first tries, only steps, never an exact count', () => {
  const p = (n, wrong, id) => Array.from({ length: n }, (_, i) => ({ items: { [id]: { week: 5, first: i < wrong ? 0 : 1 } } }));
  assert.deepEqual(missedItems(p(9, 9, W5[0]), 5, 10), []);
  assert.deepEqual(missedItems(p(20, 10, W5[0]), 5, 10), [{ id: W5[0], least: 20, tried: '20 to 29', missed: '50%' }]);
  assert.deepEqual(missedItems(p(20, 2, W5[0]), 5, 10), [], 'nearly everyone got it right');
  assert.deepEqual(missedItems(p(20, 10, 'w05-private-bank'), 5, 10), [], 'a private question is never named');
  assert.deepEqual(topicTotals({ '4a': 9, '6a': 10, '6b': 31 }, 10), [{ topic: '6b', least: 30, students: '30 to 39' }, { topic: '6a', least: 10, students: '10 to 19' }]);
  assert.ok(TOPIC.test('4a') && !TOPIC.test('Riley') && !TOPIC.test('4a '));
});
test('the weekly summary is set when the week closes and one more answer never changes it', async () => {
  const w = await world(), first = await w.week();
  assert.deepEqual(first.missed, [{ id: W5[0], q: BY_ID[W5[0]].item.q || BY_ID[W5[0]].item.case, tried: '10 to 19', missed: '60%' }]);
  await w.wrong(20, 0); await w.wrong(21, 0); await w.db.del('progress', 'usr_1');
  assert.deepEqual(await w.week(), first);
  const open = await w.week(6); assert.deepEqual([open.open, open.missed, open.topics], [true, [], []]);
  assert.ok(!/usr_|Student \d/.test(JSON.stringify(first)));
  await w.close();
});
test('students see a pack only after a sign-off, and any edit takes it away until it is signed again', async () => {
  const w = await world(), seen = async () => (await w.s('GET', '/api/c/me/packs')).d.packs;
  const a = await w.save(); assert.equal(a.s, 200, a.text); assert.equal(a.d.pack.signed, null); assert.deepEqual(await seen(), []);
  const b = await w.sign(a.d.pack.rev); assert.equal(b.d.pack.signed.by, 'Tia Example');
  const [p] = await seen(); assert.deepEqual(Object.keys(p).sort(), ['items', 'points', 'reads', 'title', 'week']);
  assert.deepEqual(p.items, [{ id: W5[0], q: BY_ID[W5[0]].item.q || BY_ID[W5[0]].item.case }]);
  assert.ok(!/Tia|signed|usr_/.test(JSON.stringify(p)));
  const c = await w.save({ points: 'Check the total first. Then chart.', rev: b.d.pack.rev }, w.fac); assert.equal(c.d.pack.signed, null); assert.deepEqual(await seen(), []);
  assert.equal((await w.sign(b.d.pack.rev)).s, 409, 'signing needs the version that was read');
  assert.equal((await w.save({ rev: 1 })).s, 409, 'two editors do not overwrite each other');
  const d = await w.sign(c.d.pack.rev, true, w.fac); assert.equal((await seen()).length, 1);
  await w.sign(d.d.pack.rev, false); assert.deepEqual(await seen(), []);
  await w.close();
});
test('a pack takes only public questions of its week, real readings and plain text; a future week stays closed to students', async () => {
  const w = await world();
  for (const b of [{ items: ['w05-private-bank'] }, { items: [Object.keys(BY_ID).find((i) => i.startsWith('w06-'))] }, { reads: ['zz'] }, { title: '' }, { points: 5 }, { items: Array(9).fill(W5[0]) }]) assert.equal((await w.save(b)).s, 400, JSON.stringify(b));
  const f = await w.ta('POST', '/api/c/class/packs/7', { title: 'Next', points: 'Later.', items: [], reads: [], rev: 0 }); await w.ta('POST', '/api/c/class/packs/7/sign', { rev: f.d.pack.rev, on: true });
  assert.deepEqual((await w.s('GET', '/api/c/me/packs')).d.packs, []);
  for (const p of ['/class/packs/5', '/class/packs/5/sign', '/class/changes/5']) assert.equal((await w.s('POST', '/api/c' + p, {})).s, 403);
  assert.equal((await w.s('GET', '/api/c/class/weekly/5')).s, 403);
  await w.close();
});
test('topics: counted once per student, no name or text kept, invisible until the week closes, then the codes are gone', async () => {
  const w = await world(), ask = (c, b) => c('POST', '/api/c/me/topics', b);
  const people = [w.s]; for (let i = 0; i < 10; i += 1) people.push(await w.join('Student ' + i));
  assert.deepEqual((await ask(w.s, { week: 6, topic: '4a', text: 'My name is Riley', userId: 'x' })).d, { ok: true });
  const before = await w.week(6);
  for (const c of people) { await ask(c, { week: 6, topic: '4a' }); await ask(c, { week: 6, topic: '4a' }); }
  for (const c of people.slice(0, 9)) await ask(c, { week: 6, topic: '6a' });
  assert.deepEqual(await w.week(6), before, 'nothing moves while the week is open');
  const codes = await w.db.find('topiccodes'), kept = JSON.stringify([codes, await w.db.find('topickeys')]);
  assert.equal(codes.length, 11 + 9); for (const c of people) assert.ok(!kept.includes(c.id), 'no account id'); assert.ok(!/Riley/.test(kept));
  for (const b of [{ week: 6, topic: 'Riley Morgan' }, { week: 5, topic: '4a' }, { week: 6 }]) assert.equal((await ask(w.s, b)).s, 400);
  // a deleted student leaves the count, and nothing else tells
  assert.equal((await w.fac('POST', `/api/c/students/${people[10].id}/delete`, { confirm: people[10].email })).s, 200);
  assert.equal((await w.db.find('topiccodes')).length, 19);
  w.t.now += 7 * DAY; await w.app.locals.sweep();
  assert.deepEqual([(await w.db.find('topiccodes')).length, (await w.db.find('topickeys')).length], [0, 0]);
  const done = await w.week(6); assert.deepEqual(done.topics, [{ topic: '4a', students: '10 to 19' }], '9 students is not shown');
  assert.ok(!/6a/.test(JSON.stringify(await w.db.find('weektotals'))), 'the small topic is not even stored');
  await w.close();
});
test('topics are not collected without class dates or after the deadline', async () => {
  const w = await world(), c = await w.db.get('classes', w.cid);
  await w.db.put('classes', w.cid, { ...c, dues: { 6: '2027-02-14' } });
  assert.equal((await w.s('POST', '/api/c/me/topics', { week: 6, topic: '4a' })).s, 200); assert.equal((await w.db.find('topiccodes')).length, 0);
  await w.db.put('classes', w.cid, { ...c, termStart: 'Spring' });
  assert.equal((await w.s('POST', '/api/c/me/topics', { week: 1, topic: '4a' })).s, 200); assert.equal((await w.db.find('topiccodes')).length, 0);
  await w.close();
});
test('one change is logged each week, with who and when, and two people do not overwrite each other', async () => {
  const w = await world(), log = (b, c = w.ta) => c('POST', '/api/c/class/changes/5', b);
  assert.equal((await w.week()).change, null);
  assert.equal((await log({ text: '', rev: 0 })).s, 400);
  const a = await log({ text: 'Added a second example of a total row.', rev: 0 }); assert.deepEqual([a.d.change.by, a.d.change.rev], ['Tia Example', 1]);
  assert.equal((await log({ text: 'Mine', rev: 0 }, w.fac)).s, 409);
  assert.equal((await log({ text: 'Added two examples.', rev: 1 }, w.fac)).d.change.text, 'Added two examples.');
  assert.deepEqual((await w.week()).changes, [{ week: 5, text: 'Added two examples.' }]);
  await w.close();
});
test('650 students: the summary reads progress once, ever', async () => {
  const w = await world({ students: 650 }); w.ctl.calls = {};
  const all = await Promise.all(Array.from({ length: 6 }, () => w.week()));
  assert.ok(all.every((d) => d.missed.length === 0)); assert.equal(w.ctl.calls['find:progress'], 1); // 8 of 650 missed it
  w.ctl.calls = {}; await w.week(); assert.equal(w.ctl.calls['find:progress'], undefined); assert.ok(!w.ctl.calls['find:users']);
  await w.close();
});
