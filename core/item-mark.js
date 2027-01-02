// Marks practice items. The class server and the open demo use this same file.
//   redactItem(item, seed)              what a student may see before answering: no key, and neutral option ids
//   markItem(item, stage, response)     { correct: true | false | null, detail }. null means not marked: free text, or an answer
//                                       that can't be read (detail.error says why). stage is "before", "after" or "only".
//   aiFor(item)                         the AI's suggestion on a "call" item. Send it only once the "before" answer is locked.
//   revealItem(item)                    the key and the explanation. Send it only once the item is finished.
//   packReply(item, ids)                the prepared reply in the context pack exercise
//   evalResults(item)                   what each version did in the agent test. Send it only once the orders are sorted.
//   responseOf(item, st, stage)         turns the open demo's saved answer (positions) into a response
//
// Responses:   mcq, spot { pick } · teach { pick, text } · multi { sel: [ids] } · blank { val } · match { sel: { leftId: rightId } }
//              order { order: [ids] } · call { pick, calc? } · pack { sel: [ids], stress, shown? } · prompt { text }
//              eval { sort: { caseId: 0 | 1 }, num: [4 numbers], pick, fix } · ledger { num: [2 numbers], pick }
// Options are always named by the ids redactItem gives, never by position. Positions are refused, because in the item files
// a pair or a step sits at its own right answer. An id comes from the item's id, its version and the option's own text, so an
// answer to an old version is refused instead of being marked against the new one.
const STAGES = ["before", "after", "only"];
const MEASURED = ["mcq", "multi", "blank", "match", "order", "spot", "teach", "call", "pack", "eval", "ledger"];

/** A 53-bit string hash (cyrb53). Names options and seeds the shuffle; it protects nothing by itself. */
function hash(str) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 4294967296 * (2097151 & b) + (a >>> 0);
}
const oid = (it, slot, text) => "o" + hash([it.id, it.v, slot, text].join("|")).toString(36);
/** The positions 0 to n-1 in an order fixed by the seed. moved: never the original order, for steps that must not start solved. */
function shuffle(n, seed, moved) {
  const a = [...Array(n).keys()];
  let s = hash(String(seed)) >>> 0;
  const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  if (moved && n > 1 && a.every((v, i) => v === i)) a.push(a.shift());
  return a;
}
/** The order a "call" item shows its options in, so the right one isn't always in the same place. */
const callOrder = (it, seed) => shuffle(it.o.length, [it.id, it.v, seed == null ? "" : seed, "o"].join("|"));

/* ---------- reading an answer ---------- */
const isObj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const num = (x) => { const t = String(x ?? "").replace(/[$,%\s]/g, ""); return /^-?(\d+(\.\d*)?|\.\d+)$/.test(t) ? parseFloat(t) : null; };
const norm = (x) => String(x ?? "").toLowerCase().replace(/[^a-z0-9.]+/g, " ").replace(/\.(?!\d)/g, " ").replace(/\s+/g, " ").trim().replace(/^(a|an|the) (?=.)/, "");
const near = (v, want, tol) => { const n = num(v); return n != null && Math.abs(n - want) <= tol; };
const words = (t) => String(t || "").trim().split(/\s+/).filter(Boolean).length;
const typed = (v) => (typeof v === "string" && v.trim() !== "" && v.length <= 200) || Number.isFinite(v);

/* ---------- the options of each kind, in file order ---------- */
const partText = (p) => (Array.isArray(p) ? p[0] : null);
const LISTS = {
  o: (it) => it.o, left: (it) => it.pairs.map((p) => p[0]), right: (it) => it.pairs.map((p) => p[1]), step: (it) => it.steps,
  part: (it) => it.parts.map(partText), source: (it) => it.sources.map((s) => s.t), stress: (it) => it.stress.o,
  case: (it) => it.cases.map((c) => c[1]), pick: (it) => it.pick.o, fix: (it) => it.fix.o, guess: (it) => it.guess.o,
};
const idsOf = (it, slot) => LISTS[slot](it).map((t) => (t == null ? null : oid(it, slot, t)));
const at = (it, slot, id) => (typeof id === "string" && id ? idsOf(it, slot).indexOf(id) : -1);
const opts = (it, slot, order) => { const t = LISTS[slot](it), ids = idsOf(it, slot); return (order || t.map((_, i) => i)).map((i) => ({ id: ids[i], t: t[i] })); };

