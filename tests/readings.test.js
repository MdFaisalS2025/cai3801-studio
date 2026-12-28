// Key numbers quoted in the readings and labs equal the course data, and the readings agree with the lab.
// Run: node --test tests/*.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const C = require("../core/case-core.js");
const { readingWords, WPM } = require("../sync-tutor.js");

const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8").replace(/\r\n/g, "\n");
const comp = read("companion.html"), desk = read("desk.src.html"), practice = read("studio-practice.js"), lessons = fs.readdirSync(path.join(__dirname, "..", "content", "weeks")).map((w) => read("content/weeks/" + w + "/items.js")).join("\n");
const window = {};
new Function("window", read("reviewed-reading-content.js"))(window);
const REV = window.CAI_REVIEWED.readings;
const i = comp.indexOf("const R={");
const R = (0, eval)("(" + comp.slice(i + 8, comp.indexOf("\nconst GLOSS_EXTRA")).trim().replace(/;$/, "") + ")");
const strings = (v) => typeof v === "string" ? [v] : v && typeof v === "object" ? Object.values(v).flatMap(strings) : [];
const chapter = (n) => Object.values(REV).flat().find((s) => s.number === n);
// what a student sees: sections named in replaceOld are hidden
const shown = (id) => {
  const hidden = new Set((REV[id] || []).flatMap((s) => s.replaceOld || []));
  return [...strings(R[id].sec.filter((_, k) => !hidden.has(k))), ...strings((REV[id] || []).map((s) => s.blocks))];
};
const usd = (v) => (v < 0 ? "−$" : "$") + Math.round(Math.abs(v)).toLocaleString("en-US");
const has = (text, ...quotes) => quotes.forEach((q) => assert.ok(text.includes(q), "not found: " + q));

test("the Texas example in the readings matches the case core", () => {
  const ev = C.evidence("Texas"), all = strings(R["5b"]).join(" "), monthly = strings(R["5c"]).join(" ");
  has(all, `${usd(ev.p1.s)} in sales and a ${usd(-ev.p1.p)} loss`, `At a ${ev.c1}% cap, adjusted sales are ${usd(ev.a1.as)} and profit turns to ${usd(ev.a1.ap)}`,
    `${ev.p2.sub} at a ${ev.c2}% cap move from ${usd(ev.p2.p)} to ${usd(ev.a2.ap)}`);
  has(monthly, `${usd(ev.a1.as - ev.p1.s)} + ${usd(ev.a2.as - ev.p2.s)} = ${usd(ev.gain)}`, `about ${usd(ev.monthly)} a month`, `${usd(ev.target)} target`);
  has(strings(R["7b"]).join(" "), `Texas · Binders · cap ${ev.c1}% · profit before ${usd(ev.p1.p)} · profit after ${usd(ev.a1.ap)}`);
});

test("the Ohio headline in Reading 11.2 matches the case core", () => {
  const ev = C.evidence("Ohio");
  assert.equal(ev.p1.sub, "Machines");
  assert.ok(ev.p1.p < ev.tot[1] / 2, "most of the loss is on Machines");
  assert.ok(ev.a1.ap > 0);
  has(strings(R["6d"]).join(" "), `Ohio lost ${usd(-ev.tot[1])} on ${usd(ev.tot[0])} in sales, most of it on Machines; a ${ev.c1}% cap on Machines turns`);
});

test("the practice tools quote the case core's caps, target and forecast", () => {
  const ev = C.evidence("Texas");
  has(practice, `Binders discounts are capped at ${ev.c1}%`, `${usd(ev.target)} monthly target`, `typical forecast month ${usd(ev.fc.typ)}; MASE ${ev.fc.mase.toFixed(2)}; ${ev.fc.meet} of 12 months`);
  has(lessons, `Texas · Binders · cap ${ev.c1}%`);
});

test("category sales, margin and both control totals agree wherever they are quoted", () => {
  const all = strings(R).join(" "), f = [741718, 18854], sales = f[0] + 836154 + 719047;
  has(all, "$741,718", "$18,854", "$836,154", "$719,047");
  assert.equal(usd(sales), "$2,296,919");
  assert.ok(all.includes(`Furniture sold $742K but earned just $19K (${(100 * f[1] / f[0]).toFixed(1)}%)`));
  has(strings(R["4a"]).join(" "), "superstore_sales_processed.csv, the total is $2,296,919");
  has(strings(R["8a"]).join(" "), "$2,297,201", "superstore_sales_processed.csv, is a different file and totals $2,296,919");
});

test("Reading 12.4 gives the lab's answer for products with and without a cap", () => {
  const ask = (sub, req) => C.truthFor({ sub, req }, "Texas");
  assert.equal(ask("Paper", .2).d, "approve");
  assert.equal(ask("Paper", .21).d, "escalate");
  assert.equal(ask("Binders", .5).d, "counter");
  assert.equal(ask("binder", .4).d, "escalate");
  const text = strings(chapter("12.4").blocks).join(" ");
  has(text, "Up to 20% is approved, and anything above 20% goes to a person", "“counter at the cap”");
  assert.ok(!/zero.discount/i.test(text));
});

test("the lab tells students which caps the policy uses", () => {
  has(desk, "The policy uses only these steps: ${[...TABLE_CAPS]");
});

test("the sales VP is Dana Reyes, and Maria is only the Deal Desk manager from chapter 10 on", () => {
  assert.ok(!/Emily|Maria/.test(strings(R).join(" ")));
  for (const [id, secs] of Object.entries(REV)) for (const s of secs) {
    const text = strings(s.blocks).join(" ");
    assert.ok(!/Emily/.test(text), id);
    if (parseInt(s.number, 10) < 10) assert.ok(!/Maria/.test(text), s.number);
  }
});

test("no passage is shown in two places", () => {
  const seen = new Map();
  for (const id of Object.keys(R)) for (const t of shown(id)) for (const s of t.split(/(?<=[.?!])\s+/)) {
    if (s.length <= 60) continue;
    assert.ok(!seen.has(s), `${id} repeats ${seen.get(s)}: ${s}`);
    seen.set(s, id);
  }
});

test("reading minutes come from the words a student sees", () => {
  for (const id of Object.keys(R)) assert.equal(R[id].min, Math.ceil(readingWords(R[id], REV[id] || []) / WPM), id + ": run node build-site.js");
});
