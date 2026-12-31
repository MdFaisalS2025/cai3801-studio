// Dates in the course's time zone, across the clock change on March 14, 2027, wherever the server runs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weekOf, dueAt, dueDate, calendarWarnings } from '../classroom/calendar.js';
import { endOfDay, localDate, realDate, validZone } from '../classroom/courseTime.js';
import { createNotifier } from '../classroom/notify.js';
import { createMemoryDocStore } from '../classroom/store.js';
import { boot } from './helpers.mjs';

const NY = 'America/New_York';
const spring = { termStart: '2027-01-11', breakStart: '2027-03-15' };
const iso = (ms) => new Date(ms).toISOString();

const was = process.env.TZ;
for (const [tz, offset] of [['UTC', 0], ['America/New_York', 300], ['Asia/Tokyo', -540]]) {
  test(`server clock in ${tz}: due times and weeks are the same`, () => {
    process.env.TZ = tz;
    try {
      assert.equal(new Date('2027-01-15T12:00:00Z').getTimezoneOffset(), offset, 'the zone was changed');
      assert.equal(iso(dueAt(spring, 1, NY)), '2027-01-18T04:59:59.999Z');
      assert.equal(iso(dueAt(spring, 8, NY)), '2027-03-08T04:59:59.999Z', 'before the clocks change: UTC-5');
      assert.equal(iso(dueAt(spring, 9, NY)), '2027-03-15T03:59:59.999Z', 'the day they change: UTC-4 by midnight');
      assert.equal(iso(dueAt(spring, 10, NY)), '2027-03-29T03:59:59.999Z');
      assert.equal(iso(endOfDay('2026-11-01', NY)), '2026-11-02T04:59:59.999Z', 'and back in November');
      // midnight in Florida starts the new week, not midnight UTC
      assert.equal(weekOf(spring, new Date('2027-01-18T04:59:59Z'), NY), 1);
      assert.equal(weekOf(spring, new Date('2027-01-18T05:00:00Z'), NY), 2);
      assert.equal(weekOf(spring, new Date('2027-03-29T03:59:59Z'), NY), 10);
      assert.equal(weekOf(spring, new Date('2027-03-29T04:00:00Z'), NY), 11);
      assert.equal(weekOf(spring, new Date('2027-03-18T12:00:00Z'), NY), 9, 'spring break');
      for (let w = 1; w <= 14; w += 1) assert.equal(weekOf(spring, new Date(dueAt(spring, w, NY)), NY), w);
    } finally { if (was === undefined) delete process.env.TZ; else process.env.TZ = was; }
  });
}

test('a due date the instructor set is used; one that is not a date is not', () => {
  assert.equal(dueDate({ ...spring, dues: { 2: '2027-01-22' } }, 2), '2027-01-22');
  assert.equal(iso(dueAt({ ...spring, dues: { 2: '2027-01-22' } }, 2, NY)), '2027-01-23T04:59:59.999Z');
  assert.equal(dueDate({ ...spring, dues: { 2: '2027-02-31' } }, 2), '2027-01-24');
  assert.equal(dueAt({ termStart: '2027-02-31' }, 2, NY), null);
  assert.equal(weekOf({ termStart: '2027-02-31', breakStart: '' }, new Date('2027-04-20')), 1);
});

test('real dates and zones only', () => {
  for (const d of ['2027-02-31', '2027-13-01', '2027-1-1', '', null, 20270101, '2027-02-28T00:00']) assert.equal(realDate(d), false, String(d));
  assert.equal(realDate('2028-02-29'), true);
  assert.equal(validZone(NY), true); assert.equal(validZone('Mars/Base'), false); assert.equal(validZone(300), false);
  assert.equal(localDate(Date.parse('2027-03-15T03:59:00Z'), NY), '2027-03-14');
});

