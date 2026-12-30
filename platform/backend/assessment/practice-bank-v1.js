// Server-owned answer key for objective weekly practice. Keep IDs and answers aligned with
// the corresponding reportingId items in studio-lessons.js. Do not import this in browser code.
export const PRACTICE_BANK_VERSION = '1.0.0';

const item = (id, week, type, answer, metadata = {}) => Object.freeze({ id, week, type, answer: Object.freeze(answer), ...metadata });
export const OBJECTIVE_PRACTICE = Object.freeze([
  item('w1-system-classification', 1, 'match', [0, 1, 2, 3, 4]),
  item('w1-analytics-human-decision', 1, 'blank', { accepted: ['person', 'human', 'manager', 'people'] }),
  item('w1-refund-control-layers', 1, 'multi', [0, 1, 2]),
  item('w1-evidence-habit-order', 1, 'order', [0, 1, 2, 3], { competency: 'critical-thinking' }),
  item('w1-budget-total-reason', 1, 'mcq', 1, { competency: 'critical-thinking' }),
  item('w1-minimal-monday-report', 1, 'mcq', 1, { competency: 'critical-design' }),
  item('w1-assistant-stop-line', 1, 'mcq', 2, { competency: 'communication' }),
  item('w2-temperature-repeatability', 2, 'mcq', 1),
  item('w2-model-training-source', 2, 'mcq', 1),
  item('w2-responsible-chatbot-rollout', 2, 'multi', [0, 1, 2]),
  item('w2-reply-cost', 2, 'blank', { number: 0.0048, tolerance: 0.00001 }, { competency: 'critical-thinking' }),
  item('w2-send-only-needed-clause', 2, 'mcq', 1, { competency: 'critical-design' }),
  item('w2-explain-refund-failure', 2, 'mcq', 2, { competency: 'communication' }),
  item('w3-system-prompt-rules', 3, 'mcq', 0),
  item('w3-one-variable-prompt-test', 3, 'blank', { accepted: ['one', '1', 'a single'] }),
  item('w3-check-the-cited-row', 3, 'mcq', 2, { competency: 'critical-thinking' }),
  item('w3-test-on-missing-profit', 3, 'mcq', 1, { competency: 'critical-design' }),
  item('w3-prompt-parts-match', 3, 'match', [0, 1, 2, 3, 4], { competency: 'communication' }),
  item('w4-tool-setup-sequence', 4, 'order', [0, 1, 2, 3, 4, 5]),
  item('w5-control-total-check-order', 5, 'order', [0, 1, 2, 3, 4]),
  item('w4-tool-readiness-evidence', 4, 'multi', [0, 2], { competency: 'critical-thinking' }),
  item('w4-stop-at-payment-screen', 4, 'mcq', 1, { competency: 'critical-thinking' }),
  item('w4-protect-the-ai-key', 4, 'mcq', 2, { competency: 'critical-design' }),
  item('w4-ask-for-usable-help', 4, 'mcq', 2, { competency: 'communication' }),
  item('w5-double-total-cause', 5, 'mcq', 1, { competency: 'critical-thinking' }),
  item('w5-furniture-margin', 5, 'blank', { number: 2.5, tolerance: 0.2 }, { competency: 'critical-thinking' }),
  item('w5-unsupported-caption-claim', 5, 'spot', 2, { competency: 'communication' }),
  item('w5-evidence-caption', 5, 'mcq', 2, { competency: 'communication' }),
  item('w5-verify-missing-sales', 5, 'mcq', 1, { competency: 'critical-thinking' }),
  item('w5-chart-reading-order', 5, 'mcq', 1, { competency: 'critical-design' }),
  item('w5-consistent-color-meaning', 5, 'multi', [0, 1, 3], { competency: 'critical-design' }),
  item('w6-holiday-policy-scope', 6, 'mcq', 1, { competency: 'critical-thinking' }),
  item('w6-reply-with-gap', 6, 'mcq', 2, { competency: 'communication' }),
  item('w6-join-row-count-control', 6, 'mcq', 1, { competency: 'critical-design' }),
  item('w6-repeated-postal-code-fix', 6, 'call', 1, { competency: 'critical-thinking' }),
  item('w6-weighted-margin', 6, 'blank', { number: 13.6, tolerance: 0.1 }, { competency: 'critical-thinking' }),
  item('w6-metric-contract-fields', 6, 'multi', [0, 1, 2, 3], { competency: 'critical-design' }),
  item('w7-diagnostic-question', 7, 'mcq', 1, { competency: 'critical-thinking' }),
  item('w7-missing-prior-year', 7, 'mcq', 1, { competency: 'critical-thinking' }),
  item('w7-margin-improvement-drivers', 7, 'multi', [0, 1, 3], { competency: 'critical-thinking' }),
  item('w7-like-for-like-comparison', 7, 'mcq', 0, { competency: 'critical-design' }),
  item('w7-fact-vs-guess', 7, 'spot', 4, { competency: 'communication' }),
  item('w8-forecast-not-a-discount-test', 8, 'call', 1, { competency: 'critical-thinking' }),
  item('w8-forecast-stock-target', 8, 'mcq', 1, { competency: 'critical-thinking' }),
  item('w8-read-forecast-band', 8, 'multi', [0, 1, 3], { competency: 'communication' }),
  item('w8-forecast-baseline-test', 8, 'mcq', 0, { competency: 'critical-design' }),
  item('w8-range-and-trigger', 8, 'mcq', 2, { competency: 'critical-design' }),
  item('w9-pilot-discount-cap', 9, 'call', 1, { competency: 'critical-design' }),
  item('w9-whatif-assumption', 9, 'spot', 2, { competency: 'critical-thinking' }),
  item('w9-actionable-cap-message', 9, 'mcq', 2, { competency: 'communication' }),
  item('w10-workflow-or-agent', 10, 'call', 1, { competency: 'critical-design' }),
  item('w10-agent-path-choice', 10, 'mcq', 0, { competency: 'critical-thinking' }),
  item('w10-status-note-with-next-step', 10, 'mcq', 2, { competency: 'communication' }),
  item('w11-cost-per-run', 11, 'blank', { number: 0.00432, tolerance: 0.00001 }, { competency: 'critical-thinking' }),
  item('w11-cost-per-usable-result', 11, 'blank', { number: 0.016, tolerance: 0.0001 }, { competency: 'critical-thinking' }),
  item('w11-shadow-pilot-evidence', 11, 'call', 1, { competency: 'critical-thinking' }),
  item('w11-checkable-pilot-condition', 11, 'mcq', 1, { competency: 'communication' }),
  item('w12-respond-to-over-cap-request', 12, 'call', 1, { competency: 'critical-thinking' }),
  item('w12-no-exact-policy-match', 12, 'mcq', 1, { competency: 'critical-thinking' }),
  item('w12-design-safe-no-policy', 12, 'mcq', 2, { competency: 'critical-design' }),
  item('w12-memo-specific-correction', 12, 'mcq', 1, { competency: 'communication' }),
  item('w13-trace-first-data-break', 13, 'call', 1, { competency: 'critical-thinking' }),
  item('w13-check-before-and-after', 13, 'call', 2, { competency: 'critical-design' }),
  item('w13-filter-scope', 13, 'match', [0, 1, 2, 3], { competency: 'critical-design' }),
  item('w13-keep-forecast-independent', 13, 'call', 1, { competency: 'critical-design' }),
  item('w13-dashboard-control-gap', 13, 'blank', { number: 1800, tolerance: 0.5 }, { competency: 'critical-thinking' }),
  item('w13-explain-chart-with-evidence', 13, 'mcq', 2, { competency: 'communication' }),
  item('w13-safe-agent-fallback', 13, 'mcq', 2, { competency: 'critical-design' }),
  item('w14-join-control-total-change', 14, 'mcq', 0, { competency: 'critical-thinking' }),
  item('w14-demo-safe-failure', 14, 'mcq', 1, { competency: 'critical-design' }),
  item('w14-briefing-video-evidence', 14, 'multi', [0, 1, 2, 3], { competency: 'communication' }),
  item('w14-briefing-opening', 14, 'call', 1, { competency: 'communication' }),
  item('w14-leadership-brief-order', 14, 'order', [0, 1, 2], { competency: 'communication' }),
  item('w7-percent-change-denominator', 7, 'blank', { accepted: ['py', 'prior year', 'previous year', 'last year'] }),
  item('w7-margin-driver-match', 7, 'match', [0, 1, 2, 3, 4]),
  item('w8-mase-interpretation', 8, 'mcq', 1),
  item('w8-forecast-target-percent', 8, 'blank', { number: 19.5, tolerance: 1 }),
  item('w8-forecast-workflow-order', 8, 'order', [0, 1, 2, 3, 4]),
  item('w9-whatif-formula-match', 9, 'match', [0, 1, 2]),
  item('w9-unchanged-cap-result', 9, 'mcq', 0),
  item('w9-monthly-incremental-sales', 9, 'blank', { number: 480, tolerance: 5 }),
  item('w9-campaign-incremental-orders', 9, 'blank', { number: 40, tolerance: 0.01 }),
  item('w11-return-on-cost', 11, 'blank', { number: 50, tolerance: 0.5 }),
  item('w12-failed-step-retry-rule', 12, 'mcq', 1),
  item('w13-workflow-tool-roles', 13, 'match', [0, 1, 2, 3]),
  item('w14-region-assignment-match', 14, 'match', [0, 1, 2, 3], { competency: 'critical-thinking' }),
  item('w14-final-project-sequence', 14, 'order', [0, 1, 2, 3, 4, 5, 6], { competency: 'critical-thinking' }),
  item('w1-creativity-signal', 1, 'mcq', 0, { optional: true, original: true, competency: 'creativity', prompt: 'Dana wants the Monday report to help a buyer catch errors without slowing routine work. Which small redesign is most useful?', options: ['Add a check strip with the source date, row count and control total; hold the report if one fails', 'Ask the model to add a confidence score', 'Choose one chart at random for a monthly spot-check', 'Add a larger disclaimer below the report'], explanation: 'The check strip gives the buyer quick, verifiable signals and a clear stop when the source does not reconcile.' }),
  item('w2-creativity-signal', 2, 'mcq', 0, { optional: true, original: true, competency: 'creativity', prompt: 'A support team gets plausible but unsupported refund answers. Which small redesign could make the current workflow more useful?', options: ['Add a source-and-evidence box to each draft and route missing-policy cases to a person', 'Ask the model to sound more certain', 'Repeat the same question until answers match', 'Send all drafts without review'], explanation: 'The source box helps staff check claims quickly, while a clear route handles cases the policy cannot answer.' }),
  item('w3-creativity-signal', 3, 'mcq', 2, { optional: true, original: true, competency: 'creativity', prompt: 'Three managers use the same prompt but need different briefings. Which reusable prompt design adapts well without losing checks?', options: ['Let the model infer the reader and choose any data', 'Create a separate untested prompt for every manager', 'Keep one tested template with fields for reader, decision, evidence and length', 'Remove the source rule so outputs have more variety'], explanation: 'A shared template can adapt to the reader while preserving the evidence and output checks.' }),
  item('w4-creativity-signal', 4, 'mcq', 1, { optional: true, original: true, competency: 'creativity', prompt: 'A classmate is stuck setting up a tool, and you cannot install anything for them. Which low-cost idea would help the next student too?', options: ['Share your account password so they can skip setup', 'Make a short setup card with the exact error, a safe next step and a no-secrets screenshot example', 'Tell them to try random settings until it works', 'Buy a paid tool that avoids the error'], explanation: 'A reusable troubleshooting card turns one setup problem into practical help without exposing credentials or adding cost.' }),
  item('w5-creativity-signal', 5, 'mcq', 0, { optional: true, original: true, competency: 'creativity', prompt: 'A VP has one minute to read a category chart. What small design change could make the comparison useful without hiding the evidence?', options: ['Add a short caption naming the strongest comparison, the number behind it and one cautious next step', 'Use a different color for every mark', 'Remove the categories that complicate the story', 'Add a 3D effect to make the chart memorable'], explanation: 'A focused caption connects a visible comparison to its evidence and a measured action while leaving the underlying chart intact.' }),
  item('w6-creativity-signal', 6, 'mcq', 1, { optional: true, original: true, competency: 'creativity', prompt: 'Two departments report different margins because they use different row rules. What lightweight idea could help the next report use shared context?', options: ['Ask an AI to pick whichever formula is more common', 'Create a one-page metric card with formula, row definition, owner and effective date', 'Rename both columns “margin”', 'Average the two reported margins'], explanation: 'A compact metric card gives people and tools the same definition and a named owner to contact when it changes.' }),
  item('w7-creativity-signal', 7, 'mcq', 3, { optional: true, original: true, competency: 'creativity', prompt: 'A profit drop has two plausible causes: deeper discounts or a shift in product mix. Which low-cost next step best helps a manager distinguish them?', options: ['Choose the cause mentioned most often in meetings', 'Compare total sales only', 'Ask an AI to rank the causes from its general knowledge', 'Make a small like-for-like table by product and discount band, then check which pattern remains'], explanation: 'A small segmented comparison can test both explanations with available evidence before anyone treats a guess as a cause.' }),
  item('w8-creativity-signal', 8, 'mcq', 2, { optional: true, original: true, competency: 'creativity', prompt: 'A forecast range crosses the store’s staffing threshold. What practical plan makes use of the range without pretending the forecast is exact?', options: ['Staff for the highest possible value now', 'Plan for the midpoint and ignore the upper end', 'Cover a typical month, arrange backup capacity and set a clear trigger to call it in', 'Wait until actual sales arrive before making any plan'], explanation: 'A base plan plus backup capacity and a trigger turns forecast uncertainty into an actionable contingency.' }),
  item('w9-creativity-signal', 9, 'mcq', 0, { optional: true, original: true, competency: 'creativity', prompt: 'A discount-cap what-if predicts higher profit but assumes customers keep buying. What is a useful first pilot design?', options: ['Try the cap in a few comparable cities, keep similar cities as controls, and track units and profit for a quarter', 'Apply the cap everywhere and compare with last year', 'Choose only the cities with the strongest sales', 'Ask sales staff whether the cap feels reasonable'], explanation: 'Comparable pilot and control cities test whether the assumed customer response holds while tracking business outcomes over a defined period.' }),
  item('w10-creativity-signal', 10, 'mcq', 2, { optional: true, original: true, competency: 'creativity', prompt: 'A team is unsure which parts of its weekly report need an agent. Which small experiment could reveal where more autonomy helps while containing risk?', options: ['Turn on autonomous sending for every report and review complaints', 'Ask the model to decide which tasks deserve automation', 'Run the agent in shadow mode on a few low-risk cases, log its proposed next steps and have a person compare them with the workflow', 'Replace the workflow before collecting examples'], explanation: 'A small shadow-mode trial surfaces cases where the path varies while a person still checks proposals and no action is released.' }),
  item('w11-critical-design-signal', 11, 'mcq', 1, { optional: true, original: true, competency: 'critical-design', prompt: 'Two AI setups both clear the 80 usable answers per 100 floor. What is the best design for deciding whether to keep the cheaper one?', options: ['Choose the lowest token bill from the training sample', 'Compare both on a fresh set, track the pass floor and review minutes, then keep the cheaper setup only if both requirements hold', 'Let each model grade its own answers', 'Choose the setup with the longest context window'], explanation: 'A held-back comparison guards against choosing from familiar cases and checks the quality floor alongside the human time that affects total cost.' }),
  item('w11-creativity-signal', 11, 'mcq', 0, { optional: true, original: true, competency: 'creativity', prompt: 'A support team’s checking time is larger than its token bill. Which low-risk redesign could lower total cost without losing oversight?', options: ['Route routine, well-supported cases through a short review and send uncertain or policy-gap cases to a specialist; track pass rate and minutes', 'Remove all review and count every answer as usable', 'Use the largest model for every request', 'Ask staff to check faster without changing the workflow'], explanation: 'Tiered review focuses specialist time on uncertain cases while measuring whether the usable-answer floor and oversight still hold.' }),
  item('w12-creativity-signal', 12, 'mcq', 2, { optional: true, original: true, competency: 'creativity', prompt: 'A policy agent often sees product names that almost match the policy. Which small change makes the workflow safer and easier to improve?', options: ['Use the closest product rule automatically', 'Ask the rep to repeat the request until the name matches', 'Keep a reviewed name map, route unmatched names to a person and log them for policy-owner review', 'Reject all requests with punctuation or spelling differences'], explanation: 'A reviewed name map handles known variations, while a human route protects genuinely unknown items and the log shows where the policy needs attention.' }),
  item('w13-creativity-signal', 13, 'mcq', 2, { optional: true, original: true, competency: 'creativity', prompt: 'A capstone workflow combines a dashboard, report and agent. What is a useful way to make its failure behavior visible before launch?', options: ['Show only a successful end-to-end run', 'Add more colors to the dashboard status page', 'Rehearse one missing-data or tool-failure case, show where the workflow stops and name the human who takes over', 'Let the agent retry until the error disappears'], explanation: 'A rehearsed failure path demonstrates the stop condition and handoff, which are part of whether the integrated system is ready.' }),
  item('w14-creativity-signal', 14, 'mcq', 0, { optional: true, original: true, competency: 'creativity', prompt: 'Executives will see the capstone dashboard and agent demo but may not remember every detail. What compact takeaway best supports a decision after the presentation?', options: ['A one-page decision brief with the key comparison, source or control check, uncertainty, recommendation and named approver', 'A page of screenshots without captions', 'A list of every tool used in the project', 'A claim that the agent is accurate because the demo worked'], explanation: 'The brief preserves the evidence, limits and decision path executives need to assess the recommendation after the live demo.' }),
]);

