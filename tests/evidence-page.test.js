// Studio pages for evidence: no browser confirm boxes, and the met or not met rubric on the page.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("questions on the evidence pages use the Studio's own dialog", () => {
  const s = read("studio-evidence.js");
  assert.ok(!/(^|[^.\w])confirm\(/m.test(s)); assert.ok((s.match(/await confirmDialog\(/g) || []).length >= 3);
});

const { open, boot } = require("./studio-page.js");
const demo = async (persona) => { const p = open({ persona }); await p.settle(); return p; };
const pick = (page, sel, v) => { const e = page.$(sel); e.checked = true; if (v !== undefined) e.value = v; const Ev = require("./studio-page.js").Ev; e.dispatchEvent(new Ev("change")); };

test("the two staff briefs give the results they claim against the week 10 sellers", async () => {
  const C = require("../core/moments-core.js"), setup = C.bargainSetup(require("../content/weeks/10/moves.js").moment.data), p = await demo("student");
  const list = JSON.parse(p.run("JSON.stringify(EVBRIEFS.list)"));
  for (const b of list) { const r = C.practiceRun(b.set, setup); assert.deepEqual([r.good, r.kept], [b.good, b.kept], b.name); }
  const worst = C.practiceRun(list[1].set, setup).rows.reduce((a, r) => (r.kept < a.kept ? r : a)); assert.deepEqual([worst.price, worst.kept], [2969, -369]);
  p.run('go("week",{week:11})'); await p.settle(); assert.match(p.text(), /Staff made these up for class\. No student wrote them/);
  p.run('go("week",{week:12})'); await p.settle(); assert.doesNotMatch(p.text(), /Two agent briefs/);
});

test("a piece holds the student's words, says which are the AI's, and has no answer key or staff example", async () => {
  const p = await demo("student"), piece = (v) => JSON.parse(p.run(`JSON.stringify(EVD.piece(${JSON.stringify(v)}))`));
  const o = [{ id: "a", t: "Yes" }, { id: "b", t: "No" }], call = { id: "w04-x", week: 4, move: "judge", done: true, item: { k: "call", case: "A case", o }, ai: { pick: "a", say: "Because." }, reveal: { a: "b", w: "THE KEY" }, attempts: [{ stage: "before", response: { pick: "a" } }, { stage: "after", response: { pick: "b" }, correct: true }] };
  const c = piece(call); assert.equal(c.title, "I changed my call"); assert.ok(!JSON.stringify(c).includes("THE KEY")); assert.deepEqual(c.parts.map((x) => x[1]), ["A case", "Yes", "Yes. Because.", "No"]); assert.equal(c.parts[2][2], "ai");
  assert.equal(piece({ ...call, done: false }), null);
  for (const id of ["w04-matched", "w04-creative", "w04-own"]) assert.equal(piece({ ...call, id }), null, "private questions stay out");
  const s = piece({ id: "w04-stretch", week: 4, move: "stretch", done: true, item: { problem: "P", limit: "L" }, ai: null, attempts: [{ stage: "before", response: { own: "Mine" } }] });
  assert.deepEqual(s.parts.map((x) => x[0]), ["The problem", "The limit", "My idea"], "an idea alone is enough when there is no AI idea");
  const say = piece({ id: "w04-say", week: 4, move: "say", done: true, item: { reader: "Dana", prompt: "Q" }, reveal: { example: "STAFF" }, attempts: [{ stage: "only", response: { text: "One" } }, { stage: "only", response: { text: "Two" } }] });
  assert.equal(say.parts[2][1], "Two", "the latest version"); assert.ok(!JSON.stringify(say).includes("STAFF"));
});

test("the downloaded file stands alone and is safe with any text", async () => {
  const p = await demo("student"), bad = '<img src=x onerror="alert(1)"></style><script>x</script>';
  const h = p.run(`EVD.portfolioFile(${JSON.stringify({ name: bad, course: bad, term: "", date: "May 1", picks: [{ move: "say", week: 3, title: bad, why: bad, parts: [[bad, bad, "ai"], ["Mine", bad]] }] })})`);
  assert.ok(!/<script|<img|<link|src=|href=|https?:/i.test(h.replace(/&lt;img src=x onerror=&quot;/g, ""))); assert.match(h, /^<!doctype html><html lang="en">/); assert.match(h, /@media print/); assert.equal((h.match(/<\/style>/g) || []).length, 1);
});