/* ---------- the long exercises ---------- */
/** The first prepared reply that fits a set of source positions. */
function packReplyAt(it, sel) { const s = new Set(sel); return it.replies.find((r) => r.has.every((i) => s.has(i)) && !(r.not || []).some((i) => s.has(i))); }
function mistakes(it, v) { const c = it.cases; return { missed: c.filter((x) => x[2] === 1 && x[v] === 0).length, extra: c.filter((x) => x[2] === 0 && x[v] === 1).length }; }
function evalNums(it) { const a = mistakes(it, 3), b = mistakes(it, 4); return [["Version A: missed approvals", a.missed], ["Version A: unnecessary reviews", a.extra], ["Version B: missed approvals", b.missed], ["Version B: unnecessary reviews", b.extra]]; }
function ledger(it, s, min, vol) { const model = (s.tin * it.price.tin + s.tout * it.price.tout) / 1e6 * 100, check = 100 * min / 60 * it.rate, per = (model + check) / s.pass; return { model, check, per, month: (model + check) / 100 * vol }; }
function ledgerNums(it) { const x = ledger(it, it.setups[it.ask], it.min); return [["Tokens for 100 answers", +x.model.toFixed(2), 0.0051], ["Cost per usable answer", +x.per.toFixed(2), 0.0051]]; }

/* ---------- marking ---------- */
const no = (error) => ({ correct: null, detail: { error } });
const yes = (correct, detail) => ({ correct, detail: detail || {} });
/** Positions for a list of ids, or null when any id is unknown or repeated. */
function positions(it, slot, ids) {
  if (!Array.isArray(ids)) return null;
  const p = ids.map((x) => at(it, slot, x));
  return p.includes(-1) || new Set(p).size !== p.length ? null : p;
}
const MARK = {
  mcq(it, r) { const i = at(it, "o", r.pick); if (i < 0) return no("pick"); return yes(i === it.a, i !== it.a && it.no && it.no[i] ? { note: it.no[i] } : {}); },
  multi(it, r) { const p = positions(it, "o", r.sel); if (!p || !p.length) return no("sel"); return yes(p.length === it.a.length && p.every((i) => it.a.includes(i))); },
  blank(it, r) { if (!typed(r.val) || it.n && num(r.val) == null) return no("val"); return yes(it.n ? near(r.val, it.n.v, it.n.tol) : it.a.some((x) => norm(x) === norm(r.val))); },
  match(it, r) {
    if (!isObj(r.sel)) return no("sel");
    const left = idsOf(it, "left"), right = idsOf(it, "right"), keys = Object.keys(r.sel);
    if (keys.length !== left.length || !keys.every((k) => left.includes(k) && right.includes(r.sel[k]))) return no("sel");
    const good = left.filter((k, i) => r.sel[k] === right[i]);
    return yes(good.length === left.length, { right: good });
  },
  order(it, r) { const p = positions(it, "step", r.order); if (!p || p.length !== it.steps.length) return no("order"); return yes(p.every((s, i) => s === i), { right: r.order.filter((_, i) => p[i] === i) }); },
  spot(it, r) { const i = at(it, "part", r.pick); if (i < 0) return no("pick"); return yes(it.parts[i][1] === true); },
  teach(it, r) { const i = at(it, "part", r.pick); if (i < 0) return no("pick"); return yes(it.parts[i][1] === true, { textOk: typeof r.text === "string" && words(r.text) >= 8 }); },
  call(it, r) {
    const i = at(it, "o", r.pick); if (i < 0) return no("pick");
    const d = {};
    if (it.calc && r.calc != null) { if (!typed(r.calc)) return no("calc"); d.calcOk = near(r.calc, it.calc.n.v, it.calc.n.tol); if (!d.calcOk && it.calc.miss) d.note = it.calc.miss; }
    return yes(i === it.a, d);
  },
  pack(it, r) {
    const p = positions(it, "source", r.sel); if (!p || !p.length) return no("sel");
    const s = at(it, "stress", r.stress); if (s < 0) return no("stress");
    const d = { packOk: !!packReplyAt(it, p).ok && r.shown !== true, stressOk: s === it.stress.a };
    return yes(d.packOk && d.stressOk, d);
  },
  eval(it, r) {
    const ids = idsOf(it, "case");
    if (!isObj(r.sort) || Object.keys(r.sort).length !== ids.length || !ids.every((k) => r.sort[k] === 0 || r.sort[k] === 1)) return no("sort");
    const want = evalNums(it); if (!Array.isArray(r.num) || r.num.length !== want.length || !r.num.every(typed)) return no("num");
    const p = at(it, "pick", r.pick), f = at(it, "fix", r.fix); if (p < 0) return no("pick"); if (f < 0) return no("fix");
    const d = { sortOk: ids.every((k, i) => r.sort[k] === it.cases[i][2]), numOk: want.every((x, i) => near(r.num[i], x[1], 0)), pickOk: p === it.pick.a, fixOk: f === it.fix.a };
    return yes(d.sortOk && d.numOk && d.pickOk && d.fixOk, d);
  },
  ledger(it, r) {
    const want = ledgerNums(it); if (!Array.isArray(r.num) || r.num.length !== want.length || !r.num.every(typed)) return no("num");
    const p = at(it, "pick", r.pick); if (p < 0) return no("pick");
    const d = { numOk: want.every((x, i) => near(r.num[i], x[1], x[2])), pickOk: p === it.pick.a };
    return yes(d.numOk && d.pickOk, d);
  },
  prompt(it, r) { if (typeof r.text !== "string" || !r.text.trim()) return no("text"); return yes(null, { textOk: words(r.text) >= 12 }); },
};
function markItem(item, stage, response) {
  if (!STAGES.includes(stage)) return no("stage");
  if (!item || !Object.hasOwn(MARK, item.k)) return no("item");
  if (!isObj(response)) return no("response");
  return MARK[item.k](item, response);
}

