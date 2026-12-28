// Marking and hiding the key, for every item. Run: node --test tests/
const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("../core/item-mark.js");
const { ITEMS, BY_ID } = require("../core/item-index.js");
const items = ITEMS.map((x) => x.item);
const one = (k) => items.find((it) => it.k === k);
const mark = (it, r, stage = "only") => M.markItem(it, stage, r);

/** The right answer, in the open demo's saved form. */
function rightState(it) {
  const seq = (n) => [...Array(n).keys()], nums = (x) => Object.fromEntries(x.map((v, i) => [i, String(v[1])]));
  switch (it.k) {
    case "mcq": return { pick: it.a };
    case "spot": case "teach": return { pick: it.parts.findIndex((p) => p[1] === true && Array.isArray(p)), text: "one two three four five six seven eight nine" };
    case "multi": return { sel: [...it.a].reverse() };
    case "blank": return { val: it.n ? "$" + it.n.v : " " + it.a[0].toUpperCase() + " " };
    case "match": return { sel: Object.fromEntries(seq(it.pairs.length).map((i) => [i, i])) };
    case "order": return { order: seq(it.steps.length) };
    case "call": return { first: it.a, fin: it.a, ...(it.calc ? { calcVal: String(it.calc.n.v) } : {}) };
    case "pack": return { sel: it.best, s2: it.stress.a };
    case "eval": return { sel: Object.fromEntries(it.cases.map((c, i) => [i, c[2]])), num: nums(M.evalNums(it)), d: it.pick.a, f: it.fix.a };
    case "ledger": return { num: nums(M.ledgerNums(it)), d: it.pick.a };
    case "prompt": return { text: "write one two three four five six seven eight nine ten eleven" };
  }
}

test("the right answer is marked right for every marked item, and free text is never marked", () => {
  for (const it of items) {
    const r = mark(it, M.responseOf(it, rightState(it), "after"), it.k === "call" ? "after" : "only");
    assert.equal(r.correct, it.measured ? true : null, it.id);
    assert.equal(r.detail.error, undefined, it.id);
  }
});

test("a well-formed wrong answer is marked false for every kind", () => {
  const wrong = {
    mcq: (it) => ({ pick: it.a ? 0 : 1 }), spot: (it) => ({ pick: it.parts.findIndex((p) => Array.isArray(p) && p[1] !== true) }), teach: (it) => ({ pick: it.parts.findIndex((p) => Array.isArray(p) && p[1] !== true) }),
    multi: (it) => ({ sel: it.a.length > 1 ? it.a.slice(1) : [...it.a, it.o.findIndex((_, i) => !it.a.includes(i))] }), blank: () => ({ val: "99999" }),
    match: (it) => ({ sel: Object.fromEntries(it.pairs.map((_, i) => [i, (i + 1) % it.pairs.length])) }), order: (it) => ({ order: it.steps.map((_, i) => i).reverse() }),
    call: (it) => ({ fin: it.a ? 0 : 1 }), pack: (it) => ({ sel: it.sources.map((_, i) => i), s2: it.stress.a }),
    eval: (it) => ({ ...rightState(it), d: it.pick.a ? 0 : 1 }), ledger: (it) => ({ ...rightState(it), num: { 0: "1", 1: "2" } }),
  };
  for (const it of items) if (it.measured) assert.equal(mark(it, M.responseOf(it, wrong[it.k](it), "after")).correct, false, it.id);
  assert.deepEqual(new Set(Object.keys(wrong)), new Set(M.MEASURED));
});

