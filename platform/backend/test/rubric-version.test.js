// Weekly work is graded on the three course skills; work handed in under the older rubrics keeps them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rubricFor, rubricRef, oldTitle, RUBRIC_VERSION } from '../classroom/rubrics.js';
import { calibration } from '../classroom/staff-views.js';

test('new weekly work uses that week\'s three skills', () => {
  for (let w = 1; w <= 14; w++) {
    if (w === 12) continue;
    const r = rubricFor({ key: `w${w}-build`, rubricVer: RUBRIC_VERSION });
    assert.deepEqual(r.map((c) => c.name), ['Critical thinking', 'Critical design', 'Communication']);
    assert.equal(r.reduce((a, c) => a + c.max, 0), 15);
  }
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
