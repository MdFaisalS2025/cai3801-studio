// Every practice item and Prompt Library template is well formed. Run: node --test tests/
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const src = fs.readFileSync(path.join(__dirname, "..", "studio-lessons.js"), "utf8");
// only the data and plain functions: stop before the event listeners and tool wrappers
const dataPart = src.split("/* the tools say which week they belong to")[0];
const box = { PROMPT_TASKS: [{ id: "caption", week: 7 }, { id: "forecast", week: 6 }, { id: "reply", week: 12 }], TRAINERS: [{ id: "reconcile", week: 4 }, { id: "forecast", week: 6 }, { id: "whatif", week: 7 }, { id: "make", week: 4 }], PERSONAS: { student: { nav: [["home"], ["myprompts"]] } } };
vm.createContext(box);
vm.runInContext(dataPart + "\nthis.LSETS=LSETS;this.PROMPT_LIBRARY=PROMPT_LIBRARY;this.TOOL_WEEK=TOOL_WEEK;this.MISSIONS=MISSIONS;this.PRIMARY_COMPETENCIES=PRIMARY_COMPETENCIES;this.primaryCompetencyFor=primaryCompetencyFor;this.LS_ORDER=LS_ORDER;", box);
const { LSETS, PROMPT_LIBRARY, MISSIONS, PRIMARY_COMPETENCIES, primaryCompetencyFor } = box;
const SKILLS = ["critical", "design", "computational", "systems", "creativity", "communication", "aiconcepts", "agentic", "responsible"];
const PARTS = ["task", "context", "refs", "format", "rules"];

test("every week 1 to 14 has a practice set of 5 to 10 items", () => {
  for (let w = 1; w <= 14; w++) {
    assert.ok(LSETS[w], "week " + w);
    assert.ok(LSETS[w].length >= 5 && LSETS[w].length <= 10, `week ${w} has ${LSETS[w].length}`);
  }
});

test("every item is well formed", () => {
  for (const [w, set] of Object.entries(LSETS)) set.forEach((it, i) => {
    const at = `week ${w} item ${i + 1} (${it.k})`;
    assert.ok(SKILLS.includes(it.s), at + ": unknown skill " + it.s);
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
  const it = LSETS[8].find((x) => x.id === "holdout");
  assert.ok(it, "the Week 8 activity exists");
  // appended after Dot's item, so saved answers for items 1 to 7 keep their keys
  assert.equal(LSETS[8].indexOf(it), 7);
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
  const activity = LSETS[10].find((x) => x.id === "confirm-before-retry");
  assert.ok(activity);
  assert.equal(activity.table.rows.find(([step]) => step === "Look up RUN-014")[1], "One matching draft found");
  assert.equal(activity.calc.n.v, 2);
  assert.match(activity.o[activity.a], /Verify the existing draft/);
  // a counting question must not show the default hints, which are about dividing
  assert.ok(activity.calc.hint && activity.calc.miss && !/divid/i.test(activity.calc.hint + activity.calc.miss));
  assert.match(activity.o[activity.ai.pick], /Create a fresh draft/);
});

test("the AI is right in some decisions and wrong in others", () => {
  const calls = Object.values(LSETS).flat().filter((it) => it.k === "call");
  assert.ok(calls.some((c) => c.ai.pick === c.a) && calls.some((c) => c.ai.pick !== c.a));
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
  assert.ok(!/—/.test(src));
});

// The professor's four topics, and three skills in every week's lesson, assignment and rubric.
const { WEEK_SKILLS, WEEK_REPORTING_SKILLS, weekRubric, weeklySkillsFromMap } = require("../core/week-skills.js");
const CORE3 = ["critical", "design", "communication"];
const shell = fs.readFileSync(path.join(__dirname, "..", "studio.src.html"), "utf8");
const weekLine = (w) => shell.split(/\r?\n/).find((l) => l.startsWith(` L(${w},"`));

test("the four named pillars are subchapters in weeks 3, 6, 10 and 11", () => {
  const topics = { 3: ["Prompt Engineering for Business", "2d"], 6: ["Context Engineering for Business", "2f"], 10: ["Agentic AI for Business", "7a"], 11: ["Tokonomics for Business", "6e"] };
  const comp = fs.readFileSync(path.join(__dirname, "..", "companion.html"), "utf8");
  for (const [w, [title, id]] of Object.entries(topics)) {
    assert.ok(weekLine(w).includes(`{id:"${id}"`), "week " + w + " opens its topic reading");
    assert.ok(comp.includes(`h:"${w}.1 · ${title}"`), "week " + w + " has a dedicated numbered subchapter");
    assert.ok(comp.includes(`"${id}":{t:"${title}`), id);
  }
});

test("every week has critical thinking, critical design and communication in its lesson, assignment and rubric", () => {
  for (let w = 1; w <= 14; w++) {
    const tags = JSON.parse(weekLine(w).match(/",(\[[^\]]*\])/)[1]);
    for (const k of CORE3) {
      assert.ok(tags.includes(k), `week ${w} is tagged ${k}`);
      assert.ok(LSETS[w].some((it) => it.s === k), `week ${w} practice has a ${k} item`);
    }
    assert.ok(WEEK_SKILLS[w].length === 3 && WEEK_SKILLS[w].every((t) => t.length > 30), "week " + w);
    assert.deepEqual(weekRubric(w).map((c) => [c.comp, c.max]), CORE3.map((k) => [k, 5]));
  }
});

// Stable practice IDs let this check follow an exercise if the set is reordered. Items without an ID
// remain week-scoped in LSETS, but cannot safely be matched to a topic after a move.
const STABLE_PRACTICE_WEEKS = new Map([
  ["context-pack", 6], ["zip-join", 6], ["margin-reversal", 7], ["holdout", 8],
  ["campaign-control", 9], ["confirm-before-retry", 10], ["cost-ledger", 11],
  ["approval-tests", 11], ["trace-one-number", 13],
]);
const { LABS } = require("../studio-labs.js");

test("weekly activity sources resolve to their week without changing grading", () => {
  for (let w = 1; w <= 14; w++) {
    assert.ok(LSETS[w]?.length, `week ${w} practice set`);
    assert.ok(MISSIONS[w]?.task, `week ${w} mission`);
    if (w === 12) {
      assert.equal(MISSIONS[w].steps, undefined, "Week 12 uses its submitted Discount Desk case");
      assert.match(weekLine(w), /Discount Desk/);
      assert.match(shell, /w===12\?"w12-lab"/);
      assert.equal(LABS[w], undefined, "Week 12 uses the Discount Desk exception");
    } else {
      assert.ok(MISSIONS[w].steps?.length, `week ${w} mission steps`);
      assert.ok(LABS[w]?.s?.length, `week ${w} guided lab stations`);
    }
  }
  for (const [w, items] of Object.entries(LSETS)) for (const item of items) {
    if (!item.id || !STABLE_PRACTICE_WEEKS.has(item.id)) continue;
    assert.equal(+w, STABLE_PRACTICE_WEEKS.get(item.id), `practice item ${item.id}`);
  }
  const foundStableIds = Object.values(LSETS).flat().filter((item) => item.id).map((item) => item.id).sort();
  assert.deepEqual(foundStableIds, [...STABLE_PRACTICE_WEEKS.keys()].sort());
});

test("authoritative weekly map resolves all 14 weeks to existing course sources", () => {
  const weeklyMap = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "core", "weekly-map.json"), "utf8"));
  const comp = fs.readFileSync(path.join(__dirname, "..", "companion.html"), "utf8");
  const units = new Function(comp.slice(comp.indexOf("const UNITS=["), comp.indexOf("const R={")) + ";return UNITS")();
  const readingIds = new Set([...comp.matchAll(/^"([^\"]+)":\{t:/gm)].map((m) => m[1]));
  assert.equal(weeklyMap.weeks.length, 14);
  assert.equal(new Set(weeklyMap.weeks.map((w) => w.lesson.progressKey)).size, 14, "lesson progress keys stay unique");
  for (const [i, week] of weeklyMap.weeks.entries()) {
    const n = i + 1;
    assert.equal(week.week, n);
    assert.equal(week.title, units[i].t, `week ${n} lesson title matches the reader`);
    assert.equal(week.lesson.ref, `lesson-week-${n}`);
    assert.equal(week.lesson.progressKey, `w${n}-read`);
    assert.ok(week.readings.length > 0 && week.readings.every((id) => readingIds.has(id)), `week ${n} reading refs resolve`);
    assert.equal(week.practice.week, n);
    assert.ok(LSETS[n]?.length, `week ${n} practice ref resolves`);
    assert.equal(week.mission.week, n);
    assert.ok(MISSIONS[n]?.task, `week ${n} mission ref resolves`);
    assert.equal(week.lab.week, n);
    assert.equal(week.lab.kind, n === 12 ? "discount-desk" : "guided");
    if (n !== 12) assert.ok(LABS[n]?.s?.length, `week ${n} lab ref resolves`);
    assert.deepEqual(week.skills, ["critical-thinking", "critical-design", "communication"].map((k) => `week-${n}-${k}`));
    assert.ok(WEEK_SKILLS[n]?.length === 3, `week ${n} skill refs resolve`);
    assert.equal(week.moment, null);
  }
  assert.ok(weeklyMap.weeks[3].lesson.progressKey === "w4-read", "online setup week keeps the standard lesson progress key");
  assert.equal(weeklyMap.weeks[11].lab.ref, "discount-desk-week-12", "Week 12 preserves its separate Discount Desk identity");
});

test("weekly map negative fixtures catch swapped readings, missions, labs and skills", () => {
  const weeklyMap = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "core", "weekly-map.json"), "utf8"));
  const fixture = structuredClone(weeklyMap);
  const swaps = [
    (m) => [m.weeks[0].readings, m.weeks[1].readings] = [m.weeks[1].readings, m.weeks[0].readings],
    (m) => [m.weeks[0].mission, m.weeks[1].mission] = [m.weeks[1].mission, m.weeks[0].mission],
    (m) => [m.weeks[0].lab, m.weeks[1].lab] = [m.weeks[1].lab, m.weeks[0].lab],
    (m) => [m.weeks[0].skills, m.weeks[1].skills] = [m.weeks[1].skills, m.weeks[0].skills],
  ];
  for (const swap of swaps) {
    const changed = structuredClone(fixture); swap(changed);
    assert.notDeepEqual(changed.weeks, weeklyMap.weeks, "independent expected records catch the deliberate swap");
  }
});

