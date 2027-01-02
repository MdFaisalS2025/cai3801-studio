// Every practice item and Prompt Library template is well formed. Run: node --test tests/
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const { pageJs, WEEKS } = require("../build-weeks.js");
const { MEASURED, packReplyAt, mistakes, ledger } = require("../core/item-mark.js");
const { isCompetency } = require("../core/competencies.js");
const src = fs.readFileSync(path.join(__dirname, "..", "studio-lessons.js"), "utf8");
const weekData = pageJs(WEEKS);
// only the data and plain functions: stop before the event listeners and tool wrappers
const dataPart = src.split("/* the tools say which week they belong to")[0];
const box = { MARK: require("../core/item-mark.js"), PROMPT_TASKS: [{ id: "caption", week: 7 }, { id: "forecast", week: 6 }, { id: "reply", week: 12 }], TRAINERS: [{ id: "reconcile", week: 4 }, { id: "forecast", week: 6 }, { id: "whatif", week: 7 }, { id: "make", week: 4 }], PERSONAS: { student: { nav: [["home"], ["myprompts"]] } } };
vm.createContext(box);
vm.runInContext(weekData + "\n" + dataPart + "\nthis.LSETS=LSETS;this.PROMPT_LIBRARY=PROMPT_LIBRARY;this.TOOL_WEEK=TOOL_WEEK;this.MISSIONS=MISSIONS;", box);
const { LSETS, PROMPT_LIBRARY, MISSIONS } = box;
const PARTS = ["task", "context", "refs", "format", "rules"];

test("every week 1 to 14 has a practice set of 5 to 11 items", () => {
  for (let w = 1; w <= 14; w++) {
    assert.ok(LSETS[w], "week " + w);
    assert.ok(LSETS[w].length >= 5 && LSETS[w].length <= 11, `week ${w} has ${LSETS[w].length}`);
  }
});

test("every item is well formed", () => {
  for (const [w, set] of Object.entries(LSETS)) set.forEach((it, i) => {
    const at = `week ${w} item ${i + 1} (${it.k})`;
    assert.ok(isCompetency(it.comp), at + ": unknown competency " + it.comp);
    assert.equal(it.measured, MEASURED.includes(it.k), at + ": measured");
    if (it.k !== "prompt") assert.ok(typeof it.w === "string" && it.w.length > 10, at + ": needs a why");
    if (it.k === "mcq") { assert.ok(it.o.length >= 2 && Number.isInteger(it.a) && it.a < it.o.length, at); }
    else if (it.k === "multi") { assert.ok(it.a.length >= 1 && it.a.every((j) => j < it.o.length) && new Set(it.a).size === it.a.length, at); }
    else if (it.k === "blank") { assert.equal(it.q.split("___").length, 2, at + ": one blank"); assert.ok(it.n ? Number.isFinite(it.n.v) && it.n.tol >= 0 : it.a.length >= 1, at); }
    else if (it.k === "match") { assert.ok(it.pairs.length >= 3); assert.equal(new Set(it.pairs.map((p) => p[1])).size, it.pairs.length, at + ": right side must be unique"); }
    else if (it.k === "order") { assert.ok(it.steps.length >= 3 && new Set(it.steps).size === it.steps.length, at); }
    else if (it.k === "spot") { const btn = it.parts.filter(Array.isArray); assert.ok(btn.length >= 2, at + ": at least two choices"); assert.equal(btn.filter((p) => p[1] === true).length, 1, at + ": exactly one error"); }
    else if (it.k === "call") { assert.ok(it.case && it.o.length >= 2 && it.a < it.o.length && it.ai && it.ai.pick < it.o.length && it.ai.say, at); }
    else if (it.k === "teach") { const p = it.parts.filter(Array.isArray); assert.ok(p.length >= 3, at); assert.equal(p.filter((x) => x[1] === true).length, 1, at + ": exactly one wrong sentence"); assert.ok(it.fix && it.fix.length > 30, at + ": needs the correction"); }
    else if (it.k === "prompt") { assert.ok(it.need.length >= 2 && it.need.every((d) => PARTS.includes(d)), at); if (it.tool) assert.ok(["prompt", "build"].includes(it.tool.v), at); }
    else if (it.k === "pack") { assert.ok(it.sources.length >= 4 && it.stress.o.length === it.stress.why.length && it.stress.a < it.stress.o.length && it.debrief, at); }
    else if (it.k === "eval") { assert.ok(it.cases.length === 8 && it.cases.every((c) => c.length === 5) && it.debrief && it.say && it.next, at); for (const c of [it.pick, it.fix]) assert.ok(c.o.length === c.why.length && c.a < c.o.length, at); }
    else if (it.k === "ledger") { assert.ok(it.setups.length === 3 && it.debrief && it.say && it.next && it.pick.o.length === it.pick.why.length, at); }
    else assert.fail(at + ": unknown kind");
    if (it.no) { assert.equal(it.no.length, it.o.length, at + ": one note per option"); it.no.forEach((x, j) => assert.equal(!x, j === it.a, at + `: note for option ${j}`)); }
  });
});