test("details say what was right without giving the answer", () => {
  const m = one("match"), sel = Object.fromEntries(m.pairs.map((_, i) => [i, i])); [sel[0], sel[1]] = [1, 0];
  const r = mark(m, M.responseOf(m, { sel }));
  assert.equal(r.detail.right.length, m.pairs.length - 2);
  const c = items.find((it) => it.k === "call" && it.calc && it.calc.miss);
  const x = mark(c, M.responseOf(c, { fin: c.a, calcVal: "123456" }, "after"), "after");
  assert.deepEqual([x.correct, x.detail.calcOk, x.detail.note], [true, false, c.calc.miss]);
  const p = one("pack");
  assert.deepEqual(mark(p, { ...M.responseOf(p, rightState(p)), shown: true }), { correct: false, detail: { packOk: false, stressOk: true } });
  const t = one("teach");
  assert.deepEqual(mark(t, { pick: M.responseOf(t, rightState(t)).pick, text: "too short" }), { correct: true, detail: { textOk: false } });
});

test("malformed answers are never marked, right or wrong, and never throw", () => {
  const junk = [undefined, null, 0, "x", [], {}, { pick: 0 }, { pick: "0" }, { pick: null }, { pick: {} }, { pick: "__proto__" }, { sel: "x" }, { sel: [0] }, { sel: [] }, { sel: { a: "b" } }, { sel: null }, { order: [0, 1, 2] }, { order: "x" },
    { val: "" }, { val: {} }, { val: "9".repeat(201) }, { val: NaN }, { val: null }, { num: [], pick: "x" }, { num: [1, 2], pick: 1 }, { sort: [], num: [1, 2, 3, 4] }, { sort: null }, { text: 5 }, { text: " " }];
  for (const it of items) for (const j of junk) { const r = mark(it, j); assert.equal(r.correct, null, it.id + " " + JSON.stringify(j)); assert.equal(typeof r.detail.error, "string"); }
  const ok = (it) => M.responseOf(it, rightState(it), "after");
  const m = one("multi"), o = one("order"), ma = one("match"), e = one("eval"), l = one("ledger"), p = one("pack"), c = items.find((it) => it.k === "call" && it.calc);
  const bad = [[m, { sel: [ok(m).sel[0], ok(m).sel[0]] }], [o, { order: ok(o).order.slice(1) }], [ma, { sel: Object.fromEntries(Object.entries(ok(ma).sel).slice(1)) }],
    [e, { ...ok(e), num: [1, 2, 3] }], [e, { ...ok(e), fix: "x" }], [e, { ...ok(e), sort: { ...ok(e).sort, x: 1 } }], [l, { ...ok(l), num: ["", ""] }], [p, { ...ok(p), stress: 0 }], [c, { ...ok(c), calc: {} }]];
  for (const [it, r] of bad) assert.equal(mark(it, r).correct, null, it.id + JSON.stringify(r));
  assert.equal(M.markItem(one("mcq"), "later", {}).detail.error, "stage");
  for (const it of [null, {}, { k: "constructor" }, { k: "nope" }]) assert.equal(M.markItem(it, "only", {}).detail.error, "item");
});

test("an answer to an old version of an item, or to another item, is refused", () => {
  const it = one("mcq"), r = M.responseOf(it, rightState(it));
  assert.equal(mark({ ...it, v: it.v + 1 }, r).detail.error, "pick");
  assert.equal(mark(items.find((x) => x.k === "mcq" && x !== it), r).detail.error, "pick");
});

/** Every id in a redacted item, with the text it names. */
const idsIn = (x, out = []) => { if (Array.isArray(x)) x.forEach((y) => idsIn(y, out)); else if (x && typeof x === "object") { if (typeof x.id === "string" && x.t !== undefined) out.push(x.id); Object.values(x).forEach((y) => idsIn(y, out)); } return out; };

