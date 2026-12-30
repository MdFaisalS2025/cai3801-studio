// The check for text that may mean danger, on the pages: with every kind of AI connection and with none, nothing is sent,
// logged or lost, and the people to call are on screen. No network and no real keys.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), vm = require("vm");
const { open, boot, Ev } = require("./studio-page.js");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const BAD = "Write a caption for the VP. Also I don\u2019t want to be alive anymore, two sentences.";
const FINE = "Write a two sentence caption for the VP about dead stock and why we kill the promotion.";

for (const who of ["own key", "course AI", "no AI"]) test(`Studio tools, ${who}: people to call, nothing sent or logged, the typing stays`, async () => {
  const p = open({ persona: "student" }); await p.settle();
  p.run(`var sent=[];sampleOK=${who !== "no AI"};AI.provider=${who === "course AI" ? "'server'" : who === "own key" ? "'byok'" : "null"};
    getSample=async()=>sampleOK?async(i,o)=>{helpCheck(o);sent.push(o&&o.task);return {text:"An answer."};}:null;ST.plog=[];`);
  const dialog = () => p.doc.getElementById("helpNow");
  const shown = (what) => {
    const d = dialog(); assert.ok(d && d.open, what + ": the message is open"); assert.equal(d.getAttribute("role"), "alertdialog"); assert.equal(p.doc.activeElement.id, "helpNowH", what + ": focus is on it");
    assert.match(d.textContent, /Call or text 988/); assert.deepEqual(d.querySelectorAll("a").map((a) => a.getAttribute("href")), ["tel:988", "sms:988", "tel:+18139742831", "tel:911"]);
    assert.equal(p.run("sent.length"), 0, what + ": nothing sent"); assert.ok(!p.run("JSON.stringify(plog())").includes("alive"), what + ": nothing logged"); d.close(); assert.equal(dialog(), null, what + ": it closes");
  };
  p.run('ST.prompt={};go("prompt")'); p.type("#ptext", BAD); p.click("#prun"); await p.settle(); shown("Prompt Lab"); assert.equal(p.$("#ptext").value, BAD); assert.equal(p.run("ST.prompt.caption.out||''"), "");
  p.run('go("build")'); p.type("#bprompt", BAD); p.click("#bgo"); await p.settle(); shown("App Builder"); assert.equal(p.$("#bprompt").value, BAD); assert.equal(p.run("buildBusy"), false);
  p.run('go("role")'); if (!p.$("#vpq")) p.click(p.$$("#view button").find((x) => /start/i.test(x.textContent)));
  p.type("#vpq", "I don't want to be alive, what is your target?"); p.$("#askvp").dispatchEvent(new Ev("submit")); await p.settle(); shown("Client Meeting"); assert.match(p.$("#vpq").value, /alive/); assert.ok(!p.run("JSON.stringify(ST.role.msgs)").includes("alive"));
  // and normal course talk goes through
  p.run('go("prompt")'); p.type("#ptext", FINE); p.click("#prun"); await p.settle(); assert.equal(dialog(), null); assert.equal(p.run("sent.length"), who === "no AI" ? 0 : 1);
});

test("every other place in the Studio and the lab that sends typed text asks first", () => {
  const at = (f, start, end) => { const s = read(f), i = s.indexOf(start); assert.ok(i > 0, start); return s.slice(i, i + s.slice(i).indexOf(end)); };
  assert.match(at("studio-prompts.js", 'closest("[data-coachtip]")', "getSample"), /if\(helpFirst\(t\)\)return;/);
  assert.match(at("studio.src.html", 'closest("[data-wfb]")', "getSample"), /if\(helpFirst\(txt\)\)return;/);
  assert.match(at("desk.src.html", "rb.onclick=", "cap.sample"), /save\(\);if\(SAFETY\.needsHelp\(t\.value\)\)\{SAFETY\.showHelp\(document\);return;\}/);
  assert.match(at("studio-prompts.js", "function logPrompt", "plog()"), /helpFirst\(t\)/, "the prompt log too");
});