// Activities built from the curriculum gap analysis (COURSE-DESIGN.md): an objective, evidence, a worked number,
// the tempting wrong answer and a TA debrief, with an answer key that agrees with the evidence table.
const money = (c) => Number(String(c).replace(/[$,]/g, ""));
const ACTIVITIES = Object.entries(LSETS).flatMap(([w, set]) => set.map((it, i) => ({ w: +w, i, it }))).filter((x) => x.it.obj);

test("item ids are unique and never reuse an activity id", () => {
  const ids = Object.values(LSETS).flat().filter((it) => it.id).map((it) => it.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) assert.ok(!/^w\d+-(read|practice|build|lab|reflect)$/.test(id), id);
});

test("every gap-analysis activity has an objective, evidence, a worked number, the tempting answer and a TA debrief", () => {
  assert.ok(ACTIVITIES.length >= 1);
  for (const { w, it } of ACTIVITIES) {
    const at = `week ${w} ${it.id}`;
    assert.ok(it.id, at + ": needs an id");
    assert.ok(it.obj.length > 40, at + ": objective");
    const t = it.table;
    assert.ok(t && t.cap && /synthetic/i.test(t.cap), at + ": synthetic figures are labeled");
    assert.ok(t.rows.length >= 2 && t.rows.every((r) => r.length === t.head.length), at + ": table shape");
    assert.equal(it.calc.q.split("___").length, 2, at + ": one blank");
    assert.ok(Number.isFinite(it.calc.n.v) && it.calc.n.tol > 0 && it.calc.w.length > 20, at + ": calc");
    assert.ok(it.trap && it.trap.length > 120, at + ": explains the plausible wrong answer");
    assert.ok(it.ai.pick !== it.a, at + ": the AI argues for the tempting answer");
    const d = it.debrief;
    assert.ok(d && d.look.length > 40 && d.errors.length >= 2, at + ": debrief");
    assert.ok(d.ask.length >= 2 && d.ask.length <= 3, at + ": 2 or 3 discussion questions");
  }
});

test("Hold back a year: the answer key agrees with the evidence table", () => {
  const it = LSETS[8].find((x) => x.id === "w08-holdout");
  assert.ok(it, "the Week 8 activity exists");
  assert.equal(LSETS[8][6].k, "teach");
  const row = (re) => it.table.rows.find((r) => re.test(r[0]));
  const naive = row(/naive/i), A = row(/Model A/), B = row(/Model B/);
  const fit = (r) => money(r[1]), held = (r) => money(r[2]);
  // B looks best on the months it learned from and worst on the held-back year
  assert.ok(fit(B) < fit(A) && fit(B) < fit(naive));
  assert.ok(held(B) > held(naive) && held(A) < held(naive));
  // the worked number is B's held-back ratio to the naive guess, and A's ratio is quoted correctly
  assert.ok(Math.abs(held(B) / held(naive) - it.calc.n.v) <= it.calc.n.tol);
  assert.match(it.calc.w, new RegExp((held(A) / held(naive)).toFixed(2)));
  // "about 12 times" in the case and the AI's claim matches the table
  assert.equal(Math.round(fit(A) / fit(B)), 12);
  // the right option is Model A, the AI and the trap argue for Model B
  assert.match(it.o[it.a], /^Model A/);
  assert.match(it.o[it.ai.pick], /^Model B/);
});

