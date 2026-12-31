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
  vm.runInContext("const SAFETY=(()=>{const module={exports:{}};" + read("core/safety.js") + ";return module.exports;})();\n" + read("studio-ai.js"), ctx);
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
  assert.equal((await p.run("makeAI()('hi',{task:'tutor',fields:{question:'hi'}})")).text, "from the task");
  assert.deepEqual(JSON.parse(JSON.stringify(p.calls)), [["/api/c/ai/task", { task: "tutor", fields: { question: "hi" } }]]);
});

test("course AI: a request that names no task sends nothing, and there is no way back to the open route", async () => {
  const p = page("usf", { ai: true, fetch: async () => json({ error: "not_found" }, 404) }); await p.run("detectAI()");
  await assert.rejects(p.run("makeAI()('hi')"), (e) => e.code === "no_task"); assert.equal(p.calls.length, 0);
  await assert.rejects(p.run("makeAI()('hi',{task:'tutor',fields:{}})")); assert.deepEqual(p.calls.map((c) => c[0]), ["/api/c/ai/task"]);
});

test("task and fields go only to the course AI, never to a personal key's provider", () => {
  const p = page("usf", { ai: true });
  const f = () => JSON.parse(p.run("JSON.stringify(forThis({modelTier:'quick',task:'tutor',fields:{question:'q'}}))"));
  p.run("AI.provider='server'"); assert.equal(f().task, "tutor");
  p.run("AI.provider='byok'"); assert.deepEqual(f(), { modelTier: "quick" });
});

test("every AI call on the course pages names a task the server knows, with fields it takes", async () => {
  const { TASKS } = await import("../platform/backend/classroom/ai-tasks.js"), found = new Set();
  for (const f of ["tutor-engine.js", "studio-practice.js", "studio-build.js", "studio-prompts.js", "studio.src.html", "desk.src.html"])
    for (const m of read(f).matchAll(/task:"(\w+)",fields:\{([^\n]{0,700})/g)) {
      assert.ok(TASKS[m[1]], f + " " + m[1]); found.add(m[1]);
      for (const k of Object.keys(TASKS[m[1]].fields)) if (!["code", "plan", "guess"].includes(k)) assert.ok(new RegExp("\\b" + k + ":").test(m[2]), m[1] + " sends " + k);
    }
  for (const m of read("tutor-engine.js").matchAll(/,"(quiz|check)",\{(\w+):/g)) { assert.ok(TASKS[m[1]].fields[m[2]]); found.add(m[1]); }
  assert.deepEqual([...found].sort(), Object.keys(TASKS).sort());
});

test("the course text for the server has every week and no answers", () => {
  const { course } = require("../build-ai-course.js"), C = course();
  assert.equal(C.weeks.length, 14); assert.ok(Object.keys(C.parts).length > 200); assert.ok(C.prompts.length && C.facts.length && C.projects.length);
  const names = new Set(); JSON.parse(JSON.stringify({ ...C, projects: C.projects.map((p) => ({ ...p, data: null })), parts: Object.values(C.parts) }), function (k, v) { names.add(k); return v; });
  for (const k of ["tests", "expect", "example", "answerKey", "allowed", "why", "a"]) assert.ok(!names.has(k), k);
});

test("course AI down (503): the tools go back to what they show without AI", async () => {
  const p = page("usf", { ai: true, fetch: async () => json({ error: "no_ai" }, 503) }); await p.run("detectAI()");
  const ask = "makeAI()('hi',{task:'general',fields:{question:'hi'}})";
  await assert.rejects(p.run(ask), (e) => e.code === "no_ai");
  await p.run("detectAI()"); assert.equal(p.run("AI.provider"), null);
  // busy or slow: only this request falls back
  const b = page("usf", { ai: true, fetch: async () => json({ error: "ai_busy", message: "The course AI is busy." }, 503) }); await b.run("detectAI()");
  await assert.rejects(b.run(ask), (e) => e.code === "ai_busy" && /busy/.test(e.message)); await b.run("detectAI()"); assert.equal(b.run("AI.provider"), "server");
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