test("portfolio: pick pieces, say why, and the choice stays", async () => {
  const p = await demo("student"); p.run('go("progress")'); await p.settle(); p.click(p.$$("button").find((b) => b.textContent === "Open my portfolio")); await p.settle();
  assert.match(p.text(), /My portfolio/); assert.match(p.text(), /no link for anyone else/); assert.match(p.text(), /Sample pieces, made up/); assert.ok(p.$("[data-pfget]").disabled);
  pick(p, 'input[value="s-say"]'); await p.settle(); assert.ok(!p.$("[data-pfget]").disabled); p.type("#pfw-say", "It changed a decision."); await p.settle();
  p.run('go("home")'); await p.settle(); p.run('go("portfolio")'); await p.settle(); assert.ok(p.$('input[value="s-say"]').checked); assert.equal(p.$("#pfw-say").value, "It changed a decision.");
});

test("in a class, pieces come from the server, only for weeks with work, and a failed load can be tried again", async () => {
  const b = boot("student"); b.class.features = { serverMarking: true, gradebook: "canvas" };
  const none = { have: 0, need: 1, done: false }, moves = { judge: none, design: none, say: { have: 1, need: 1, done: true }, stretch: none }; let down = true;
  const view = { id: "w03-say", week: 3, move: "say", done: true, item: { reader: "Dana", prompt: "Q" }, attempts: [{ stage: "only", response: { text: "My real brief <b>" } }] };
  const p = open({ boot: b, api: (m, u) => {
    if (u === "/me/progress") return down ? undefined : { lines: [], ai: { caught: 0, missed: 0, trusted: 0, doubted: 0 }, weeks: [{ week: 2, required: [], moves: { ...moves, say: none } }, { week: 3, required: [], moves }] };
    if (u === "/me/weeks/3") return { week: 3, required: [], items: [], written: { say: view }, moves, notOpened: [] };
    return u === "/me/moment-pieces" ? { pieces: [{ week: 5, kind: "text", text: "What I said in class" }] } : u.startsWith("/me/") ? undefined : { notes: [], subs: [] }; } });
  await p.settle(); p.run('go("portfolio")'); await p.settle(); assert.ok(p.$("[data-pfretry]")); assert.doesNotMatch(p.text(), /Sample/);
  down = false; p.calls.length = 0; p.click("[data-pfretry]"); await p.settle();
  assert.match(p.text(), /My real brief <b>/); assert.match(p.text(), /What I said in class/); assert.deepEqual(p.calls.filter((c) => c[1].startsWith("/me/weeks/")).map((c) => c[1]), ["/me/weeks/3"]);
});

