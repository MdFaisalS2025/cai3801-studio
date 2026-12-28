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

export const MIN = 10;

/** CSV rows, with quotes, line breaks inside quotes and a byte order mark handled. */
export function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (quoted) throw new Error('a quote is never closed');
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim() !== ''));
}

const plain = (s) => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
  .toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** One file as Map(student -> Map(item -> 0 or 1)). Error messages never repeat what is in a row. */
export function readResults(text, items, sets) {
  const [head, ...rows] = parseCsv(text);
  if (!head) throw new Error('the file is empty');
  const names = head.map((h) => h.trim().toLowerCase());
  const people = new Map();
  const col = (n) => names.indexOf(n);
  if (col('student') >= 0 && col('item') >= 0 && col('correct') >= 0) {
    rows.forEach((r, i) => {
      const student = (r[col('student')] || '').trim(), item = (r[col('item')] || '').trim(), correct = (r[col('correct')] || '').trim();
      if (!student || !item || !/^[01]$/.test(correct)) throw new Error(`row ${i + 2} needs a student, an item, and 1 or 0`);
      if (items && !items.has(item)) throw new Error(`row ${i + 2} has an item that is not in the items file`);
      if (items?.get(item).kind === 'rating') return;
      if (!items) {
        const set = (col('set') < 0 ? '' : r[col('set')] || '').trim();
        if (!['shared', 'A', 'B'].includes(set)) throw new Error(`row ${i + 2} needs a set (shared, A or B), or use --items`);
        if (sets.has(item) && sets.get(item) !== set) throw new Error(`row ${i + 2} gives an item a different set than before`);
        sets.set(item, set);
      }
      if (!people.has(student)) people.set(student, new Map());
      if (!people.get(student).has(item)) people.get(student).set(item, +correct);
    });
    return people;
  }
  if (col('id') < 0) throw new Error('it is not a Canvas Student Analysis file with names, or a file with student, item and correct');
  if (!items) throw new Error('a Canvas file needs --items');
  const byText = new Map([...items.values()].map((it) => [plain(it.q + (it.facts || []).join('')), it]));
  const columns = [];
  head.forEach((h, i) => {
    const m = /^\s*\d+:([\s\S]*)$/.exec(h);
    if (!m) return;
    const it = byText.get(plain(m[1]));
    if (!it) throw new Error(`column ${i + 1} has a question that is not in the items file. Was it edited in Canvas?`);
    if (it.kind === 'rating') return;
    const worth = Number(head[i + 1]);
    if (!(worth > 0)) throw new Error(`column ${i + 2} should hold the points for the question before it`);
    columns.push({ at: i + 1, id: it.id, worth });
  });
  if (!columns.length) throw new Error('no questions found');
  rows.forEach((r, i) => {
    const student = (r[col('id')] || '').trim();
    if (!student) throw new Error(`row ${i + 2} has no student id`);
    if (people.has(student)) return; // one attempt is allowed. If there are more, the first row counts
    people.set(student, new Map(columns.map((c) => [c.id, Number(r[c.at]) >= c.worth - 1e-9 ? 1 : 0])));
  });
  return people;
}

const mean = (x) => x.reduce((a, b) => a + b, 0) / x.length;
const variance = (x) => { const m = mean(x); return x.reduce((a, b) => a + (b - m) ** 2, 0) / (x.length - 1); };
function correlation(x, y) {
  const vx = variance(x), vy = variance(y);
  if (vx < 1e-12 || vy < 1e-12) return null;
  const mx = mean(x), my = mean(y);
  return x.reduce((s, v, i) => s + (v - mx) * (y[i] - my), 0) / (x.length - 1) / Math.sqrt(vx * vy);
}

/** Everything the report may say. weeks = { 1: people, 14: people }. Groups under MIN come back as null.
 * Counts are rounded to the nearest 10 and groups under MIN are left out of every average, so nobody can work out
 * a small group by subtracting one number from another. */
export function analyze(weeks, setOf, { enrolled = null, isTask = () => false } = {}) {
  const share = (answers, keep) => { const v = [...answers].filter(([id]) => !isTask(id) && keep(setOf(id))).map(([, c]) => c); return v.length ? mean(v) : null; };
  const unique = (s) => s !== 'shared', shared = (s) => s === 'shared';
  const formOf = (answers) => { const f = new Set([...answers.keys()].map(setOf).filter(unique)); return f.size === 1 ? [...f][0] : null; };
  const [first, last] = [weeks[1], weeks[14]];
  const big = (n) => (n >= MIN ? Math.round(n / 10) * 10 : null);

  const pairs = [];
  let bothCount = 0;
  for (const [id, a] of first) {
    const b = last.get(id);
    if (!b) continue;
    bothCount++;
    const from = formOf(a), to = formOf(b);
    const p = { id, from, u1: share(a, unique), u14: share(b, unique), s1: share(a, shared), s14: share(b, shared) };
    if (from && to && from !== to && [p.u1, p.u14, p.s1, p.s14].every((v) => v !== null)) pairs.push(p);
  }
  // The average of the two orders. An order that is too small is left out.
  const orders = ['A', 'B'].map((f) => pairs.filter((p) => p.from === f)).filter((o) => o.length >= MIN);
  const balanced = orders.length === 2;
  const swapped = orders.flat();
  // If only a few people are missing from the averages above, the question table leaves them out as well.
  const used = new Set(swapped.map((p) => p.id));
  const basis = (people) => { const left = people.size - used.size; return used.size && left > 0 && left < MIN ? new Map([...people].filter(([id]) => used.has(id))) : people; };
  const estimate = (fn) => {
    if (!orders.length) return null;
    const groups = orders.map((g) => g.map(fn));
    const value = mean(groups.map(mean));
    const error = Math.sqrt(groups.reduce((s, g) => s + variance(g) / g.length, 0)) / groups.length;
    return { value, low: value - 1.96 * error, high: value + 1.96 * error };
  };

  const itemStats = (people) => {
    const stats = new Map();
    for (const id of new Set([...people.values()].flatMap((m) => [...m.keys()]))) {
      const saw = [...people.values()].filter((m) => m.has(id));
      if (saw.length < MIN) { stats.set(id, null); continue; }
      const x = saw.map((m) => m.get(id));
      const rest = saw.map((m) => { const o = [...m].filter(([k]) => k !== id && !isTask(k)).map(([, c]) => c); return o.length ? mean(o) : 0; });
      stats.set(id, { n: big(saw.length), right: mean(x), discrimination: correlation(x, rest) });
    }
    return stats;
  };
  const s1 = itemStats(basis(first)), s14 = itemStats(basis(last));
  const items = [...new Set([...s1.keys(), ...s14.keys()])].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
    .map((id) => ({ id, set: setOf(id), task: isTask(id), week1: s1.get(id) || null, week14: s14.get(id) || null }));

  return {
    completion: { week1: big(first.size), week14: big(last.size), both: big(bothCount), used: big(swapped.length), enrolled: big(enrolled) },
    balanced,
    uniqueWeek1: estimate((p) => p.u1), uniqueWeek14: estimate((p) => p.u14), change: estimate((p) => p.u14 - p.u1),
    spread: orders.length ? Math.sqrt(variance(swapped.map((p) => p.u14 - p.u1))) : null,
    sharedWeek1: estimate((p) => p.s1), sharedWeek14: estimate((p) => p.s14), sharedChange: estimate((p) => p.s14 - p.s1),
    exposure: estimate((p) => (p.s14 - p.s1) - (p.u14 - p.u1)),
    items,
  };
}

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
