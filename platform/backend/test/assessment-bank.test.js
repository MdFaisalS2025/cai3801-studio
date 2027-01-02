import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ASSESSMENT_BANK_V1, revealSeededErrorExplanation, scoreSeededErrorTask } from '../assessment/bank-v1.js';

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = path.resolve(backendRoot, '..', '..');
const validCompetencies = new Set([
  'critical-thinking', 'critical-design', 'communication', 'creativity', 'ai-literacy',
  'generative-ai-literacy', 'llm-literacy', 'prompt-engineering-business', 'context-engineering-business',
  'descriptive-analytics', 'diagnostic-analytics', 'predictive-analytics', 'prescriptive-analytics',
  'data-storytelling', 'agentic-ai-business',
]);

test('assessment bank v1.1 has twenty stable, answerable items with one primary competency', () => {
  const { version, items } = ASSESSMENT_BANK_V1;
  assert.equal(version, '1.1.0');
  assert.equal(items.length, 20);
  assert.equal(new Set(items.map((item) => item.id)).size, 20);
  for (const item of items) {
    assert.match(item.id, /^a(?:[1-9]|1\d|20)-[a-z0-9-]+$/);
    assert.ok(item.stem.length > 0 && item.stem.length <= 180, `${item.id}: concise stem`);
    assert.equal(item.options.length, 4, `${item.id}: three distractors and one answer`);
    assert.equal(new Set(item.options).size, 4, `${item.id}: distinct options`);
    assert.ok(Number.isInteger(item.answerIndex) && item.answerIndex >= 0 && item.answerIndex < item.options.length, `${item.id}: valid key`);
    assert.ok(validCompetencies.has(item.primaryCompetency), `${item.id}: valid primary competency`);
    assert.ok(item.rationale.length > 0 && item.rationale.length <= 180, `${item.id}: brief rationale`);
  }
  assert.deepEqual(items.map((item) => item.id), [
    'a1-system-type', 'a2-message-authorization', 'a3-unverified-policy', 'a4-missing-contract-context',
    'a5-complete-business-prompt', 'a6-current-approved-source', 'a7-sales-percent-increase',
    'a8-combined-margin', 'a9-campaign-causality', 'a10-margin-mix', 'a11-forward-test-window',
    'a12-mean-absolute-error', 'a13-discount-percentage-points', 'a14-budgeted-profit-choice',
    'a15-verified-chart-heading', 'a16-external-send-approval', 'a17-unknown-product-policy',
    'a18-cost-per-usable-report', 'a19-minimum-necessary-context', 'a20-review-preserving-reply',
  ]);
});

test('assessment arithmetic answer keys are correct', () => {
  const byId = Object.fromEntries(ASSESSMENT_BANK_V1.items.map((item) => [item.id, item]));
  const increase = ((62_500 - 50_000) / 50_000) * 100;
  const combinedMargin = ((20 + 90) / (100 + 900)) * 100;
  assert.equal(increase, 25);
  assert.equal(byId['a7-sales-percent-increase'].options[byId['a7-sales-percent-increase'].answerIndex], '25%');
  assert.equal(combinedMargin, 11);
  assert.equal(byId['a8-combined-margin'].options[byId['a8-combined-margin'].answerIndex], '11%');
  assert.equal((Math.abs(100 - 90) + Math.abs(100 - 120)) / 2, 15);
  assert.equal(byId['a12-mean-absolute-error'].options[byId['a12-mean-absolute-error'].answerIndex], '15 units');
  assert.equal(20 - 5, 15);
  assert.equal(byId['a13-discount-percentage-points'].options[byId['a13-discount-percentage-points'].answerIndex], '15%');
  assert.equal((12 / 8).toFixed(2), '1.50');
  assert.equal(byId['a18-cost-per-usable-report'].options[byId['a18-cost-per-usable-report'].answerIndex], '$1.50');
});

test('seeded return-rate error scores identification and labeled correction separately', () => {
  const task = ASSESSMENT_BANK_V1.errorTask;
  assert.equal(task.claims.length, 3);
  assert.equal(task.answer.incorrectClaimId, 'return-rate');
  assert.equal(task.answer.correctedPercentage, 5);
  assert.equal(task.subresults.identification.max, 1);
  assert.equal(task.subresults.correction.max, 1);
  assert.equal(task.revealAfterMatchedAssessmentCloses.rationale.includes('40 ÷ 800'), true);
  assert.equal(revealSeededErrorExplanation(), null, 'the denominator explanation stays hidden before the matched assessment closes');
  assert.match(revealSeededErrorExplanation({ matchedAssessmentClosed: true }), /40 ÷ 800 = 0\.05, or 5%/);
  assert.deepEqual(scoreSeededErrorTask({ incorrectClaimId: 'return-rate', correctedPercentage: '5%' }), {
    identification: { score: 1, max: 1 }, correction: { score: 1, max: 1 },
  });
  assert.deepEqual(scoreSeededErrorTask({ incorrectClaimId: 'return-rate', correctedPercentage: '5.0 percent' }), {
    identification: { score: 1, max: 1 }, correction: { score: 1, max: 1 },
  });
  assert.deepEqual(scoreSeededErrorTask({ incorrectClaimId: 'return-count-and-orders', correctedPercentage: '5%' }), {
    identification: { score: 0, max: 1 }, correction: { score: 1, max: 1 },
  });
  assert.deepEqual(scoreSeededErrorTask({ incorrectClaimId: 'return-rate', correctedPercentage: '5' }), { // the box is labeled (%), so the sign is optional
    identification: { score: 1, max: 1 }, correction: { score: 1, max: 1 },
  });
});

test('assessment bank is server-only and excluded from built static pages', () => {
  const bankPath = fileURLToPath(new URL('../assessment/bank-v1.js', import.meta.url));
  assert.ok(bankPath.startsWith(`${backendRoot}${path.sep}`));
  const staticPaths = [
    'studio.html', 'waypoint.html', 'discount-desk.html', 'companion.html',
    'site/index.html', 'site/studio.html', 'site/lab.html', 'site/companion.html',
  ].map((file) => path.join(repoRoot, file)).filter((file) => fs.existsSync(file));
  assert.ok(staticPaths.length >= 4, 'built static pages are present for the exclusion check');
  const uniqueBankContent = ['A scheduled script emails approved invoices every Friday.', 'a18-cost-per-usable-report', 'seeded-return-rate-error'];
  for (const file of staticPaths) {
    const html = fs.readFileSync(file, 'utf8');
    for (const marker of uniqueBankContent) assert.ok(!html.includes(marker), `${path.relative(repoRoot, file)} must not expose assessment bank content`);
  }
  assert.ok(!fs.existsSync(path.join(repoRoot, 'site', 'platform', 'backend', 'assessment', 'bank-v1.js')));
});
