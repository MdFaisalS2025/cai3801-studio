// Where a class's AI comes from: the page follows the setting, asks before a personal key is used, and
// names the common Google key problems in plain words. No real keys and no network.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const json = (data, status = 200) => new Response(JSON.stringify(data), { status });
function page(aiSource, { ai = false, fetch = async () => { throw new Error("no call expected"); } } = {}) {
  const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
  const calls = [];
  const ctx = vm.createContext({ URL, AbortSignal, setTimeout: () => 0, clearTimeout, ST: {}, sampleOK: false, document: { querySelectorAll: () => [] },
    sessionStorage: store(), localStorage: store(), fetch: async (u, o) => { calls.push([String(u), o && o.body ? JSON.parse(o.body) : null]); return fetch(String(u), o); },
    window: { CAI_BOOT: { user: { id: "s1" }, class: { features: aiSource ? { aiSource } : {} }, ai } } });
  vm.runInContext(read("studio-ai.js"), ctx);
  return { calls, run: (s) => vm.runInContext(s, ctx) };
}
const connect = "setProvider('groq');setKey('gsk_test',false,'groq');setModelPref('m1','groq')";

test("a personal key is not used until the note is accepted", async () => {
  const p = page("student"); p.run(connect);
  await p.run("detectAI()"); assert.equal(p.run("AI.provider"), null);
  p.run("setKeyNotice(true)"); await p.run("detectAI()"); assert.equal(p.run("AI.provider"), "byok");
});

test("course AI and no AI: a saved personal key is ignored and nothing is called", async () => {
  for (const src of ["usf", "off"]) {
    const p = page(src); p.run(connect + ";setKeyNotice(true)"); await p.run("detectAI()");
    assert.equal(p.run("AI.provider"), null, src); assert.equal(p.run("makeAI()"), null); assert.equal(p.calls.length, 0);
  }
  const off = page("off", { ai: true }); await off.run("detectAI()"); assert.equal(off.run("AI.provider"), null, "off wins over a model on the server");
});

test("course AI: sends a named task, and never to another host", async () => {
  const p = page("usf", { ai: true, fetch: async () => json({ text: "from the task" }) }); await p.run("detectAI()");
  assert.equal((await p.run("makeAI()('hi',{task:'tutor'})")).text, "from the task");
  assert.deepEqual(JSON.parse(JSON.stringify(p.calls)), [["/api/c/ai/task", { task: "tutor", fields: { messages: [{ role: "user", content: "hi" }], json: false } }]]);
});

test("course AI without named tasks (404) uses the older route and remembers it", async () => {
  const p = page("usf", { ai: true, fetch: async (u) => (u.endsWith("/task") ? json({ error: "not_found" }, 404) : json({ text: "relay", json: { a: 1 } })) }); await p.run("detectAI()");
  assert.equal((await p.run("makeAI()('hi')")).text, "relay");
  assert.equal((await p.run("makeAI().json('hi')")).a, 1);
  assert.deepEqual(p.calls.map((c) => c[0]), ["/api/c/ai/task", "/api/c/ai", "/api/c/ai"]);
});

test("course AI down (503): the tools go back to what they show without AI", async () => {
  const p = page("usf", { ai: true, fetch: async () => json({ error: "no_ai" }, 503) }); await p.run("detectAI()");
  await assert.rejects(p.run("makeAI()('hi')"), (e) => e.code === "no_ai");
  await p.run("detectAI()"); assert.equal(p.run("AI.provider"), null);
});

test("Google AI Studio keys: both kinds are recognized", () => {
  const p = page("student");
  for (const k of ["AIzaTest", "AQ.Test", " AQ.Test "]) assert.equal(p.run(`guessProvider(${JSON.stringify(k)})`), "gemini", k);
  assert.equal(p.run("guessProvider('AQTest')"), "");
  assert.equal(p.run("guessProvider('gsk_x')"), "groq");
});

test("Google's ACCESS_TOKEN_TYPE_UNSUPPORTED becomes a message a student can act on", async () => {
  const body = { error: { code: 401, message: "Request had invalid authentication credentials.", status: "UNAUTHENTICATED", details: [{ reason: "ACCESS_TOKEN_TYPE_UNSUPPORTED" }] } };
  const p = page("student", { fetch: async () => json(body, 401) });
  for (const call of ["listModels('gemini','AQ.x')", "byokChat('hi',{},{provider:'gemini',key:'AQ.x',model:'m'})"])
    await assert.rejects(p.run(call), (e) => { assert.equal(e.code, "bad_key"); assert.match(e.message, /AQ\./); assert.match(e.message, /try another provider/); assert.ok(!/ACCESS_TOKEN|OAuth/.test(e.message)); return true; });
});

test("no class standing and no leagues are left in the page", () => {
  for (const f of ["studio-server.js", "studio.src.html", "companion.html", "studio-practice.js"]) { const s = read(f); assert.ok(!/LS\.standing|standing:\(\)|Class standing|Opt-in leagues/.test(s), f); }
});

test("a student's name or work never goes to a personal AI key in a class", () => {
  const s = read("studio-server.js");
  assert.ok(!/firstPassPrompt/.test(s), "the first pass runs on the server only");
  assert.match(read("studio.src.html"), /if\(sampleOK&&!window\.CAI_BOOT\)\{[^}]*const m=\$\("#ciMsg"\)/);
  assert.match(read("studio-prompts.js"), /sampleOK&&!window\.CAI_BOOT\?`<div class="row"><button class="btn sm" data-pnote/);
});

test("the note before a key is used says the four things a student must know", () => {
  const s = read("studio-server.js"); const n = s.slice(s.indexOf('id="keynotice"'), s.indexOf('id="gaccept"'));
  for (const re of [/company sees what you type/, /Don't type names, grades or private/, /improve their products.*18 or older/, /never need a key to finish/]) assert.match(n, re);
});
