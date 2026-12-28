// The credit and progress rules on their own: effort, deadlines in the course time zone, and the 0.85 weighting.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weekMoves, weekCredit, progressLines, aiRecord, aiOutcome, fold, dayStart, opensAt, textProblem, differentWords, browserEvents, withPractice, updateWeek } from '../classroom/credit.js';
import { dueAt } from '../classroom/calendar.js';

const TZ = 'America/New_York';
const CLS = { termStart: '2027-01-11', breakStart: '2027-03-15', dues: {} };
const DEF = { week: 7, required: ['judge', 'design', 'say', 'stretch'], judge: ['w07-a', 'w07-b'], idea: true };
let seq = 0;
const ans = (itemId, at, more = {}) => ({ itemId, week: 7, move: 'judge', comp: 'critical', stage: 'only', attempt: 1, at, counts: true, done: true, seq: (seq += 1), ...more });
const T = (s) => new Date(s).toISOString();
const all = (at, first = 0) => [ans('w07-a', at, { first, wk: 7 }), ans('w07-b', at, { first, wk: 7 }), ans('w07-design', at, { move: 'design' }), ans('w07-say', at, { move: 'say' }),
  ans('w07-stretch', at, { move: 'stretch', stage: 'before', counts: undefined, done: undefined }), ans('w07-stretch', at, { move: 'stretch', stage: 'after' })];
const due = dueAt(CLS, 7, TZ);

test('all-wrong work earns credit, and right or wrong changes nothing', () => {
  const at = new Date(due - 1000).toISOString();
  assert.equal(weekCredit(all(at, 0), DEF, due).credited, true);
  assert.deepEqual(weekCredit(all(at, 0), DEF, due), weekCredit(all(at, 1), DEF, due));
});

test('every required move is needed; the week file decides which', () => {
  const at = new Date(due - 1000).toISOString();
  for (const drop of ['w07-b', 'w07-design', 'w07-say']) assert.equal(weekCredit(all(at).filter((a) => a.itemId !== drop), DEF, due).credited, false, drop);
  assert.equal(weekCredit(all(at).filter((a) => a.stage !== 'after'), DEF, due).credited, false, 'an own idea alone is half of Stretch it');
  assert.equal(weekCredit(all(at).filter((a) => a.itemId !== 'w07-say'), { ...DEF, required: ['judge', 'design'] }, due).credited, true);
  assert.equal(weekCredit(all(at), { ...DEF, required: [] }, due).credited, false, 'a week that is not required has no credit');
  assert.deepEqual(weekMoves([], DEF).judge, { done: false, need: 2, have: 0, at: null });
  assert.equal(weekMoves(all(at).filter((a) => a.stage !== 'after'), { ...DEF, idea: false }).stretch.done, true, 'no AI idea to compare with yet');
});

test('15 minutes of grace, then late and never credited by itself', () => {
  const end = due + 15 * 60_000;
  assert.equal(weekCredit(all(new Date(end).toISOString()), DEF, due).credited, true);
  const c = weekCredit(all(new Date(end + 1).toISOString()), DEF, due);
  assert.equal(c.credited, false); assert.equal(c.late, true); assert.equal(c.judge, true);
  // a revision after the first save doesn't move the time
  const early = all(new Date(due - 5000).toISOString());
  assert.equal(weekCredit([...early, ans('w07-say', new Date(end + 9e6).toISOString(), { move: 'say', attempt: 2 })], DEF, due).credited, true);
});

test('credit already earned is kept when a new private question opens, and a correction wins either way', () => {
  const at = new Date(due - 1000).toISOString(), list = all(at); list.at(-1).completes = true;
  assert.equal(weekCredit(list, { ...DEF, judge: [...DEF.judge, 'w07-creative'] }, due).credited, true);
  const p = fold(list); p.weeks[7].fix = false;
  assert.deepEqual([weekCredit(p, DEF, due).credited, weekCredit(p, DEF, due).corrected], [false, true]);
  const none = fold([]); none.weeks[7] = { fix: true };
  assert.equal(weekCredit(none, DEF, due).credited, true);
});

test('deadlines are 11:59:59 pm in the course zone, before and after the clocks change, and around spring break', () => {
  assert.equal(new Date(dueAt(CLS, 1, TZ)).toISOString(), '2027-01-18T04:59:59.999Z');
  assert.equal(new Date(dueAt(CLS, 8, TZ)).toISOString(), '2027-03-08T04:59:59.999Z');
  // March 14, 2027 has 23 hours: midnight is EST, 11:59 pm is EDT
  assert.equal(new Date(dueAt(CLS, 9, TZ)).toISOString(), '2027-03-15T03:59:59.999Z');
  assert.equal(new Date(dayStart('2027-03-14', TZ)).toISOString(), '2027-03-14T05:00:00.000Z');
  assert.equal(new Date(dayStart('2027-11-07', TZ)).toISOString(), '2027-11-07T04:00:00.000Z');
  assert.equal(new Date(dayStart('2027-11-08', TZ)).toISOString(), '2027-11-08T05:00:00.000Z');
  const on = T('2027-03-14T23:58:00-04:00'), late = T('2027-03-15T00:20:00-04:00'), d9 = dueAt(CLS, 9, TZ), def = { ...DEF, week: 9, judge: ['w09-a'], required: ['judge'] };
  const one = (at) => weekCredit([ans('w09-a', at, { week: 9 })], def, d9);
  assert.equal(one(on).credited, true, '11:58 pm on March 14'); assert.equal(one(late).credited, false, '12:20 am on March 15'); assert.equal(one(late).late, true);
  // no classes March 15 to 21: week 10 opens on March 22
  assert.equal(new Date(opensAt(CLS, 9, TZ)).toISOString(), '2027-03-08T05:00:00.000Z');
  assert.equal(new Date(opensAt(CLS, 10, TZ)).toISOString(), '2027-03-22T04:00:00.000Z');
  assert.equal(new Date(dueAt(CLS, 10, TZ)).toISOString(), '2027-03-29T03:59:59.999Z');
  assert.equal(new Date(dueAt({ ...CLS, dues: { 7: '2027-03-02' } }, 7, TZ)).toISOString(), '2027-03-03T04:59:59.999Z', 'a due date the instructor set');
});

