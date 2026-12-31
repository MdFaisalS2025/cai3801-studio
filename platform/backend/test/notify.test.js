// Notifications: the bell's notes, preferences, announcements and the reminder job.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryDocStore } from '../classroom/store.js';
import { createNotifier } from '../classroom/notify.js';
import { weekOf } from '../classroom/app.js';

const DAY = 86400000;
const user = (id, extra = {}) => ({ id, name: 'Riley Morgan', role: 'student', classId: 'c1', section: '001', ...extra });

test('an event becomes a note in the bell, in the tone the student picked', async () => {
  const store = createMemoryDocStore();
  const n = createNotifier({ store, logger: { error() {} } });
  const playful = await n.event(user('u1'), 'grades', 'grades', { week: 5 }, { view: 'grades' });
  assert.match(playful.title, /Week 5 feedback/);
  assert.match(playful.body, /Riley/);
  const plain = await n.event(user('u2', { notify: { tone: 'plain' } }), 'grades', 'grades', { week: 5 });
  assert.equal(plain.title, 'Feedback released: Week 5');
  assert.equal((await store.find('notes', { userId: 'u1' })).length, 1);
});

test('a muted kind makes no note', async () => {
  const store = createMemoryDocStore();
  const n = createNotifier({ store, logger: { error() {} } });
  assert.equal(await n.event(user('u1', { notify: { mute: ['replies'] } }), 'replies', 'replies', { week: 2, from: 'Sam' }), null);
  assert.equal((await store.find('notes')).length, 0);
});

test('quiet hours: 10 pm to 8 am in the student\'s time zone', () => {
  const n = createNotifier({ store: createMemoryDocStore() });
  const at = (utcHour) => Date.UTC(2026, 11, 5, utcHour);
  const eastern = user('u1', { notify: { tz: 300 } }); // UTC-5
  assert.equal(n.quietNow(eastern, at(4)), true); // 11 pm local
  assert.equal(n.quietNow(eastern, at(15)), false); // 10 am local
  assert.equal(n.quietNow(user('u2', { notify: { tz: 300, quiet: false } }), at(4)), false);
});

test('the reminder job: "due tomorrow" once, only for students with push on, never in quiet hours', async () => {
  const store = createMemoryDocStore();
  const termStart = '2026-12-01';
  // week 1 is due on day 6 (Dec 7); the day before at 3 pm Eastern is Dec 6, 20:00 UTC
  let now = Date.parse(termStart + 'T00:00:00Z') + (6 - 1) * DAY + 20 * 3600_000;
  const n = createNotifier({ store, clock: () => now, logger: { error() {} } });
  await store.put('classes', 'c1', { termStart, classId: 'c1' });
  await store.put('users', 'on', user('on', { notify: { push: true, tz: 300 } }));
  await store.put('users', 'off', user('off'));
  await store.put('stats', 'on', { userId: 'on', classId: 'c1', weeks: { 1: ['w1-read'] } });
  await n.nudges(weekOf);
  await n.nudges(weekOf);
  const log = await store.find('nudgelog');
  assert.deepEqual(log.map((x) => x.id), ['on:due:w1'], 'one reminder, for the student with push on');
  now = Date.parse(termStart + 'T00:00:00Z') + (6 - 1) * DAY + 4 * 3600_000; // Dec 5, 11 pm Eastern (quiet hours)
  await store.del('nudgelog', 'on:due:w1');
  await n.nudges(weekOf);
  assert.equal((await store.find('nudgelog')).length, 0, 'not during quiet hours');
});

test('the planned practice day is reminded once, and not after the practice set is done', async () => {
  const store = createMemoryDocStore();
  const termStart = '2026-12-01';
  const now = Date.parse('2026-12-03T16:00:00Z'); // Thursday 11 am Eastern
  const n = createNotifier({ store, clock: () => now, logger: { error() {} } });
  await store.put('classes', 'c1', { termStart, classId: 'c1' });
  await store.put('users', 'p', user('p', { notify: { push: true, tz: 300 } }));
  await store.put('state', 'p:studio', { userId: 'p', data: { plan: { 1: 'Thu' } } });
  await store.put('stats', 'p', { userId: 'p', weeks: { 1: [] } });
  await n.nudges(weekOf);
  assert.ok(await store.get('nudgelog', 'p:plan:w1'));
  await store.put('users', 'q', user('q', { notify: { push: true, tz: 300 } }));
  await store.put('state', 'q:studio', { userId: 'q', data: { plan: { 1: 'Thu' } } });
  await store.put('stats', 'q', { userId: 'q', weeks: { 1: ['w1-practice'] } });
  await n.nudges(weekOf);
  assert.equal(await store.get('nudgelog', 'q:plan:w1'), null);
});

test('the push key is made once and kept', async () => {
  const store = createMemoryDocStore();
  const a = await createNotifier({ store }).vapid();
  const b = await createNotifier({ store }).vapid();
  assert.equal(a.publicKey, b.publicKey);
});

