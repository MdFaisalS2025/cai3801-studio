// Class totals for the week 1 and week 14 tests. Prints no names, no ids and no single student's result,
// and nothing about any group of fewer than 10 people.
//
//   node scripts/analyze-tests.mjs --items <quiz.json> --week1 a.csv --week1 b.csv --week14 a.csv --week14 b.csv [--enrolled 640]
//
// Two kinds of CSV work, and both can be mixed:
//   1. Canvas "Student Analysis" (Quiz Statistics). Questions are matched to --items by their text.
//      Correct means full points for that question.
//   2. A simple file with the columns  student,item,correct  and optionally  set  (shared, A or B).
//      correct is 1 or 0. --items is optional if set is filled in.
// The student id must be the same in week 1 and week 14.
//
// What the numbers mean:
//   Change      week 14 minus week 1 on the questions a student sees only once, so nobody has seen them before.
//               The two versions can differ in difficulty. When both orders have enough people, the average of
//               the two orders cancels that out.
//   Exposure    change on the shared questions minus change on the new ones. Shared questions are seen twice,
//               so a clear plus suggests that some of their gain is memory.
//   Difficulty  share of people who got the question right.
//   Discrimination  how well a question goes with the rest of the same person's test (-1 to 1). Below 0.1, look at it.
// The tests are not supervised and there is no comparison group, so a gain does not show what caused it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MIN, parseCsv, readResults, analyze } from '../classroom/test-results.js';

export { MIN, parseCsv, readResults, analyze };

export function report(r) {
  const few = `fewer than ${MIN} people, not shown`;
  const pct = (v) => `${Math.round(v * 100)}%`;
  const pts = (v) => { const n = Math.round(v * 1000) / 10; return `${n > 0 ? '+' : ''}${n === 0 ? 0 : n}`; };
  const count = (n) => (n === null ? few : r.completion.enrolled && n <= r.completion.enrolled ? `about ${n} of ${r.completion.enrolled} (${pct(n / r.completion.enrolled)})` : `about ${n}`);
  const change = (e) => (e ? `${pts(e.value)} points (95% range ${pts(e.low)} to ${pts(e.high)})` : few);
  const level = (a, b) => (a && b ? `${pct(a.value)} to ${pct(b.value)}` : few);
  const cell = (s) => (s ? [String(s.n), pct(s.right), s.discrimination === null ? 'n/a' : s.discrimination.toFixed(2)] : ['<' + MIN, '-', '-']);
  const flag = (it) => [['week 1', it.week1], ['week 14', it.week14]].flatMap(([week, s]) => (!s ? [] : [
    s.right < 0.3 && `hard in ${week}`, s.right > 0.8 && `easy in ${week}`,
    s.discrimination !== null && s.discrimination < 0.1 && `weak in ${week}`])).filter(Boolean).join(', ');
  const table = (cells) => '  ' + cells.map((v, i) => v.padEnd(i < 2 ? 9 : 7)).join(' ').trimEnd();
  return [
    'WEEK 1 AND WEEK 14 TESTS, WHOLE CLASS', '',
    'Finished',
    `  Week 1:   ${count(r.completion.week1)}`,
    `  Week 14:  ${count(r.completion.week14)}`,
    `  Both:     ${count(r.completion.both)}`,
    `  Both, with the versions swapped (used below): ${r.completion.used ? `about ${r.completion.used}` : few}`,
    '  Counts are rounded to the nearest 10 to protect small groups.', '',
    'Change on questions students had not seen before',
    `  Average score: ${level(r.uniqueWeek1, r.uniqueWeek14)}`,
    `  Change: ${change(r.change)}`,
    `  Spread of change between students (standard deviation): ${r.spread === null ? few : `${(r.spread * 100).toFixed(1)} points`}`,
    ...(r.change && !r.balanced ? ['  Caution: one order has too few people, so it was left out. Part of this may be a difference between the versions.'] : []), '',
    'Shared questions, seen both times',
    `  Average score: ${level(r.sharedWeek1, r.sharedWeek14)}`,
    `  Change: ${change(r.sharedChange)}`,
    `  Extra change that may come from having seen them: ${change(r.exposure)}`, '',
    'Questions (rounded n, share correct, discrimination)',
    table(['item', 'set', 'wk1 n', 'right', 'disc', 'wk14 n', 'right', 'disc', 'look at']),
    ...r.items.map((it) => table([it.id, it.task ? 'task ' + it.set : it.set, ...cell(it.week1), ...cell(it.week14), flag(it)])), '',
    'Read this with care: nobody supervised the tests, and there is no comparison group. A gain shows change',
    'over the term. It does not show what caused it. Do not use these results to judge one student.',
  ].join('\n') + '\n';
}

/** Reads the files and analyzes them. A person found in two files for the same week keeps the first. */
export function load({ week1, week14, itemsFile = null, enrolled = null }) {
  let items = null;
  if (itemsFile) {
    let data;
    try { data = JSON.parse(fs.readFileSync(itemsFile, 'utf8')); } catch (e) { throw new Error(`${itemsFile}: can't read it as JSON (${e.code || e.name})`); }
    items = new Map((data.items || []).map((it) => [it.id, it]));
    for (const it of items.values()) if (it.kind !== 'rating' && !['shared', 'A', 'B'].includes(it.set)) throw new Error(`${itemsFile}: item ${it.id} needs a set (shared, A or B)`);
  }
  const sets = new Map();
  const week = (files) => {
    const all = new Map();
    for (const f of files) {
      let people;
      try { people = readResults(fs.readFileSync(f, 'utf8'), items, sets); } catch (e) { throw new Error(`${path.basename(f)}: ${e.code ? `can't open it (${e.code})` : e.message}`); }
      for (const [id, answers] of people) if (!all.has(id)) all.set(id, answers);
    }
    return all;
  };
  return analyze({ 1: week(week1), 14: week(week14) }, (id) => (items ? items.get(id).set : sets.get(id)), { enrolled, isTask: (id) => items?.get(id).role === 'task' });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const o = { week1: [], week14: [] }, args = process.argv.slice(2);
  let ok = args.length % 2 === 0;
  for (let i = 0; ok && i < args.length; i += 2) {
    if (args[i] === '--week1' || args[i] === '--week14') o[args[i].slice(2)].push(args[i + 1]);
    else if (args[i] === '--items') o.itemsFile = args[i + 1];
    else if (args[i] === '--enrolled' && /^\d+$/.test(args[i + 1])) o.enrolled = +args[i + 1];
    else ok = false;
  }
  if (!ok || !o.week1.length || !o.week14.length) {
    console.error('Usage: node scripts/analyze-tests.mjs --items <quiz.json> --week1 <csv> [--week1 <csv>] --week14 <csv> [--week14 <csv>] [--enrolled <number>]');
    process.exit(2);
  }
  try { process.stdout.write(report(load(o))); } catch (e) { console.error(e.message); process.exit(1); }
}