/* ---------- what a student may see ---------- */
// "say" is the writing prompt of the two long exercises. The AI's words on a "call" item are in item.ai, which is never copied.
const OPEN = ["id", "v", "week", "comp", "move", "measured", "k", "q", "obj", "hint", "ev", "table", "case", "data", "need", "tool", "say", "next", "rules", "setups", "price", "floor", "rate", "min", "vol", "ask"];
function redactItem(item, seed) {
  const out = {};
  for (const k of OPEN) if (item[k] !== undefined) out[k] = JSON.parse(JSON.stringify(item[k]));
  const mix = (n, slot, moved) => shuffle(n, [item.id, item.v, seed == null ? "" : seed, slot].join("|"), moved);
  const ask = (slot) => ({ q: item[slot].q, o: opts(item, slot) });
  switch (item.k) {
    case "mcq": case "multi": out.o = opts(item, "o"); break;
    case "call": out.o = opts(item, "o", callOrder(item, seed)); if (item.calc) out.calc = { q: item.calc.q, ...(item.calc.hint ? { hint: item.calc.hint } : {}) }; break;
    case "blank": out.number = !!item.n; break;
    case "match": out.left = opts(item, "left"); out.right = opts(item, "right", mix(item.pairs.length, "right")); break;
    case "order": out.steps = opts(item, "step", mix(item.steps.length, "step", true)); break;
    case "spot": case "teach": out.parts = item.parts.map((p) => (Array.isArray(p) ? { id: oid(item, "part", p[0]), t: p[0] } : p)); break;
    case "pack": out.sources = item.sources.map((s) => ({ id: oid(item, "source", s.t), ...s })); out.stress = ask("stress"); break;
    case "eval": out.cases = item.cases.map((c) => ({ id: oid(item, "case", c[1]), kind: c[0], t: c[1] })); out.pick = ask("pick"); out.fix = ask("fix"); break;
    case "ledger": out.guess = ask("guess"); out.pick = ask("pick"); break;
  }
  return out;
}
const aiFor = (item) => (item.k === "call" ? { pick: idsOf(item, "o")[item.ai.pick], say: item.ai.say } : null);
/** The prepared reply for a set of source ids, or null when an id is unknown or none were chosen. */
function packReply(item, ids) {
  const p = item.k === "pack" ? positions(item, "source", ids) : null;
  if (!p || !p.length) return null;
  const r = packReplyAt(item, p);
  return { ok: !!r.ok, say: r.say, fb: r.fb };
}
const evalResults = (item) => idsOf(item, "case").map((id, i) => ({ id, who: item.cases[i][2], a: item.cases[i][3], b: item.cases[i][4] }));
function revealItem(item) {
  const out = { id: item.id, v: item.v };
  for (const k of ["w", "fix", "trap", "debrief", "example"]) if (item[k] !== undefined && !(k === "fix" && item.k === "eval")) out[k] = item[k];
  const answer = (slot) => ({ a: idsOf(item, slot)[item[slot].a], why: idsOf(item, slot).map((id, i) => ({ id, t: item[slot].why[i] })) });
  switch (item.k) {
    case "mcq": out.a = idsOf(item, "o")[item.a]; if (item.no) out.notes = idsOf(item, "o").map((id, i) => ({ id, t: item.no[i] })); break;
    case "multi": out.a = item.a.map((i) => idsOf(item, "o")[i]); break;
    case "call": out.a = idsOf(item, "o")[item.a]; out.ai = aiFor(item); if (item.calc) out.calc = { a: item.calc.n.v, exact: !!item.calc.exact, w: item.calc.w }; break;
    case "blank": out.a = item.n ? item.n.v : item.a[0]; break;
    case "match": { const r = idsOf(item, "right"); out.a = Object.fromEntries(idsOf(item, "left").map((id, i) => [id, r[i]])); break; }
    case "order": out.a = idsOf(item, "step"); break;
    case "spot": case "teach": out.a = idsOf(item, "part")[item.parts.findIndex((p) => Array.isArray(p) && p[1] === true)]; break;
    case "pack": out.a = item.best.map((i) => idsOf(item, "source")[i]); out.stress = answer("stress"); break;
    case "eval": out.cases = evalResults(item); out.num = evalNums(item).map((x) => x[1]); out.pick = answer("pick"); out.fix = answer("fix"); break;
    case "ledger": out.num = ledgerNums(item).map((x) => x[1]); out.pick = answer("pick"); break;
  }
  return out;
}
/** The open demo saves positions. This names them, so the demo and the server mark the same way. */
function responseOf(item, st, stage) {
  const id = (slot, i) => (Number.isInteger(i) ? idsOf(item, slot)[i] : undefined);
  const text = st.text || "", nums = (n) => Array.from({ length: n }, (_, i) => (st.num || {})[i]);
  switch (item.k) {
    case "mcq": return { pick: id("o", st.pick) };
    case "spot": return { pick: id("part", st.pick) };
    case "teach": return { pick: id("part", st.pick), text };
    case "multi": return { sel: (st.sel || []).map((i) => id("o", i)) };
    case "blank": return { val: st.val };
    case "match": return { sel: Object.fromEntries(Object.entries(st.sel || {}).map(([l, r]) => [id("left", +l), id("right", r)])) };
    case "order": return { order: (st.order || []).map((i) => id("step", i)) };
    case "call": return { pick: id("o", stage === "before" ? st.first : st.fin), ...(st.calcVal ? { calc: st.calcVal } : {}) };
    case "pack": return { sel: (st.sel || []).map((i) => id("source", i)), stress: id("stress", st.s2), shown: !!st.shown };
    case "eval": return { sort: Object.fromEntries(Object.entries(st.sel || {}).map(([i, v]) => [id("case", +i), v])), num: nums(4), pick: id("pick", st.d), fix: id("fix", st.f) };
    case "ledger": return { num: nums(2), pick: id("pick", st.d) };
    case "prompt": return { text };
  }
  return {};
}
if (typeof module !== "undefined") module.exports = { STAGES, MEASURED, redactItem, markItem, aiFor, revealItem, packReply, evalResults, responseOf, callOrder, shuffle, hash, num, norm, near, packReplyAt, mistakes, evalNums, ledger, ledgerNums };