test('push: no grades or names in the payload; a dropped subscription is forgotten; nothing in quiet hours', async () => {
  const store = createMemoryDocStore();
  const sent = [];
  let fail = null;
  let now = Date.UTC(2026, 11, 5, 15); // 10 am Eastern
  const jobs = [], sending = () => Promise.all(jobs.splice(0)); // a push goes out after event() returns
  const n = createNotifier({ store, clock: () => now, logger: { error() {} }, later: (p) => jobs.push(p), send: async (sub, body) => { if (fail) throw fail; sent.push({ sub, body: JSON.parse(body) }); } });
  const u = user('u1', { notify: { push: true, tz: 300 } });
  await store.put('pushsubs', 's1', { userId: 'u1', sub: { endpoint: 'https://fcm.googleapis.com/fcm/send/1', keys: { p256dh: 'p', auth: 'a' } } });
  await n.event(u, 'grades', 'grades', { week: 5 }); await sending();
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].body, { title: 'CAI 3801', body: 'Week 5 feedback is ready.', tag: 'grades', url: '/' });
  await n.event(u, 'replies', 'replies', { week: 2, from: 'Samira' }); await sending();
  assert.ok(!JSON.stringify(sent[1].body).includes('Samira'), 'no classmate names in a push');
  now = Date.UTC(2026, 11, 6, 4); // 11 pm Eastern
  await n.event(u, 'grades', 'grades', { week: 6 }); await sending();
  assert.equal(sent.length, 2, 'quiet hours: the note is in the bell, no push');
  assert.equal((await store.find('notes', { userId: 'u1' })).length, 3);
  now = Date.UTC(2026, 11, 6, 15);
  fail = Object.assign(new Error('gone'), { statusCode: 410 });
  await n.event(u, 'grades', 'grades', { week: 7 }); await sending();
  assert.equal(await store.get('pushsubs', 's1'), null, 'a 410 from the push service removes the subscription');
});

test('the real push library encrypts a payload for a browser key with our server key', async () => {
  const crypto = await import('node:crypto');
  const webpush = (await import('web-push')).default;
  const keys = await createNotifier({ store: createMemoryDocStore() }).vapid();
  const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys();
  const sub = { endpoint: 'https://push.example/abc', keys: { p256dh: ecdh.getPublicKey('base64url'), auth: crypto.randomBytes(16).toString('base64url') } };
  const req = webpush.generateRequestDetails(sub, JSON.stringify({ title: 'CAI 3801', body: 'Week 5 feedback is ready.' }), { vapidDetails: { subject: 'mailto:noreply@cai3801.invalid', ...keys } });
  assert.equal(req.method, 'POST');
  assert.equal(req.headers['Content-Encoding'], 'aes128gcm');
  assert.match(req.headers.Authorization, /^vapid t=.+, k=/);
  assert.ok(!req.body.toString('latin1').includes('feedback'), 'the body is encrypted');
});

test('push only goes to the browsers\' push services, never to another address', async () => {
  const { pushEndpointOk } = await import('../classroom/notify.js');
  for (const ok of ['https://fcm.googleapis.com/fcm/send/x', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://web.push.apple.com/x', 'https://wns2-bl2p.notify.windows.com/w/?token=x']) assert.equal(pushEndpointOk(ok), true, ok);
  for (const bad of ['http://fcm.googleapis.com/x', 'https://169.254.169.254/latest', 'https://localhost/x', 'https://evil.com/fcm.googleapis.com', 'https://fcm.googleapis.com.evil.com/x', 'https://notfcm.googleapis.com.evil/x', 'https://fcm.googleapis.com:8443/x', 'https://u:p@fcm.googleapis.com/x', 'not a url']) assert.equal(pushEndpointOk(bad), false, bad);
  const store = createMemoryDocStore();
  const sent = [];
  const n = createNotifier({ store, clock: () => Date.UTC(2026, 11, 5, 15), logger: { error() {} }, send: async (sub) => { sent.push(sub.endpoint); } });
  await store.put('pushsubs', 'x', { userId: 'u1', sub: { endpoint: 'https://internal.example/hook', keys: { p256dh: 'p', auth: 'a' } } });
  await n.push(user('u1'), { title: 't', body: 'b' });
  assert.deepEqual(sent, [], 'an old record pointing elsewhere is not sent to');
  assert.equal(await store.get('pushsubs', 'x'), null, 'and it is removed');
});

test('the "due tomorrow" reminder counts steps and required moves, and never says the week counts', async () => {
  const store = createMemoryDocStore(), termStart = '2026-12-01', now = Date.parse('2026-12-06T20:00:00Z'); // 3 pm Eastern, the day before week 1 is due
  const n = createNotifier({ store, clock: () => now, logger: { error() {} } }), four = ['w1-read', 'w1-practice', 'w1-build', 'w1-reflect'];
  const say = async (data, tone) => (await n.event(user('w', { notify: { tone } }), 'reminders', 'due', { week: 1, ...data })).body;
  assert.equal(await say({ left: 0, moves: 2 }, 'plain'), '2 moves left.'); assert.equal(await say({ left: 1, moves: 1 }, 'plain'), '1 step and 1 move left.');
  assert.match(await say({ left: 0, moves: 1 }), /^1 move to go\./); assert.match(await say({ left: 3, moves: 0 }), /^3 steps to go\./);
  for (const tone of ['plain', 'playful']) assert.ok(!/credit|counts/i.test(await say({ left: 0, moves: 2 }, tone)));
  await store.put('classes', 'c1', { termStart, classId: 'c1' });
  for (const id of ['moves', 'done']) { await store.put('users', id, user(id, { notify: { push: true, tz: 300 } })); await store.put('stats', id, { userId: id, classId: 'c1', weeks: { 1: four } }); }
  await n.nudges(weekOf, async (u, cls, w) => { assert.equal(cls.id, 'c1'); return u.id === 'moves' && w === 1 ? 2 : 0; });
  assert.deepEqual((await store.find('nudgelog')).map((x) => x.id), ['moves:due:w1'], 'steps done but moves open is reminded; a finished week is not');
});
