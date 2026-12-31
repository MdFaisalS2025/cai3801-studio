// The four weekly moves: the demo's own answers API, drafts, the client meeting. Run: node --test tests/
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const MARK = require("../core/item-mark.js");
const { pageJs, WEEKS } = require("../build-weeks.js");

const src = fs.readFileSync(path.join(__dirname, "..", "studio-moves.js"), "utf8");
const logic = src.split("/* =================== screens")[0];
assert.notEqual(logic, src, "the screens marker is still in the file");
const plain = (x) => JSON.parse(JSON.stringify(x));

const lessons = fs.readFileSync(path.join(__dirname, "..", "studio-lessons.js"), "utf8").split("/* the tools say which week they belong to")[0];
const data = vm.createContext({ MARK, PROMPT_TASKS: [{ id: "caption", week: 7 }, { id: "forecast", week: 6 }, { id: "reply", week: 12 }], TRAINERS: [{ id: "reconcile", week: 4 }, { id: "forecast", week: 6 }], LESSONS: [] });
vm.runInContext(pageJs(WEEKS) + "\n" + lessons + "\nthis.LSETS=LSETS;this.MOVES=MOVES;this.WEEK_MOVES=WEEK_MOVES;", data);
const { LSETS, MOVES, WEEK_MOVES } = data;

function page(over = {}) {
  const store = new Map();
  const box = { MARK, LSETS, MOVES, WEEK_MOVES, NOW: 12, ST: {}, save() {}, toast() {}, rng: () => () => 0.5, LV: () => ({ due: "Apr 11" }), location: {}, SKILL_LINES: [], lineOf: () => "", structuredClone,
    localStorage: new Proxy({}, { get: (_, k) => ({ getItem: (x) => store.get(x) ?? null, setItem: (x, v) => store.set(x, String(v)), removeItem: (x) => store.delete(x) })[k], ownKeys: () => [...store.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) }), ...over };
  box.window = box; vm.createContext(box);
  vm.runInContext(logic + "\nthis.MV=MV;this.DRAFT=DRAFT;this.answersApi=answersApi;", box);
  return Object.assign(box, { store });
}
const student = (o = {}) => ({ user: { id: "u1" }, role: "student", features: { serverMarking: true }, boot: {}, ...o });
const TEXT = "Regional managers check every quote against policy because margin falls quickly when nobody approves discounts before customers hear prices";
let n = 0; const sid = () => "send-" + ++n;
const throws = (fn, re, status) => assert.throws(fn, (e) => { assert.match(e.message, re); if (status) assert.equal(e.status, status); return true; });

/* a full answer in the shape the API wants, right or wrong */
function answerFor(it, stage, ok) {
  const R = MARK.redactItem(it, "demo"), key = MARK.revealItem(it), other = (o, a) => o.find((x) => x.id !== a).id;
  switch (it.k) {
    case "mcq": return { pick: ok ? key.a : other(R.o, key.a) };
    case "spot": return { pick: ok ? key.a : other(R.parts.filter((p) => p.id), key.a) };
    case "teach": return { pick: ok ? key.a : other(R.parts.filter((p) => p.id), key.a), text: TEXT };
    case "multi": return { sel: ok ? key.a : [R.o.find((x) => !key.a.includes(x.id)).id] };
    case "blank": return { val: ok ? String(key.a) : "zzz" };
    case "order": return { order: ok ? key.a : [...key.a].reverse() };
    case "match": { const ids = R.left.map((l) => l.id), v = ids.map((i) => key.a[i]); return { sel: Object.fromEntries(ids.map((i, j) => [i, ok ? v[j] : v[(j + 1) % v.length]])) }; }
    case "prompt": return { text: TEXT };
    case "call": return Object.assign({ pick: ok ? key.a : other(R.o, key.a) }, it.calc ? { calc: String(it.calc.a) } : {});
    case "pack": return stage === "before" ? { sel: key.a } : { sel: key.a, stress: key.stress.a };
    case "eval": { const sort = Object.fromEntries(key.cases.map((c) => [c.id, c.who])); return stage === "before" ? { sort } : { sort, num: key.num, pick: key.pick.a, fix: key.fix.a }; }
    case "ledger": return { num: ok ? key.num : [1, 1], pick: key.pick.a };
  }
  throw new Error("no answer for " + it.k);
}

test("a class without server marking keeps its own practice screens, and staff get no answers API", () => {
  assert.equal(page({ CLS: student({ features: {} }) }).answersApi(), null);
  assert.equal(page({ CLS: student({ role: "ta" }) }).answersApi(), null);
  assert.equal(page().answersApi().local, true);
  assert.equal(page({ CLS: student() }).answersApi().local, false);
});

