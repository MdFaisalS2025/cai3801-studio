// Saves that must not undo each other, late repairs, tapped notifications and removed questions. Fictional people.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from './helpers.mjs';
import { NEW_CLASS } from '../classroom/settings.js';
import { createMemoryDocStore } from '../classroom/store.js';
import { createNotifier } from '../classroom/notify.js';
import { IMPROVE as I, BY_ID, MARK, WEEK_REPAIRS } from '../classroom/core-files.js';

test('Course plan in two tabs: each save changes only its own week', async (T) => {
  const x = await boot({ clock: () => Date.parse('2027-02-01T15:00:00Z') }); T.after(x.close);
  await x.db.put('classes', x.cid, { ...await x.db.get('classes', x.cid), termStart: '2027-01-11', breakStart: '2027-03-15' });
  const acts = async (body) => (await x.fac('POST', '/api/c/class/activities', body)).d.class.acts;
  await acts({ acts: { 'w3-build': { note: 'From tab one' } }, only: ['w3-build'] });
  let now = await acts({ acts: { 'w5-build': { note: 'From tab two' } }, only: ['w5-build'] });
  assert.equal(now['w3-build'].note, 'From tab one'); assert.equal(now['w5-build'].note, 'From tab two');
  now = await acts({ acts: {}, only: ['w3-build'] }); assert.deepEqual(Object.keys(now), ['w5-build'], 'an emptied week is cleared');
  const dues = async (body) => { const r = await x.fac('POST', '/api/c/class/settings', body); assert.equal(r.s, 200, r.text); return r.d.class.dues; };
  await dues({ dues: { 3: '2027-01-30' }, dueWeeks: [3] });
  assert.deepEqual(await dues({ dues: { 4: '2027-02-06' }, dueWeeks: [4] }), { 3: '2027-01-30', 4: '2027-02-06' });
  assert.deepEqual(await dues({ dues: {}, dueWeeks: [3] }), { 4: '2027-02-06' });
});

test('a repair done after next week\'s question says nothing about that answer', async (T) => {
  const x = await boot({ clock: () => Date.parse('2027-03-03T15:00:00Z') }); T.after(x.close);
  await x.db.put('classes', x.cid, { ...await x.db.get('classes', x.cid), termStart: '2027-01-11', breakStart: '2027-03-15', features: { ...NEW_CLASS, firstWeek: 1 } });
  const s = await x.join('Riley Morgan'), it = WEEK_REPAIRS[7].find((r) => r.comp === 'design'), back = I.recheckOf('design', Object.values(BY_ID).filter((i) => i.week === 8));
  assert.ok(back.itemId); await x.db.put('progress', s.id, { classId: x.cid, userId: s.id, seq: 1, n: 1, weeks: {}, items: { [back.itemId]: { week: 8, comp: 'design', move: 'judge', first: 0, wk: 8 } } });
  const r = (await s('POST', '/api/c/me/improve', { week: 7, itemId: it.id, pick: MARK.revealItem(it).a })).d.improve.records[0];
  assert.equal(r.right, true); assert.equal(r.back, null); assert.equal(r.seen, null);
});

test('a tapped notification opens the page it is about', async () => {
  const store = createMemoryDocStore(), sent = [], wait = [];
  const n = createNotifier({ store, clock: () => Date.parse('2027-02-01T15:00:00Z'), later: (p) => wait.push(p), send: async (sub, body) => { sent.push(JSON.parse(body)); } });
  await store.put('pushsubs', 'd1', { userId: 'u1', at: '2027-01-20', sub: { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: {} } });
  const u = { id: 'u1', name: 'Riley Morgan', role: 'student', classId: 'c1', notify: { push: true, quiet: false } };
  await n.event(u, 'grades', 'grades', { week: 5 }, { view: 'grades' }); await n.event(u, 'grades', 'grades', { week: 5 }, { view: '//evil.example' });
  await Promise.all(wait); assert.deepEqual(sent.map((m) => m.url), ['/#grades', '/']);
});

test('removing a pod question takes its replies too, and a question goes to the TA once', async (T) => {
  const t = { now: Date.now() }, x = await boot(); T.after(x.close);
  const cls = await x.db.get('classes', x.cid); await x.db.put('classes', x.cid, { ...cls, features: { ...cls.features, studyPods: true } });
  const a = await x.join('Riley Morgan'), b = await x.join('Sam Lee'), w = 1;
  const q = await a('POST', `/api/c/me/discuss/${w}`, { kind: 'ping', text: 'My join doubles every row and I do not know why.' }); assert.equal(q.s, 201, q.text);
  const list = async () => x.db.find('posts', { classId: x.cid }), ping = (await list())[0];
  const re = await b('POST', `/api/c/me/discuss/${w}`, { replyTo: ping.id, text: 'Look for a postal code that is listed twice.' }); assert.equal(re.s, 201, re.text);
  await x.db.put('posts', ping.id, { ...ping, ts: new Date(t.now - 25 * 3600_000).toISOString() });
  const esc = () => a('POST', `/api/c/me/discuss/${w}/status`, { postId: ping.id, action: 'escalate' });
  assert.equal((await esc()).s, 200); assert.equal((await esc()).s, 400);
  assert.equal((await a('POST', `/api/c/me/discuss/${w}/status`, { postId: ping.id, action: 'solve' })).s, 200); assert.equal((await esc()).s, 400, 'a solved question stays solved');
  assert.equal((await x.fac('POST', '/api/c/class/discuss/remove', { id: ping.id })).s, 200); assert.deepEqual(await list(), []);
});
