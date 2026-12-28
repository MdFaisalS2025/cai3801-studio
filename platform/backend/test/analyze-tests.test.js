// The week 1 and 14 analysis: right numbers on simulated classes, and nothing about small groups or single students.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { analyze, load, parseCsv, readResults, report } from '../scripts/analyze-tests.mjs';

const FIXTURE = fileURLToPath(new URL('./fixtures/canvas/quiz.json', import.meta.url));
const SCRIPT = fileURLToPath(new URL('../scripts/analyze-tests.mjs', import.meta.url));
const items = new Map(JSON.parse(fs.readFileSync(FIXTURE, 'utf8')).items.map((i) => [i.id, i]));
const setOf = (id) => ({ S: 'shared', A: 'A', B: 'B' })[id[0]];
const close = (a, b, by) => assert.ok(Math.abs(a - b) <= by, `${a} is not within ${by} of ${b}`);

/** A class where version B is harder, everyone gains `gain`, and shared questions gain `memory` more. */
function simulate({ a, b, gain = 0.12, memory = 0.08, harder = 0.15, seed = 5 }) {
  const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const weeks = { 1: new Map(), 14: new Map() };
  for (let n = 0; n < a + b; n++) {
    const skill = 0.3 + rand() * 0.35;
    for (const w of [1, 14]) {
      const form = (n < a) === (w === 1) ? 'A' : 'B', late = w === 14;
      const m = new Map();
      for (let i = 1; i <= 8; i++) m.set('S' + i, +(rand() < skill + (late ? gain + memory : 0)));
      for (let i = 1; i <= 12; i++) m.set(form + i, +(rand() < skill + (late ? gain : 0) - (form === 'B' ? harder : 0)));
      weeks[w].set('student-' + n, m);
    }
  }
  return weeks;
}

test('finds the gain and the exposure effect when one version is harder and the orders are uneven', () => {
  const r = analyze(simulate({ a: 900, b: 300 }), setOf, { enrolled: 1250 });
  assert.equal(r.balanced, true);
  close(r.change.value, 0.12, 0.02);
  close(r.exposure.value, 0.08, 0.025);
  assert.ok(r.change.low < 0.12 && r.change.high > 0.12);
  assert.deepEqual(r.completion, { week1: 1200, week14: 1200, both: 1200, used: 1200, enrolled: 1250 });
  const s = r.items.find((i) => i.id === 'S1');
  assert.equal(s.week1.n, 1200);
  assert.ok(s.week1.discrimination > 0.05 && s.week1.discrimination < 0.4);
  assert.equal(r.items.length, 32);
});

test('difficulty and discrimination match a small case worked by hand', () => {
  const person = (s1, s2, s3) => new Map([['S1', s1], ['S2', s2], ['S3', s3]]);
  const people = new Map(Array.from({ length: 12 }, (_, i) => ['p' + i, i < 6 ? person(1, 1, 1) : person(0, 0, 1)]));
  const [s1, , s3] = analyze({ 1: people, 14: new Map() }, setOf).items;
  assert.equal(s1.week1.right, 0.5);
  close(s1.week1.discrimination, 1, 1e-9);
  assert.equal(s3.week1.discrimination, null, 'everyone was right, so there is nothing to compare');
});