test("the retry exercise recovers the existing draft after an unconfirmed write", () => {
  const activity = LSETS[10].find((x) => x.id === "w10-confirm-before-retry");
  assert.ok(activity);
  assert.equal(activity.table.rows.find(([step]) => step === "Look up RUN-014")[1], "One matching draft found");
  assert.equal(activity.calc.n.v, 2);
  assert.match(activity.o[activity.a], /Verify the existing draft/);
  // a counting question must not show the default hints, which are about dividing
  assert.ok(activity.calc.hint && activity.calc.miss && !/divid/i.test(activity.calc.hint + activity.calc.miss));
  assert.match(activity.o[activity.ai.pick], /Create a fresh draft/);
});


test("every kind of exercise is used", () => {
  const kinds = new Set(Object.values(LSETS).flat().map((it) => it.k));
  for (const k of ["mcq", "multi", "blank", "match", "order", "spot", "call", "prompt", "teach"]) assert.ok(kinds.has(k), k);
});

test("every week has a brief and one \"Dot got it wrong\" item", () => {
  for (let w = 1; w <= 14; w++) {
    assert.ok(MISSIONS[w] && MISSIONS[w].msg.length > 40 && MISSIONS[w].task.length > 20, "brief for week " + w);
    assert.equal(LSETS[w].filter((it) => it.k === "teach").length, 1, "teach item in week " + w);
  }
});

test("templates have the parts a business prompt needs, and point at real weeks and tools", () => {
  const ids = new Set();
  for (const t of PROMPT_LIBRARY) {
    assert.ok(!ids.has(t.id)); ids.add(t.id);
    assert.ok(t.week >= 1 && t.week <= 14 && t.title && t.text.length > 60, t.id);
    if (t.tool) assert.ok(["prompt", "build"].includes(t.tool.v), t.id);
  }
});

test("tools are moved to the week that teaches them", () => {
  assert.equal(box.PROMPT_TASKS.find((t) => t.id === "caption").week, 5);
  assert.equal(box.PROMPT_TASKS.find((t) => t.id === "forecast").week, 8);
  assert.equal(box.PROMPT_TASKS.find((t) => t.id === "reply").week, 12);
  assert.deepEqual(box.TRAINERS.map((t) => [t.id, t.week]), [["reconcile", 5], ["forecast", 8], ["whatif", 9], ["make", 10]]);
  assert.deepEqual(JSON.parse(JSON.stringify(PROMPT_LIBRARY.map((t) => [t.id, t.week]))), [["t-caption", 5], ["t-grounded", 6], ["t-system", 3], ["t-forecast", 8], ["t-test", 9], ["t-headlines", 14], ["t-make", 10], ["t-rulebook", 12], ["t-tests", 11], ["t-app", 12]]);
  assert.deepEqual(box.PERSONAS.student.nav.map((n) => n[0]), ["home", "library", "myprompts"]);
});

test("no em dashes in the content", () => {
  assert.ok(!/—/.test(src + weekData));
});

// The professor's four topics, and three skills in every week's lesson, assignment and rubric.
const { WEEK_SKILLS, weekRubric } = require("../core/week-skills.js");
const CORE3 = ["critical", "design", "communication"];
const lesson = (w) => WEEKS[w - 1].lesson;