test("in the demo every item of every week can be finished, and all four moves count", () => {
  const p = page(), api = p.answersApi();
  for (let w = 1; w <= 14; w++) {
    let last;
    for (const v of api.week(w).items) {
      const it = LSETS[w].find((x) => x.id === v.id) || { id: v.id, v: 1, week: w, k: "mcq", measured: true, ...MOVES[w].matched };
      for (const stage of ["call", "pack", "eval"].includes(it.k) ? ["before", "after"] : ["only"]) { try { last = api.answer({ itemId: v.id, stage, response: answerFor(it, stage, true), sendId: sid() }); } catch (e) { e.message += " " + v.id + " " + stage; throw e; } }
      assert.ok(last.view.done, v.id); if (it.measured) assert.equal(last.answer.correct, true, v.id); assert.ok(last.view.reveal, v.id);
    }
    assert.equal(last.moves.judge.done, true); assert.equal(last.credited, false);
    const id = (k) => `w${String(w).padStart(2, "0")}-${k}`, f = (s) => s + " " + TEXT;
    api.answer({ itemId: id("design"), stage: "only", response: { fields: { user: f("a"), decision: f("b"), fail: f("c"), approver: f("d") } }, sendId: sid() });
    api.answer({ itemId: id("say"), stage: "only", response: { text: TEXT + " today, so Dana should decide now" }, sendId: sid() });
    api.answer({ itemId: id("stretch"), stage: "before", response: { ideas: ["First " + TEXT, "Second " + TEXT, "Third " + TEXT] }, sendId: sid() });
    last = api.answer({ itemId: id("stretch"), stage: "after", response: { better: TEXT, ground: "The $480 a month", ai: "rejected", why: TEXT }, sendId: sid() });
    assert.equal(last.credited, true, "week " + w);
  }
});

test("before an item is finished its view carries no key, no hint and no reason", () => {
  const p = page(), api = p.answersApi();
  for (let w = 1; w <= 14; w++) {
    const d = api.week(w);
    for (const v of d.items) {
      const it = LSETS[w].find((x) => x.id === v.id) || MOVES[w].matched, s = JSON.stringify(v);
      assert.equal(v.reveal, null); assert.equal(v.hint, null); assert.equal(v.ai, null);
      for (const k of ["a", "w", "trap", "debrief", "hint"]) assert.ok(!(k in v.item), v.id + " " + k);
      for (const t of [it.w, it.trap, it.hint, it.ai && it.ai.say]) if (t) assert.ok(!s.includes(JSON.stringify(t).slice(1, -1)), v.id + ": " + t.slice(0, 40));
    }
    const text = JSON.stringify(d.written);
    for (const t of [MOVES[w].stretch.sample, MOVES[w].stretch.technique.how, MOVES[w].say.example, MOVES[w].design.example.user, MOVES[w].boss && MOVES[w].boss.example]) if (t) assert.ok(!text.includes(JSON.stringify(t).slice(1, -1)), `week ${w}: ${t.slice(0, 40)}`);
  }
});

test("a wrong try gives the hint and two more tries, then the explanation", () => {
  const api = page().answersApi(), it = Object.values(LSETS).flat().find((x) => x.k === "mcq" && x.hint);
  const go = () => api.answer({ itemId: it.id, stage: "only", response: answerFor(it, "only", false), sendId: sid() });
  let r = go(); assert.equal(r.view.hint, it.hint); assert.equal(r.view.left, 2); assert.equal(r.view.reveal, null); assert.deepEqual(plain(r.answer.detail), {});
  r = go(); assert.equal(r.view.left, 1); r = go(); assert.equal(r.view.done, true); assert.ok(r.view.reveal.w);
  throws(go, /already finished/, 409);
});

test("the first call is locked, says nothing about being right, and only then shows the AI", () => {
  const api = page().answersApi(), it = Object.values(LSETS).flat().find((x) => x.k === "call");
  throws(() => api.answer({ itemId: it.id, stage: "after", response: answerFor(it, "after", true), sendId: sid() }), /own answer comes first/);
  const send = { itemId: it.id, stage: "before", response: answerFor(it, "before", false), sendId: sid() }, r = api.answer(send);
  assert.equal(r.answer.correct, null); assert.equal(r.view.reveal, null); assert.equal(r.view.ai.say, it.ai.say); assert.equal(r.moves.judge.have, 0);
  assert.deepEqual(plain(api.answer({ ...send, response: { pick: "x" } }).answer), plain(r.answer), "the same sendId returns the first result");
  throws(() => api.answer({ ...send, sendId: sid() }), /already locked/, 409);
});

test("a changed first pack is ignored: the locked one is what counts", () => {
  const api = page().answersApi(), it = Object.values(LSETS).flat().find((x) => x.k === "pack"), sel = answerFor(it, "before", true).sel;
  api.answer({ itemId: it.id, stage: "before", response: { sel: [sel[0]] }, sendId: sid() });
  const r = api.answer({ itemId: it.id, stage: "after", response: answerFor(it, "after", true), sendId: sid() });
  assert.deepEqual(plain(r.answer.response.sel), [sel[0]]);
});

