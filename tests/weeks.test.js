// The week folders, competencies and generated files agree with each other. Run: node --test tests/
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { check, checkMoves, weekSkillsJs, itemIndexJs, pageJs, WEEKS } = require("../build-weeks.js");
const { COMPETENCIES, SKILL_LINES, OLD_COMPETENCIES, isCompetency, competencyName, lineOf, lineLevels } = require("../core/competencies.js");
const { ITEMS, BY_ID } = require("../core/item-index.js");
const { callOrder } = require("../core/item-mark.js");
const { weekRubric4 } = require("../core/week-skills.js");
const root = path.join(__dirname, "..");
const read = (...f) => fs.readFileSync(path.join(root, ...f), "utf8").replace(/\r\n/g, "\n");

test("the committed core files are what the week folders build", () => {
  assert.ok(read("core", "week-skills.js") === weekSkillsJs(WEEKS), "run node build-site.js");
  assert.ok(read("core", "item-index.js") === itemIndexJs(WEEKS), "run node build-site.js");
  assert.ok(read("studio.html").includes(pageJs(WEEKS)), "run node build-site.js");
});

test("fifteen competencies, eight student lines, and old tags still have a name", () => {
  assert.deepEqual(COMPETENCIES.map((c) => c.id), ["critical", "design", "communication", "creativity", "ailit", "genai", "llm", "prompt", "context", "descriptive", "diagnostic", "predictive", "prescriptive", "story", "agentic"]);
  assert.deepEqual(SKILL_LINES.map((l) => l.id), ["critical", "design", "communication", "creativity", "foundations", "working", "analytics", "agentic"]);
  for (const c of COMPETENCIES) assert.ok(SKILL_LINES.some((l) => l.id === lineOf(c.id)), c.id);
  for (const l of SKILL_LINES) assert.ok(COMPETENCIES.some((c) => c.line === l.id), l.id);
  for (const k of ["computational", "systems", "aiconcepts", "responsible"]) {
    assert.ok(!isCompetency(k) && OLD_COMPETENCIES[k] && SKILL_LINES.some((l) => l.id === lineOf(k)));
    assert.notEqual(competencyName(k), k);
  }
  assert.equal(competencyName("nope"), "nope"); assert.equal(lineOf("nope"), null); assert.equal(isCompetency("constructor"), false);
  const levels = lineLevels({ ailit: 80, genai: 40, critical: 55 });
  assert.equal(levels.foundations, 60); assert.equal(levels.critical, 55); assert.equal(levels.agentic, 0);
});

// The Spring 2027 order, and the topic competencies each week is allowed to practice besides the four course skills.
const ORDER = [
  [/Introduction/, ["ailit", "agentic"]], [/How Generative AI/, ["genai", "llm", "prompt", "context"]], [/Prompting/, ["prompt", "ailit"]], [/Setup/, ["ailit"]],
  [/Descriptive/, ["descriptive", "story", "prompt"]], [/Context/, ["context", "descriptive"]], [/Diagnostic/, ["diagnostic", "descriptive"]], [/Predictive/, ["predictive", "prescriptive"]],
  [/Prescriptive/, ["prescriptive", "diagnostic", "prompt"]], [/Agents/, ["agentic"]], [/Cost/, ["llm", "agentic", "prompt", "ailit"]], [/Governance/, ["agentic", "ailit", "prompt"]],
  [/Capstone/, ["agentic", "descriptive"]], [/Executive/, ["story", "agentic", "descriptive"]]];
const CORE = ["critical", "design", "communication", "creativity"];

