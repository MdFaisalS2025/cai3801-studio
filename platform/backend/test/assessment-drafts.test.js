import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClassroomApp } from '../classroom/app.js';
import { createMemoryDocStore, createSqliteDocStore } from '../classroom/store.js';
import { sha256 } from '../classroom/security.js';
import { ASSESSMENT_BANK_V1 } from '../assessment/bank-v1.js';

const siteDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../site');

async function start(store, enabled = true) {
  const app = createClassroomApp({
    store,
    env: { COOKIE_SECURE: 'off', ASSESSMENT_DRAFTS_ENABLED: enabled ? '1' : '0' },
    siteDir,
    logger: { error() {} },
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('classroom test server did not get a TCP address');
  const base = `http://127.0.0.1:${address.port}/api/c`;
  const call = async (token, method, route, body) => {
    const headers = { cookie: `cai_s=${token}`, 'x-cai-user': token.replace(/^session-/, '') };
    if (method !== 'GET') {
      headers['content-type'] = 'application/json';
      headers['x-cai-csrf'] = '1';
    }
    const response = await fetch(base + route, { method, headers, body: body ? JSON.stringify(body) : undefined });
    return { status: response.status, data: await response.json() };
  };
  return { server, call, origin: `http://127.0.0.1:${address.port}` };
}

const WEEK14 = new Date(Date.now() - 93 * 86400_000).toISOString().slice(0, 10); // a class that started 93 days ago is in week 14
async function seedStore(store = createMemoryDocStore()) {
  await store.put('classes', 'class-a', { id: 'class-a', term: 'Fall 2026' });
  await store.put('classes', 'class-b', { id: 'class-b', term: 'Fall 2026' });
  const users = [
    { id: 'student-a', role: 'student', classId: 'class-a' },
    { id: 'student-b', role: 'student', classId: 'class-a' },
    { id: 'ta-a', role: 'ta', classId: 'class-a' },
  ];
  const tokens = {};
  for (const user of users) {
    user.email = `${user.id}@example.edu`;
    user.name = user.id;
    user.lastSeen = new Date().toISOString();
    user.disabled = false;
    await store.put('users', user.id, user);
    tokens[user.id] = `session-${user.id}`;
    await store.put('sessions', sha256(tokens[user.id]), { userId: user.id, exp: Date.now() + 60 * 60_000 });
  }
  return { store, tokens };
}

test('assessment drafts save, resume after restart, and keep week 1 and week 14 attempts separate', async (t) => {
  const dbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'assessment-drafts-'));
  const dbPath = path.join(dbDir, 'drafts.sqlite');
  let store = await createSqliteDocStore(dbPath);
  const { tokens } = await seedStore(store);
  let running = await start(store);
  t.after(async () => {
    if (running?.server.listening) await new Promise((resolve) => running.server.close(resolve));
    await store.close();
    fs.rmSync(dbDir, { recursive: true, force: true });
  });

  const empty = await running.call(tokens['student-a'], 'GET', '/me/assessments/week1');
  assert.equal(empty.status, 200);
  assert.equal(empty.data.form.items.length, 20, 'students receive the public form for the assessment UI');
  assert.ok(empty.data.form.items.every((item) => item.options.length === 4));
  assert.ok(empty.data.form.items.every((item) => !('answerIndex' in item) && !('rationale' in item)), 'answer keys and rationales stay private');
  assert.equal(empty.data.form.errorTask.claims.length, 3);
  assert.deepEqual({ attempt: empty.data.attempt, final: empty.data.final, rev: empty.data.rev }, { attempt: null, final: null, rev: 0 });
  const page = await fetch(running.origin + '/', { headers: { cookie: `cai_s=${tokens['student-a']}` } });
  const boot = JSON.parse(/window\.CAI_BOOT=([\s\S]*?);<\/script>/.exec(await page.text())[1]);
  assert.equal(boot.assessmentEnabled, true);

  const saved = await running.call(tokens['student-a'], 'PUT', '/me/assessments/week1', {
    baseRev: 0,
    responses: { 'a1-system-type': 0, 'a7-sales-percent-increase': 2 },
    comfort: 'comfortable',
    studentId: 'student-b',
    answerIndex: 3,
    rationale: 'client supplied data must be ignored',
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.data.attempt.studentId, 'student-a');
  assert.equal(saved.data.attempt.enrollmentId, 'class-a:student-a');
  assert.equal(saved.data.attempt.occasion, 'week1');
  assert.equal(saved.data.attempt.formId, 'cai3801-start-close');
  assert.equal(saved.data.attempt.formVersion, '1.1.0');
  assert.equal(saved.data.attempt.cohortVersion, '1.1.0');
  assert.equal(saved.data.attempt.comfort, 'comfortable');
  assert.equal(saved.data.attempt.rev, 1);
  assert.ok(saved.data.attempt.itemIds.includes('a20-review-preserving-reply'));
  assert.doesNotMatch(JSON.stringify(saved.data), /"(?:answerIndex|rationale|options|stem)"\s*:/);

  const stale = await running.call(tokens['student-a'], 'PUT', '/me/assessments/week1', { baseRev: 0, responses: { 'a1-system-type': 1 } });
  assert.equal(stale.status, 409);
  assert.equal(stale.data.attempt.rev, 1);

  const early = await running.call(tokens['student-a'], 'PUT', '/me/assessments/week14', { baseRev: 0, responses: { 'a1-system-type': 3 } });
  assert.equal(early.status, 403, 'the closing test opens in week 14');
  await store.put('classes', 'class-a', { ...await store.get('classes', 'class-a'), termStart: WEEK14 });
  const closing = await running.call(tokens['student-a'], 'PUT', '/me/assessments/week14', {
    baseRev: 0, responses: { 'a1-system-type': 3 }, comfort: 'not-yet',
  });
  assert.equal(closing.status, 200);
  assert.notEqual(closing.data.attempt.id, saved.data.attempt.id);
  assert.equal(closing.data.attempt.occasion, 'week14');
  assert.equal(closing.data.attempt.formId, saved.data.attempt.formId);
  assert.equal(closing.data.attempt.formVersion, saved.data.attempt.formVersion);
  assert.equal(closing.data.attempt.cohortVersion, saved.data.attempt.cohortVersion);
  assert.deepEqual(closing.data.attempt.itemIds, saved.data.attempt.itemIds);
  assert.deepEqual(closing.data.attempt.responses, { 'a1-system-type': 3 });
  assert.equal(closing.data.attempt.comfort, 'not-yet');

  const cohort = await store.get('assessmentCohorts', 'class-a');
  assert.equal(cohort.cohortVersion, '1.1.0');
  const attempt = await store.get('assessmentAttempts', saved.data.attempt.id);
  assert.equal(attempt.enrollmentId, 'class-a:student-a');
  assert.equal(attempt.occasion, 'week1');
  assert.equal(attempt.studentId, 'student-a');
  assert.equal('answerIndex' in attempt, false);
  assert.equal('rationale' in attempt, false);

  await new Promise((resolve) => running.server.close(resolve));
  await store.close();
  store = await createSqliteDocStore(dbPath);
  running = await start(store);
  const resumed = await running.call(tokens['student-a'], 'GET', '/me/assessments/week1');
  assert.equal(resumed.status, 200);
  assert.equal(resumed.data.attempt.rev, 1);
  assert.deepEqual(resumed.data.attempt.responses, { 'a1-system-type': 0, 'a7-sales-percent-increase': 2 });
  assert.equal(resumed.data.attempt.comfort, 'comfortable');
  assert.doesNotMatch(JSON.stringify({ attempt: resumed.data.attempt, final: resumed.data.final }), /"(?:answerIndex|rationale|options|stem)"\s*:/);
});

test('assessment drafts reject other students, staff, unsupported weeks, and disabled access', async (t) => {
  const { store, tokens } = await seedStore();
  let running = await start(store);
  t.after(async () => { if (running?.server.listening) await new Promise((resolve) => running.server.close(resolve)); });

  const own = await running.call(tokens['student-a'], 'PUT', '/me/assessments/week1', {
    baseRev: 0, responses: { 'a1-system-type': 0 }, comfort: 'somewhat',
  });
  assert.equal(own.status, 200);
  const other = await running.call(tokens['student-b'], 'GET', '/me/assessments/week1');
  assert.deepEqual({ attempt: other.data.attempt, final: other.data.final, rev: other.data.rev }, { attempt: null, final: null, rev: 0 });
  const another = await running.call(tokens['student-b'], 'PUT', '/me/assessments/week1', {
    baseRev: 0, responses: { 'a1-system-type': 1 }, comfort: 'not-yet', studentId: 'student-a',
  });
  assert.equal(another.status, 200);
  assert.notEqual(another.data.attempt.id, own.data.attempt.id);
  assert.equal(another.data.attempt.studentId, 'student-b');
  assert.equal((await running.call(tokens['ta-a'], 'GET', '/me/assessments/week1')).status, 403);
  assert.equal((await running.call(tokens['student-a'], 'GET', '/me/assessments/week7')).status, 404);
  assert.equal((await running.call(tokens['student-a'], 'PUT', '/me/assessments/week1', {
    baseRev: 1, responses: { 'not-an-item': 2 },
  })).status, 400);
  assert.equal((await running.call(tokens['student-a'], 'PUT', '/me/assessments/week1', {
    baseRev: 1, comfort: 'excellent',
  })).status, 400);

  const transferred = await store.get('users', 'student-a');
  transferred.classId = 'class-b';
  await store.put('users', transferred.id, transferred);
  const newEnrollment = await running.call(tokens['student-a'], 'GET', '/me/assessments/week1');
  assert.deepEqual({ attempt: newEnrollment.data.attempt, final: newEnrollment.data.final, rev: newEnrollment.data.rev }, { attempt: null, final: null, rev: 0 }, 'a transfer starts a separate enrollment-bound attempt');

  await new Promise((resolve) => running.server.close(resolve));
  running = await start(store, false);
  assert.equal((await running.call(tokens['student-a'], 'GET', '/me/assessments/week1')).status, 404);
  const disabledPage = await fetch(running.origin + '/', { headers: { cookie: `cai_s=${tokens['student-a']}` } });
  const disabledBoot = JSON.parse(/window\.CAI_BOOT=([\s\S]*?);<\/script>/.exec(await disabledPage.text())[1]);
  assert.equal(disabledBoot.assessmentEnabled, false);
});

test('assessment finalization is server-scored, idempotent, and delays explanations until week 14 closes', async (t) => {
  const { store, tokens } = await seedStore();
  let running = await start(store);
  t.after(async () => { if (running?.server.listening) await new Promise((resolve) => running.server.close(resolve)); });
  await store.put('classes', 'class-a', { ...await store.get('classes', 'class-a'), termStart: WEEK14 });
  const wrongResponses = Object.fromEntries(ASSESSMENT_BANK_V1.items.map((item) => [item.id, (item.answerIndex + 1) % item.options.length]));
  for (const occasion of ['week1', 'week14']) {
    const saved = await running.call(tokens['student-a'], 'PUT', `/me/assessments/${occasion}`, {
      baseRev: 0,
      responses: wrongResponses,
      comfort: 'somewhat',
      errorResponse: { incorrectClaimId: 'return-rate', correctedPercentage: '5%' },
    });
    assert.equal(saved.status, 200);
    assert.equal(saved.data.attempt.rev, 1);
  }

  const firstClose = await running.call(tokens['student-a'], 'POST', '/me/assessments/week1/finalize', {
    baseRev: 1, score: 20, itemResults: ASSESSMENT_BANK_V1.items.map((item) => ({ itemId: item.id, correct: true })),
  });
  assert.equal(firstClose.status, 200);
  assert.equal(firstClose.data.final.correctCount, 0, 'the server ignores the client-supplied perfect score');
  assert.equal(firstClose.data.final.itemCount, 20);
  assert.equal(firstClose.data.final.score, undefined);
  assert.deepEqual(firstClose.data.final.errorTask, {
    identification: { score: 1, max: 1 },
    correction: { score: 1, max: 1 },
  });
  assert.equal(firstClose.data.final.explanationsReleased, false);
  assert.ok(firstClose.data.final.itemResults.every((result) => !('explanation' in result)));

  const [duplicateA, duplicateB] = await Promise.all([
    running.call(tokens['student-a'], 'POST', '/me/assessments/week1/finalize', { baseRev: 1 }),
    running.call(tokens['student-a'], 'POST', '/me/assessments/week1/finalize', { baseRev: 1, score: 20 }),
  ]);
  assert.equal(duplicateA.status, 200);
  assert.equal(duplicateB.status, 200);
  assert.equal(duplicateA.data.final.id, firstClose.data.final.id);
  assert.equal(duplicateB.data.final.id, firstClose.data.final.id);
  assert.equal((await store.find('assessmentFinals', { userId: 'student-a' })).length, 1, 'one final record exists for the occasion');
  assert.equal((await running.call(tokens['student-a'], 'PUT', '/me/assessments/week1', {
    baseRev: 1, responses: wrongResponses,
  })).status, 409, 'a finalized attempt cannot be changed');

  const week14Close = await running.call(tokens['student-a'], 'POST', '/me/assessments/week14/finalize', { baseRev: 1, score: 20 });
  assert.equal(week14Close.status, 200);
  assert.equal(week14Close.data.final.correctCount, 0);
  assert.equal(week14Close.data.final.explanationsReleased, true, 'closing the second occasion releases explanations');
  assert.ok(week14Close.data.final.itemResults.every((result) => typeof result.explanation === 'string'));
  assert.match(week14Close.data.final.errorTask.explanation, /40 ÷ 800 = 0\.05, or 5%/);

  const week1AfterClose = await running.call(tokens['student-a'], 'GET', '/me/assessments/week1');
  assert.equal(week1AfterClose.data.final.explanationsReleased, true);
  assert.equal((await store.find('assessmentFinals', { userId: 'student-a' })).length, 2);
  assert.equal((await store.find('subs', { userId: 'student-a' })).length, 0, 'assessment scores do not create or alter grades');
});