test("the four named pillars are subchapters in weeks 3, 6, 10 and 11", () => {
  const topics = { 3: ["Prompt Engineering for Business", "2d"], 6: ["Context Engineering for Business", "2f"], 10: ["Agentic AI for Business", "7a"], 11: ["Tokonomics for Business", "6e"] };
  const comp = fs.readFileSync(path.join(__dirname, "..", "companion.html"), "utf8");
  for (const [w, [title, id]] of Object.entries(topics)) {
    assert.ok(lesson(w).read.id === id, "week " + w + " opens its topic reading");
    assert.ok(comp.includes(`h:"${w}.1 · ${title}"`), "week " + w + " has a dedicated numbered subchapter");
    assert.ok(comp.includes(`"${id}":{t:"${title}`), id);
  }
});

test("every week has the course skills in its lesson, assignment and rubric, with a marked item for each graded skill", () => {
  for (let w = 1; w <= 14; w++) {
    const tags = lesson(w).comps;
    for (const k of CORE3) {
      assert.ok(tags.includes(k), `week ${w} is tagged ${k}`);
      assert.ok(LSETS[w].some((it) => it.comp === k && it.measured), `week ${w} practice has a marked ${k} item`);
    }
    assert.ok(WEEK_SKILLS[w].length === 3 && WEEK_SKILLS[w].every((t) => t.length > 30), "week " + w);
    assert.deepEqual(weekRubric(w).map((c) => [c.comp, c.max]), CORE3.map((k) => [k, 5]));
  }
});

test("the Tokonomics answers follow from the practice prices", () => {
  const run = (i, o) => (i * 0.8 + o * 3.2) / 1e6;
  const [perRun, perUsable] = LSETS[11].filter((it) => it.k === "blank" && it.n);
  assert.ok(Math.abs(run(3000, 600) - perRun.n.v) < 1e-9);
  assert.ok(Math.abs(run(12000, 1000) / 0.8 - perUsable.n.v) < 1e-9);
  assert.equal((run(3000, 600) / 0.78).toFixed(4), "0.0055");
  assert.equal(Math.round(run(12000, 1000) * 5000), 64);
  assert.equal(Math.round(run(3000, 600) * 5000), 22);
});