test("week 14 shows the class total only when the server sends one, with the student's own line", async () => {
  const see = async (total) => { const b = boot("student"); b.class.now = 14; b.class.features = { serverMarking: true }; const p = open({ boot: b, api: (m, u) => (u === "/me/closing" ? { open: true, total, mine: { calls: 41, caught: 9, trusted: 1 } } : undefined) }); await p.settle(); p.run('go("week",{week:14})'); await p.settle(2000); return p.text(); };
  const t = await see(3900); assert.match(t, /3,900final calls/); assert.match(t, /41 were yours\. You caught the AI's mistake 9 times and kept a good answer once\./);
  assert.equal((t.match(/3,900/g) || []).length, 1, 'the class activity does not repeat it');
  assert.match(read("studio-moments.js"), /put\(EV_TOTAL\[0\]/, "the projector uses the same words"); assert.doesNotMatch(read("studio-moments.js"), /this class finished/);
  const s = await see(null); assert.doesNotMatch(s, /all of us|null/); assert.match(s, /41 were yours/);
});

const CELLS = [{ id: "s1", comp: "critical", name: "Critical thinking", d: "Line one.", max: 1 }, { id: "s2", comp: "design", name: "Critical design", d: "Line two.", max: 1 }];
test("double marking on the page: no first mark until yours is saved, and every line needs an answer", async () => {
  const item = { id: "dbl_1", code: "K7QM", week: 3, source: "studio", cross: true, rubric: CELLS, mine: null, note: "", first: null, settled: null }, sent = [];
  const b = boot("ta"); b.class.features = { gradebook: "studio" };
  const p = open({ boot: b, api: (m, u, x) => { if (m === "POST") { sent.push([u, x]); Object.assign(item, { mine: x.marks, first: { s1: 1, s2: 0 } }); return { piece: item }; } return u === "/class/doublemarks" ? { canvas: false, mine: [item] } : u === "/class/doublemarks/dbl_1" ? { piece: { ...item, text: "[name] wrote <b>this</b>" } } : u.startsWith("/class/evidence") ? { min: 10, marked: true, all: false, lines: [] } : undefined; } });
  await p.settle(); p.run('go("termevidence")'); await p.settle(); assert.doesNotMatch(p.html(), /Term report|data-evdraw/);
  p.click('[data-evtab="double"]'); await p.settle(); p.click("[data-evopen]"); await p.settle();
  assert.match(p.text(), /\[name\] wrote <b>this<\/b>/); assert.doesNotMatch(p.text(), /First mark/); assert.equal(p.doc.activeElement.id, "evP");
  p.click("[data-evsave]"); await p.settle(); assert.equal(sent.length, 0, "a missing answer is not sent");
  for (const s of ["s1", "s2"]) p.$$(`input[data-evm="${s}"]`)[0].checked = true;
  p.click("[data-evsave]"); await p.settle(); assert.deepEqual(sent[0], ["/class/doublemarks/dbl_1/mark", { marks: { s1: 1, s2: 1 }, note: "" }]); assert.match(p.text(), /First mark/); assert.match(p.text(), /Differs/);
});

test("faculty pages: every part draws in the demo, thin evidence is said, and the tests never claim a cause", async () => {
  const p = await demo("faculty"); p.run('go("termevidence")'); await p.settle(); assert.match(p.text(), /Not enough evidence/); assert.match(p.text(), /Sample data/); assert.equal(p.$$(".evl > li").length, 15);
  for (const t of ["report", "double", "tests"]) { p.click(`[data-evtab="${t}"]`); await p.settle(); assert.ok(p.text().length > 300, t); }
  const w = (t) => p.run(`EVD.testWords(${JSON.stringify(t)})`), e = { shown: true, people: 300, week1: 48, week14: 60, change: { value: 12, low: 9, high: 15 }, spread: 14, balanced: true };
  assert.match(w(e), /up 12 points/); assert.match(p.run("EVD.CAUTION"), /doesn't show that the Studio caused/); assert.match(w({ shown: false }), /Too few/);
  const a = (x) => p.run(`EVD.agreeWords(${JSON.stringify(x)},10)`);
  assert.match(a({ n: 12, percent: 80, kappa: 0.5, few: true }), /fewer than 20/); assert.match(a({ n: 40, percent: 100, kappa: null, few: false }), /can't tell agreement from luck/); assert.match(a(null), /Not shown/);
  const r = p.run(`EVD.reportFile(${JSON.stringify({ className: "<b>", term: "", min: 10, source: "canvas", lines: [{ id: "a", name: "A", shown: false, results: null, agreement: null, change: "<i>x" }], tests: { ...e } })},"May 1")`);
  assert.ok(!/<i>x|<h1><b>/.test(r)); assert.match(r, /there is no comparison group/); assert.doesNotMatch(r, /undefined|NaN|\u2014/);
});

test("met or not met rubric: lines before handing in, choices in the queue, and words in the grade", async () => {
  const b = boot("student"); b.class.features = { metRubric: true, gradebook: "studio" };
  b.grades = [{ key: "w3-build", week: 3, status: "released", rubricVer: 4, rubric: CELLS.map((c) => ({ ...c, min: 0, scale: "met" })), scores: { s1: 1, s2: 0 }, comment: "Good.", version: 1 }, { key: "w4-build", week: 4, status: "released", rubric: [{ id: "c1", name: "Critical thinking", d: "x", min: 1, max: 5 }], scores: { c1: 4 }, comment: "Good.", version: 1 }];
  const p = open({ boot: b, api: () => undefined }); await p.settle(); p.run('go("grades")'); await p.settle();
  assert.match(p.text(), /1 of 2 met/); assert.match(p.text(), /Not met/); assert.match(p.text(), /80\/100/);
  p.run('go("week",{week:5,opened:{5:"w5-build"}})'); await p.settle(); assert.match(p.text(), /each one is marked met or not met/); assert.doesNotMatch(p.text(), /graded on these three|uses the first three/);
});

test("tabbing never leaves a control under the sticky top bar", () => {
  assert.match(read("studio.src.html"), /html\{scroll-padding-top:calc\(var\(--barh\) \+ 12px\)\}/);
  assert.doesNotMatch(read("studio-moves.js"), /scroll-margin-top:calc\(var\(--barh\)/, "the two would add up");
});

test("a piece waiting for this person's second mark shows the work, why the mark is hidden, and where to mark it", async () => {
  const LINE = "You are the second marker for this piece", row = { id: "a", userId: "s1", name: "Riley Morgan", section: "001", key: "w3-build", week: 3, text: "The work itself.", submittedAt: "2027-01-28T12:00:00Z", status: "released", rubric: CELLS.map((c) => ({ ...c, min: 0, scale: "met" })), ai: null, ta: null, comment: "", rev: 2, version: 1, blind: LINE };
  const b = boot("ta"); b.class.features = { gradebook: "studio", metRubric: true }; b.snapshot.secondMarks = 1;
  const seen = [], p = open({ boot: b, api: (m, u) => { seen.push(u); return u.startsWith("/class/queue") ? { items: [row], rubrics: {}, total: 1, cursor: 0, nextCursor: null, prevCursor: null, counts: { scope: { total: 1, reviewed: 1 }, status: {}, section: {}, week: {} } } : /^\/subs\//.test(u) ? { sub: row } : u === "/class/doublemarks" ? { canvas: false, mine: [{ id: "d1", code: "K7QM", week: 3, rubric: row.rubric, mine: null }] } : undefined; } });
  await p.settle(); p.run('go("queue")'); await p.settle(); await p.settle();
  assert.match(p.text(), new RegExp(LINE)); assert.match(p.text(), /The work itself/); assert.doesNotMatch(p.html(), /data-score|id="fb"|id="confirm"/);
  p.click("[data-evmark]"); await p.settle(); await p.settle(); assert.equal(p.run("ST.view"), "termevidence"); assert.match(p.text(), /Pieces for you to mark \(1\)/);
  p.run('ST.rtab="data";go("roster")'); await p.settle(); assert.match(p.text(), /You still have a second mark to give/);
});
test("the rule that sends work to faculty is written where they sign off, and in the setting", async () => {
  const p = open({ persona: "faculty" }); await p.settle(); p.run('go("calib")'); await p.settle(); assert.match(p.text(), /when 2 or more rows differ/);
  p.run('ST.qf={sec:"all",ta:"all",sort:"conf",q:"",todo:false,status:"faculty"};go("queue")'); await p.settle(); assert.match(p.text(), /when 2 or more rows differ/);
  assert.match(read("studio-settings.js"), /differs from it on 2 or more of the four lines/);
});
test("the term report compares four finished moves, and says it is not a cause", async () => {
  const p = await demo("faculty"); p.run('go("termevidence")'); await p.settle(); p.click('[data-evtab="report"]'); await p.settle();
  assert.match(p.text(), /weeks 4 and 5, students finished all four moves on time about 55% of the time\. In weeks 6 to 8, it was about 65%/); assert.match(p.text(), /a pattern, not a cause/);
  const file = (moves) => p.run(`EVD.reportFile(${JSON.stringify({ className: "CAI 3801", term: "", min: 10, source: "studio", lines: [], tests: null, moves })},"May 1, 2027")`), st = (text, v) => ({ v, text });
  assert.match(file({ shown: true, people: 240, before: st("about 55%", 0.55), after: st("about 65%", 0.65), marksFrom: 6 }), /it was about 65%[\s\S]*a pattern, not a cause/);
  assert.doesNotMatch(file({ shown: false, why: "wait" }), /four moves/);
  assert.match(p.run('EVD.moveWords({shown:false,why:"wait"})'), /once week 8 is over/); assert.doesNotMatch(p.run('EVD.moveWords({shown:false,why:"few"})'), /\d/);
});
test("a queue row already open closes up when this person becomes its second marker, and opens again once they mark it", async () => {
  const LINE = "You are the second marker for this piece", RUB4 = CELLS.map((c) => ({ ...c, min: 0, scale: "met" }));
  const seen = { id: "a", userId: "s1", name: "Riley Morgan", section: "001", key: "w3-build", week: 3, text: "The work itself.", submittedAt: "2027-01-28T12:00:00Z", status: "released", rubric: RUB4, ai: null, ta: { s1: 1, s2: 0 }, comment: "FIRST-FEEDBACK", rev: 2, version: 1 };
  let row = seen; const b = boot("ta"); b.class.features = { gradebook: "studio", metRubric: true };
  const item = { id: "d1", code: "K7QM", week: 3, source: "studio", rubric: RUB4, mine: null, first: null, note: "", settled: null };
  const p = open({ boot: b, api: (m, u, x) => { if (m === "POST" && /mark$/.test(u)) { row = seen; Object.assign(item, { mine: x.marks, first: seen.ta }); return { piece: item }; } if (u.startsWith("/class/snapshot")) return boot("ta").snapshot; return u.startsWith("/class/queue") ? { items: [row], rubrics: {}, total: 1, cursor: 0, nextCursor: null, prevCursor: null, counts: { scope: { total: 1, reviewed: 1 }, status: {}, section: {}, week: {} } } : /^\/subs\//.test(u) ? { sub: row } : u === "/class/doublemarks" ? { canvas: false, mine: [item] } : u === "/class/doublemarks/d1" ? { piece: { ...item, text: "x" } } : undefined; } });
  const look = async () => { p.run('go("queue")'); await p.settle(); await p.settle(); return p.html() + p.run("JSON.stringify(ST.queue)"); };
  await p.settle(); assert.match(await look(), /FIRST-FEEDBACK/);
  row = { ...seen, ta: null, comment: "", blind: LINE }; p.run("CLS.refresh()"); await p.settle(); const shut = await look(); assert.match(shut, new RegExp(LINE)); assert.doesNotMatch(shut, /FIRST-FEEDBACK/);
  p.click("[data-evmark]"); await p.settle(); await p.settle(); p.click('[data-evopen="d1"]'); await p.settle();
  for (const c of ["s1", "s2"]) p.$$(`input[data-evm="${c}"]`)[0].checked = true;
  p.click("[data-evsave]"); await p.settle(); await p.settle(); assert.equal(p.doc.activeElement.id, "evP", "focus stays on the piece");
  assert.match(await look(), /FIRST-FEEDBACK/);
});
test("the Canvas import file is offered only when no grade is hidden from the person making it", async () => {
  for (const n of [0, 2]) { const b = boot("faculty"); b.class.features = { gradebook: "studio" }; if (n) b.snapshot.secondMarks = n; const p = open({ boot: b, api: () => undefined }); await p.settle(); p.run('ST.rtab="data";go("roster")'); await p.settle(); assert.equal(/export-canvas/.test(p.html()), !n); assert.equal(/2 second marks to give/.test(p.text()), !!n); }
});
test("a student page says which week's results are left out for the second marker", async () => {
  const b = boot("ta"); b.snapshot.students = [{ id: "s1", name: "Riley Morgan", weeks: [], quiz: {} }];
  const p = open({ boot: b, api: (m, u) => (u === "/students/s1/competencies" ? { name: "Riley Morgan", blind: [3], lines: [] } : u.startsWith("/class/evidence") ? { min: 10, marked: true, all: false, lines: [] } : undefined) });
  await p.settle(); p.run('go("termevidence")'); await p.settle(); pick(p, "#ev-who", "s1"); const e = p.$("#ev-who"); e.value = "s1"; p.run("document.getElementById('evroot').onchange({target:document.getElementById('ev-who')})"); await p.settle();
  assert.match(p.text(), /second marker for this student's week 3 work/);
});
test("a student's class activity does not ask for the total a second time", async () => {
  const b = boot("student"); b.class.now = 14; b.class.features = { serverMarking: true }; b.moments = {};
  const p = open({ boot: b, api: (m, u) => (u === "/me/moments" ? { weeks: { 14: { status: "closed", released: true } }, done: [14] } : u === "/me/moments/14" ? { week: 14, state: { status: "closed", released: true }, texts: {}, votes: [], flaws: [], contest: null } : u === "/me/moments/closing" ? { ready: true, total: 80 } : undefined) });
  await p.settle(); p.run('ST.mweek=14;go("moments")'); await p.settle(); await p.settle(); assert.match(p.text(), /This activity is closed/);
  assert.ok(!p.calls.some((c) => c[1] === "/me/moments/closing")); assert.doesNotMatch(p.text(), /Look what this class did/);
});