test('written answers need enough different words, by one rule anyone can check', () => {
  assert.equal(differentWords('ok ok OK. ok 12 34 !!'), 1);
  for (const t of ['', '   ', 'good', 'good '.repeat(200), '1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21']) assert.match(textProblem('say', t), /at least 20 different words/);
  assert.equal(textProblem('say', 'Dana, the drop is real but it comes from one group: tables in Texas, where big discounts turned good sales into losses last quarter.'), null);
  assert.match(textProblem('design', { user: 'A clerk at the store who sorts returned things every night after closing', decision: 'Which go back on the shelf', fail: '', approver: 'CFO' }), /all four boxes/);
  assert.equal(textProblem('design', { user: 'A clerk at the store who sorts returned things', decision: 'Which go back on the shelf', fail: 'Try a cracked lamp', approver: 'CFO' }), null);
});

test('progress lines: first tries only, newest weeks count most, shown from ten answers', () => {
  const list = Array.from({ length: 9 }, (_, i) => ans(`w0${1 + (i % 5)}-x${i}`, T('2027-01-20'), { comp: i % 2 ? 'descriptive' : 'diagnostic', first: i < 5 ? 1 : 0, wk: 1 + (i % 5) }));
  let line = progressLines(list, 6).find((l) => l.id === 'analytics');
  assert.deepEqual([line.answered, line.right, line.shown], [9, null, false]);
  const ten = [...list, ans('w06-x', T('2027-02-20'), { comp: 'story', first: 1, wk: 6 })];
  line = progressLines(ten, 6).find((l) => l.id === 'analytics');
  let top = 0, all0 = 0; for (const a of ten) { const k = 0.85 ** (6 - a.wk); all0 += k; top += k * a.first; }
  assert.equal(line.shown, true); assert.equal(line.right, Math.round((top / all0) * 1000) / 1000);
  assert.equal(line.lastWeek, null, 'nine answers before this week');
  // second tries, unmarked work and old tests never change it
  const more = [...ten, ans('w06-x', T('2027-02-21'), { attempt: 2 }), ans('w06-prompt', T('2027-02-21'), {}), ans('w06-design', T('2027-02-21'), { move: 'design', comp: 'design' })];
  assert.deepEqual(progressLines(more, 6), progressLines(ten, 6));
  assert.equal(progressLines([], 6).length, 8);
});

test('AI record: caught, missed, trusted, doubted', () => {
  assert.deepEqual([aiOutcome(false, true), aiOutcome(false, false), aiOutcome(true, true), aiOutcome(true, false)], ['caught', 'missed', 'trusted', 'doubted']);
  assert.deepEqual(aiRecord([ans('w01-a', T('2027-01-12'), { ai: 'caught' }), ans('w02-a', T('2027-01-12'), { ai: 'caught' }), ans('w03-a', T('2027-01-12'), { ai: 'doubted' }), ans('w03-b', T('2027-01-12'))]), { caught: 2, missed: 0, trusted: 0, doubted: 1 });
});

test('the browser can report reading and handed-in work, never practice, made-up activities or scores', () => {
  const e = (verb, object, week, score = null) => ({ verb, object, week, score });
  const kept = browserEvents([e('completed', 'w3-practice', 3, 1), e('completed', 'w3-read', 3), e('completed', 'w4-read', 3), e('completed', 'w3-anything', 3), e('submitted', 'w3-build', 3), e('answered', 'lesson-w03-x', 3, 1), e('read', 'r-1a', 1, 60)]);
  assert.deepEqual(kept, [e('completed', 'w3-read', 3), e('submitted', 'w3-build', 3), e('answered', 'lesson-w03-x', 3), e('read', 'r-1a', 1, 60)]);
  const p = updateWeek(fold([ans('w07-a', T('2027-02-23'), { first: 1, wk: 7 }), ans('w07-b', T('2027-02-23'), { first: 0, wk: 7 })]), DEF, due);
  const s = withPractice({ weeks: { 3: ['w3-practice', 'w3-read'] }, quiz: { 'w3-practice': 1 }, tutorQ: 2 }, p);
  assert.deepEqual(s.weeks, { 3: ['w3-read'], 7: ['w7-practice'] }); assert.deepEqual(s.quiz, { 'w7-practice': 0.5 }); assert.equal(s.tutorQ, 2);
});
