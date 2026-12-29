// The 14 extra review cases: every figure is read from the story and worked out again here.
const test = require("node:test"), assert = require("node:assert");
const CASES = require("../content/review-cases.js");
const nums = (s) => [...s.matchAll(/\$?\d[\d,]*(?:\.\d+)?%?/g)].map((m) => m[0].replace(/,$/, "")), val = (t) => Number(t.replace(/[$,%]/g, ""));
const money = (n) => "$" + n.toLocaleString("en-US");
/* week: the figures a strong answer may use that the story does not have, worked out from the story's own */
const DERIVED = {
  5(n) { const [now, last] = n.map(val); assert.ok(Math.abs(now / 2 - last) / last < 0.02, "half of it is close to last month"); return [money(now / 2)]; },
  6(n) {
    const [m1, s1, m2, s2, slide] = n.map(val), p1 = m1 * s1 / 100, p2 = m2 * s2 / 100;
    assert.equal((m1 + m2) / 2, slide, "the slide is the plain average"); return [money(p1), money(p2), money(p1 + p2), money(s1 + s2), (p1 + p2) / (s1 + s2) * 100 + "%"];
  },
  12(n) { const [count] = n.map(val); assert.match(CASES[12].case, /four minutes/); assert.equal(Math.round(4 * 60 / count), 1, "about one second each"); return []; },
  13(n) { const [report, sheet] = n.map(val); assert.ok(Math.abs(report / sheet - 10) < 1e-9, "ten times"); return [String(report), String(sheet)]; },
};
test("every number in an answer is in the story or follows from it", () => {
  for (const [w, c] of Object.entries(CASES)) {
    const story = nums(c.title + " " + c.case + " " + c.ask), ok = new Set([...story, ...(DERIVED[w] ? DERIVED[w](nums(c.case)) : [])]);
    for (const n of nums(c.answer)) assert.ok(ok.has(n), `week ${w}: ${n} does not follow from the story`);
    if (["5", "6"].includes(w)) for (const n of DERIVED[w](nums(c.case))) assert.ok(c.answer.includes(n), `week ${w}: the answer leaves out ${n}`);
  }
});
test("numbers in words agree with the story", () => {
  assert.match(CASES[1].case, /same three steps: a tool reads it, writes a reply and sends it/);
  assert.match(CASES[3].case, /two of them disagree/); assert.match(CASES[3].answer, /the two tone rules/);
  assert.match(CASES[9].case, /Of 40 stores/); assert.match(CASES[9].answer, /ten matched pairs/); assert.ok(10 * 2 <= 40, "there are enough stores for ten pairs");
  assert.match(CASES[12].answer, /about one second for each decision/); assert.match(CASES[13].answer, /ten times/);
});
test("no real company, person or product, and plain punctuation", () => {
  const all = JSON.stringify(CASES); assert.ok(!/Amazon|Google|Microsoft|OpenAI|ChatGPT|Claude|Gemini|Tableau|Walmart|Target|Superstore|USF|\bMr\b|\bMs\b|\bDr\b/.test(all)); assert.ok(!/—|–/.test(all));
  for (const c of Object.values(CASES)) assert.ok(c.answer.split(/\s+/).length <= 70, c.title);
});