test('setup and settings: real dates, a default spring break, and a warning when it is empty', async () => {
  const x = await boot({ setup: { termStart: '2027-01-11' } });
  assert.equal(x.setup.class.breakStart, '2027-03-15', 'the form sent nothing');
  assert.deepEqual(x.setup.class.warnings, []);
  const set = (b) => x.fac('POST', '/api/c/class/settings', b);
  for (const b of [{ termStart: '2027-02-31' }, { termStart: '2027-13-01' }, { breakStart: '2027-02-30' }, { breakStart: 'soon' }]) assert.equal((await set(b)).s, 400, JSON.stringify(b));
  assert.equal((await set({ termStart: '', breakStart: undefined })).d.class.termStart, '2027-01-11', 'an empty field changes nothing');
  const r = await set({ breakStart: '' });
  assert.equal(r.d.class.breakStart, '');
  assert.match(r.d.class.warnings[0], /2027-03-15/);
  const s = await x.join();
  assert.equal((await s('GET', '/api/c/session')).d.class.warnings, undefined, 'staff only');
  await x.close();
  await assert.rejects(boot({ setup: { termStart: '2027-02-31' } }), /real date/);
  const none = await boot({ setup: { termStart: '2027-01-11', breakStart: '' } });
  assert.equal(none.setup.class.breakStart, ''); assert.equal(calendarWarnings(none.setup.class).length, 1);
  await none.close();
  const other = await boot({ setup: { termStart: '2026-08-24' } });
  assert.equal(other.setup.class.breakStart, ''); assert.deepEqual(other.setup.class.warnings, []);
  await other.close();
});

test('students are sent the due date that counts, and a class with no start date has none', async () => {
  const x = await boot({ setup: { termStart: '2027-01-11' } }), set = (b) => x.fac('POST', '/api/c/class/settings', b), s = await x.join();
  const dates = async () => (await s('GET', '/api/c/session')).d.class;
  let c = await dates(); assert.deepEqual([c.dues, c.dueDates[1], c.dueDates[9], c.dueDates[10], c.dueDates[14]], [{}, '2027-01-17', '2027-03-14', '2027-03-28', '2027-04-25']);
  await set({ dues: { 2: '2027-01-22' } });
  c = await dates(); assert.deepEqual([c.dues, c.dueDates[2], c.dueDates[3]], [{ 2: '2027-01-22' }, '2027-01-22', '2027-01-31']);
  for (const w of [1, 2, 10, 14]) assert.equal(c.dueDates[w], dueDate(await x.db.get('classes', x.cid), w));
  for (const termStart of [undefined, '', '2027-02-31']) { await x.db.put('classes', x.cid, { ...await x.db.get('classes', x.cid), termStart, dues: {} }); assert.deepEqual((await dates()).dueDates, {}, String(termStart)); }
  await x.close();
});