test("written moves need real words, and the example comes only after the student's own", () => {
  const { MV, ...p } = page(), api = p.answersApi();
  assert.equal(MV.wordsIn("good good Good 12 !!"), 1);
  throws(() => api.answer({ itemId: "w03-say", stage: "only", response: { text: "very ".repeat(60) }, sendId: sid() }), /19 more words/);
  throws(() => api.answer({ itemId: "w03-design", stage: "only", response: { fields: { user: TEXT, decision: "x" } }, sendId: sid() }), /Failure test, Approver/);
  throws(() => api.answer({ itemId: "w03-stretch", stage: "after", response: { ai: "kept", why: TEXT }, sendId: sid() }), /own ideas come first/);
  assert.equal(api.week(3).written.say.reveal, null);
  const r = api.answer({ itemId: "w03-say", stage: "only", response: { text: TEXT + " because margin matters today for Dana" }, sendId: sid() });
  assert.equal(r.view.reveal.example, MOVES[3].say.example);
});

test("answers from the older practice screens carry over", () => {
  const it = LSETS[1].find((x) => x.k === "mcq"), p = page({ ST: { lwork: { [it.id]: { pick: it.a, tries: 1, ok: true } } } });
  const v = p.answersApi().week(1).items.find((x) => x.id === it.id);
  assert.equal(v.done, true); assert.equal(v.attempts[0].correct, true);
});

test("the client answers whole words only, and every fact in every meeting can be reached", () => {
  const { MV } = page();
  assert.equal(MV.hits(MV.tokens("Is it capable?"), "cap"), 0); assert.equal(MV.hits(MV.tokens("What are the caps?"), "cap"), 1);
  assert.equal(MV.hits(MV.tokens("over $10,000?"), "10,000"), 1); assert.equal(MV.hits(MV.tokens("the sign off rule"), "sign-off"), 2);
  const weeks = Object.keys(MOVES).filter((w) => MOVES[w].boss); assert.deepEqual(weeks, ["4", "9", "12", "14"]);
  for (const w of weeks) { const c = MOVES[w].boss.client; assert.ok(c.pushback.length >= 2);
    for (const f of c.facts) assert.ok(f.ask.some((a) => MV.clientFact(c, `Tell me about ${a}, please?`, []) === f), `week ${w}: ${f.id}`);
    assert.equal(MV.clientFact(c, "Bananas in pajamas?", []), null); }
});

test("a class page talks to the server, and says which failures are worth another try", async () => {
  const seen = []; let reply = () => ({ ok: true, status: 200, json: async () => ({ week: 3 }) });
  const p = page({ CLS: student(), fetch: async (u, o) => { seen.push([u, o]); return reply(); } }), api = p.answersApi();
  await api.week(3); await api.answer({ itemId: "w03-say", stage: "only", response: { text: "x" }, sendId: "s" });
  assert.equal(seen[0][0], "/api/c/me/weeks/3"); assert.equal(seen[1][0], "/api/c/me/answers"); assert.equal(seen[1][1].headers["x-cai-csrf"], "1"); assert.equal(JSON.parse(seen[1][1].body).sendId, "s");
  const fails = async (r) => { reply = r; try { await api.progress(); } catch (e) { return e; } throw new Error("should fail"); };
  assert.equal((await fails(() => { throw new Error("net"); })).retry, true);
  assert.equal((await fails(() => ({ ok: false, status: 503, json: async () => { throw new Error("html"); } }))).retry, true);
  const locked = await fails(() => ({ ok: false, status: 409, json: async () => ({ error: "locked", message: "Already locked.", view: { id: "a" } }) }));
  assert.equal(locked.retry, false); assert.equal(locked.view.id, "a"); assert.equal(locked.message, "Already locked.");
});

test("drafts come back after a reload, stay under the student's name, and stop at sign-out", () => {
  const p = page({ CLS: student() });
  p.DRAFT.get("w03-say").d = { text: "half a brief" }; p.DRAFT.put("w03-say");
  assert.deepEqual([...p.store.keys()], ["cai-aitext:u1:move:w03-say"]);
  const load = (id) => { const q = page({ CLS: student({ user: { id } }), localStorage: p.localStorage }); return plain(q.DRAFT.get("w03-say")); };
  assert.equal(load("u1").d.text, "half a brief"); assert.deepEqual(load("u2"), {});
  p.DRAFT.shut(true); p.store.clear(); p.DRAFT.get("w03-say").d.text = "typed late"; p.DRAFT.put("w03-say");
  assert.equal(p.store.size, 0);
  assert.match(fs.readFileSync(path.join(__dirname, "..", "studio-server.js"), "utf8"), /function clearText\(\)\{signedOut=true;dispatchEvent\(new Event\("cai-signedout"\)\);/);
  const q = page(); q.DRAFT.get("w03-say").d = { text: "demo" }; q.DRAFT.put("w03-say"); assert.equal(q.ST.mvdraft["w03-say"].d.text, "demo"); q.DRAFT.drop("w03-say"); assert.deepEqual(plain(q.ST.mvdraft), {});
});
