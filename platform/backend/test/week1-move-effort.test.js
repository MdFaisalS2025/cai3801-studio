import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { week1MoveEffortEvidence, week1MoveEffortRecord } from '../classroom/app.js';

const appSource = fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../classroom/app.js'), 'utf8');
const frontendSource = fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../studio-lessons.js'), 'utf8');
const threeMoves = {
  judge: { first: 0, final: 1 },
  design: { user: 'dana', action: 'schedule', review: 'numbers' },
  stretch: { alternativeWords: 39, choice: 'alternative', reasonWords: 8 },
};

test('the Week 1 effort validator requires four complete evidence signals, regardless of correctness', () => {
  assert.deepEqual(week1MoveEffortEvidence({}, false), { judge: false, design: false, stretch: false, say: false });
  assert.deepEqual(week1MoveEffortEvidence(threeMoves, false), { judge: true, design: true, stretch: true, say: false }, 'three moves never qualify');
  const incorrectChoices = {
    judge: { first: 0, final: 0 },
    design: { user: 'analyst', action: 'agent', review: 'after' },
    stretch: { alternativeWords: 40, choice: 'default', reasonWords: 7 },
  };
  assert.deepEqual(week1MoveEffortEvidence(incorrectChoices, true), { judge: true, design: true, stretch: true, say: true }, 'incorrect choices still count as effort');
});

test('empty, partial and malformed move responses cannot create evidence', () => {
  const cases = [
    [{ ...threeMoves, judge: { first: 1 } }, { judge: false, design: true, stretch: true, say: true }],
    [{ ...threeMoves, design: { user: 'dana', action: '', review: 'numbers' } }, { judge: true, design: false, stretch: true, say: true }],
    [{ ...threeMoves, stretch: { alternativeWords: 0, choice: '', reasonWords: 0 } }, { judge: true, design: true, stretch: false, say: true }],
    [{ ...threeMoves, stretch: { alternativeWords: 90, choice: 'alternative', reasonWords: 8 } }, { judge: true, design: true, stretch: false, say: true }],
  ];
  for (const [body, expected] of cases) assert.deepEqual(week1MoveEffortEvidence(body, true), expected);
  assert.equal(week1MoveEffortEvidence({ ...threeMoves, say: true }, false).say, false, 'a client click cannot stand in for a submitted brief');
});

test('the effort record is separate, stores no writing, and is idempotent', () => {
  const evidence = { judge: true, design: true, stretch: true, say: true };
  const input = { id: 'student-a:week1', userId: 'student-a', classId: 'class-a', completedAt: '2026-09-01T00:00:00.000Z', evidence };
  const first = week1MoveEffortRecord(null, input);
  assert.equal(first.duplicate, false);
  assert.equal(first.record.week, 1);
  assert.deepEqual(first.record.evidence, evidence);
  assert.doesNotMatch(JSON.stringify(first.record), /alternative|reason|text|writing/i);
  assert.deepEqual(week1MoveEffortRecord(first.record, { ...input, completedAt: 'later' }), { record: first.record, duplicate: true });
});

test('the endpoint stays production-off by default and the browser sends counts, not pilot writing', () => {
  assert.match(appSource, /env\.WEEK1_MOVES_EFFORT_ENABLED === '1'/);
  assert.match(appSource, /if \(!week1MovesEffortEnabled\) throw new HttpError\(404/);
  assert.match(appSource, /week1MovesEffortEnabled: !isStaff && week1MovesEffortEnabled/);
  assert.match(frontendSource, /week1MovesEffortEnabled\(\)\?`<div class="row"/);
  assert.match(frontendSource, /alternativeWords:wordCount\(W1_MOVES_DRAFT\.alternative\)/);
  assert.doesNotMatch(frontendSource, /alternative:W1_MOVES_DRAFT\.alternative|reason:W1_MOVES_DRAFT\.reason/);
  assert.match(frontendSource, /\/api\/c\/me\/week1-move-effort/);
});