test('a due date must be in its own week or later, and before the class ends; old ones do not block other changes', async () => {
  const x = await boot({ setup: { termStart: '2027-01-11' } }), set = (b) => x.fac('POST', '/api/c/class/settings', b);
  const no = async (dues, why) => { const r = await set({ dues }); assert.equal(r.s, 400, JSON.stringify(dues)); assert.match(r.d.message, why); };
  await no({ 5: '2027-02-07' }, /Week 5 can't be due on 2027-02-07: it opens on 2027-02-08\./);
  await no({ 5: '2026-02-14' }, /Week 5/); await no({ 5: '2028-02-14' }, /when the class ends/);
  await no({ 5: '2027-05-10' }, /the last day for it is 2027-05-09/); await no({ 14: '2027-05-10' }, /Week 14/);
  await no({ 10: '2027-03-15' }, /opens on 2027-03-22/);
  assert.equal((await set({ dues: { 5: '2027-02-08', 6: '2027-05-09', 14: '2027-05-09' } })).s, 200);
  // one stored before the rule: other changes and other dates still save, and staff are told
  await x.db.put('classes', x.cid, { ...await x.db.get('classes', x.cid), dues: { 3: '2026-01-31' } });
  assert.equal((await set({ aiDailyLimit: 12 })).s, 200);
  const r = await set({ dues: { 3: '2026-01-31', 4: '2027-02-05' } }); assert.equal(r.s, 200, r.text);
  assert.match(r.d.class.warnings.join(' '), /Week 3 can't be due on 2026-01-31/);
  await no({ 3: '2026-02-01' }, /Week 3/);
  // a term start that is not a Monday
  const w = await set({ termStart: '2027-01-13', dues: {} }); assert.equal(w.s, 200); assert.match(w.d.class.warnings[0], /Wednesday, 2027-01-13, not a Monday/);
  await x.close();
});

async function remind(cls, notify, times) {

  const store = createMemoryDocStore(), out = {};
  await store.put('classes', 'c', { termStart: '2027-01-11', breakStart: '2027-03-15', classId: 'c', ...cls });
  await store.put('users', 'u', { classId: 'c', role: 'student', name: 'Ann', notify: { push: true, ...notify } });
  await store.put('pushsubs', 'p', { userId: 'u', sub: { endpoint: 'https://fcm.googleapis.com/x' } });
  let now; const n = createNotifier({ store, clock: () => now, send: async (_, b) => (out[iso(now)] ??= []).push(JSON.parse(b).tag), logger: { error() {} } });
  for (const t of times) { now = Date.parse(t); await n.nudges((c, d) => weekOf(c, d, NY)); }
  return out;
}

test('reminders follow the date the instructor set, even in another week', async () => {
  const at = (d) => `${d}T17:00:00Z`;
  const days = ['2027-01-21', '2027-01-23', '2027-01-26'].map(at);
  assert.deepEqual(await remind({ dues: { 2: '2027-01-22' } }, {}, days), { [iso(Date.parse(days[0]))]: ['due:w2'] });
  assert.deepEqual(await remind({ dues: { 2: '2027-01-27' } }, {}, days), { [iso(Date.parse(days[2]))]: ['due:w2'] });
});

test('quiet hours follow the clocks: a zone, or an old record with the winter offset', () => {
  const n = createNotifier({ store: createMemoryDocStore(), env: { COURSE_TZ: NY }, clock: () => Date.parse('2027-04-01T00:00:00Z') });
  const quiet = (notify, t) => n.quietNow({ notify }, Date.parse(t));
  for (const notify of [{}, { zone: NY }, { tz: 300 }, { tz: 240 }]) {
    assert.equal(quiet(notify, '2027-02-01T12:30:00Z'), true, '7:30 am in winter');
    assert.equal(quiet(notify, '2027-04-01T12:30:00Z'), false, '8:30 am in summer');
    assert.equal(quiet(notify, '2027-04-01T02:30:00Z'), true, '10:30 pm in summer');
  }
  assert.equal(quiet({ zone: 'America/Los_Angeles' }, '2027-04-01T14:30:00Z'), true);
  assert.equal(quiet({ tz: -330 }, '2027-04-01T02:00:00Z'), true, 'India, old record: 7:30 am');
  assert.equal(quiet({ zone: 'Mars/Base' }, '2027-04-01T12:30:00Z'), false, 'a bad zone falls back');
});

test('the server stores a zone name and drops the old offset; an old page cannot replace the name', async () => {
  const x = await boot(); const s = await x.join();
  await s('POST', '/api/c/me/notify-prefs', { tz: 300 });
  assert.equal((await x.db.get('users', s.id)).notify.tz, 300);
  await s('POST', '/api/c/me/notify-prefs', { zone: 'America/Chicago', tz: 360 });
  await s('POST', '/api/c/me/notify-prefs', { zone: 'nonsense', tz: 300 });
  assert.deepEqual((await x.db.get('users', s.id)).notify, { zone: 'America/Chicago' });
  await x.close();
});
