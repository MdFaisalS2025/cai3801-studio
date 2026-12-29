// Builds the week data from content/weeks: core/week-skills.js and core/item-index.js, and the data the Studio page carries.
// Usage: node build-weeks.js   (node build-site.js runs it first). The two core files are committed; CI checks they are current.
const fs = require("fs");
const path = require("path");
const { COMPETENCIES, isCompetency } = require("./core/competencies.js");
const { MEASURED } = require("./core/item-mark.js");
const { WEEKS, NN } = require("./content/index.js");
const CASES = require("./content/review-cases.js");
const SKILLS = ["critical", "design", "communication", "creativity"];
const MOVES = ["judge", "design", "say", "stretch"];
const MOMENTS = ["flaws", "vote", "contest", "brief", "teach", "bot", "portfolio", "call"];
const js = (x) => JSON.stringify(x).replace(/<\//g, "<\\/");

/** Problems in one moves.js. `items` are the week's items. Returns { errors, warnings }. */
function checkMoves(m, week, items) {
  const errors = [], warnings = [];
  const isText = (v) => typeof v === "string" && v.trim() !== "";
  const text = (v, at) => { if (!isText(v)) errors.push(`${at} needs text`); };
  const list = (v, at) => { if (!Array.isArray(v) || !v.length || !v.every(isText)) errors.push(`${at} needs a list of text`); };
  const obj = (v, at) => { const ok = !!v && typeof v === "object" && !Array.isArray(v); if (!ok) errors.push(`${at} is missing`); return ok; };
  if (!obj(m, "moves")) return { errors, warnings };
  if (m.week !== week) errors.push(`week is ${m.week}, expected ${week}`);
  if (obj(m.design, "design")) {
    text(m.design.task, "design.task"); list(m.design.checks, "design.checks");
    for (const part of ["fields", "example"]) if (obj(m.design[part], "design." + part)) for (const k of ["user", "decision", "fail", "approver"]) text(m.design[part][k], `design.${part}.${k}`);
  }
  if (obj(m.say, "say")) { for (const k of ["reader", "prompt", "example"]) text(m.say[k], "say." + k); list(m.say.checks, "say.checks"); }
  if (m.boss != null && obj(m.boss, "boss")) {
    for (const k of ["title", "prompt", "example"]) text(m.boss[k], "boss." + k);
    list(m.boss.checks, "boss.checks");
    const c = m.boss.client;
    if (c != null && obj(c, "boss.client")) {
      for (const k of ["name", "role", "opening", "closing"]) text(c[k], "boss.client." + k);
      list(c.pushback, "boss.client.pushback");
      if (!Array.isArray(c.facts) || !c.facts.length) errors.push("boss.client.facts needs a list");
      else c.facts.forEach((f, i) => { const at = `boss.client.facts ${i + 1}`; if (obj(f, at)) { text(f.id, at + " id"); text(f.answer, at + " answer"); list(f.ask, at + " ask"); } });
    }
  }
  if (obj(m.stretch, "stretch")) for (const k of ["problem", "limit", "sample"]) text(m.stretch[k], "stretch." + k);
  if (obj(m.story, "story")) { if (!Number.isInteger(m.story.act)) errors.push("story.act needs a number"); text(m.story.title, "story.title"); text(m.story.text, "story.text"); }
  if (obj(m.moment, "moment")) {
    if (!MOMENTS.includes(m.moment.type)) errors.push(`moment.type "${m.moment.type}" is unknown`);
    for (const k of ["title", "online", "backup"]) text(m.moment[k], "moment." + k);
    if (!(m.moment.minutes > 0)) errors.push("moment.minutes needs a number");
    list(m.moment.steps, "moment.steps"); obj(m.moment.data, "moment.data");
  }
  if (m.matched != null && obj(m.matched, "matched")) {
    const q = m.matched; text(q.q, "matched.q"); text(q.w, "matched.w"); list(q.o, "matched.o");
    if (!Number.isInteger(q.a) || !Array.isArray(q.o) || !(q.a >= 0 && q.a < q.o.length)) errors.push("matched.a is not one of the options");
    if (!isCompetency(q.comp)) errors.push(`matched.comp "${q.comp}" is unknown`);
  }
  if (m.hints != null && obj(m.hints, "hints")) for (const [id, h] of Object.entries(m.hints)) { text(h, "hints." + id); if (!items.some((it) => it.id === id && it.measured)) warnings.push(`hint for "${id}", which is not one of this week's marked items`); }
  return { errors, warnings };
}

/** Everything the build relies on. Returns { errors, warnings }, each line naming its week. */
function check(weeks) {
  const errors = [], warnings = [], seen = new Set(), was = new Set();
  weeks.forEach((k, i) => {
    const w = i + 1, at = (s) => errors.push(`week ${NN(w)}: ${s}`);
    if (k.week !== w) at("wrong week number");
    if (SKILLS.some((s) => typeof k.skills[s] !== "string" || k.skills[s].length < 30)) at("needs a line for each of the four skills");
    if (k.creative !== `w${NN(w)}-creative`) at("creative id");
    if (!k.rubric.length || !k.rubric.every((c) => isCompetency(c) && k.skills[c]) || new Set(k.rubric).size !== k.rubric.length) at("rubric rows need one competency each, with a skill line");
    if (!k.requiredMoves.length || !k.requiredMoves.every((m) => MOVES.includes(m))) at("required moves");
    if (!SKILLS.every((s) => k.lesson.comps.includes(s)) || !k.lesson.comps.every(isCompetency) || new Set(k.lesson.comps).size !== k.lesson.comps.length) at("lesson competencies");
    for (const it of k.items) {
      if (!new RegExp(`^w${NN(w)}-[a-z0-9]+(-[a-z0-9]+)*$`).test(it.id || "")) at(`item id "${it.id}"`);
      if (seen.has(it.id) || it.id === k.creative) at(`item id "${it.id}" is used twice`);
      seen.add(it.id);
      if (!Number.isInteger(it.v) || it.v < 1) at(`${it.id}: version`);
      if (it.was !== null && (!/^\d+:\d+$/.test(it.was) || was.has(it.was))) at(`${it.id}: old key "${it.was}"`);
      was.add(it.was);
      if (!isCompetency(it.comp)) at(`${it.id}: competency "${it.comp}"`);
      else if (!k.lesson.comps.includes(it.comp)) at(`${it.id}: "${it.comp}" is not in the lesson's competencies`);
      if (!MOVES.includes(it.move)) at(`${it.id}: move "${it.move}"`);
      if (it.measured !== MEASURED.includes(it.k)) at(`${it.id}: measured should be ${!it.measured}`);
    }
    if (k.moves) { const r = checkMoves(k.moves, w, k.items); r.errors.forEach((e) => at("moves.js: " + e)); r.warnings.forEach((e) => warnings.push(`week ${NN(w)}: moves.js: ${e}`)); }
  });
  return { errors, warnings };
}

const GENERATED = (from) => `// Generated by build-weeks.js from ${from}. Don't edit: change the week file, then run node build-site.js.\n`;

function weekSkillsJs(weeks) {
  const table = (pick) => weeks.map((k) => `  ${k.week}: ${pick(k)},`).join("\n");
  return GENERATED("content/weeks/NN/week.js") + `// What each week's assignment must show for the skills the course grades. The Studio shows these lines and the class server grades with them.
// Week 12 is the Discount Desk lab: the lines point at the lab's own questions, which keep their own points.
// [critical thinking, critical design, communication]
const WEEK_SKILLS = {
${table((k) => js(SKILLS.slice(0, 3).map((s) => k.skills[s])))}
};
// The creativity line, graded only with the four-row rubric.
const WEEK_CREATIVITY = {
${table((k) => js(k.skills.creativity))}
};
const SKILL_NAMES = [["critical", "Critical thinking"], ["design", "Critical design"], ["communication", "Communication"]];
/** Rubric version 3: three rows, 5 points each. The ids c1 to c3 are shared with older rubrics; the server keeps track of which one a submission used. */
function weekRubric(w) {
  const t = WEEK_SKILLS[w];
  return t ? SKILL_NAMES.map(([comp, name], i) => ({ id: "c" + (i + 1), name, comp, max: 5, d: t[i] })) : null;
}
/** Rubric version 4: met or not met, one skill in each row. d is this week's line; test is what the row looks for in any week. */
const SKILL_TESTS = [
  ["critical", "Critical thinking", "Checks the evidence and says what it does and doesn't show."],
  ["design", "Critical design", "Designs for a named user and decision, with a test for failure and a person who approves."],
  ["communication", "Communication", "Gives a named reader the point first, in words they can act on."],
  ["creativity", "Creativity", "Offers an option beyond the AI's first answer and says why it was kept or rejected."]];
function weekRubric4(w) {
  const t = WEEK_SKILLS[w];
  return t ? SKILL_TESTS.map(([comp, name, test], i) => ({ id: "s" + (i + 1), name, comp, min: 0, max: 1, scale: "met", d: [...t, WEEK_CREATIVITY[w]][i], test })) : null;
}
if (typeof module !== "undefined") module.exports = { WEEK_SKILLS, WEEK_CREATIVITY, SKILL_NAMES, SKILL_TESTS, weekRubric, weekRubric4 };
`;
}

function itemIndexJs(weeks) {
  const rows = weeks.flatMap((k) => k.items.map((it) => "  " + js({ id: it.id, v: it.v, was: it.was, type: it.k, week: k.week, comp: it.comp, move: it.move, measured: it.measured, item: { ...it, week: k.week } }) + ","));
  return GENERATED("content/weeks/NN") + `// Every public practice item with its key, for marking on the class server. Never send an item to a student as it is here: use redactItem in item-mark.js.
const ITEMS = [
${rows.join("\n")}
];
// creative is the id of the week's marked creativity question, which lives in the private bank.
const WEEKS = {
${weeks.map((k) => `  ${k.week}: ${js({ topic: k.topic, requiredMoves: k.requiredMoves, creative: k.creative })},`).join("\n")}
};
const BY_ID = Object.fromEntries(ITEMS.map((x) => [x.id, x]));
if (typeof module !== "undefined") module.exports = { ITEMS, BY_ID, WEEKS };
`;
}

/** The week data inside the Studio page: LSETS, MISSIONS, WEEK_LESSONS, MOVES (only the weeks written so far) and WEEK_MOVES. */
function pageJs(weeks) {
  const by = (pick) => "{\n" + weeks.map((k) => [k.week, pick(k)]).filter(([, v]) => v != null).map(([w, v]) => ` ${w}:${js(v)}`).join(",\n") + "}";
  return `/* week data from content/weeks (build-weeks.js) */
const LSETS=${by((k) => k.items.map((it) => ({ ...it, week: k.week })))};
const MISSIONS=${by((k) => k.mission)};
const WEEK_LESSONS=${by((k) => ({ t: k.topic, ...k.lesson }))};
const MOVES=${by((k) => k.moves)};
const WEEK_MOVES=${by((k) => k.requiredMoves)};
/* one extra review case for the open demo. A class gets its cases from the server, once the goal is met */
const CASE_SAMPLE=${js({ week: 1, ...CASES[1] })};`;
}

const problems = check(WEEKS);
if (problems.errors.length) throw new Error("build-weeks:\n" + problems.errors.join("\n"));
module.exports = { check, checkMoves, weekSkillsJs, itemIndexJs, pageJs, WEEKS };

if (require.main === module) {
  problems.warnings.forEach((w) => console.warn("build-weeks: " + w));
  // write only what changed, so a build on Windows doesn't touch files that differ only in line endings
  for (const [f, text] of [["week-skills.js", weekSkillsJs(WEEKS)], ["item-index.js", itemIndexJs(WEEKS)]]) {
    const p = path.join(__dirname, "core", f);
    if (!fs.existsSync(p) || fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n") !== text) fs.writeFileSync(p, text);
  }
  const all = WEEKS.flatMap((k) => k.items);
  console.log(`weeks ready: ${all.length} items, ${WEEKS.filter((k) => k.moves).length} of 14 weeks with moves. ` + COMPETENCIES.map((c) => `${c.id} ${all.filter((it) => it.comp === c.id).length}`).join(", "));
}
