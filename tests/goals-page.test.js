// The weekly goal, extra cases, check-in and "Caught it" marks on the student's pages.
const { test } = require("node:test"), assert = require("node:assert/strict");
const { open, boot, Ev } = require("./studio-page.js");
const { WEEKS } = require("../content/index.js"), CASES = require("../content/review-cases.js");

const GOAL = { week: 12, target: 80, figures: [{ who: "group", band: 0, label: "under 10%", met: false }, { who: "course", band: 60, label: "60%", met: false }], cases: [] };
const MARKS = { shown: true, marks: [{ itemId: "w07-x", week: 7, how: "overruled", q: "A made-up <b>question</b>" }] };
async function cls(features, api, role = "student") {
  const b = boot(role); b.class.features = Object.assign({}, b.class.features, { serverMarking: true, groups: true, groupGoal: true, courseGoal: true, caughtItWeek: 6 }, features);
  const p = open({ boot: b, persona: role, api: (m, path, body) => (api && api(m, path, body)) || (path === "/me/goal" ? GOAL : path === "/me/marks" ? MARKS : path.startsWith("/me/pulse") ? { answer: null, open: true, help: false } : undefined) });
  await p.settle(); return p;
}
const week = async (p, w = 12) => { p.run(`go("week",{week:${w}})`); await p.settle(); };

test("the goal is read out in words, with the same steps the picture shows", async () => {
  const p = await cls(); await week(p);
  const bars = p.$$("#gweek .gmb");
  assert.deepEqual(bars.map((b) => b.getAttribute("aria-label")), ["Your TA group: under 10% finished this week. The goal is 80%.", "The whole course: 60% finished this week. The goal is 80%."]);
  assert.deepEqual(bars.map((b) => b.querySelectorAll(".on").length), [0, 6]);
  assert.match(p.$("#gweek").textContent, /This figure doesn't show who has or hasn't finished\. It never affects your credit\./);
  assert.equal(p.$(".gcase"), null);
});
test("nothing is drawn when the server sends no figure, in another week, for staff, or in an older class", async () => {
  const none = await cls({}, (m, x) => x === "/me/goal" && { week: 12, figures: [], cases: [] }); await week(none);
  assert.equal(none.$("#gH"), null);
  const p = await cls(); await week(p, 5); assert.equal(p.$("#gH"), null);
  const old = await cls({ serverMarking: false, groups: false }); await week(old);
  assert.equal(old.$("#gweek"), null); assert.ok(!old.calls.some(([, x]) => /goal|pulse|marks/.test(x)));
  const ta = await cls({}, null, "ta"); assert.ok(!ta.calls.some(([, x]) => /\/me\/(goal|pulse|marks)/.test(x)));
});
test("an open case shows the story and keeps the strong answer behind a click", async () => {
  const p = await cls({}, (m, x) => x === "/me/goal" && { ...GOAL, figures: [{ who: "group", band: 90, label: "90% or more", met: true }], cases: [{ week: 12, ...CASES[12] }] });
  await week(p); assert.match(p.$("#gH").textContent, /Met/);
  assert.match(p.$(".gcase").textContent, /212/); assert.equal(p.$(".gcase details").open, false);
});
test("asking the TA for help says who sees it, and can be taken back", async () => {
  let help = false; const p = await cls({}, (m, x, b) => (x === "/me/contact-me" ? { answer: null, open: true, help: (help = b.help) } : null)); await week(p);
  assert.match(p.$(".ghelp").textContent, /Your TA will see your name/);
  p.click('[data-ghelp="on"]'); await p.settle(); assert.equal(help, true); assert.match(p.$(".ghelp").textContent, /You asked your TA to contact you/);
  assert.equal(p.doc.activeElement, p.$(".ghelp"), "focus stays with what changed");
  p.click('[data-ghelp="off"]'); await p.settle(); assert.equal(help, false);
  const no = await cls({ groups: false }); await week(no); assert.equal(no.$(".ghelp"), null);
});
test("the two questions wait for the four moves, can be skipped, and say they never change credit", async () => {
  const p = open({ persona: "student" }); await p.settle(); await week(p, 12); assert.equal(p.$("[data-gpulse]"), null);
  p.run("{const real=MVS.API.week;MVS.API.week=w=>{const d=real(w);for(const k of MV.ALL)d.moves[k].done=true;return d;};}");
  await week(p, 5);
  assert.match(p.$("#gweek").textContent, /Optional\. It never changes your credit\.[^]*never sees your answers or your name with them[^]*After the week closes/);
  const send = () => { p.$("[data-gpulse]").dispatchEvent(new Ev("submit")); return p.settle(); };
  await send(); assert.match(p.$(".gerr").textContent, /Answer both questions/);
  for (const s of ['[name="g-clear"][value="mostly"]', '[name="g-explain"][value="yes"]']) p.$("[data-gpulse] input" + s).click();
  await send();
  assert.match(p.$("#gweek").textContent, /Thanks for telling us/); assert.equal(p.run("ST.pulse[5].clear"), "mostly");
});
test("Caught it marks are drawn once, as text, and an empty answer before the first week draws nothing", async () => {
  const p = await cls(); p.run('go("progress")'); await p.settle();
  assert.equal(p.$$("#gmarks").length, 1); assert.match(p.$("#gmarks").textContent, /You overruled a wrong AIWeek 7: A made-up <b>question<\/b>/);
  assert.match(p.$("#gmarks").textContent, /no XP and no grade/);
  const early = await cls({}, (m, x) => x === "/me/marks" && { shown: false, marks: [] }); early.run('go("progress")'); await early.settle();
  assert.equal(early.$("#gM"), null);
});
test("there is a complete case for every week, in plain text, and none of them is in the page of a class", async () => {
  assert.deepEqual(Object.keys(CASES).map(Number), WEEKS.map((w) => w.week));
  for (const c of Object.values(CASES)) for (const k of ["title", "case", "ask", "answer"]) { assert.ok(c[k]); assert.ok(!/—|–/.test(c[k])); }
  const html = require("fs").readFileSync(require("path").join(__dirname, "..", "studio.html"), "utf8");
  for (let w = 2; w <= 14; w += 1) assert.ok(!html.includes(CASES[w].title), "week " + w + " must come from the server");
});
test("story chapters open by date and never wait for the goal", () => {
  const src = require("fs").readFileSync(require("path").join(__dirname, "..", "studio-progress.js"), "utf8");
  assert.match(src, /This chapter opens in Week/); assert.ok(!/GOALS|\/me\/goal/.test(src));
});
