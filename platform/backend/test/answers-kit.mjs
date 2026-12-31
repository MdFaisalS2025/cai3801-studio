// Helpers for the answers tests and the load check: right and wrong answers to every kind of question, made from the
// public item files. Fictional text only.
import { MARK } from '../classroom/core-files.js';

export const WORDS = 'The store manager compares both totals, checks the policy date, then asks finance before changing any price because one wrong discount cost real money last spring.';
export const written = {
  design: { fields: { user: 'The returns clerk at closing time', decision: 'Which items go back on the shelf', fail: 'Put a cracked lamp in the cart and see', approver: 'The floor manager' } },
  say: { text: WORDS, checks: [true, false, true] },
  own: { ideas: ['Give each new hire one small win on the first morning', 'Pair every new cashier with a retired regular customer', 'Print the closing checklist on the back of the badge'] },
  after: { better: 'Let each new hire fix one real complaint before lunch on day one.', ground: 'Costs nothing and starts Monday.', ai: 'changed', why: 'Mine is cheaper and starts on day one.' },
};
/** The answer that is right (or, with wrong, one that is accepted but not right) for a stage. */
export function response(item, stage = 'only', wrong = false) {
  const R = MARK.revealItem(item), other = (list, a) => list.map((x) => x.id).find((x) => x !== a), O = MARK.redactItem(item, 'kit');
  switch (item.k) {
    case 'mcq': return { pick: wrong ? other(O.o, R.a) : R.a };
    case 'call': return { pick: wrong ? other(O.o, R.a) : R.a, ...(item.calc ? { calc: String(R.calc.a) } : {}) };
    case 'spot': return { pick: wrong ? other(O.parts.filter((p) => p.id), R.a) : R.a };
    case 'teach': return { pick: wrong ? other(O.parts.filter((p) => p.id), R.a) : R.a, text: WORDS };
    case 'multi': return { sel: wrong ? [other(O.o, R.a[0])] : R.a };
    case 'blank': return { val: wrong ? '987654321' : String(R.a) };
    case 'match': { const k = Object.keys(R.a), v = Object.values(R.a); return { sel: wrong ? Object.fromEntries(k.map((x, i) => [x, v[(i + 1) % v.length]])) : R.a }; }
    case 'order': return { order: wrong ? [...R.a].reverse() : R.a };
    case 'prompt': return { text: WORDS };
    case 'pack': return stage === 'before' ? { sel: wrong ? [O.sources[0].id] : R.a } : { sel: R.a, stress: wrong ? other(O.stress.o, R.stress.a) : R.stress.a };
    case 'eval': return stage === 'before' ? { sort: Object.fromEntries(R.cases.map((c) => [c.id, wrong ? 1 - c.who : c.who])) } : { num: R.num, pick: wrong ? other(O.pick.o, R.pick.a) : R.pick.a, fix: R.fix.a };
    case 'ledger': return { num: R.num.map(String), pick: wrong ? other(O.pick.o, R.pick.a) : R.pick.a };
  }
  throw new Error('no answer for ' + item.k);
}
export const staged = (k) => ['call', 'pack', 'eval'].includes(k);
/** Every body needed to finish one item in one go. */
export function bodies(item, wrong = false) {
  const b = (stage) => ({ itemId: item.id, stage, response: response(item, stage, wrong) });
  if (staged(item.k)) return [b('before'), b('after')];
  return Array.from({ length: wrong && item.k !== 'prompt' ? 3 : 1 }, () => b('only'));
}
let n = 0;
export const sid = () => `test-send-${(n += 1).toString().padStart(6, '0')}`;
