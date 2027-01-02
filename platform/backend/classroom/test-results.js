// Reads the week 1 and week 14 test files and works out class totals. Used by the Term evidence page and by
// scripts/analyze-tests.mjs, which explains the files and the numbers. Nothing here keeps or returns a name, an id or
// one student's result.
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

/** Everything the report may say. weeks = { 1: people, 14: people }. Groups under min (10 unless a class asks for more) come back as null.
 * Counts are rounded to the nearest 10 and groups under min are left out of every average, so nobody can work out
 * a small group by subtracting one number from another. */
export function analyze(weeks, setOf, { enrolled = null, isTask = () => false, min = MIN } = {}) {
  const share = (answers, keep) => { const v = [...answers].filter(([id]) => !isTask(id) && keep(setOf(id))).map(([, c]) => c); return v.length ? mean(v) : null; };
  const unique = (s) => s !== 'shared', shared = (s) => s === 'shared';
  const formOf = (answers) => { const f = new Set([...answers.keys()].map(setOf).filter(unique)); return f.size === 1 ? [...f][0] : null; };
  const [first, last] = [weeks[1], weeks[14]];
  const big = (n) => (n >= min ? Math.round(n / 10) * 10 : null);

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
  const orders = ['A', 'B'].map((f) => pairs.filter((p) => p.from === f)).filter((o) => o.length >= min);
  const balanced = orders.length === 2;
  const swapped = orders.flat();
  // If only a few people are missing from the averages above, the question table leaves them out as well.
  const used = new Set(swapped.map((p) => p.id));
  const basis = (people) => { const left = people.size - used.size; return used.size && left > 0 && left < min ? new Map([...people].filter(([id]) => used.has(id))) : people; };
  const estimate = (fn) => {
    if (!orders.length) return null;
    const groups = orders.map((g) => g.map(fn));
    const value = mean(groups.map(mean));
    const error = Math.sqrt(groups.reduce((s, g) => s + variance(g) / g.length, 0)) / groups.length;
    return { value, low: value - 1.96 * error, high: value + 1.96 * error };
  };

  // How much students differ, inside each order: the two tests are not equally hard, and that is not a difference between students.
  const spreadOf = (groups) => (groups.length ? Math.sqrt(groups.reduce((s, g) => s + (g.length - 1) * variance(g), 0) / groups.reduce((s, g) => s + g.length - 1, 0)) : null);

  const itemStats = (people) => {
    const stats = new Map();
    for (const id of new Set([...people.values()].flatMap((m) => [...m.keys()]))) {
      const saw = [...people.values()].filter((m) => m.has(id));
      if (saw.length < min) { stats.set(id, null); continue; }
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
    spread: spreadOf(orders.map((o) => o.map((p) => p.u14 - p.u1))),
    sharedWeek1: estimate((p) => p.s1), sharedWeek14: estimate((p) => p.s14), sharedChange: estimate((p) => p.s14 - p.s1),
    exposure: estimate((p) => (p.s14 - p.s1) - (p.u14 - p.u1)),
    items,
  };
}