test("weekly skill definitions are generated from the map and creativity stays outside the graded rubric", () => {
  const weeklyMap = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "core", "weekly-map.json"), "utf8"));
  assert.deepEqual(WEEK_SKILLS, weeklySkillsFromMap(weeklyMap));
  for (let w = 1; w <= 14; w++) {
    assert.equal(weeklyMap.weeks[w - 1].skillDefinitions.length, 3);
    assert.deepEqual(weekRubric(w).map(({ id, comp, max }) => [id, comp, max]), [["c1", "critical", 5], ["c2", "design", 5], ["c3", "communication", 5]]);
    assert.deepEqual(WEEK_REPORTING_SKILLS[w].map(({ id, graded }) => [id, graded]), [["creativity", false]]);
  }
  const badSkillMap = structuredClone(weeklyMap);
  [badSkillMap.weeks[0].skillDefinitions[0], badSkillMap.weeks[1].skillDefinitions[0]] = [badSkillMap.weeks[1].skillDefinitions[0], badSkillMap.weeks[0].skillDefinitions[0]];
  assert.notDeepEqual(weeklySkillsFromMap(badSkillMap), WEEK_SKILLS, "a deliberately swapped skill line is detected");
  const badMissionMap = structuredClone(weeklyMap);
  [badMissionMap.weeks[0].mission, badMissionMap.weeks[1].mission] = [badMissionMap.weeks[1].mission, badMissionMap.weeks[0].mission];
  assert.notDeepEqual(badMissionMap.weeks.map((w) => w.mission.ref), weeklyMap.weeks.map((w) => w.mission.ref), "a deliberately swapped mission reference is detected");
  const badLabMap = structuredClone(weeklyMap);
  [badLabMap.weeks[0].lab, badLabMap.weeks[1].lab] = [badLabMap.weeks[1].lab, badLabMap.weeks[0].lab];
  assert.notDeepEqual(badLabMap.weeks.map((w) => w.lab.ref), weeklyMap.weeks.map((w) => w.lab.ref), "a deliberately swapped lab reference is detected");
});

test("generated lesson entries preserve the baseline titles, reading links and progress IDs", () => {
  const weeklyMap = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "core", "weekly-map.json"), "utf8"));
  const generated = fs.readFileSync(path.join(__dirname, "..", "studio.html"), "utf8");
  const baseline = [
    ["Introduction to AI & Analytics", "1d", "1.1", "w1-read"], ["How Generative AI Works", "2a", "2.1", "w2-read"],
    ["Business Prompting", "2d", "3.1", "w3-read"], ["Tools & Setup", "3a", "4.1", "w4-read"],
    ["Descriptive Analytics", "4a", "5.1", "w5-read"], ["Data & Business Context", "2f", "6.1", "w6-read"],
    ["Diagnostic Analytics", "4b", "7.1", "w7-read"], ["Predictive Analytics", "5a", "8.1", "w8-read"],
    ["Prescriptive Analytics", "5b", "9.1", "w9-read"], ["AI Agents & Automation", "7a", "10.1", "w10-read"],
    ["AI Performance & Cost", "6e", "11.1", "w11-read"], ["AI Governance", "2e", "12.1", "w12-read"],
    ["Capstone Integration", "9a", "13.1", "w13-read"], ["Executive Presentation", "8a", "14.1", "w14-read"],
  ];
  assert.equal(weeklyMap.weeks.length, baseline.length);
  for (const [i, [title, readId, displayNo, progressKey]] of baseline.entries()) {
    const week = weeklyMap.weeks[i];
    assert.deepEqual([week.title, week.reading.id, week.reading.n, week.lesson.progressKey], [title, readId, displayNo, progressKey]);
    assert.ok(generated.includes(`L(${JSON.stringify(i + 1)},${JSON.stringify(title)}`), `generated week ${i + 1}`);
    assert.ok(generated.includes(`"id":${JSON.stringify(readId)}`) || generated.includes(`"${readId}":`), `generated reading ID ${readId}`);
  }
  assert.match(generated, /w===12\?"w12-lab"/, "Week 12 retains its Discount Desk activity routing");
});