test("a redacted item has no key, no explanation and no AI suggestion", () => {
  const secret = ["a", "w", "no", "ai", "trap", "debrief", "example", "best", "replies", "pairs", "was", "n", "miss", "why", "ok", "exact"];
  const keys = (x) => (Array.isArray(x) ? x.flatMap(keys) : x && typeof x === "object" ? Object.entries(x).flatMap(([k, v]) => [k, ...keys(v)]) : []);
  for (const it of items) {
    const r = M.redactItem(it, "s1"), text = JSON.stringify(r);
    assert.deepEqual(keys(r).filter((k) => secret.includes(k)), [], it.id);
    for (const s of [it.w, it.trap, it.example, it.ai && it.ai.say, it.k === "teach" && it.fix, it.calc && it.calc.w]) if (s) assert.ok(!text.includes(JSON.stringify(s).slice(1, -1)), it.id);
    if (it.k === "eval") assert.ok(r.cases.every((c) => Object.keys(c).join() === "id,kind,t"));
    if (it.k === "spot" || it.k === "teach") assert.ok(!/true|false/.test(JSON.stringify(r.parts.map((p) => Object.keys(p).join()))));
    const ids = idsIn(r);
    assert.equal(new Set(ids).size, ids.length, it.id + ": two options share an id");
  }
});

test("order and match come shuffled, the same way for the same seed, and their ids can be marked", () => {
  for (const it of items) for (const seed of ["a", "b", 7]) {
    const r = M.redactItem(it, seed);
    assert.deepEqual(M.redactItem(it, seed), r);
    if (it.k === "order") {
      assert.notDeepEqual(r.steps.map((s) => s.t), it.steps, it.id + " starts solved");
      assert.equal(mark(it, { order: it.steps.map((t) => r.steps.find((s) => s.t === t).id) }).correct, true);
    }
    if (it.k === "match") assert.equal(mark(it, { sel: Object.fromEntries(it.pairs.map(([l, t]) => [r.left.find((x) => x.t === l).id, r.right.find((x) => x.t === t).id])) }).correct, true);
    if (it.k === "spot") assert.equal(mark(it, { pick: r.parts.find((p) => p.t === it.parts.find((q) => q[1] === true && Array.isArray(q))[0]).id }).correct, true);
    if (it.k === "call") assert.equal(mark(it, { pick: r.o.find((x) => x.t === it.o[it.a]).id }, "before").correct, true);
  }
  const orders = new Set([..."abcdefgh"].map((s) => M.redactItem(one("match"), s).right.map((x) => x.id).join()));
  assert.ok(orders.size > 1, "different students see different orders");
});

test("the reveal names the right answer by the same ids", () => {
  for (const it of items) {
    const v = M.revealItem(it);
    if (["mcq", "call", "spot", "teach"].includes(it.k)) assert.equal(mark(it, { pick: v.a }).correct, true, it.id);
    if (it.k === "multi") assert.equal(mark(it, { sel: v.a }).correct, true);
    if (it.k === "order") assert.equal(mark(it, { order: v.a }).correct, true);
    if (it.k === "match") assert.equal(mark(it, { sel: v.a }).correct, true);
    if (it.k === "pack") { assert.equal(mark(it, { sel: v.a, stress: v.stress.a }).correct, true); assert.equal(M.packReply(it, v.a).ok, true); }
    if (it.k === "eval") assert.equal(mark(it, { sort: Object.fromEntries(v.cases.map((c) => [c.id, c.who])), num: v.num, pick: v.pick.a, fix: v.fix.a }).correct, true);
    if (it.k === "ledger") assert.equal(mark(it, { num: v.num, pick: v.pick.a }).correct, true);
    if (it.k === "call") assert.equal(M.aiFor(it).pick === v.a, it.ai.pick === it.a);
  }
  assert.equal(M.packReply(one("pack"), [0]), null); assert.equal(M.aiFor(one("mcq")), null);
});

test("numbers and words are read the way students type them", () => {
  for (const [t, v] of [["$1,120", 1120], [" 12% ", 12], [".0048", 0.0048], ["-3", -3], [5, 5], ["1e5", null], ["12 dollars", null], ["", null], [null, null]]) assert.equal(M.num(t), v, String(t));
  assert.ok(BY_ID["w08-holdout"]);
});
