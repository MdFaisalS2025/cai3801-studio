import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClassroomApp } from '../classroom/app.js';
import { createMemoryDocStore } from '../classroom/store.js';
import { sha256 } from '../classroom/security.js';
import { gradeObjectivePractice, OBJECTIVE_PRACTICE, PRACTICE_BANK_VERSION } from '../assessment/practice-bank-v1.js';

const siteDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../site');

async function setup(t, enabled = true) {
  const store = createMemoryDocStore();
  await store.put('classes', 'class-a', { id: 'class-a', term: 'Fall 2026' });
  const tokens = { a: 'practice-session-a', b: 'practice-session-b' };
  for (const [id, token] of Object.entries(tokens)) {
    const userId = `student-${id}`;
    await store.put('users', userId, { id: userId, role: 'student', classId: 'class-a', email: `${userId}@example.edu`, name: userId, disabled: false, lastSeen: new Date().toISOString() });
    await store.put('sessions', sha256(token), { userId, exp: Date.now() + 60 * 60_000 });
  }
  const app = createClassroomApp({ store, env: { COOKIE_SECURE: 'off', PRACTICE_ATTEMPTS_ENABLED: enabled ? '1' : '0' }, siteDir, logger: { error() {} }, clock: () => Date.UTC(2026, 7, 30) });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(async () => { if (server.listening) await new Promise((resolve) => server.close(resolve)); });
  const origin = `http://127.0.0.1:${server.address().port}`;
  const call = async (user, method, route, body) => {
    const headers = { cookie: `cai_s=${tokens[user]}` };
    if (method !== 'GET') { headers['content-type'] = 'application/json'; headers['x-cai-csrf'] = '1'; }
    const response = await fetch(origin + '/api/c' + route, { method, headers, body: body ? JSON.stringify(body) : undefined });
    return { status: response.status, data: await response.json() };
  };
  return { store, call, origin };
}

test('practice bank covers only server-owned objective items and validates answer formats', () => {
  assert.ok(OBJECTIVE_PRACTICE.length >= 20);
  assert.ok(OBJECTIVE_PRACTICE.every((item) => item.week >= 1 && item.week <= 14));
  assert.equal(OBJECTIVE_PRACTICE.some((item) => item.id.startsWith('a')), false, 'repeated assessment items are excluded');
  assert.equal(gradeObjectivePractice(OBJECTIVE_PRACTICE.find((item) => item.id === 'w2-temperature-repeatability'), 1).correct, true);
  assert.equal(gradeObjectivePractice(OBJECTIVE_PRACTICE.find((item) => item.id === 'w2-temperature-repeatability'), 4).valid, false);
  assert.equal(gradeObjectivePractice(OBJECTIVE_PRACTICE.find((item) => item.id === 'w1-refund-control-layers'), [0, 1, 2]).correct, true);
  assert.equal(gradeObjectivePractice(OBJECTIVE_PRACTICE.find((item) => item.id === 'w1-analytics-human-decision'), '').valid, false);
});

test('Weeks 1–4 have verified objective coverage for four transferable skills without including optional checks in the base set', (t) => {
  const skills = ['critical-thinking', 'critical-design', 'communication', 'creativity'];
  const expected = { 1: [2, 1, 1, 1], 2: [1, 1, 1, 1], 3: [1, 1, 1, 1], 4: [2, 1, 1, 1] };
  for (const week of [1, 2, 3, 4]) {
    const counts = skills.map((skill) => OBJECTIVE_PRACTICE.filter((entry) => entry.week === week && entry.competency === skill).length);
    assert.deepEqual(counts, expected[week], `week ${week}`);
    assert.equal(OBJECTIVE_PRACTICE.filter((entry) => entry.week === week && entry.optional).length, 1);
  }
  t.diagnostic(`After server marking (skill order CT/CD/Communication/Creativity): ${JSON.stringify(expected)}`);
  assert.deepEqual(skills, ['critical-thinking', 'critical-design', 'communication', 'creativity']);
  const optional = OBJECTIVE_PRACTICE.filter((entry) => entry.optional === true && entry.week <= 4);
  assert.equal(optional.length, 4);
  assert.deepEqual(optional.map((entry) => entry.week).sort(), [1, 2, 3, 4]);
  assert.ok(optional.every((entry) => entry.original && entry.competency === 'creativity' && entry.explanation && entry.prompt && entry.options.length === 4));
  for (const entry of optional) {
    const result = gradeObjectivePractice(entry, entry.answer);
    assert.equal(result.valid, true, `${entry.id}: valid key`);
    assert.equal(result.correct, true, `${entry.id}: key scores correctly`);
    assert.ok(result.explanation, `${entry.id}: explanation is present`);
  }
});