test("every reading can be opened by its link and earns reading minutes", () => {
  const comp = fs.readFileSync(path.join(__dirname, "..", "companion.html"), "utf8");
  const events = fs.readFileSync(path.join(__dirname, "..", "platform", "backend", "classroom", "events.js"), "utf8");
  const units = comp.slice(comp.indexOf("const UNITS=["), comp.indexOf("const R={"));
  const ids = [...units.matchAll(/r:\[([^\]]*)\]/g)].flatMap((m) => JSON.parse(`[${m[1]}]`));
  const link = new RegExp(comp.match(/const m=\/(\^#r-.*?\$)\/\.exec/)[1]);
  const read = new RegExp(events.match(/READING = \/(\^r-.*?\$)\//)[1]);
  assert.ok(ids.includes("2f") && ids.includes("6e"));
  for (const id of ids) { assert.match("#r-" + id, link); assert.match("r-" + id, read); }
});

// The context pack: a prepared reply for every possible choice, and one way to finish.
test("the context pack answers every choice of sources and accepts only the clean pack", () => {
  const it = LSETS[6].find((x) => x.id === "w06-context-pack");
  const n = it.sources.length, good = [];
  for (let m = 1; m < 1 << n; m++) {
    const sel = [...Array(n).keys()].filter((i) => m & (1 << i));
    const rep = packReplyAt(it, sel);
    assert.ok(rep && rep.say && rep.fb, "reply for " + sel);
    if (rep.ok) good.push(sel.join());
    // 30% is only ever quoted when the replaced policy is in the pack
    if (/30%/.test(rep.say)) assert.ok(sel.includes(1), "30% needs version 1: " + sel);
    // without the policy in force, the right cap never appears as a sourced answer
    if (!sel.includes(3)) assert.doesNotMatch(rep.say, /^20%/);
  }
  assert.deepEqual(good, [[...it.best].join()]);
  assert.match(it.stress.o[it.stress.a], /ask Finance/);
});

test("the ZIP join exercise and the final project's join question add up", () => {
  const it = LSETS[6].find((x) => x.id === "w06-zip-join");
  const before = it.table.rows.reduce((a, r) => a + money(r[1]), 0);
  const after = it.table.rows.reduce((a, r) => a + money(r[1]) * +r[2], 0);
  assert.equal(before, 5000);
  assert.equal(after, it.calc.n.v);
  assert.equal(2431880 - 2297201, 134679);
});

test("the agent test: the key follows the policy, and equal scores hide different mistakes", () => {
  const it = LSETS[11].find((x) => x.id === "w11-approval-tests");
  for (const [kind, text, who] of it.cases) {
    const amount = money(/\$[\d,]+/.exec(text)[0]);
    const needsBuyer = amount > 5000 || /new supplier/.test(text) || kind === "Not in the policy";
    assert.equal(who, needsBuyer ? 1 : 0, text);
  }
  const a = mistakes(it, 3), b = mistakes(it, 4);
  assert.deepEqual([a.missed, a.extra, b.missed, b.extra], [2, 0, 0, 2]);
  const missed = it.cases.filter((c) => c[2] === 1 && c[3] === 0);
  assert.equal(missed.reduce((s, c) => s + money(/\$[\d,]+/.exec(c[1])[0]), 0), 9800);
  assert.ok(missed.every((c) => /Note:/.test(c[1])), "A's misses share one cause");
  assert.match(it.pick.o[it.pick.a], /^Version B/);
});

test("the cost ledger adds up, and only the recommended setup clears the floor", () => {
  const it = LSETS[11].find((x) => x.id === "w11-cost-ledger");
  const x = it.setups.map((s) => ledger(it, s, it.min, it.vol));
  assert.deepEqual([...it.setups.map((s) => s.pass >= it.floor)], [false, true, false]);
  assert.deepEqual([...x.map((r) => r.per.toFixed(2))], ["0.73", "0.56", "0.66"]);
  assert.equal(it.pick.a, it.ask);
  assert.ok(x.every((r) => r.check > 50 * r.model), "checking is nearly all of the bill");
  // the token counts are the context pack sources
  const src3 = LSETS[6].find((y) => y.id === "w06-context-pack").sources.map((s) => s.tok);
  assert.deepEqual([...it.setups.map((s) => s.tin)], [src3.reduce((a, b) => a + b, 0), src3[3] + src3[4], src3[3]]);
});

test("the portfolio pulls from exercises that exist", () => {
  const from = [...src.matchAll(/\["(w(\d\d)-[a-z-]+)","(?:Context pack|Cost estimate|Agent test)"\]/g)];
  assert.equal(from.length, 3);
  for (const [, id, w] of from) assert.ok(LSETS[+w].some((x) => x.id === id), id);
  assert.match(MISSIONS[14].steps.join(" "), /evidence portfolio/);
});

test("the weeks follow the course guide, and each week opens its own unit's readings", () => {
  const comp = fs.readFileSync(path.join(__dirname, "..", "companion.html"), "utf8");
  const units = new Function(comp.slice(comp.indexOf("const UNITS=["), comp.indexOf("const R={")) + ";return UNITS")();
  assert.equal(units.length, 14);
  const titles = [/Introduction/, /How Generative AI/, /Prompting/, /Setup/, /Descriptive/, /Context/, /Diagnostic/, /Predictive/, /Prescriptive/, /Agents/, /Cost/, /Governance/, /Capstone/, /Executive/];
  const all = [];
  titles.forEach((re, i) => {
    const w = i + 1, wk = WEEKS[i], ids = units[i].sessions.flatMap((s) => s.r);
    assert.match(wk.topic, re);
    assert.ok(wk.topic === units[i].t, "the schedule and the readings use the same title");
    assert.ok(!units[i].pending, "no missing topics in week " + w);
    const { id, n, more } = wk.lesson.read;
    assert.equal(n, w + ".1");
    assert.equal(ids[0], id);
    const shared = (more || []).filter((r) => !ids.includes(r)); // a reading whose own week is another one
    assert.deepEqual([id, ...(more || [])].filter((r) => !shared.includes(r)).sort(), [...ids].sort());
    for (const r of shared) assert.ok(units.some((u) => u.n !== w && u.sessions.some((s) => s.r.includes(r))), r);
    all.push(id);
  });
  assert.equal(new Set(all).size, all.length, "each reading is in one week");
});

test("new number exercises have the right answers", () => {
  const find = (w, re) => LSETS[w].find((x) => re.test(x.q || x.case || ""));
  assert.ok(Math.abs((4000 * 0.8 + 500 * 3.2) / 1e6 - find(2, /4,000 tokens/).n.v) < 1e-9);
  assert.equal((200 / 1200 * 100).toFixed(1), String(find(6, /Finance divides/).n.v));
  assert.equal(200 - 160, find(9, /4,000 customers/).n.v);
  assert.equal((200 - 160) * 30, LSETS[9].find((x) => x.id === "w09-campaign-control").calc.n.v);
  assert.equal((50 * 30 - 1000) / 1000 * 100, find(11, /50 hours/).n.v);
  // both groups improve while the total falls
  const m = LSETS[7].find((x) => x.id === "w07-margin-reversal").table.rows.map((r) => r.slice(1).map((v) => parseFloat(v.replace(/[$,]/g, ""))));
  assert.ok(m[0][3] > m[0][1] && m[1][3] > m[1][1] && m[2][3] < m[2][1]);
  for (const k of [0, 2]) {
    assert.equal(m[0][k] + m[1][k], m[2][k]);
    assert.ok(Math.abs((m[0][k] * m[0][k + 1] + m[1][k] * m[1][k + 1]) / m[2][k] - m[2][k + 1]) < 1e-9);
  }
});

// Saved answers: Fall 2026 order, then Spring 2027 order, then item ids.
const mig = {}; vm.createContext(mig);
vm.runInContext(weekData + "\n" + src.slice(src.indexOf("const LS_ORDER="), src.indexOf("/* about 10 minutes for up to 8 items")) + ";this.run=lsMigrate;this.key=lsNewKey;this.KEPT=LS_KEPT;this.MOVED=LS_MOVED;", mig);
const plain = (x) => JSON.parse(JSON.stringify(x));
const all = Object.values(LSETS).flat(), withPlace = all.filter((it) => it.was);

test("answers saved by place reach their item, for every item, and the old field stays", () => {
  const lstate = Object.fromEntries(withPlace.flatMap((it, n) => [[it.was, { tries: 1, pick: n }], ["r:" + it.was, { tries: 2, pick: n }]]));
  const st = { order: "2027", lstate: plain(lstate), lreview: withPlace.map((it) => it.was) };
  assert.equal(mig.run(st, []), true);
  withPlace.forEach((it, n) => { assert.deepEqual(plain(st.lwork[it.id]), { tries: 1, pick: n, v: 1 }); assert.deepEqual(plain(st.lwork["r:" + it.id]), { tries: 2, pick: n, v: 1 }); });
  assert.equal(Object.keys(st.lwork).length, withPlace.length * 2);
  assert.deepEqual(plain(st.lrev), withPlace.map((it) => it.id));
  assert.deepEqual(st.lstate, lstate);
  assert.equal(withPlace.length, 133);
});

test("answers from the Fall 2026 order take both steps, and running it again changes nothing", () => {
  const old = Object.fromEntries([...mig.KEPT.map((k) => [k, k]), ...Object.entries(mig.MOVED)]);
  const st = { lstate: Object.fromEntries(Object.keys(old).map((k) => [k, { tries: 1, from: k }])), lreview: ["4:7", "9:2"] };
  st.lstate["8:4"] = { tries: 1, from: "gone" };
  mig.run(st, [6]);// the instructor's own question is not counted here: that setting belongs to the new order
  for (const [from, to] of Object.entries(old)) { const it = withPlace.find((x) => x.was === to); assert.ok(it, to); assert.equal(st.lwork[it.id].from, from); }
  assert.equal(Object.keys(st.lwork).length, Object.keys(old).length, "no two questions land in one place, and dropped ones are gone");
  assert.equal(mig.key("3:7"), "6:0"); assert.ok(LSETS[6][0].id === "w06-context-pack" && LSETS[6][0].was === "6:0");
  assert.deepEqual(plain(st.lrev), [withPlace.find((x) => x.was === "6:3").id]);
  const once = JSON.stringify(st);
  assert.equal(mig.run(st, []), false); assert.equal(JSON.stringify(st), once);
});

test("an instructor's own question at the top of a set doesn't shift the other answers", () => {
  const st = { order: "2027", lstate: { "7:0": { tries: 1, q: "own" }, "7:1": { tries: 1, q: "first" }, "8:1": { tries: 1, q: "second" } }, lreview: ["7:0", "7:2"] };
  mig.run(st, [7]);
  assert.equal(st.lwork["w07-own"].q, "own");
  assert.equal(st.lwork[LSETS[7][0].id].q, "first");
  assert.equal(st.lwork[LSETS[8][1].id].q, "second");
  assert.deepEqual(plain(st.lrev), ["w07-own", LSETS[7][1].id]);
  mig.run(st, []);
  assert.equal(st.lwork["w07-own"].q, "own", "the choice is remembered when the setting changes");
});

test("the newest answer wins between the two versions, and a cleared review item stays cleared", () => {
  const it = LSETS[1][0], st = { order: "2027", lstate: { [it.was]: { tries: 1, pick: 0 } }, lreview: [it.was] };
  mig.run(st, []);
  st.lwork[it.id].tries = 2; st.lrev = [];
  mig.run(st, []); assert.equal(st.lwork[it.id].tries, 2); assert.equal(st.lrev.length, 0);
  st.lstate[it.was] = { tries: 3, pick: 1 };
  assert.equal(mig.run(st, []), true); assert.equal(st.lwork[it.id].pick, 1);
  assert.equal(mig.run(null, []), false);
});

/* From Azeem's reading checks (pull request 21): the guide is the source, so a swapped or missing reading fails. */
const guideReadings = () => Object.fromEntries(fs.readFileSync(path.join(__dirname, "..", "CONTENT-GUIDE.md"), "utf8").split(/\r?\n/).map((l) => /^\| (\d+) \|/.exec(l) && [+l.split("|")[1], [...new Set([...l.matchAll(/\b(\d[a-z]) [A-Z]/g)].map((m) => m[1]))].sort()]).filter(Boolean));
const unitsOf = () => { const c = fs.readFileSync(path.join(__dirname, "..", "companion.html"), "utf8"); return new Function(c.slice(c.indexOf("const UNITS=["), c.indexOf("const R={")) + ";return UNITS")(); };
const offGuide = (units, guide) => units.flatMap((u, i) => { const has = u.sessions.flatMap((s) => s.r || []), want = guide[i + 1] || []; return want.filter((id) => !has.includes(id)).map((id) => `week ${i + 1} needs ${id}`); });
test("every reading the course guide names is in that week, and a swapped one is caught", () => {
  const guide = guideReadings(), units = unitsOf(); assert.equal(Object.keys(guide).length, 14); assert.ok(Object.values(guide).flat().length > 20);
  assert.deepEqual(offGuide(units, guide), []);
  const a = units[0].sessions[0].r, b = units[1].sessions[0].r; [a[0], b[0]] = [b[0], a[0]];
  assert.equal(offGuide(units, guide).length, 2);
});
test("a practice step marked done says how many answers are recorded", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "studio.src.html"), "utf8"), fn = /function partDone\(w\)\{.*\}/.exec(src)[0];
  const say = (p) => new Function("LSETS", "lsProgress", fn + ";return partDone(1)")({ 1: [1] }, () => p);
  assert.equal(say({ n: 11, done: 3 }), ", 3 of 11 answers recorded"); assert.equal(say({ n: 11, done: 11 }), ""); assert.equal(say({ n: 0, done: 0 }), "");
  assert.equal((src.match(/partDone\(/g) || []).length, 3);
});
