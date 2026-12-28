// Weekly work is graded on the three course skills; work handed in under the older rubrics keeps them.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { rubricFor, rubricRef, oldTitle, RUBRICS, RUBRIC_VERSION, RUBRIC_VERSION_MET, cleanFirstPass, firstPassPrompt } from '../classroom/rubrics.js';
import { calibration } from '../classroom/staff-views.js';

test('new weekly work uses that week\'s three skills', () => {
  for (let w = 1; w <= 14; w++) {
    if (w === 12) continue;
    const r = rubricFor({ key: `w${w}-build`, rubricVer: RUBRIC_VERSION });
    assert.deepEqual(r.map((c) => c.name), ['Critical thinking', 'Critical design', 'Communication']);
    assert.equal(r.reduce((a, c) => a + c.max, 0), 15);
  }
});

test('versions 1 to 3 are exactly as they were: names, words, order and which submission gets which', () => {
  const saved = JSON.parse(fs.readFileSync(new URL('./fixtures/rubrics-v1-v3.json', import.meta.url), 'utf8'));
  for (const [name, rubric] of Object.entries(saved.named)) assert.equal(JSON.stringify(RUBRICS[name]), JSON.stringify(rubric), name);
  assert.equal(saved.rows.length, 14 * 3 * 4);
  for (const [key, ver, ref] of saved.rows) assert.equal(rubricRef({ key, rubricVer: ver ?? undefined }), ref, `${key} version ${ver}`);
});

test('version 4 has four met or not met rows, one skill each, and is not the default', () => {
  assert.equal(RUBRIC_VERSION, 3);
  for (let w = 1; w <= 14; w++) {
    if (w === 12) continue;
    const sub = { key: `w${w}-build`, rubricVer: RUBRIC_VERSION_MET }, r = rubricFor(sub);
    assert.equal(rubricRef(sub), 'skills-v4-' + w);
    assert.deepEqual(r.map((c) => c.comp), ['critical', 'design', 'communication', 'creativity']);
    assert.ok(r.every((c) => c.scale === 'met' && c.min === 0 && c.max === 1 && c.d.length > 30));
    assert.equal(r[3].test, "Offers an option beyond the AI's first answer and says why it was kept or rejected.");
  }
  assert.equal(rubricRef({ key: 'w12-lab', rubricVer: 4 }), 'lab');
  const r = RUBRICS['skills-v4-3'], text = 'We checked the total twice.';
  const out = cleanFirstPass(r, { criteria: [{ id: 's1', score: 1, evidence: 'checked the total', confidence: 0.9 }, { id: 's2', score: 0, confidence: 0.8 }, { id: 's3', score: 9 }] }, text);
  assert.deepEqual(out.crit.map((c) => c.ai), [1, 0, 1, 0]);
  assert.match(firstPassPrompt(r, text), /1 if the work meets it, 0 if it does not/);
  assert.match(firstPassPrompt(RUBRICS['skills-3'], text), /\(1 to 5\)[^]*"id":"c1","score":3/);
});

test('an unknown rubric version is refused, not graded with some other rubric', () => {
  assert.throws(() => rubricRef({ key: 'w3-build', rubricVer: 5 }), /Unknown rubric version 5/);
  assert.throws(() => rubricRef({ key: 'w3-build', rubricVer: 'constructor' }), RangeError);
});

test('older submissions, labs and reflections keep their rubric', () => {
  assert.equal(rubricFor({ key: 'w11-build' })[0].name, 'Problem framing');
  assert.equal(rubricFor({ key: 'w3-build' })[0].name, "Uses the week's idea");
  assert.equal(rubricRef({ key: 'w12-lab', rubricVer: RUBRIC_VERSION }), 'lab');
  assert.equal(rubricRef({ key: 'w3-reflect', rubricVer: RUBRIC_VERSION }), 'weekly');
});

test('AI and TA agreement pools the three skills across weeks, apart from older rubrics', () => {
  const s = (key, week, rubricVer) => ({ key, week, rubricVer, ai: { crit: ['c1', 'c2', 'c3'].map((id) => ({ id, ai: 4 })) }, ta: { c1: 4, c2: 3, c3: 4 } });
  const g = calibration([s('w3-build', 3, 2), s('w9-build', 9, 2), s('w3-build', 3)]);
  assert.deepEqual(g.map((x) => [x.rubricRef, x.weeks, x.n]), [['skills', [3, 9], 2], ['weekly', [3], 1]]);
  const met = (week) => ({ key: `w${week}-build`, week, rubricVer: 4, ai: { crit: [{ id: 's1', ai: 1 }] }, ta: { s1: 0 } });
  assert.deepEqual(calibration([met(3), met(9)]).map((x) => [x.rubricRef, x.weeks, x.n]), [['skills-v4', [3, 9], 2]]);
});

test('work from the Fall 2026 week order keeps its lines and its title', () => {
  const old = { key: 'w5-build', rubricVer: 2 }, now = { key: 'w5-build', rubricVer: RUBRIC_VERSION };
  assert.equal(rubricRef(old), 'skills-v2-5');
  assert.equal(rubricRef(now), 'skills-5');
  assert.notEqual(rubricFor(old)[0].d, rubricFor(now)[0].d);
  assert.match(oldTitle(old), /Profit KPI card/);
  assert.equal(oldTitle(now), null);
  assert.equal(oldTitle({ key: 'w12-lab' }), null);
});