test('first valid objective response is immutable across retries and simultaneous requests', async (t) => {
  const { store, call } = await setup(t);
  const priorState = { userId: 'student-a', app: 'studio', data: { done: { existing: true } }, rev: 4 };
  const priorCheck = { userId: 'student-a', classId: 'class-a', key: 'existing-check', tries: 1, ok: false };
  await store.put('state', 'student-a:studio', priorState);
  await store.put('checks', 'student-a:existing-check', priorCheck);
  const body = { itemId: 'w2-temperature-repeatability', version: PRACTICE_BANK_VERSION, answer: 0, score: 1, correct: true, week: 14, studentId: 'student-b' };
  const first = await call('a', 'POST', '/me/practice-attempts', body);
  assert.equal(first.status, 200);
  assert.deepEqual({ week: first.data.week, correct: first.data.correct }, { week: 2, correct: false });
  assert.equal(first.data.itemId, body.itemId);
  assert.equal('answer' in first.data, false, 'response does not expose saved answers');

  const retry = await call('a', 'POST', '/me/practice-attempts', { ...body, answer: 1, score: 0 });
  assert.equal(retry.status, 200);
  assert.equal(retry.data.correct, false, 'a later answer cannot replace the first result');
  const records = await store.find('practiceAttempts', { studentId: 'student-a' });
  assert.equal(records.length, 1);
  assert.equal(records[0].answer, 0);
  assert.equal(records[0].week, 2, 'the server owns the course week');
  assert.equal(records[0].enrollmentId, 'class-a:student-a');
  assert.deepEqual((({ id, ...record }) => record)(await store.get('state', 'student-a:studio')), priorState, 'existing saved progress is unchanged');
  assert.deepEqual((({ id, ...record }) => record)(await store.get('checks', 'student-a:existing-check')), priorCheck, 'existing check progress is unchanged');

  const simultaneous = await Promise.all(Array.from({ length: 20 }, (_, i) => call('b', 'POST', '/me/practice-attempts', {
    itemId: 'w3-system-prompt-rules', version: PRACTICE_BANK_VERSION, answer: i % 2, score: 1,
  })));
  assert.ok(simultaneous.every((result) => result.status === 200));
  const bRecords = await store.find('practiceAttempts', { studentId: 'student-b' });
  assert.equal(bRecords.length, 1, 'parallel retries create one record');
  assert.ok(bRecords[0].answer === 0 || bRecords[0].answer === 1);
  assert.equal(bRecords[0].correct, bRecords[0].answer === 0);
  assert.ok(simultaneous.every((result) => result.data.correct === bRecords[0].correct));
  assert.notEqual(bRecords[0].id, records[0].id, 'same item is isolated by authenticated enrollment');
});

test('invalid items and answer shapes are rejected without writing records', async (t) => {
  const { store, call } = await setup(t);
  for (const body of [
    { itemId: 'a1-system-type', version: PRACTICE_BANK_VERSION, answer: 0 },
    { itemId: 'w2-temperature-repeatability', version: 'wrong', answer: 0 },
    { itemId: 'w2-temperature-repeatability', version: PRACTICE_BANK_VERSION, answer: { score: 1 } },
  ]) assert.equal((await call('a', 'POST', '/me/practice-attempts', body)).status, 400);
  assert.equal((await store.find('practiceAttempts')).length, 0);
});

test('feature is unavailable by default and boot exposes the server-side setting', async (t) => {
  const { store, call, origin } = await setup(t, false);
  const result = await call('a', 'POST', '/me/practice-attempts', { itemId: 'w2-temperature-repeatability', version: PRACTICE_BANK_VERSION, answer: 1 });
  assert.equal(result.status, 404);
  const page = await fetch(origin + '/', { headers: { cookie: 'cai_s=practice-session-a' } });
  const match = /window\.CAI_BOOT=([\s\S]*?);<\/script>/.exec(await page.text());
  assert.ok(match);
  assert.equal(JSON.parse(match[1]).practiceAttemptsEnabled, false);
  assert.equal((await store.find('practiceAttempts')).length, 0);
});