const byId = new Map(OBJECTIVE_PRACTICE.map((entry) => [entry.id, entry]));
export function objectivePracticeItem(id) { return byId.get(id) || null; }

function normalizedText(value) {
  return String(value).toLowerCase().replace(/[^a-z0-9.]+/g, ' ').trim();
}
function numericValue(value) {
  const text = String(value).replace(/[$,%\s]/g, '');
  return /^-?\d+(?:\.\d+)?$/.test(text) ? Number(text) : null;
}
function indexList(value, length, { unique = true, exactLength = false } = {}) {
  if (!Array.isArray(value) || !value.length || value.length > length || (exactLength && value.length !== length)) return null;
  if (value.some((n) => !Number.isInteger(n) || n < 0 || n >= length) || (unique && new Set(value).size !== value.length)) return null;
  return [...value];
}

/** Validates the submitted shape and grades using only the server-owned answer key. */
export function gradeObjectivePractice(entry, submitted) {
  if (!entry) return { valid: false };
  if (entry.type === 'mcq' || entry.type === 'call' || entry.type === 'spot') {
    const maxIndex = entry.type === 'spot' ? 20 : 3;
    if (!Number.isInteger(submitted) || submitted < 0 || submitted > maxIndex) return { valid: false };
    return { valid: true, answer: submitted, correct: submitted === entry.answer, explanation: entry.explanation || null };
  }
  if (entry.type === 'multi') {
    const indices = indexList(submitted, 20);
    if (!indices) return { valid: false };
    indices.sort((a, b) => a - b);
    const expected = [...entry.answer].sort((a, b) => a - b);
    return { valid: true, answer: indices, correct: indices.length === expected.length && indices.every((n, i) => n === expected[i]), explanation: entry.explanation || null };
  }
  if (entry.type === 'blank') {
    if (typeof submitted !== 'string' || !submitted.trim() || submitted.length > 200) return { valid: false };
    const number = numericValue(submitted);
    const spec = entry.answer;
    const correct = Number.isFinite(spec.number)
      ? number !== null && Math.abs(number - spec.number) <= spec.tolerance
      : spec.accepted.some((accepted) => normalizedText(accepted) === normalizedText(submitted));
    return { valid: true, answer: submitted.trim(), correct, explanation: entry.explanation || null };
  }
  if (entry.type === 'match' || entry.type === 'order') {
    const answer = indexList(submitted, entry.answer.length, { unique: entry.type === 'order', exactLength: true });
    if (!answer) return { valid: false };
    return { valid: true, answer, correct: answer.every((n, i) => n === entry.answer[i]), explanation: entry.explanation || null };
  }
  return { valid: false };
}
