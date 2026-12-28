// The one list of AI text (core/ai-text.js): every kind is taken out of saved progress, student work stays,
// and this browser can put its own copy back.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const T = require("../core/ai-text.js");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const studio = () => ({
  done: { "w7-read": true }, reflect: { "w7-reflect": "WORK my reflection" }, library: [{ id: "p1", text: "WORK final prompt" }],
  lstate: { "7:2": { text: "WORK practice answer" } },
  plog: [{ tool: "tutor", text: "AITEXT question to the tutor" }], coachDraft: { p1: "AITEXT rewrite" }, wfb: { "w7-reflect": "AITEXT tip" },
  prompt: { cur: "caption", caption: { text: "AITEXT my prompt", out: "AITEXT reply", source: "ai", self: { aud: true }, mine: "WORK my own caption", pick: "Mine", done: true } },
  role: { msgs: [{ who: "me", t: "AITEXT ask" }, { who: "vp", t: "AITEXT answer" }], brief: "WORK brief", found: ["target"], done: true },
  build: { cur: "discount", draft: { discount: "AITEXT draft" }, discount: { versions: [{ prompt: "AITEXT v1", code: "AITEXT code", pass: 6 }], sel: 0, explain: ["WORK why", "WORK risk"], done: true } },
  verify: { cur: "margin", margin: { lab: { 0: "t" }, done: true, everDone: true, score: 4, reply: "AITEXT verify reply" } },
  trainer: { cur: "make", make: { order: [1, 0], tries: 2, solved: true, locked: 0, checked: true, reply: "AITEXT trainer reply" } },
});
const lab = () => ({ memo: { text: "WORK memo", drill: 2, review: { verdict: "AITEXT verdict" } }, gd: { agent: "claude", proposals: { q1: { d: "approve", cap: 45, why: "AITEXT reason" } }, final: { q1: { d: "counter" } } } });

test("every kind of AI text is taken out, and the student's work stays", () => {
  for (const [app, make] of [["studio", studio], ["lab", lab], ["companion", () => ({ notes: [{ t: "WORK note" }], turns: [{ content: "AITEXT turn" }] })]]) {
    const before = make(), json = JSON.stringify(before), out = JSON.stringify(T.strip(app, before));
    assert.ok(!out.includes("AITEXT"), app + ": " + out);
    assert.equal((out.match(/WORK/g) || []).length, (json.match(/WORK/g) || []).length, app + " keeps all student work");
    assert.equal(JSON.stringify(before), json, "the page's own copy is not changed");
  }
  const s = T.strip("studio", studio());
  assert.equal(s.prompt.caption.done, true); assert.equal(s.build.discount.done, true); assert.equal(s.verify.margin.score, 4);
  const l = T.strip("lab", lab());
  assert.deepEqual(l.gd.proposals, { q1: { d: "approve", cap: 45 } }, "the decision the student is graded on stays");
});

test("a new field in an AI tool's record is not sent until someone lists it", () => {
  const s = T.strip("studio", { prompt: { caption: { newThing: "AITEXT" }, other: "AITEXT" }, role: { summary: "AITEXT", brief: "b" }, build: "AITEXT" });
  assert.ok(!JSON.stringify(s).includes("AITEXT"), JSON.stringify(s));
});

test("this browser puts its text back beside the saved progress", () => {
  for (const [app, make] of [["studio", studio], ["lab", lab]]) {
    const { data, ai } = T.split(app, make());
    assert.deepEqual(T.join(app, JSON.parse(JSON.stringify(data)), JSON.parse(JSON.stringify(ai))), make());
  }
  // a reason is not put back onto a decision that has changed
  const { data, ai } = T.split("lab", lab()); data.gd.proposals.q1.d = "escalate";
  assert.equal(T.join("lab", data, ai).gd.proposals.q1.why, undefined);
});

test("on another device the tools open with empty chats, not an error", () => {
  const s = T.join("studio", T.strip("studio", studio()), null);
  assert.deepEqual(s.role.msgs, []); assert.deepEqual(s.build.discount.versions, []); assert.equal(s.prompt.caption.text, "");
  assert.deepEqual(T.join("studio", null, null), {});
  assert.equal(T.strip("studio", null), null);
});

test("counts say what is there without the text", () => {
  const n = T.count("studio", studio());
  assert.equal(n.plog, 1); assert.equal(n.build, 1);
  assert.ok(!JSON.stringify(n).includes("AITEXT"));
  assert.deepEqual(T.count("studio", T.strip("studio", studio())), {});
  assert.deepEqual(T.count("studio", { prompt: { caption: { text: "", out: "", source: "", self: {} } }, build: { discount: { versions: [], sel: -1 } } }), {}, "a tool that was only opened holds no text");
});

test("a saved record can't reach the page's own objects", () => {
  const evil = JSON.parse('{"prompt":{"__proto__":{"x":1},"caption":{"__proto__":{"text":"a"}}}}');
  T.join("studio", T.strip("studio", evil), evil);
  assert.equal({}.x, undefined); assert.equal({}.text, undefined);
});

test("the built page loads the list before it saves anything", () => {
  const ctx = vm.createContext({}); vm.runInContext(read("core/ai-text.js"), ctx);
  assert.equal(typeof vm.runInContext("AITEXT.strip", ctx), "function");
  const src = read("studio.src.html"), server = read("studio-server.js");
  assert.ok(src.indexOf("/*__AITEXT_JS__*/") > 0 && src.indexOf("/*__AITEXT_JS__*/") < src.indexOf("/*__SERVER_JS__*/"));
  const put = server.slice(server.indexOf("function putState("), server.indexOf("busy[app]--"));
  assert.match(put, /AITEXT\.split\(app,/, "every save goes through the list");
  assert.equal((server.match(/"\/api\/c\/me\/state\/"\+app/g) || []).length, 1, "one place saves progress");
});
