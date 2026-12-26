// Every lab can be finished, its worked answer passes its own check, and its record is safe to submit. Run: node --test tests/
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
global.LABCORE = require(path.join(__dirname, "..", "core", "case-core.js"));
const { LABS, lbInit, lbCtx, LB_STATES } = require(path.join(__dirname, "..", "studio-labs.js"));

const typed = "Desks lost $2,000 last year, so raise the price 14 percent as a pilot, and stop the pilot if more than 25 percent of customers leave.";
const TEXT = { "3|3": { m: typed }, "4|3": { s0: 0, s1: 0, s2: 1, s3: 0, e0: "4 rows, $1,000", e1: "run finished", e2: "401 invalid API key", e3: "signed in" }, "6|3": { m: typed }, "7|3": { m: typed }, "8|3": { m: typed }, "10|3": { a: "The report", b: "Total missing", c: "Pat decides", d: "Rerun by noon" }, "13|2": { r: typed, e: typed, f: typed }, "14|7": { d: 1, m: typed } };
const each = (fn) => { for (const [w, D] of Object.entries(LABS)) for (const st of D.state ? LB_STATES : ["Ohio"]) D.s.forEach((s, i) => fn(s, `week ${w} station ${i + 1} (${st})`, w + "|" + i, lbCtx(st))); };

test("every week but the Discount Desk week has a lab", () => {
  for (let w = 1; w <= 14; w++) assert.equal(!!LABS[w], w !== 12, "week " + w);
});

test("a station never passes untouched, and its worked answer always passes", () => {
  each((s, at, key, C) => {
    const v = lbInit(s);
    assert.equal(typeof s.check(v, C), "string", at + ": passes before any work, or gives no hint");
    if (s.show) Object.assign(v, s.show(v, C));
    if (TEXT[key]) Object.assign(v, TEXT[key]);
    assert.equal(s.check(v, C), true, at);
    const note = s.note(v, C), after = typeof s.after === "function" ? s.after(v, C) : s.after;
    for (const t of [note, after]) { assert.ok(t.length > 15, at); assert.ok(!/undefined|NaN|\[object|—/.test(t), `${at}: ${t}`); }
    if (s.live) assert.ok(!/undefined|NaN|\[object/.test(s.live(v, C)), at);
  });
});

test("stations without a worked answer only ask for the student's own words", () => {
  each((s, at, key) => { if (!s.show) assert.ok(TEXT[key], at + " needs a Show me"); });
});

test("a real key is refused in the readiness table", () => {
  const v = { ...TEXT["4|3"], e2: "it says sk-abcdefghijklmnop1234" };
  assert.match(LABS[4].s[3].check(v), /real key/);
});

test("the hand-computed answers in the labs are right", () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} vs ${b}`);
  near((1500 * 0.8 + 100 * 3.2) / 1e6, 0.00152);
  near((12000 * 0.8 + 1000 * 3.2) / 1e6 / 0.8, 0.016);
  assert.equal(((3000 * 0.8 + 600 * 3.2) / 1e6 / 0.78).toFixed(4), "0.0055");
  assert.equal(200 - 4000 * 160 / 4000, 40);
  assert.equal(Math.round(0.9 * (40000 * 1.14 - 42000)), 3240);
  assert.ok(0.9 * (40000 * 1.13 - 42000) < 3000);
  assert.equal(Math.round(0.6 * (40000 * 1.14 - 42000)), 2160);
});