test('optional questions for Weeks 1–14 boot without answer keys and are server-marked separately', async (t) => {
  const { store, call, origin } = await setup(t, true);
  const page = await fetch(origin + '/', { headers: { cookie: 'cai_s=practice-session-a' } });
  const match = /window\.CAI_BOOT=([\s\S]*?);<\/script>/.exec(await page.text());
  assert.ok(match);
  const boot = JSON.parse(match[1]);
  assert.equal(boot.practiceGapQuestions.length, 15);
  assert.deepEqual(boot.practiceGapQuestions.map((item) => item.week), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 11, 12, 13, 14]);
  assert.ok(boot.practiceGapQuestions.every((item) => !('answer' in item) && !('explanation' in item) && !('correct' in item)));
  const checked = await call('a', 'POST', '/me/practice-attempts', {
    itemId: 'w1-creativity-signal', version: PRACTICE_BANK_VERSION, answer: 0, correct: false, score: 0, week: 14,
  });
  assert.equal(checked.status, 200);
  assert.deepEqual({ week: checked.data.week, competency: checked.data.competency, optional: checked.data.optional, correct: checked.data.correct }, {
    week: 1, competency: 'creativity', optional: true, correct: true,
  });
  assert.match(checked.data.explanation, /check strip/);
  const record = (await store.find('practiceAttempts', { studentId: 'student-a' }))[0];
  assert.equal(record.itemId, 'w1-creativity-signal');
  assert.equal(record.answer, 0);
});

test('Weeks 5–9 have four-skill coverage and each new optional check has one server key and explanation', (t) => {
  const skills = ['critical-thinking', 'critical-design', 'communication', 'creativity'];
  const expected = { 5: [3, 2, 2, 0], 6: [3, 2, 1, 0], 7: [3, 1, 1, 0], 8: [2, 2, 1, 0], 9: [1, 1, 1, 0] };
  for (const week of [5, 6, 7, 8, 9]) {
    const counts = skills.map((skill) => OBJECTIVE_PRACTICE.filter((entry) => entry.week === week && entry.competency === skill && !entry.optional).length);
    assert.deepEqual(counts, expected[week], `week ${week}`);
    const optional = OBJECTIVE_PRACTICE.filter((entry) => entry.week === week && entry.optional === true);
    assert.equal(optional.length, 1, `week ${week} has one optional creativity check`);
    assert.equal(optional[0].competency, 'creativity');
    assert.equal(gradeObjectivePractice(optional[0], optional[0].answer).correct, true);
    assert.ok(optional[0].explanation);
  }
  t.diagnostic(`Existing objective coverage (CT/CD/Communication/Creativity): ${JSON.stringify(expected)}; optional creativity checks: one each in Weeks 5–9`);
  const types = ['call', 'spot'];
  for (const entry of OBJECTIVE_PRACTICE.filter((item) => item.week >= 5 && item.week <= 9 && types.includes(item.type))) {
    const result = gradeObjectivePractice(entry, entry.answer);
    assert.equal(result.valid, true, `${entry.id}: valid ${entry.type} response`);
    assert.equal(result.correct, true, `${entry.id}: server-owned key is correct`);
  }
  t.diagnostic(`After server marking (CT/CD/Communication/Creativity): ${JSON.stringify(expected)}`);
});

test('Weeks 10–14 have verified objective coverage and optional checks fill only the gaps', (t) => {
  const skills = ['critical-thinking', 'critical-design', 'communication', 'creativity'];
  const expected = { 10: [1, 1, 1, 0], 11: [3, 0, 1, 0], 12: [2, 1, 1, 0], 13: [2, 4, 1, 0], 14: [3, 1, 3, 0] };
  for (const week of [10, 11, 12, 13, 14]) {
    const counts = skills.map((skill) => OBJECTIVE_PRACTICE.filter((entry) => entry.week === week && entry.competency === skill && !entry.optional).length);
    assert.deepEqual(counts, expected[week], `week ${week}`);
    const optional = OBJECTIVE_PRACTICE.filter((entry) => entry.week === week && entry.optional === true);
    assert.equal(optional.length, week === 11 ? 2 : 1, `week ${week} has only its missing skill checks`);
    assert.deepEqual(optional.map((entry) => entry.competency).sort(), week === 11 ? ['creativity', 'critical-design'] : ['creativity']);
    for (const entry of optional) {
      assert.equal(gradeObjectivePractice(entry, entry.answer).correct, true, `${entry.id}: key scores correctly`);
      assert.ok(entry.explanation, `${entry.id}: explanation is present`);
    }
  }
  t.diagnostic(`Existing objective coverage (CT/CD/Communication/Creativity): ${JSON.stringify(expected)}; optional checks add creativity each week and critical design in Week 11`);
});