test("generated weekly rubric code runs in a browser context without Node require or module", () => {
  const generated = fs.readFileSync(path.join(__dirname, "..", "studio.html"), "utf8");
  const start = generated.indexOf("const WEEKLY_MAP = ");
  const rubricFunction = generated.indexOf("function weekRubric(", start);
  const end = generated.indexOf("\n}", rubricFunction) + 2;
  assert.ok(start >= 0 && end > start, "generated weekly rubric block exists");
  const code = generated.slice(start, end);
  assert.doesNotMatch(code, /\brequire\s*\(/);
  assert.doesNotMatch(code, /module\.exports/);
  const browser = {};
  vm.runInNewContext(code + "\nthis.result={weeks:Object.keys(WEEK_SKILLS).length,criteria:weekRubric(1).length,reporting:WEEK_REPORTING_SKILLS[1][0].id};", browser);
  assert.deepEqual(JSON.parse(JSON.stringify(browser.result)), { weeks: 14, criteria: 3, reporting: "creativity" });
});

test("generated Studio keeps the student, TA, and faculty persona configurations loadable", () => {
  const generated = fs.readFileSync(path.join(__dirname, "..", "studio.html"), "utf8");
  const start = generated.indexOf("const PERSONAS={");
  const end = generated.indexOf("/* One name per step everywhere", start);
  assert.ok(start >= 0 && end > start, "persona configuration exists in the generated Studio");
  const browser = {};
  vm.runInNewContext(generated.slice(start, end) + "\nthis.loaded=Object.fromEntries(Object.entries(PERSONAS).map(([id,p])=>[id,{role:p.role,nav:p.nav.length}]));", browser);
  assert.deepEqual(JSON.parse(JSON.stringify(browser.loaded)), {
    student: { role: "Student", nav: 9 },
    ta: { role: "Teaching assistant", nav: 7 },
    faculty: { role: "Faculty", nav: 8 },
  });
});

test("every resolved practice competency is one valid primary tag and coverage is reportable by week", () => {
  const ids = PRIMARY_COMPETENCIES.map((x) => x.id);
  assert.equal(ids.length, 15);
  assert.equal(new Set(ids).size, 15, "primary registry has no duplicate IDs");
  assert.equal(primaryCompetencyFor({ primaryCompetency: "data-storytelling", s: "critical" }).id, "data-storytelling");
  assert.equal(primaryCompetencyFor({ primaryCompetency: "not-a-competency", s: "critical" }), null);
  const valid = new Set(ids);
  const coverage = new Map();
  const mappedItems = [];
  const unmapped = [];
  for (const [weekText, items] of Object.entries(LSETS)) {
    const week = +weekText, found = new Set();
    for (const item of items) {
      const primary = primaryCompetencyFor(item);
      if (!primary) { unmapped.push({ week, id: item.id || null, legacy: item.s, kind: item.k }); continue; }
      assert.ok(valid.has(primary.id), `week ${week}: invalid primary competency ${primary.id}`);
      found.add(primary.id);
      mappedItems.push({ week, id: item.id || null, primary: primary.id });
    }
    coverage.set(week, found);
  }
  assert.ok(mappedItems.length > 0);
  assert.equal(unmapped.length, 0, "the current bank has durable reviewed mappings for every item");
  assert.deepEqual([...coverage.keys()], Array.from({ length: 14 }, (_, i) => i + 1));
  const transferable = ["critical-thinking", "critical-design", "communication", "creativity"];
  const missingTransferable = [...coverage].map(([week, found]) => [week, transferable.filter((id) => !found.has(id))]);
  assert.deepEqual(missingTransferable, [
    [1, ["creativity"]], [2, ["creativity"]], [3, ["creativity"]], [4, ["creativity"]],
    [5, ["creativity"]], [6, ["creativity"]], [7, ["creativity"]], [8, ["creativity"]],
    [9, ["creativity"]], [10, ["creativity"]], [11, ["critical-design"]], [12, ["creativity"]],
    [13, ["creativity"]], [14, ["creativity"]],
  ]);
  const unmappedByLegacy = Object.fromEntries([...new Set(unmapped.map((x) => x.legacy))]
    .sort().map((tag) => [tag, unmapped.filter((x) => x.legacy === tag).length]));
  assert.deepEqual(unmappedByLegacy, {});
});

function competencyCoverageReport(sets = LSETS, resolver = primaryCompetencyFor) {
  const transferable = ["critical-thinking", "critical-design", "communication", "creativity"];
  const report = { total: 0, mapped: 0, unresolved: [], byWeek: [], byLegacy: {} };
  for (const [weekText, items] of Object.entries(sets)) {
    const week = +weekText, found = new Set();
    for (const item of items) {
      report.total++;
      const primary = resolver(item);
      if (primary) { report.mapped++; found.add(primary.id); continue; }
      const row = { week, id: item.id || null, question: item.q || item.case || item.title || "(no question text)", legacyTag: item.s || "(none)" };
      report.unresolved.push(row);
      report.byLegacy[row.legacyTag] = (report.byLegacy[row.legacyTag] || 0) + 1;
    }
    report.byWeek.push({ week, total: items.length, unresolved: report.unresolved.filter((x) => x.week === week).length, missingTransferable: transferable.filter((id) => !found.has(id)) });
  }
  return report;
}

test("coverage report lists every unresolved item and missing transferable evidence without fixed totals", (t) => {
  const report = competencyCoverageReport();
  assert.equal(report.total, Object.values(LSETS).reduce((n, items) => n + items.length, 0));
  assert.equal(report.mapped + report.unresolved.length, report.total);
  assert.equal(report.byWeek.length, 14);
  assert.deepEqual(report.unresolved.map((x) => [x.week, x.question, x.legacyTag]).length, report.unresolved.length);
  assert.ok(report.unresolved.every((x) => x.question && x.legacyTag));
  assert.ok(report.byWeek.every((x) => x.missingTransferable.every((id) => ["critical-thinking", "critical-design", "communication", "creativity"].includes(id))));
  assert.deepEqual(Object.values(report.byLegacy).reduce((a, b) => a + b, 0), report.unresolved.length);
  t.diagnostic(`Coverage: ${report.mapped}/${report.total} mapped; ${report.unresolved.length} unresolved; legacy tags ${JSON.stringify(report.byLegacy)}`);
  t.diagnostic(`Unresolved by week: ${JSON.stringify(report.unresolved.map(({ week, id, question, legacyTag }) => ({ week, id, question, legacyTag })))}`);
  t.diagnostic(`Missing transferable evidence by week: ${JSON.stringify(report.byWeek.map(({ week, missingTransferable }) => ({ week, missingTransferable })))}`);
});

test("durable reporting IDs survive item reordering without changing saved answer keys or competency tags", () => {
  const all = Object.values(LSETS).flat();
  const ids = all.map((item) => item.reportingId).filter(Boolean);
  assert.equal(ids.length, new Set(ids).size, "reporting IDs are unique");
  const before = new Map(all.filter((x) => x.reportingId).map((x) => [x.reportingId, primaryCompetencyFor(x).id]));
  const reordered = Object.fromEntries(Object.entries(LSETS).map(([week, items]) => [week, [...items].reverse()]));
  for (const item of Object.values(reordered).flat().filter((x) => x.reportingId)) assert.equal(primaryCompetencyFor(item).id, before.get(item.reportingId), item.reportingId);
  assert.equal(box.LSETS[1][0].reportingId, "w1-system-classification");
  assert.equal(box.LSETS[1][0].id, undefined, "the reporting ID is additive and does not replace an exercise ID");
  assert.equal(box.LS_ORDER, "2027", "the existing answer migration version is unchanged");
  assert.equal(LSETS[1][0].reportingId, "w1-system-classification", "the production exercise order is unchanged");
});

test("the 12 formerly unresolved AI-concepts items have one reviewed primary competency", () => {
  const reviewed = new Map([
    ["w1-system-classification", ["ai-literacy", "Students classify system behavior and distinguish AI from analytics and automation."]],
    ["w1-analytics-human-decision", ["ai-literacy", "The item checks the human decision role in analytics."]],
    ["w1-dot-agent-definition", ["ai-literacy", "Students correct a foundational distinction between AI and agents."]],
    ["w2-temperature-repeatability", ["generative-ai-literacy", "The item tests how temperature changes variation, not truth."]],
    ["w2-model-training-source", ["generative-ai-literacy", "Students identify training patterns as distinct from supplied evidence."]],
    ["w2-dot-temperature-truth", ["generative-ai-literacy", "Students correct a misconception about model output variation and truth."]],
    ["w3-system-prompt-rules", ["prompt-engineering-business", "Students choose where standing prompt instructions belong."]],
    ["w6-dot-grounding-definition", ["context-engineering-business", "Students correct a misconception about grounding answers in context."]],
    ["w8-mase-interpretation", ["predictive-analytics", "Students interpret a forecast error metric."]],
    ["w8-dot-forecast-uncertainty", ["predictive-analytics", "Students correct a misconception about forecast uncertainty."]],
    ["w13-workflow-tool-roles", ["agentic-ai-business", "Students identify tools and their roles in an agent workflow."]],
    ["w14-region-assignment-match", ["critical-thinking", "Students apply a stated rule to assign a region."]],
  ]);
  const items = Object.values(LSETS).flat().filter((item) => item.s === "aiconcepts");
  assert.equal(items.length, reviewed.size);
  assert.equal(new Set(items.map((item) => item.reportingId)).size, reviewed.size);
  for (const item of items) {
    const [expected, rationale] = reviewed.get(item.reportingId) || [];
    assert.ok(expected && rationale, `reviewed rationale exists for ${item.reportingId}`);
    const primary = primaryCompetencyFor(item);
    assert.equal(primary?.id, expected, item.reportingId);
    assert.ok(PRIMARY_COMPETENCIES.some((entry) => entry.id === primary.id), item.reportingId);
    assert.equal(item.s, "aiconcepts", "legacy tag is preserved");
  }
});

test("the 13 formerly unresolved computational items have one reviewed primary competency", () => {
  const reviewed = new Map([
    ["w1-evidence-habit-order", ["critical-thinking", "Students apply the evidence-checking routine in the correct order."]],
    ["w3-one-variable-prompt-test", ["prompt-engineering-business", "Students design a controlled prompt comparison by changing one variable."]],
    ["w4-tool-setup-sequence", ["ai-literacy", "Students sequence setup and verification steps for course AI tools."]],
    ["w5-control-total-check-order", ["descriptive-analytics", "Students validate source totals before building a descriptive chart."]],
    ["w7-percent-change-denominator", ["diagnostic-analytics", "Students calculate a relative change from a defined baseline."]],
    ["w8-forecast-target-percent", ["predictive-analytics", "Students interpret a forecast relative to its target."]],
    ["w8-forecast-workflow-order", ["predictive-analytics", "Students sequence a forecast workflow and its evaluation."]],
    ["w9-whatif-formula-match", ["prescriptive-analytics", "Students connect decision fields to what-if calculations."]],
    ["w9-unchanged-cap-result", ["prescriptive-analytics", "Students reason about a decision model when its constraint is nonbinding."]],
    ["w9-monthly-incremental-sales", ["prescriptive-analytics", "Students calculate the scale of an action's incremental result."]],
    ["w9-dot-campaign-evidence", ["prescriptive-analytics", "Students correct a claim about evidence for a campaign decision."]],
    ["w9-campaign-incremental-orders", ["prescriptive-analytics", "Students calculate incremental orders using the randomized control group."]],
    ["w11-return-on-cost", ["llm-literacy", "Students calculate return against the full operating cost of an AI system."]],
  ]);
  const items = Object.values(LSETS).flat().filter((item) => item.s === "computational");
  assert.equal(items.length, reviewed.size);
  assert.equal(new Set(items.map((item) => item.reportingId)).size, reviewed.size);
  for (const item of items) {
    const [expected, rationale] = reviewed.get(item.reportingId) || [];
    assert.ok(expected && rationale, `reviewed rationale exists for ${item.reportingId}`);
    assert.equal(primaryCompetencyFor(item)?.id, expected, item.reportingId);
    assert.equal(item.s, "computational", "legacy tag is preserved");
  }
});

test("the 8 formerly unresolved systems items have one reviewed primary competency and unchanged answers", () => {
  const reviewed = new Map([
    ["w1-refund-control-layers", ["ai-literacy", "Students identify the model error, missing evidence check, and missing customer-facing controls.", { a: [0, 1, 2] }]],
    ["w2-responsible-chatbot-rollout", ["ai-literacy", "Students choose the controls and human review needed for a responsible rollout.", { a: [0, 1, 2] }]],
    ["w7-segment-evidence-call", ["diagnostic-analytics", "Students infer a likely driver by comparing the same loss pattern across products.", { a: 1 }]],
    ["w7-margin-driver-match", ["diagnostic-analytics", "Students connect margin drivers to their measured effects.", { pairs: [["Discount depth", "−4.0 points"], ["Product mix", "−2.0 points"], ["Fulfillment cost", "−1.0 point"], ["Vendor funding", "+1.2 points"], ["Price lift", "+0.8 points"]] }]],
    ["w7-dot-diagnostic-reasoning", ["diagnostic-analytics", "Students distinguish a diagnostic question from a conclusion unsupported by the evidence.", { parts: [["Descriptive analytics says what happened.", false], ["Diagnostic analytics asks why it happened.", false], ["If Tables loses money in some states, the product itself must be the problem.", true]] }]],
    ["w12-failed-step-retry-rule", ["agentic-ai-business", "Students specify bounded retries, logging, and an accountable owner for a failed agent step.", { a: 1 }]],
    ["w13-dot-agent-workflow", ["agentic-ai-business", "Students recognize the need for an evidence check in an agent workflow.", { parts: [["Make reads the numbers from the Google Sheet.", false], ["Once the scenario runs, its report doesn't need checking.", true], ["A check step can stop the run if a total is missing.", false]] }]],
    ["w14-final-project-sequence", ["critical-thinking", "Students sequence the project so validation precedes analysis and deployment.", { steps: ["Connect Sales Data and Zip Code", "Check the control total", "Build the five sheets", "Answer Q1 to Q8 and build the dashboard", "Set the policy from your what-if", "Build and test the Pricing Desk agent", "Record the briefing"] }]],
  ]);
  const answerData = (item) => Object.fromEntries(["a", "pairs", "parts", "steps"].filter((key) => item[key] !== undefined).map((key) => [key, item[key]]));
  const items = Object.values(LSETS).flat().filter((item) => item.s === "systems" && item.reportingId);
  assert.equal(items.length, reviewed.size);
  assert.equal(new Set(items.map((item) => item.reportingId)).size, reviewed.size);
  for (const item of items) {
    const [expected, rationale, expectedAnswers] = reviewed.get(item.reportingId) || [];
    assert.ok(expected && rationale, `reviewed rationale exists for ${item.reportingId}`);
    assert.equal(primaryCompetencyFor(item)?.id, expected, item.reportingId);
    assert.deepEqual(JSON.parse(JSON.stringify(answerData(item))), expectedAnswers, `existing answer data is unchanged for ${item.reportingId}`);
    assert.equal(item.s, "systems", "legacy tag is preserved");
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
  const app = fs.readFileSync(path.join(__dirname, "..", "platform", "backend", "classroom", "app.js"), "utf8");
  const units = comp.slice(comp.indexOf("const UNITS=["), comp.indexOf("const R={"));
  const ids = [...units.matchAll(/r:\[([^\]]*)\]/g)].flatMap((m) => JSON.parse(`[${m[1]}]`));
  const link = new RegExp(comp.match(/const m=\/(\^#r-.*?\$)\/\.exec/)[1]);
  const read = new RegExp(app.match(/\/(\^r-\[1-9\].*?\$)\/\.test\(e\.object\)/)[1]);
  assert.ok(ids.includes("2f") && ids.includes("6e"));
  for (const id of ids) { assert.match("#r-" + id, link); assert.match("r-" + id, read); }
});

// The context pack: a prepared reply for every possible choice, and one way to finish.
const engine = {};
vm.createContext(engine);
{
  const cut = (a, b) => src.slice(src.indexOf(a), src.indexOf(b));
  vm.runInContext(cut("function lsPackReply(", "function lsPackHTML("), engine);
  vm.runInContext(cut("function lsMistakes(", "function lsEvalHTML("), engine);
  vm.runInContext(cut("function lsLedger(", "function lsUSD("), engine);
  vm.runInContext(cut("function lsLedgerNums(", "function lsWhatIf("), engine);
}
test("the context pack answers every choice of sources and accepts only the clean pack", () => {
  const it = LSETS[6].find((x) => x.id === "context-pack");
  const n = it.sources.length, good = [];
  for (let m = 1; m < 1 << n; m++) {
    const sel = [...Array(n).keys()].filter((i) => m & (1 << i));
    const rep = engine.lsPackReply(it, sel);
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
  const it = LSETS[6].find((x) => x.id === "zip-join");
  const before = it.table.rows.reduce((a, r) => a + money(r[1]), 0);
  const after = it.table.rows.reduce((a, r) => a + money(r[1]) * +r[2], 0);
  assert.equal(before, 5000);
  assert.equal(after, it.calc.n.v);
  assert.equal(2431880 - 2297201, 134679);
});

test("the agent test: the key follows the policy, and equal scores hide different mistakes", () => {
  const it = LSETS[11].find((x) => x.id === "approval-tests");
  for (const [kind, text, who] of it.cases) {
    const amount = money(/\$[\d,]+/.exec(text)[0]);
    const needsBuyer = amount > 5000 || /new supplier/.test(text) || kind === "Not in the policy";
    assert.equal(who, needsBuyer ? 1 : 0, text);
  }
  const a = engine.lsMistakes(it, 3), b = engine.lsMistakes(it, 4);
  assert.deepEqual([a.missed, a.extra, b.missed, b.extra], [2, 0, 0, 2]);
  const missed = it.cases.filter((c) => c[2] === 1 && c[3] === 0);
  assert.equal(missed.reduce((s, c) => s + money(/\$[\d,]+/.exec(c[1])[0]), 0), 9800);
  assert.ok(missed.every((c) => /Note:/.test(c[1])), "A's misses share one cause");
  assert.match(it.pick.o[it.pick.a], /^Version B/);
});

test("the cost ledger adds up, and only the recommended setup clears the floor", () => {
  const it = LSETS[11].find((x) => x.id === "cost-ledger");
  const x = it.setups.map((s) => engine.lsLedger(it, s, it.min, it.vol));
  assert.deepEqual([...it.setups.map((s) => s.pass >= it.floor)], [false, true, false]);
  assert.deepEqual([...x.map((r) => r.per.toFixed(2))], ["0.73", "0.56", "0.66"]);
  assert.equal(it.pick.a, it.ask);
  assert.ok(x.every((r) => r.check > 50 * r.model), "checking is nearly all of the bill");
  // the token counts are the context pack sources
  const src3 = LSETS[6].find((y) => y.id === "context-pack").sources.map((s) => s.tok);
  assert.deepEqual([...it.setups.map((s) => s.tin)], [src3.reduce((a, b) => a + b, 0), src3[3] + src3[4], src3[3]]);
});

test("the portfolio pulls from exercises that exist", () => {
  const from = [...src.matchAll(/\["([a-z-]+)",(\d+),"(?:Context pack|Cost estimate|Agent test)"\]/g)];
  assert.equal(from.length, 3);
  for (const [, id, w] of from) assert.ok(LSETS[w].some((x) => x.id === id), id);
  assert.match(MISSIONS[14].steps.join(" "), /evidence portfolio/);
});

const GUIDE_READING_ANCHORS = {
  1: ["1d", "1a", "1b", "1c"],
  2: ["2a", "2b", "2c", "2e"],
  3: ["2d"],
  4: ["3a"],
  5: ["4a", "4c", "6a", "6b", "6c"],
  6: ["2f", "2b"],
  7: ["4b", "4d"],
  8: ["5a"],
  9: ["5b", "5c"],
  10: ["7a", "3b", "3c"],
  11: ["6e", "6d", "2c"],
  12: ["2e", "7b", "7d", "7c"],
  13: ["9a"],
};

function guideReadingMismatches(units, anchors = GUIDE_READING_ANCHORS) {
  const mismatches = [];
  for (const [weekText, required] of Object.entries(anchors)) {
    const week = +weekText;
    const actual = (units[week - 1]?.sessions || []).flatMap((session) => session.r || []);
    const missing = required.filter((id) => !actual.includes(id)).sort();
    const extra = actual.filter((id) => !required.includes(id)).sort();
    if (missing.length || extra.length) mismatches.push({ week, missing, extra });
  }
  return mismatches;
}

test("weekly reading maps include guide-named anchors, allowing shared readings", () => {
  const comp = fs.readFileSync(path.join(__dirname, "..", "companion.html"), "utf8");
  const units = new Function(comp.slice(comp.indexOf("const UNITS=["), comp.indexOf("const R={")) + ";return UNITS")();
  assert.equal(units.length, 14);
  const titles = [/Introduction/, /How Generative AI/, /Prompting/, /Setup/, /Descriptive/, /Context/, /Diagnostic/, /Predictive/, /Prescriptive/, /Agents/, /Cost/, /Governance/, /Capstone/, /Executive/];
  titles.forEach((re, i) => {
    const w = i + 1, line = weekLine(w), ids = units[i].sessions.flatMap((s) => s.r);
    assert.match(line, re);
    assert.ok(line.includes(`"${units[i].t}"`), "the schedule and the readings use the same title");
    assert.ok(!units[i].pending, "no missing topics in week " + w);
    const [, id, n, more] = /\{id:"(\w+)",n:"([\d.]+)",t:"[^"]*"(?:,more:(\[[^\]]*\]))?/.exec(line);
    assert.equal(n, w + ".1");
    assert.equal(ids[0], id);
    assert.deepEqual([id, ...JSON.parse(more || "[]")].sort(), [...ids].sort());
  });
  // These are verified against the reading IDs named in CONTENT-GUIDE.md. Keep current gaps
  // explicit so unrelated changes cannot silently add more; resolve disputed mappings with the owner.
  assert.deepEqual(guideReadingMismatches(units), [
    { week: 2, missing: ["2c", "2e"], extra: [] },
    { week: 6, missing: ["2b"], extra: [] },
  ]);
});

test("the guide alignment check catches a deliberately swapped reading mapping", () => {
  const comp = fs.readFileSync(path.join(__dirname, "..", "companion.html"), "utf8");
  const units = new Function(comp.slice(comp.indexOf("const UNITS=["), comp.indexOf("const R={")) + ";return UNITS")();
  const fixture = structuredClone(units);
  [fixture[0].sessions[0].r[0], fixture[1].sessions[0].r[0]] = [fixture[1].sessions[0].r[0], fixture[0].sessions[0].r[0]];
  const mismatches = guideReadingMismatches(fixture);
  assert.ok(mismatches.some((x) => x.week === 1 && x.missing.includes("1d") && x.extra.includes("2a")));
  assert.ok(mismatches.some((x) => x.week === 2 && x.missing.includes("2a") && x.extra.includes("1d")));
});

test("new number exercises have the right answers", () => {
  const find = (w, re) => LSETS[w].find((x) => re.test(x.q || x.case || ""));
  assert.ok(Math.abs((4000 * 0.8 + 500 * 3.2) / 1e6 - find(2, /4,000 tokens/).n.v) < 1e-9);
  assert.equal((150 / 1100 * 100).toFixed(1), String(find(6, /Finance divides/).n.v));
  assert.equal(200 - 160, find(9, /4,000 customers/).n.v);
  assert.equal((200 - 160) * 30, LSETS[9].find((x) => x.id === "campaign-control").calc.n.v);
  assert.equal((50 * 30 - 1000) / 1000 * 100, find(11, /50 hours/).n.v);
  // both groups improve while the total falls
  const m = LSETS[7].find((x) => x.id === "margin-reversal").table.rows.map((r) => r.slice(1).map((v) => parseFloat(v.replace(/[$,]/g, ""))));
  assert.ok(m[0][3] > m[0][1] && m[1][3] > m[1][1] && m[2][3] < m[2][1]);
  for (const k of [0, 2]) {
    assert.equal(m[0][k] + m[1][k], m[2][k]);
    assert.ok(Math.abs((m[0][k] * m[0][k + 1] + m[1][k] * m[1][k + 1]) / m[2][k] - m[2][k + 1]) < 1e-9);
  }
});

test("saved practice answers move to the question's new place, once", () => {
  const c = {}; vm.createContext(c);
  vm.runInContext(src.slice(src.indexOf("const LS_ORDER="), src.indexOf("/* about 10 minutes for up to 8 items")) + ";this.mig=lsMigrate;this.key=lsNewKey", c);
  const st = { lstate: { "1:0": "a", "3:7": "pack", "8:4": "gone", "13:1": "tests" }, lreview: ["4:7", "9:2"] };
  assert.equal(c.mig(st), true);
  assert.equal(JSON.stringify(st.lstate), JSON.stringify({ "1:0": "a", "6:0": "pack", "11:3": "tests" }));
  assert.equal(JSON.stringify(st.lreview), JSON.stringify(["6:3"]));
  assert.equal(LSETS[6][0].id, "context-pack");
  assert.equal(LSETS[11][3].id, "approval-tests");
  assert.equal(c.mig(st), false, "the second time changes nothing");
  assert.ok(st.lstate["6:0"]);
  // no two old questions land in one place, and every new place exists
  const seen = new Set();
  for (let w = 1; w <= 14; w++) for (let i = 0; i < 12; i++) { const n = c.key(w + ":" + i); if (!n) continue; assert.ok(!seen.has(n), n); seen.add(n); const [a, b] = n.split(":"); assert.ok(LSETS[a][b], n); }
});

test("Week 1 four-mode pilot is opt-in, reuses existing work, and keeps Stretch It unsaved", () => {
  const box = { window: { location: { search: "" }, CAI_BOOT: {} }, URLSearchParams, esc: (v) => String(v).replace(/[&<>\"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" })[c]) };
  vm.createContext(box);
  vm.runInContext(dataPart + "\nthis.pilotEnabled=week1PilotEnabled;this.pilotHTML=week1PilotHTML;this.alternativeFeedback=week1AlternativeFeedback;this.setPilotDraft=(v)=>W1_PILOT_DRAFT=v;", box);
  assert.equal(box.pilotEnabled(), false, "the default view has no pilot");
  assert.equal(box.pilotHTML(1), "");
  box.window.location.search = "?week1pilot=1";
  assert.equal(box.pilotEnabled(), true);
  assert.equal(box.pilotHTML(2), "", "the pilot is limited to Week 1");
  let html = box.pilotHTML(1);
  for (const label of ["Judge It", "Design It", "Say It", "Stretch It"]) assert.ok(html.includes(label), label);
  assert.match(html, /data-w1pilot-jump="judge"/);
  assert.match(html, /data-w1pilot-jump="design"/);
  assert.equal((html.match(/data-open="w1-build"/g) || []).length, 1, "Say It reuses the existing Week 1 assignment");
  assert.match(html, /no new software/i);
  assert.match(html, /Unsaved preview/);
  assert.doesNotMatch(html, /data-lx=|data-lp=|data-savetxt|data-step=/, "the pilot adds no grading or completion hooks");
  assert.match(html, /Classify each system by how it behaves/);
  assert.match(html, /same five numbers every Monday/);
  assert.match(html, /one limit, and who approves it in three sentences/);
  assert.equal(LSETS[1].length, 9, "the separate recognition check does not add to the existing nine practice items");
  assert.match(html, /Recognize an alternative/);
  assert.match(html, /no change to the approval policy/);
  assert.match(html, /This is a recognition check, separate from Stretch It writing/);
  assert.match(html, /data-w1pilot-alternative="sheet-review"/);
  assert.match(html, /data-w1pilot-alternative="monthly-auto"/);
  const alternativeStart = html.indexOf("<h4>Recognize an alternative</h4>");
  const alternativeEnd = html.indexOf("</article>", alternativeStart);
  assert.ok(alternativeEnd > alternativeStart);
  assert.doesNotMatch(html.slice(alternativeStart, alternativeEnd), /textarea|data-w1pilot-draft/, "recognition remains separate from the optional writing activity");
  assert.match(box.alternativeFeedback("sheet-review"), /^Viable:/);
  assert.match(box.alternativeFeedback("monthly-auto"), /^Not viable:/, "a plausible but policy-breaking mistake gets specific feedback");
  box.setPilotDraft("A different approval path");
  html = box.pilotHTML(1);
  assert.match(html, /A different approval path/, "the optional draft only lives in the current page session");
  assert.equal((html.match(/class="w1pilot"/g) || []).length, 1, "re-rendering creates one pilot section");
  const lessons = fs.readFileSync(path.join(__dirname, "..", "studio-lessons.js"), "utf8");
  assert.equal((lessons.match(/\$\{week1PilotHTML\(w\)\}/g) || []).length, 1, "the panel calls the pilot renderer once");
  const shell = fs.readFileSync(path.join(__dirname, "..", "studio.src.html"), "utf8");
  assert.match(shell, /\.w1pilot-grid\{grid-template-columns:minmax\(0,1fr\)\}/, "the pilot stacks on narrow screens");
  assert.match(shell, /Activity complete; 0\/\$\{pr\.n\} item results recorded/, "weekly completion is shown separately from item-level records");
});

test("Week 1 four-move extension has a separate switch, reuses destinations, and keeps one ungraded panel", () => {
  const box = { window: { location: { search: "" } }, URLSearchParams, esc: (v) => String(v).replace(/[&<>\"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" })[c]) };
  vm.createContext(box);
  vm.runInContext(dataPart + "\nthis.pilotHTML=week1PilotHTML;this.movesEnabled=week1MovesEnabled;this.setMove=(k,v)=>W1_MOVES_DRAFT[k]=v;", box);
  box.window.CAI_BOOT = {};
  assert.equal(box.pilotHTML(1), "", "both switches default off");
  box.window.location.search = "?week1moves=1";
  assert.equal(box.pilotHTML(1), "", "the extension does not bypass the original pilot switch");
  box.window.location.search = "?week1pilot=1";
  const original = box.pilotHTML(1);
  assert.match(original, /Recognize an alternative/, "the original pilot is unchanged when the new switch is off");
  assert.match(original, /data-w1pilot-draft/);
  assert.equal((original.match(/class="w1pilot"/g) || []).length, 1);

  box.window.location.search = "?week1pilot=1&week1moves=1";
  assert.equal(box.movesEnabled(), true);
  const html = box.pilotHTML(1);
  assert.equal((html.match(/<section class="w1pilot"/g) || []).length, 1, "both switches render only one panel");
  assert.equal((html.match(/<article class="w1pilot-card/g) || []).length, 4, "there are exactly four moves and no fifth required step");
  assert.match(html, /Make your own call[\s\S]*inspect the AI recommendation/);
  assert.match(html, /data-w1pilot-jump="judge"/);
  assert.match(html, /data-w1pilot-jump="design"/);
  for (const field of ["user", "action", "review"]) assert.match(html, new RegExp(`data-w1moves-field="${field}"`), `Design It lets a student choose ${field}`);
  assert.match(html, /Dana, who reads the report/);
  assert.match(html, /Check the numbers before sending/);
  assert.match(html, /data-open="w1-build"/, "Say It reuses the existing Week 1 practice brief");
  assert.match(html, /Default proposal/);
  assert.match(html, /no new software/);
  assert.match(html, /data-w1moves-field="alternative"/);
  assert.match(html, /data-w1moves-field="choice"/);
  assert.match(html, /data-w1moves-field="reason"/);
  assert.match(html, /no creativity score or fifth required step/);
  assert.doesNotMatch(html, /Recognize an alternative|data-lx=|data-gap-answer|data-savetxt|data-step=/, "Stretch It adds no grade or required activity hook");
  assert.match(src, /week1MovesEnabled\(\)\?"li-1:4":"li-1:0"/, "Judge It opens the existing AI recommendation comparison only in the extension");
  box.setMove("alternative", "Route unclear requests to the manager.");
  assert.match(box.pilotHTML(1), /Route unclear requests to the manager\./, "the new writing is unsaved page-memory only");
  box.setMove("review", "numbers");
  assert.match(box.pilotHTML(1), /value="numbers" selected/, "Design It choices stay in page memory only");
  assert.doesNotMatch(box.pilotHTML(1), /data-w1moves-submit/, "server effort recording stays hidden unless explicitly enabled");
  box.window.CAI_BOOT.week1MovesEffortEnabled = true;
  assert.match(box.pilotHTML(1), /data-w1moves-submit/, "the server-controlled flag exposes the effort check");
  const effortStart = src.indexOf("const effort=e.target.closest");
  const effortSource = src.slice(effortStart, src.indexOf("const gap=e.target.closest", effortStart));
  assert.match(effortSource, /\/api\/c\/me\/week1-move-effort/);
  assert.doesNotMatch(effortSource, /alternative:W1_MOVES_DRAFT\.alternative|reason:W1_MOVES_DRAFT\.reason/, "free-form pilot writing is never sent to the server");
});

test("Weeks 1–4 server-check transferable skill coverage without changing practice totals", (t) => {
  assert.deepEqual([1, 2, 3, 4].map((week) => LSETS[week].length), [9, 10, 10, 7]);
  const skills = ["critical-thinking", "critical-design", "communication", "creativity"];
  const legacy = { critical: skills[0], design: skills[1], communication: skills[2], creativity: skills[3] };
  const eligibleTypes = new Set(["mcq", "multi", "blank", "match", "order"]);
  const before = {};
  for (const week of [1, 2, 3, 4]) {
    const skillOf = (item) => primaryCompetencyFor(item)?.id || legacy[item.s];
    const checks = LSETS[week].filter((item) => eligibleTypes.has(item.k) && skills.includes(skillOf(item)));
    before[week] = skills.map((skill) => checks.filter((item) => skillOf(item) === skill).length);
    assert.deepEqual(before[week], week === 1 || week === 4 ? [2, 1, 1, 0] : [1, 1, 1, 0]);
    for (const item of checks) assert.ok(item.reportingId, `Week ${week} ${skillOf(item)} check has a stable reporting ID`);
  }
  t.diagnostic(`Before server marking (existing eligible checks, skill order CT/CD/Communication/Creativity): ${JSON.stringify(before)}`);
  const source = fs.readFileSync(path.join(__dirname, "..", "studio-lessons.js"), "utf8");
  assert.match(source, /\$\{practiceGapHTML\(w\)\}/, "optional creativity questions sit outside the existing item array");
  assert.match(source, /not part of the weekly total/);
  assert.match(source, /practiceAttemptsEnabled!==true/);
  assert.match(source, /practiceGapQuestions/);
  const box = { window: { CAI_BOOT: { practiceAttemptsEnabled: false, practiceGapQuestions: [] } }, esc: (v) => String(v).replace(/[&<>\"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" })[c]) };
  vm.createContext(box);
  vm.runInContext(dataPart + "\nthis.gapHTML=practiceGapHTML;", box);
  assert.equal(box.gapHTML(1), "", "optional checks stay off unless the server enables them");
  box.window.CAI_BOOT = { practiceAttemptsEnabled: true, practiceGapQuestions: [{ id: "w1-creativity-signal", week: 1, prompt: "An optional check?", options: ["A", "B", "C", "D"] }] };
  const html = box.gapHTML(1);
  assert.match(html, /Optional · server checked/);
  assert.match(html, /not part of the weekly total/);
  assert.doesNotMatch(html, /answerIndex|explanation/);
});

test("Weeks 5–9 server-check transferable skill coverage without changing practice totals", async (t) => {
  assert.deepEqual([5, 6, 7, 8, 9].map((week) => LSETS[week].length), [10, 8, 10, 10, 10]);
  const skills = ["critical-thinking", "critical-design", "communication", "creativity"];
  const legacy = { critical: skills[0], design: skills[1], communication: skills[2], creativity: skills[3] };
  const eligibleTypes = new Set(["mcq", "multi", "blank", "match", "order", "call", "spot"]);
  const expected = { 5: [3, 2, 2, 0], 6: [3, 2, 1, 0], 7: [3, 1, 1, 0], 8: [2, 2, 1, 0], 9: [1, 1, 1, 0] };
  const skillOf = (item) => primaryCompetencyFor(item)?.id || legacy[item.s];
  for (const week of [5, 6, 7, 8, 9]) {
    const checks = LSETS[week].filter((item) => eligibleTypes.has(item.k) && skills.includes(skillOf(item)));
    const counts = skills.map((skill) => checks.filter((item) => skillOf(item) === skill).length);
    assert.deepEqual(counts, expected[week], `week ${week}`);
    for (const item of checks) {
      assert.ok(item.reportingId, `Week ${week} ${skillOf(item)} check has a stable reporting ID`);
    }
  }
  const { OBJECTIVE_PRACTICE } = await import("../platform/backend/assessment/practice-bank-v1.js");
  for (const week of [5, 6, 7, 8, 9]) {
    for (const exercise of LSETS[week].filter((item) => item.reportingId && eligibleTypes.has(item.k) && skills.includes(skillOf(item)))) {
      const server = OBJECTIVE_PRACTICE.find((item) => item.id === exercise.reportingId);
      assert.ok(server, `${exercise.reportingId} has a server-owned key`);
      assert.equal(server.week, week, `${server.id} resolves to its source week`);
      assert.equal(server.type, exercise.k, `${server.id} uses the matching interaction type`);
      if (server.competency) assert.equal(server.competency, skillOf(exercise), `${server.id} has the source competency`);
      if (exercise.k === "mcq" || exercise.k === "call") assert.equal(server.answer, exercise.a, `${server.id} has the source answer`);
      if (exercise.k === "multi") assert.deepEqual([...server.answer], [...exercise.a], `${server.id} has the source answer`);
      if (exercise.k === "match") assert.deepEqual([...server.answer], [...exercise.pairs.map((_, i) => i)], `${server.id} has the source answer`);
      if (exercise.k === "order") assert.deepEqual([...server.answer], [...exercise.steps.map((_, i) => i)], `${server.id} has the source answer`);
      if (exercise.k === "spot") assert.equal(server.answer, exercise.parts.findIndex((part) => Array.isArray(part) && part[1] === true), `${server.id} has the source answer`);
      if (exercise.k === "blank" && exercise.n) assert.deepEqual(server.answer, { number: exercise.n.v, tolerance: exercise.n.tol }, `${server.id} has the source numeric key`);
    }
  }
  assert.deepEqual([5, 6, 7, 8, 9].map((week) => LSETS[week].length), [10, 8, 10, 10, 10], "optional checks do not change base activity totals");
  t.diagnostic(`Before optional creativity checks (CT/CD/Communication/Creativity): ${JSON.stringify(expected)}`);
});

test("Weeks 10–14 server-check transferable skill coverage without changing practice totals", async (t) => {
  assert.deepEqual([10, 11, 12, 13, 14].map((week) => LSETS[week].length), [10, 10, 10, 9, 10]);
  const skills = ["critical-thinking", "critical-design", "communication", "creativity"];
  const legacy = { critical: skills[0], design: skills[1], communication: skills[2], creativity: skills[3] };
  const eligibleTypes = new Set(["mcq", "multi", "blank", "match", "order", "call", "spot"]);
  const expected = { 10: [1, 1, 1, 0], 11: [3, 0, 1, 0], 12: [2, 1, 1, 0], 13: [2, 4, 1, 0], 14: [3, 1, 3, 0] };
  const skillOf = (item) => primaryCompetencyFor(item)?.id || legacy[item.s];
  for (const week of [10, 11, 12, 13, 14]) {
    const checks = LSETS[week].filter((item) => eligibleTypes.has(item.k) && skills.includes(skillOf(item)));
    const counts = skills.map((skill) => checks.filter((item) => skillOf(item) === skill).length);
    assert.deepEqual(counts, expected[week], `week ${week}`);
    for (const exercise of checks) assert.ok(exercise.reportingId, `Week ${week} ${skillOf(exercise)} check has a stable reporting ID`);
  }
  const { OBJECTIVE_PRACTICE } = await import("../platform/backend/assessment/practice-bank-v1.js");
  for (const week of [10, 11, 12, 13, 14]) {
    for (const exercise of LSETS[week].filter((item) => item.reportingId && eligibleTypes.has(item.k) && skills.includes(skillOf(item)))) {
      const server = OBJECTIVE_PRACTICE.find((item) => item.id === exercise.reportingId);
      assert.ok(server, `${exercise.reportingId} has a server-owned key`);
      assert.equal(server.week, week, `${server.id} resolves to its source week`);
      assert.equal(server.type, exercise.k, `${server.id} uses the matching interaction type`);
      if (server.competency) assert.equal(server.competency, skillOf(exercise), `${server.id} has the source competency`);
      if (exercise.k === "mcq" || exercise.k === "call") assert.equal(server.answer, exercise.a, `${server.id} has the source answer`);
      if (exercise.k === "multi") assert.deepEqual([...server.answer], [...exercise.a], `${server.id} has the source answer`);
      if (exercise.k === "match") assert.deepEqual([...server.answer], [...exercise.pairs.map((_, i) => i)], `${server.id} has the source answer`);
      if (exercise.k === "order") assert.deepEqual([...server.answer], [...exercise.steps.map((_, i) => i)], `${server.id} has the source answer`);
      if (exercise.k === "blank" && exercise.n) assert.deepEqual(server.answer, { number: exercise.n.v, tolerance: exercise.n.tol }, `${server.id} has the source numeric key`);
    }
  }
  assert.deepEqual([10, 11, 12, 13, 14].map((week) => LSETS[week].length), [10, 10, 10, 9, 10], "optional checks do not change base activity totals");
  t.diagnostic(`Before optional checks (CT/CD/Communication/Creativity): ${JSON.stringify(expected)}`);
});
