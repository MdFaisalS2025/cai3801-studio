// Small things a student or a grader would trip over. Fictional people.
const { test } = require("node:test"), assert = require("node:assert/strict");
const { open, boot } = require("./studio-page.js"), { WEEKS } = require("../content/index.js"), checks = require("../content/competency-checks.js");

test("the right answer is not given away by being the longest one", () => {
  const longest = (o, a) => o[a].length === Math.max(...o.map((x) => x.length));
  for (const { week, items } of WEEKS) { const q = items.filter((i) => Array.isArray(i.o) && Number.isInteger(i.a)), n = q.filter((i) => longest(i.o.map((x) => x.t || String(x)), i.a)).length; assert.ok(n <= Math.ceil(q.length / 2), `week ${week}: ${n} of ${q.length}`); }
  assert.ok(checks.filter((c) => longest(c.options, c.answer)).length <= checks.length / 2, "optional checks");
});

const at = (iso) => { const real = Date.now; return (p) => { const t = Date.parse(iso); p.run(`Date.now=()=>${t}`); return real; }; };
test("before week 1, Home says when it opens and starts nothing", async () => {
  const b = boot("student"); b.class.now = 1; b.class.termStart = "2027-01-11"; const p = open({ boot: b }); await p.settle(); at("2027-01-05T15:00:00Z")(p); p.run('go("home")'); await p.settle();
  assert.match(p.text(), /Week 1 opens Monday, January 11\./); assert.equal(p.$(".ux-next .btn"), null);
});
test("in the week off, Home says there are no classes", async () => {
  const b = boot("student"); b.class.now = 9; b.class.termStart = "2027-01-11"; b.class.breakStart = "2027-03-15"; const p = open({ boot: b }); await p.settle(); at("2027-03-17T15:00:00Z")(p); p.run('go("home")'); await p.settle();
  assert.match(p.text(), /No classes this week\. Week 10 opens Monday, March 22\./);
});
test("a class with server marking has no empty \"Review what you missed\" page in its menu", async () => {
  const b = boot("student"), on = open({ boot: b }); await on.settle(); assert.equal(on.run('sHas("review")'), !b.class.features?.serverMarking);
  b.class.features = { ...(b.class.features || {}), serverMarking: true }; const p = open({ boot: b }); await p.settle(); assert.equal(p.run('sHas("review")'), false);
});
test("days off don't count as silence", async () => {
  const b = boot("faculty"); b.class.termStart = "2027-01-11"; b.class.breakStart = "2027-03-15"; const p = open({ boot: b, persona: "faculty" }); await p.settle();
  assert.equal(p.run('atRisk({lastActive:6,quiet:1,missed:0,drop:0}).length'), 0); assert.equal(p.run('atRisk({lastActive:6,quiet:6,missed:0,drop:0}).length'), 1);
});