test("14 of 14 weeks: topic, skill lines and tags agree with the Spring 2027 order", () => {
  assert.deepEqual(check(WEEKS), { errors: [], warnings: [] });
  const comp = read("companion.html");
  const units = new Function(comp.slice(comp.indexOf("const UNITS=["), comp.indexOf("const R={")) + ";return UNITS")();
  let good = 0;
  ORDER.forEach(([topic, own], i) => {
    const k = WEEKS[i], w = i + 1;
    assert.match(k.topic, topic); assert.equal(k.topic, units[i].t);
    assert.deepEqual(Object.keys(k.skills), CORE);
    for (const it of k.items) assert.ok([...CORE, ...own].includes(it.comp), `${it.id} is tagged ${it.comp}`);
    const main = own[0];
    assert.ok(k.items.some((it) => it.comp === main && it.measured), `week ${w} has a marked ${main} item`);
    for (const c of CORE.slice(0, 3)) assert.ok(k.items.some((it) => it.comp === c && it.measured), `week ${w} has a marked ${c} item`);
    for (const c of k.lesson.comps) assert.ok(c === "creativity" || k.items.some((it) => it.comp === c), `week ${w} lists ${c} but has no item for it`);
    assert.deepEqual(weekRubric4(w).map((r) => [r.comp, r.d]), CORE.map((c) => [c, k.skills[c]]));
    good++;
  });
  assert.equal(good, 14);
});

test("the item index has every item once, under its own id", () => {
  assert.equal(ITEMS.length, WEEKS.flatMap((k) => k.items).length);
  assert.equal(Object.keys(BY_ID).length, ITEMS.length);
  for (const x of ITEMS) {
    assert.deepEqual(Object.keys(x), ["id", "v", "was", "type", "week", "comp", "move", "measured", "item"]);
    assert.ok(x.item.id === x.id && x.item.k === x.type && x.item.week === x.week && !("s" in x.item));
  }
  const was = ITEMS.filter((x) => x.was);
  assert.equal(new Set(was.map((x) => x.was)).size, was.length);
});

test("every marked item has a hint, and hints go to marked items only", () => {
  for (const x of ITEMS) assert.equal(typeof x.item.hint === "string" && x.item.hint.length > 20, x.measured, x.id);
});

test("in \"make the call\", the AI is right about as often as not and its answer can't be guessed", () => {
  const calls = ITEMS.filter((x) => x.type === "call").map((x) => x.item);
  const right = calls.filter((c) => c.ai.pick === c.a);
  assert.equal(calls.length, 23); assert.equal(right.length, 10);
  const weeks = (list) => new Set(list.map((c) => c.week)).size;
  assert.ok(weeks(right) >= 7 && weeks(calls.filter((c) => c.ai.pick !== c.a)) >= 7, "both kinds are spread over the term");
  // no place on screen holds more than two thirds of the right answers, or of the AI's right suggestions
  const spread = (list, at) => Math.max(...[0, 1, 2, 3].map((p) => list.filter((c) => callOrder(c).indexOf(at(c)) === p).length)) / list.length;
  assert.ok(spread(calls, (c) => c.a) < 0.67, "right answers: " + spread(calls, (c) => c.a));
  assert.ok(spread(right, (c) => c.a) < 0.67, "AI right: " + spread(right, (c) => c.a));
  // always taking the AI's advice, or never taking it, is wrong at least 4 times in 10
  assert.ok(right.length / calls.length >= 0.4 && right.length / calls.length <= 0.6);
});

test("moves.js: a wrong shape is caught", () => {
  const m = JSON.parse(JSON.stringify(WEEKS[0].moves)), items = WEEKS[0].items;
  assert.deepEqual(checkMoves(m, 1, items).errors, []);
  assert.ok(checkMoves({ ...m, week: 2 }, 1, items).errors.length);
  assert.ok(checkMoves({ ...m, design: { ...m.design, checks: [] } }, 1, items).errors.length);
  assert.ok(checkMoves({ ...m, moment: { ...m.moment, type: "party" } }, 1, items).errors.length);
  assert.ok(checkMoves({ ...m, matched: { q: "a", o: ["a"], a: 3, w: "b", comp: "systems" } }, 1, items).errors.length === 2);
  assert.ok(checkMoves({ ...m, hints: { "w09-nope": "x" } }, 1, items).warnings.length);
  assert.ok(checkMoves(null, 1, items).errors.length);
});

test("no page or script still uses an old competency id", () => {
  for (const f of ["studio.src.html", ...fs.readdirSync(root).filter((x) => /^studio-.*\.js$/.test(x))]) assert.doesNotMatch(read(f), /["'-](computational|aiconcepts|responsible)\b["';:)]/, f);
});
