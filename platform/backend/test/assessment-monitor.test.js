import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createClassroomApp, assessmentCompletionSummary } from '../classroom/app.js';
import { createMemoryDocStore } from '../classroom/store.js';
import { sha256 } from '../classroom/security.js';

async function seed() {
  const store = createMemoryDocStore();
  await store.put('classes', 'class-a', { id: 'class-a', term: 'Fall 2026', sections: ['001', '002'] });
  const users = [
    { id: 'faculty-a', role: 'faculty', classId: 'class-a' },
    { id: 'ta-a', role: 'ta', classId: 'class-a', allSections: false, sections: ['001'] },
    { id: 'student-a', role: 'student', classId: 'class-a', section: '001' },
    { id: 'student-b', role: 'student', classId: 'class-a', section: '002' },
    { id: 'student-off', role: 'student', classId: 'class-a', section: '001', disabled: true },
  ];
  const tokens = {};
  for (const user of users) {
    user.email = `${user.id}@example.edu`;
    user.name = user.id;
    user.lastSeen = new Date().toISOString();
    user.disabled ||= false;
    await store.put('users', user.id, user);
    tokens[user.id] = `session-${user.id}`;
    await store.put('sessions', sha256(tokens[user.id]), { userId: user.id, exp: Date.now() + 60 * 60_000 });
  }
  const final = (id, occasion, enrollmentId, studentId) => ({ id, classId: 'class-a', occasion, enrollmentId, studentId });
  await store.put('assessmentFinals', 'first-a', final('first-a', 'week1', 'class-a:student-a', 'student-a'));
  await store.put('assessmentFinals', 'duplicate-a', final('duplicate-a', 'week1', 'class-a:student-a', 'student-a'));
  await store.put('assessmentFinals', 'first-b', final('first-b', 'week1', 'class-a:student-b', 'student-b'));
  await store.put('assessmentFinals', 'wrong-week', final('wrong-week', 'week14', 'class-a:student-a', 'student-a'));
  return { store, tokens };
}

async function start(store, enabled = true) {
  const app = createClassroomApp({
    store,
    env: { COOKIE_SECURE: 'off', ASSESSMENT_DRAFTS_ENABLED: enabled ? '1' : '0' },
    siteDir: fileURLToPath(new URL('../../../site', import.meta.url)),
    logger: { error() {} },
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('assessment monitor test server did not get a TCP address');
  const base = `http://127.0.0.1:${address.port}/api/c`;
  async function get(token, route) {
    const response = await fetch(base + route, { headers: { cookie: `cai_s=${token}`, 'x-cai-user': token.replace(/^session-/, '') } });
    return { status: response.status, data: await response.json() };
  }
  return { server, get, origin: `http://127.0.0.1:${address.port}` };
}

test('Week 1 completion counts unique eligible finalized baselines and reaches 90% at 18 of 20', () => {
  const eligible = Array.from({ length: 20 }, (_, i) => `class-a:student-${i}`);
  const finals = [
    ...eligible.slice(0, 18).map((enrollmentId, i) => ({ id: `f${i}`, occasion: 'week1', enrollmentId })),
    { id: 'duplicate', occasion: 'week1', enrollmentId: eligible[0] },
    { id: 'outside', occasion: 'week1', enrollmentId: 'another-class:student-x' },
    { id: 'week14', occasion: 'week14', enrollmentId: eligible[18] },
  ];
  assert.deepEqual(assessmentCompletionSummary(eligible, finals), {
    completed: 18, eligible: 20, percent: 90, target: 90, reached: true,
  });
  assert.deepEqual(assessmentCompletionSummary([], finals), {
    completed: 0, eligible: 0, percent: null, target: 90, reached: false,
  });
});

test('staff completion counts respect TA scope and hide counts when its permissions are unverified', async (t) => {
  const { store, tokens } = await seed();
  const running = await start(store);
  t.after(async () => { if (running.server.listening) await new Promise((resolve) => running.server.close(resolve)); });

  const scoped = await running.get(tokens['ta-a'], '/class/assessment-completion');
  assert.equal(scoped.status, 200);
  assert.deepEqual(scoped.data, { available: true, completed: 1, eligible: 1, percent: 100, target: 90, reached: true });
  assert.doesNotMatch(JSON.stringify(scoped.data), /student-a|student-b/);
  const staffPage = await fetch(running.origin + '/', { headers: { cookie: `cai_s=${tokens['ta-a']}` } });
  const boot = JSON.parse(/window\.CAI_BOOT=([\s\S]*?);<\/script>/.exec(await staffPage.text())[1]);
  assert.equal(boot.assessmentMonitoringEnabled, true);

  const faculty = await running.get(tokens['faculty-a'], '/class/assessment-completion');
  assert.deepEqual(faculty.data, { available: true, completed: 2, eligible: 2, percent: 100, target: 90, reached: true });
  assert.equal((await running.get(tokens['student-a'], '/class/assessment-completion')).status, 403);

  const ta = await store.get('users', 'ta-a');
  ta.sections = ['099'];
  await store.put('users', ta.id, ta);
  const hidden = await running.get(tokens['ta-a'], '/class/assessment-completion');
  assert.deepEqual(hidden.data, { available: false, reason: 'permissions_unverified' });
  assert.equal('eligible' in hidden.data, false);
});

test('a verified zero eligible enrollment returns 0/0 without a percentage; feature off returns no counts', async (t) => {
  const { store, tokens } = await seed();
  const student = await store.get('users', 'student-a');
  student.disabled = true;
  await store.put('users', student.id, student);
  const running = await start(store);
  t.after(async () => { if (running.server.listening) await new Promise((resolve) => running.server.close(resolve)); });
  const zero = await running.get(tokens['ta-a'], '/class/assessment-completion');
  assert.deepEqual(zero.data, { available: true, completed: 0, eligible: 0, percent: null, target: 90, reached: false });

  await new Promise((resolve) => running.server.close(resolve));
  const disabled = await start(store, false);
  t.after(async () => { if (disabled.server.listening) await new Promise((resolve) => disabled.server.close(resolve)); });
  assert.equal((await disabled.get(tokens['ta-a'], '/class/assessment-completion')).status, 404);
});