test('fewer than 10 people: no number at all', () => {
  const r = analyze(simulate({ a: 5, b: 4 }), setOf);
  const text = report(r);
  assert.equal(r.change, null);
  assert.ok(r.items.every((i) => i.week1 === null && i.week14 === null));
  assert.deepEqual([r.completion.week1, r.completion.both, r.completion.used, r.spread], [null, null, null, null]);
  assert.doesNotMatch(text, /\d%|points \(/);
  assert.doesNotMatch(text.replace(/^ {2}[SAB]\d.*$/gm, ''), /\b9\b/, 'does not even say how many there were');
});

test('a small order group is left out and flagged, so it cannot be worked out', () => {
  const w = simulate({ a: 30, b: 4 });
  const r = analyze(w, setOf);
  assert.equal(r.balanced, false);
  assert.match(report(r), /Caution: one order has too few people/);
  assert.equal(r.items.find((i) => i.id === 'B1').week1, null);
  const only = { 1: new Map([...w[1]].slice(0, 30)), 14: new Map([...w[14]].slice(0, 30)) };
  assert.equal(report(r), report(analyze(only, setOf)), 'the report is the same as if the 4 people had not been there');
});

test('counts are rounded, so subtracting two of them never points to a few people', () => {
  const w = simulate({ a: 63, b: 60 });
  for (const n of [0, 1, 2]) w[14].delete('student-' + n);
  const r = analyze(w, setOf, { enrolled: 126 });
  const counts = [...Object.values(r.completion), ...r.items.flatMap((i) => [i.week1?.n, i.week14?.n])].filter((n) => n !== undefined);
  assert.ok(counts.length > 60 && counts.every((n) => n % 10 === 0), counts.join(' '));
  assert.match(report(r), /nearest 10/);
  // The 3 people without a second test are left out of the question table too.
  const stayed = { 1: new Map([...w[1]].slice(3)), 14: w[14] };
  assert.deepEqual(r.items, analyze(stayed, setOf).items);
});

test('people without a swapped second test count as finished but not in the change', () => {
  const w = simulate({ a: 20, b: 20 });
  w[14].set('student-0', new Map(w[1].get('student-0')));
  w[14].delete('student-1');
  const r = analyze(w, setOf);
  assert.deepEqual([r.completion.week1, r.completion.week14, r.completion.both, r.completion.used], [40, 40, 40, 40]);
  const more = simulate({ a: 40, b: 40 });
  for (let n = 0; n < 20; n++) more[14].delete('student-' + n);
  for (let n = 40; n < 50; n++) more[14].set('student-' + n, new Map(more[1].get('student-' + n)));
  const m = analyze(more, setOf).completion;
  assert.deepEqual([m.week1, m.week14, m.both, m.used], [80, 60, 60, 50]);
});

test('reads a Canvas Student Analysis file, with full points as correct', () => {
  const q = (id) => { const i = items.get(id); return i.q + (i.facts || []).join(''); };
  const cell = (s) => `"${String(s).replace(/"/g, '""')}"`;
  const head = ['name', 'id', 'sis_id', 'section', 'section_id', 'section_sis_id', 'submitted', 'attempt', '101: ' + q('T1'), '1.0', '102: ' + q('T2'), '2.0', '103: ' + q('T4').replace('&', '&amp;'), '1.0', '104: ' + q('T5'), '0.0', 'n correct', 'n incorrect', 'score'];
  const row = (id, t1, t2, t4) => ['Fictional, Person', id, '', 'Sec, 1', '7', '', '2027-01-15 10:00:00 UTC', '1', 'text', t1, 'text', t2, '5 kites\\, 9', t4, '2. Fine', '0.0', '1', '2', '3'];
  const csv = '\uFEFF' + [head, row('11', '1.0', '2.0', '0.5'), row('12', '', '1.0', '1.0'), row('11', '0', '0', '0')].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
  const people = readResults(csv, items, new Map());
  assert.deepEqual([...people.keys()], ['11', '12']);
  assert.deepEqual([...people.get('11')], [['T1', 1], ['T2', 1], ['T4', 0]], 'the first attempt counts and the rating is left out');
  assert.deepEqual([...people.get('12')], [['T1', 0], ['T2', 0], ['T4', 1]]);
  assert.throws(() => readResults(csv.replace('kite shop', 'hat shop'), items, new Map()), /not in the items file/);
  assert.throws(() => readResults(csv, null, new Map()), /--items/);
});

test('errors in a file name the row, not the student', () => {
  assert.throws(() => readResults('student,item,correct\nsecret-person,T1,maybe\n', items, new Map()), (e) => /row 2/.test(e.message) && !/secret/.test(e.message));
  assert.throws(() => readResults('student,item,correct\ns,X,1\n', null, new Map()), /needs a set/);
  assert.throws(() => parseCsv('a,"b'), /never closed/);
});

test('the command prints class totals and no student', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'analyze-'));
  try {
    const w = simulate({ a: 40, b: 40 });
    const args = [];
    for (const n of [1, 14]) {
      const f = path.join(dir, `week${n}.csv`);
      fs.writeFileSync(f, 'student,item,correct,set\n' + [...w[n]].flatMap(([id, m]) => [...m].map(([item, c]) => `${id},${item},${c},${setOf(item)}`)).join('\n'));
      args.push(`--week${n}`, f);
    }
    const run = spawnSync(process.execPath, [SCRIPT, ...args, '--enrolled', '90'], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /Week 1: {3}about 80 of 90 \(89%\)/);
    assert.match(run.stdout, /Extra change that may come from having seen them: [+-]?\d/);
    assert.doesNotMatch(run.stdout, /student-\d|NaN|undefined|\u2014/);
    assert.equal(spawnSync(process.execPath, [SCRIPT, '--week1', 'x'], { encoding: 'utf8' }).status, 2);
    assert.equal(load({ week1: [args[1]], week14: [args[3]] }).completion.both, 80);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