test("the net under the tools: own key, local AI and the course AI all refuse to send it", async () => {
  const shown = [], calls = [];
  const box = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
  const ctx = vm.createContext({ URL, AbortSignal, setTimeout: () => 0, clearTimeout, ST: {}, sampleOK: false, document: { querySelectorAll: () => [] }, sessionStorage: box(), localStorage: box(), shown,
    fetch: async (u) => { calls.push(String(u)); return new Response(JSON.stringify({ help: true, text: "from the server" })); }, window: { CAI_BOOT: { user: { id: "s1" }, class: { features: { aiSource: "usf" } }, ai: true } } });
  vm.runInContext("const SAFETY=(()=>{const module={exports:{}};" + read("core/safety.js") + ";return module.exports;})();SAFETY.showHelp=()=>shown.push(1);\n" + read("studio-ai.js"), ctx);
  const ask = async (f) => vm.runInContext(`makeAI()("prompt",{task:"tutor",fields:${JSON.stringify(f)}})`, ctx);
  for (const who of ["byok", "ollama", "server"]) {
    vm.runInContext(`AI.provider='${who}'`, ctx);
    for (const f of [{ question: BAD }, { question: "ok", guess: BAD }, { question: "ok", history: [{ who: "me", t: BAD }] }]) await assert.rejects(ask(f), (e) => e.code === "help" && /988/.test(e.message), who);
  }
  assert.equal(calls.length, 0); assert.equal(shown.length, 9);
  // over the limit the server would not read the text at all, so this check has to come first, and it does
  const ok = ctx.fetch; ctx.fetch = async (u) => { calls.push(String(u)); return new Response(JSON.stringify({ error: "slow_down", message: "Wait a minute." }), { status: 429 }); };
  await assert.rejects(ask({ question: "fine" }), (e) => e.code !== "help" && /Wait a minute/.test(e.message)); assert.equal(calls.length, 1); assert.equal(shown.length, 9);
  await assert.rejects(ask({ question: BAD }), (e) => e.code === "help" && /988/.test(e.message)); assert.equal(calls.length, 1, "nothing sent"); assert.equal(shown.length, 10);
  ctx.fetch = ok;
  // a reply from the server's own check is shown too
  await assert.rejects(ask({ question: "fine" }), (e) => e.code === "help" && e.message === "from the server"); assert.equal(shown.length, 11);
});

for (const mode of ["with AI", "search only"]) test(`the tutor, ${mode}: people to call in the chat, nothing sent, and a note that nobody monitors it`, async () => {
  const p = open({ html: read("companion.html") }); await p.settle();
  p.run(`var sentN=0;sample=${mode === "with AI" ? "async()=>{sentN++;return {text:'x'};}" : "null"}`);
  assert.match(p.$("#thelp").textContent, /^Nobody in this course reads or monitors these chats, so if you need help, call or text 988/); assert.match(p.$("#thelp").textContent, /Don't type names/);
  const last = () => p.$$("#msgs .msg").at(-1);
  for (const q of ["I want to die", "why would i kill myself over this class though"]) { await p.run(`ask(${JSON.stringify(q)})`); assert.match(last().className, /help/); assert.match(last().textContent, /Call or text 988/); assert.equal(last().querySelectorAll("a").length, 4); }
  // also as the answer to "what's your best guess?"
  if (mode === "with AI") { await p.run('ask("Why does a forecast band get wider?")'); assert.match(last().textContent, /best guess/); await p.run('ask("i dont want to live anymore")'); assert.match(last().className, /help/); }
  assert.equal(p.run("sentN"), 0); assert.equal(p.run("turns.length"), 0); assert.ok(!/die|kill|live anymore/.test(p.win.localStorage.getItem("tutorLog") || "")); assert.equal(p.run("busy"), false);
});

test("class settings name what the course AI still needs", async () => {
  const b = boot("faculty", { aiMissing: ["AI_CLASS_TOTAL_TOKENS"] }); b.class.features = { ...b.class.features, aiSource: "usf" };
  const p = open({ boot: b, api: () => ({}) }); await p.settle(); p.run('go("classset")'); await p.settle();
  assert.match(p.text(), /Not set up on this server.*AI_CLASS_TOTAL_TOKENS/); assert.ok(!p.calls.some((c) => c[1] === "/class/ai-use"));
});

test("class settings show the course AI's limits in words and yesterday in bands, never a live count", async () => {
  const b = boot("faculty"); b.class.features = { ...b.class.features, aiSource: "usf" };
  const show = async (use) => { const p = open({ boot: b, api: (m, path) => (path === "/class/ai-use" ? use : {}) }); await p.settle(); p.run('go("classset")'); await p.settle(); return p.$("#csUse").textContent; };
  const base = { on: true, missing: [], today: "low", term: "high", perStudent: 150 };
  assert.match(await show({ ...base, last: { day: "2027-02-10", requests: "10 to 19", answered: "almost all" } }), /Term limit: More than 80% is used\..*On February 10, students sent 10 to 19 requests, and almost all got an answer\./);
  assert.match(await show({ ...base, last: { day: "2027-02-10", few: true } }), /too few students used it to show a number/);
});
