// Server-only starting and closing assessment bank. Do not import this module from browser or static-site code.
export const ASSESSMENT_BANK_V1 = Object.freeze({
  version: '1.1.0',
  items: Object.freeze([
    {
      id: 'a1-system-type',
      primaryCompetency: 'ai-literacy',
      stem: 'A scheduled script emails approved invoices every Friday. What kind of system is it?',
      options: Object.freeze(['Fixed automation', 'A predictive model', 'A generative AI assistant', 'An autonomous agent']),
      answerIndex: 0,
      rationale: 'The script runs a fixed, scheduled action; it does not choose its own next steps.',
    },
    {
      id: 'a2-message-authorization',
      primaryCompetency: 'ai-literacy',
      stem: 'A model drafts a reply, and a buyer decides whether to send it. Who authorizes the message?',
      options: Object.freeze(['The model, because it wrote the draft', 'The buyer, who decides whether to send it', 'The prompt, because it set the instructions', 'The customer, because they receive it']),
      answerIndex: 1,
      rationale: 'The buyer keeps decision authority by reviewing and choosing whether to send the draft.',
    },
    {
      id: 'a3-unverified-policy',
      primaryCompetency: 'critical-thinking',
      stem: 'A fluent summary cites a refund policy nobody can locate. What should the analyst do first?',
      options: Object.freeze(['Check the current authoritative policy before using the claim', 'Use the claim because the summary sounds confident', 'Ask the same model to repeat the policy from memory', 'Infer the rule from common retail practice']),
      answerIndex: 0,
      rationale: 'A claim about company policy needs a current, authoritative source before it informs a decision.',
    },
    {
      id: 'a4-missing-contract-context',
      primaryCompetency: 'context-engineering-business',
      stem: 'A model receives only the first half of a contract. Can it reliably summarize terms from the missing half?',
      options: Object.freeze(['Yes; contract terms usually follow a standard pattern', 'Yes, if the prompt asks for a complete summary', 'No; provide the missing text before asking about those terms', 'No; contracts cannot be summarized by a model']),
      answerIndex: 2,
      rationale: 'The model cannot verify text it was not given; supply the missing contract section.',
    },
    {
      id: 'a5-complete-business-prompt',
      primaryCompetency: 'prompt-engineering-business',
      stem: 'Dana needs a 60-word update. Which prompt gives a clear audience, source, decision, and length?',
      options: Object.freeze([
        'Summarize the report in 60 words.',
        'For Dana, use the attached weekly sales report to recommend whether to extend the pilot; write exactly 60 words.',
        'Use the attached report and tell the team what happened.',
        'For Dana, recommend whether to extend the pilot using any useful information you know.',
      ]),
      answerIndex: 1,
      rationale: 'It names the reader, limits evidence to a source, states the decision, and sets the length.',
    },
    {
      id: 'a6-current-approved-source',
      primaryCompetency: 'context-engineering-business',
      stem: 'Two pricing guides conflict; one expired last year. Which source should govern today’s quote?',
      options: Object.freeze(['The current approved guide for that product', 'The expired guide, because it has more detail', 'The newest email, even if it is an unapproved draft', 'Whichever guide the model cites more confidently']),
      answerIndex: 0,
      rationale: 'For today’s quote, use the current approved source that applies to the product.',
    },
    {
      id: 'a7-sales-percent-increase',
      primaryCompetency: 'descriptive-analytics',
      stem: 'Sales rise from $50,000 to $62,500. What is the percentage increase?',
      options: Object.freeze(['12.5%', '20%', '25%', '125%']),
      answerIndex: 2,
      rationale: 'The increase is $12,500; $12,500 ÷ $50,000 = 25%.',
    },
    {
      id: 'a8-combined-margin',
      primaryCompetency: 'descriptive-analytics',
      stem: 'Store A earns $20 profit on $100 sales; Store B earns $90 on $900. What is their combined margin?',
      options: Object.freeze(['10%', '11%', '15%', '20%']),
      answerIndex: 1,
      rationale: 'Combine dollars first: ($20 + $90) ÷ ($100 + $900) = $110 ÷ $1,000 = 11%.',
    },
    {
      id: 'a9-campaign-causality',
      primaryCompetency: 'diagnostic-analytics',
      stem: 'Returns rose after a campaign. What does the timing alone establish?',
      options: Object.freeze(['The campaign caused the increase', 'The campaign failed to reach its target', 'An association, without proof of causation', 'The returns would have risen by the same amount anyway']),
      answerIndex: 2,
      rationale: 'A change after the campaign is a timing pattern; comparison evidence is needed to establish cause.',
    },
    {
      id: 'a10-margin-mix',
      primaryCompetency: 'diagnostic-analytics',
      stem: 'After verifying the margin formula, you find overall margin fell while each category margin held steady. What should you inspect next?',
      options: Object.freeze(['The sales mix across categories', 'Whether every category’s margin fell by the same amount', 'Whether the business sold fewer units overall', 'Whether the margin formula uses profit divided by sales']),
      answerIndex: 0,
      rationale: 'When category margins hold steady, a shift in each category’s share of sales can move the overall margin.',
    },
    {
      id: 'a11-forward-test-window',
      primaryCompetency: 'predictive-analytics',
      stem: 'A forecast is trained on January through September. Which same-year months make a clean forward test?',
      options: Object.freeze(['January through March, reused from training', 'October through December, held out from training', 'April through June, also used in training', 'All twelve months, including the training months']),
      answerIndex: 1,
      rationale: 'A forward test uses later observations the model did not see during training.',
    },
    {
      id: 'a12-mean-absolute-error',
      primaryCompetency: 'predictive-analytics',
      stem: 'Actual sales were 90 and 120; forecasts were 100 and 100. What is the mean absolute error?',
      options: Object.freeze(['5 units', '10 units', '15 units', '30 units']),
      answerIndex: 2,
      rationale: 'Absolute errors are 10 and 20; their mean is (10 + 20) ÷ 2 = 15 units.',
    },
    {
      id: 'a13-discount-percentage-points',
      primaryCompetency: 'prescriptive-analytics',
      stem: 'A discount rate of 20% drops by five percentage points. What is the new rate?',
      options: Object.freeze(['15%', '16%', '25%', '5%']),
      answerIndex: 0,
      rationale: 'Subtract percentage points directly: 20% − 5 percentage points = 15%.',
    },
    {
      id: 'a14-budgeted-profit-choice',
      primaryCompetency: 'prescriptive-analytics',
      stem: 'With a $500 spending limit, choose the option that earns the most profit: A costs $450 and earns $90; B costs $550 and earns $120; C costs $400 and earns $80.',
      options: Object.freeze(['A', 'B', 'C', 'A and C together']),
      answerIndex: 0,
      rationale: 'B exceeds the budget; among feasible choices, A earns $90 versus C’s $80.',
    },
    {
      id: 'a15-verified-chart-heading',
      primaryCompetency: 'data-storytelling',
      stem: 'A VP has ten seconds to read a chart. Which heading states a verified finding and period?',
      options: Object.freeze(['April returns increased 8% from March', 'Returns are a serious problem', 'The campaign caused returns to increase', 'Important monthly business results']),
      answerIndex: 0,
      rationale: 'A precise claim with a comparison period is quick to scan and can be checked against the chart.',
    },
    {
      id: 'a16-external-send-approval',
      primaryCompetency: 'critical-design',
      stem: 'A report will be sent outside the company. When should approval happen?',
      options: Object.freeze(['Before the external send', 'After the recipient replies', 'Only if a complaint arrives', 'After sending, during the next monthly review']),
      answerIndex: 0,
      rationale: 'Review before release prevents an unapproved or inaccurate report from leaving the company.',
    },
    {
      id: 'a17-unknown-product-policy',
      primaryCompetency: 'agentic-ai-business',
      stem: 'A pricing agent has no policy for a product. What should it do?',
      options: Object.freeze(['Stop and refer the request to an authorized person', 'Reuse the closest product’s limit without telling anyone', 'Choose a reasonable limit and complete the quote', 'Keep trying different prices until one is accepted']),
      answerIndex: 0,
      rationale: 'When authority is missing, the agent should stop rather than invent a rule or act beyond its policy.',
    },
    {
      id: 'a18-cost-per-usable-report',
      primaryCompetency: 'llm-literacy',
      stem: 'A run costs $12 and produces eight usable reports out of ten. What is the cost per usable report?',
      options: Object.freeze(['$1.20', '$1.50', '$8.00', '$0.67']),
      answerIndex: 1,
      rationale: 'Divide the full run cost by usable reports: $12 ÷ 8 = $1.50.',
    },
    {
      id: 'a19-minimum-necessary-context',
      primaryCompetency: 'context-engineering-business',
      stem: 'A weekly summary needs regional totals. Which source minimizes unnecessary disclosure?',
      options: Object.freeze(['Regional aggregates without customer identifiers', 'Every customer record, including names and addresses', 'A full transaction export with account numbers', 'A staff email thread containing customer details']),
      answerIndex: 0,
      rationale: 'Regional aggregates answer the question without exposing identifiable customer records.',
    },
    {
      id: 'a20-review-preserving-reply',
      primaryCompetency: 'critical-design',
      stem: 'A supplier needs a quick reply, but every quote requires review. Which proposal preserves both goals?',
      options: Object.freeze(['Prepare a draft promptly and queue it for approval', 'Send the quote now and ask for approval afterward', 'Wait to begin until the reviewer is available', 'Let the supplier approve the quote on the company’s behalf']),
      answerIndex: 0,
      rationale: 'Drafting now improves speed while the required reviewer still authorizes the quote before sending.',
    },
  ]),
  errorTask: Object.freeze({
    id: 'seeded-return-rate-error',
    stem: 'Assume each return belongs to a different order. Memo: “A store received 40 returns from 800 orders. The return rate was 4%. The number of orders without a return was 760.” Which claim is wrong, and what is the corrected rate?',
    claims: Object.freeze([
      Object.freeze({ id: 'return-count-and-orders', text: 'A store received 40 returns from 800 orders.' }),
      Object.freeze({ id: 'return-rate', text: 'The return rate was 4%.' }),
      Object.freeze({ id: 'orders-without-return', text: 'The number of orders without a return was 760.' }),
    ]),
    answer: Object.freeze({ incorrectClaimId: 'return-rate', correctedPercentage: 5 }),
    subresults: Object.freeze({
      identification: Object.freeze({ id: 'identify-wrong-claim', max: 1 }),
      correction: Object.freeze({ id: 'correct-return-rate', max: 1, acceptedFormat: 'clearly labeled percentage' }),
    }),
    revealAfterMatchedAssessmentCloses: Object.freeze({
      rationale: 'The return rate uses all orders as the denominator: 40 ÷ 800 = 0.05, or 5%. The other claim is correct because 800 − 40 = 760 orders had no return.',
    }),
  }),
});

/** Keep the error task’s identification and correction results independent from the 20-item bank score. */
export function scoreSeededErrorTask({ incorrectClaimId, correctedPercentage } = {}) {
  const expected = ASSESSMENT_BANK_V1.errorTask.answer;
  const answer = String(correctedPercentage ?? '').trim();
  const percent = /^(\d+(?:\.\d+)?)\s*(?:%|percent(?:age)?)?$/i.exec(answer);
  return {
    identification: { score: incorrectClaimId === expected.incorrectClaimId ? 1 : 0, max: 1 },
    correction: { score: percent && Number(percent[1]) === expected.correctedPercentage ? 1 : 0, max: 1 },
  };
}

export function revealSeededErrorExplanation({ matchedAssessmentClosed = false } = {}) {
  return matchedAssessmentClosed ? ASSESSMENT_BANK_V1.errorTask.revealAfterMatchedAssessmentCloses.rationale : null;
}
