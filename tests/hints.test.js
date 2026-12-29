// Every marked question has one short hint, and no hint gives the answer away.
const { test } = require("node:test"), assert = require("node:assert/strict");
const { WEEKS } = require("../content/index.js");
const items = WEEKS.flatMap((w) => w.items.filter((i) => i.measured));
const norm = (s) => ` ${String(s).toLowerCase().replace(/[^a-z0-9%$.]+/g, " ").replace(/\.(?= |$)/g, "").trim()} `;
const STOP = new Set("the and for that this with from has have was were are its your you not one what who which when then than each every only into out but can does how why them they their there any all same before after more most less very just about because".split(" "));
const words = (s) => [...new Set(norm(s).trim().split(" ").filter((w) => w.length > 2 && !STOP.has(w)))];
/** The right answers as text, and what the student can already see. */
function key(it) {
  const pick = (a) => [].concat(a).map((i) => (Array.isArray(it.o) ? it.o[i] : i));
  if (["mcq", "call", "multi"].includes(it.k)) return pick(it.a);
  if (it.k === "blank") return [].concat(it.a);
  if (it.k === "spot" || it.k === "teach") return [...it.parts.filter((p) => Array.isArray(p) && p[1]).map((p) => p[0]), ...(it.fix ? [it.fix] : [])];
  if (it.k === "match") return it.pairs.map((p) => p.join(" "));
  if (it.k === "order") return [it.steps.join(" ")];
  if (it.k === "ledger" || it.k === "eval") return [].concat(it.pick ? it.pick.o[it.pick.a] : []);
  if (it.k === "pack") return it.stress ? [it.stress.o[it.stress.a]] : [];
  return [];
}
test("every marked question has one short hint", () => {
  assert.equal(items.length, 131);
  for (const it of items) { assert.equal(typeof it.hint, "string", it.id); assert.ok(it.hint.length >= 20 && it.hint.length <= 260, it.id + " " + it.hint.length); assert.ok(!/—|–/.test(it.hint), it.id); }
});
test("no hint holds the answer, word for word or in other order", () => {
  const bad = [];
  for (const it of items) for (const a of key(it)) {
    const h = norm(it.hint), seen = norm(`${it.q || ""} ${it.case || ""}`), aw = words(a), fresh = aw.filter((w) => !seen.includes(` ${w} `));
    if (it.k === "blank") { if (h.includes(norm(a)) && !seen.includes(norm(a))) bad.push(`${it.id}: "${a}" is in "${it.hint}"`); continue; }
    if (h.includes(norm(a))) bad.push(`${it.id}: "${a}" is in "${it.hint}"`);
    else if (fresh.length >= 2 && fresh.filter((w) => h.includes(` ${w} `)).length / fresh.length >= 0.6) bad.push(`${it.id}: most of "${a}" is in "${it.hint}"`);
  }
  assert.deepEqual(bad, []);
});
