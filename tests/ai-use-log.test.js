// The AI-use log a student hands in: a list of uses without any text is saved with their progress, and the
// prompts themselves are added only while this browser still has them. Fictional data.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const T = require("../core/ai-text.js");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const plain = (x) => JSON.parse(JSON.stringify(x));

const ok = { d: "2027-03-01", t: "promptlab", w: 7, s: 60 };
test("no free text can get through the list of uses, in any field, shape or key", () => {
  const S = "my private words";
  const bad = [S, null, 7, [S], { ...ok, d: S }, { ...ok, d: "2027-03-01 " + S }, { ...ok, d: "2027-02-31" }, { ...ok, d: ["2027-03-01"] }, { ...ok, d: "2027-03-01\n" }, { ...ok, t: S }, { ...ok, t: "constructor" }, { ...ok, t: ["promptlab"] },
    { ...ok, w: S }, { ...ok, w: "7" }, { ...ok, w: 0 }, { ...ok, w: 15 }, { ...ok, w: 1.5 }, { ...ok, s: S }, { ...ok, s: "60" }, { ...ok, s: 101 }, { ...ok, s: -1 }, { ...ok, s: 6.5 }, { ...ok, s: { a: S } }, { d: ok.d, t: ok.t, s: 1 }];
  const good = [ok, { ...ok, text: S, prompt: S, reply: S, dims: { a: S }, [S]: 1 }, { ...ok, t: "tutor", s: null }, { ...ok, t: "tutor", s: undefined }];
  const out = T.strip("studio", { aiuselog: [...bad, ...good] });
  assert.deepEqual(plain(out.aiuselog), [ok, ok, { ...ok, t: "tutor", s: null }, { ...ok, t: "tutor", s: null }]);
  assert.ok(!JSON.stringify(out).includes("private"));
  for (const v of [S, { a: S }, 5, true, null]) assert.deepEqual(plain(T.strip("studio", { aiuselog: v }).aiuselog), [], JSON.stringify(v));
  assert.deepEqual(T.split("studio", { aiuselog: bad }).ai, {});
});
test("the list has a size limit and keeps the newest uses", () => {
  const out = T.strip("studio", { aiuselog: Array.from({ length: 5000 }, (_, i) => ({ ...ok, s: i % 101 })) }).aiuselog;
  assert.equal(out.length, T.MAX_USES); assert.equal(out[out.length - 1].s, 4999 % 101);
  assert.ok(JSON.stringify(out).length < 32000, "the list stays small beside the rest of the progress");
});
test("progress saved without the list is left as it was", () => {
  assert.deepEqual(T.strip("studio", { done: { a: true } }), { done: { a: true } });
  assert.equal("aiuselog" in T.strip("lab", { plan: 1 }), false);
});

function page(ST, name) {
  const ctx = vm.createContext({ ST: Object.assign({ persona: "student", week: 7 }, ST), NOW: 7, window: name ? { CAI_BOOT: { user: { name } } } : {}, document: { addEventListener() {} }, PROJECTS: [], COHORT: [], save() {}, esc: (s) => s, Intl, URL });
  vm.runInContext(read("core/ai-text.js"), ctx); vm.runInContext("const helpFirst=()=>false;", ctx); vm.runInContext(read("studio-prompts.js"), ctx);
  return { ctx, run: (s) => vm.runInContext(s, ctx) };
}
test("each use is added to the list as it happens, without its text", () => {
  const p = page({}, "Riley Morgan");
  p.run('logPrompt("promptlab","Write a caption for our VP secretword");logPrompt("tutor","Why does secretword matter here?")');
  const L = plain(p.ctx.ST.aiuselog);
  assert.deepEqual(L.map((x) => [x.t, x.w, x.s === null]), [["promptlab", 7, false], ["tutor", 7, true]]);
  assert.deepEqual(Object.keys(L[0]).sort(), ["d", "s", "t", "w"]);
  assert.ok(!JSON.stringify(L).includes("secretword"));
  assert.deepEqual(plain(T.strip("studio", { aiuselog: L }).aiuselog), L, "the server keeps what the page wrote");
});
test("the log has the prompts while they are here, and the list of uses after they are gone", () => {
  const p = page({}, "Riley Morgan");
  p.run('logPrompt("promptlab","Write a caption for our VP about Maya Ortiz");logPrompt("promptlab","Write a caption for our VP about Maya Ortiz")');
  const full = p.run("aiUseLog()");
  assert.match(full, /# AI-use log: Riley Morgan/); assert.equal(full.split('about Maya Ortiz"').length, 3, "each use once, words unchanged");
  assert.match(full, /Prompts: 2 /);
  const later = page({ aiuselog: plain(p.ctx.ST.aiuselog) }, "Riley Morgan").run("aiUseLog()");
  assert.match(later, /# AI-use log: Riley Morgan/); assert.ok(!/Maya Ortiz|undefined|NaN/.test(later));
  assert.match(later, /Prompts: 2 /); assert.equal((later.match(/^- 20\d\d-\d\d-\d\d · Prompt Lab \(score \d+\)/gm) || []).length, 2);
});
test("progress from before the list existed still gives a full log, and the list is filled in from it", () => {
  const at = Date.parse("2027-02-10T17:00:00Z");
  const p = page({ plog: [{ id: "a", tool: "promptlab", text: "Write a memo", at, week: 5, score: 40 }, { id: "b", tool: "tutor", text: "Why is this so?", week: 5 }] }, "Riley Morgan");
  const log = p.run("aiUseLog()"); assert.match(log, /"Write a memo"/); assert.match(log, /"Why is this so\?"/);
  p.run("fillUses()"); p.run("fillUses()");
  assert.deepEqual(plain(p.ctx.ST.aiuselog), [{ d: "2027-02-10", t: "promptlab", w: 5, s: 40 }], "a use without a date can't be listed");
  assert.equal(p.run("aiUseLog()").split('"Write a memo"').length, 2);
  assert.ok(!/undefined|NaN/.test(page({}, "Riley Morgan").run("aiUseLog()")));
});
test("the demo keeps its sample name, and the tool names match the list", () => {
  const p = page({}); assert.match(p.run("aiUseLog()"), /Maya Ortiz/);
  assert.deepEqual(plain(p.run("Object.keys(PTOOLS)")).sort(), [...T.USE_TOOLS].sort());
});
test("signing out asks first when there is AI text in this browser", () => {
  const s = read("studio-server.js"), at = s.indexOf('[data-act="signout"]\')'), h = s.slice(at, s.indexOf('[data-act="switch"]', at));
  assert.match(h, /askSignOut\(\)/); assert.ok(h.indexOf("askSignOut()") < h.indexOf('"/logout"'), "nothing is ended before the answer"); assert.ok(h.includes("clearText()") && h.indexOf("askSignOut()") < h.indexOf("clearText()"), "nothing is cleared before the answer");
  for (const w of ["Download my AI-use log", "Sign out without it", "Cancel"]) assert.ok(s.includes(w), w);
  assert.ok(!/\bconfirm\(/.test(s.slice(s.indexOf("function askSignOut"), s.indexOf("function askSignOut") + 1500)));
});
