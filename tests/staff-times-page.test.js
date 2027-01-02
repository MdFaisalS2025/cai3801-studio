// TA contacts with times, the marking ticks, the weekly reminders, similar ideas and the student's common idea note.
const { test } = require("node:test"), assert = require("node:assert/strict");
const { open, boot, Ev } = require("./studio-page.js");
async function cls(role, api, features) { const b = boot(role); b.class.features = { ...b.class.features, serverMarking: true, groups: true, ...features }; const p = open({ boot: b, persona: role, api }); await p.settle(); return p; }
const list = (marking) => ({ on: true, open: true, week: 6, firstWeek: 1, how: ["Email"], outcomes: [], removeReasons: [], size: 12, groups: [{ id: "g1", name: "Group 1", ta: "Jamie" }], group: "g1", at: null, counts: { students: 12, listed: 0, contacted: 0, replied: 0 }, list: [], others: [], marking });
const group = (o) => ({ id: "g1", name: "Group <1>", ta: "Jamie", students: 12, listed: 3, contacted: 1, replied: 1, credited: 8, creditedPct: 67, asked: 4, waiting: 1, replyDays: 2.5, markDays: 0.4, marked: 3, toMark: 5, ...o });

test("faculty: usual times and what is waiting; a dash until there is enough", async () => {
  const p = await cls("faculty", (m, u) => (u === "/class/contacts/overview" ? { on: true, week: 6, minCell: 10, lastWeek: 5, gradebook: "canvas", groups: [group(), group({ id: "g2", name: "Group 2", replyDays: null, markDays: 1, waiting: 0 })] } : u.startsWith("/class/contacts") ? list(null) : undefined));
  p.run('go("contacts")'); await p.settle(); const rows = [...p.$("#ct table").querySelectorAll("tr")].map((r) => r.textContent);
  assert.match(rows[1], /Group <1>/); assert.match(rows[1], /2\.5 days1 waiting/); assert.match(rows[1], /Under 1 day3 of 5 weeks/); assert.match(rows[2], /–1 day3 of 5/);
  assert.match(p.$("#ct").textContent, /checking off the week as marked/); assert.equal(p.$("[data-marked]"), null);
});
test("a TA ticks a week as marked, and can take it back", async () => {
  const at = { 4: "2027-02-10T15:00:00Z" }, sent = [];
  const p = await cls("ta", (m, u, b) => { if (u === "/class/contacts/marked") { sent.push(b); if (b.on) at[b.week] = "2027-02-16T15:00:00Z"; else delete at[b.week]; return { ok: true }; } return u.startsWith("/class/contacts") ? list([4, 5].map((week) => ({ week, at: at[week] || null }))) : undefined; });
  p.run('go("contacts")'); await p.settle(); assert.match(p.$("#ct").textContent, /Weekly marking: 1 week to finish/); assert.equal(p.$('[data-marked="4"]').checked, true);
  const t = p.$('[data-marked="5"]'); t.checked = true; t.dispatchEvent(new Ev("change")); await p.settle();
  assert.deepEqual(sent, [{ group: "g1", week: 5, on: true }]); assert.match(p.$("#ct").textContent, /Weekly marking: all done/);
  const back = p.$('[data-marked="4"]'); back.checked = false; back.dispatchEvent(new Ev("change")); await p.settle(); assert.deepEqual(sent[1], { group: "g1", week: 4, on: false });
});
test("faculty: how alike the ideas are, by group; TAs don't ask for it", async () => {
  const weekly = { week: 11, now: 12, open: false, smallest: 10, missed: [], topics: [], questions: [], pack: null, change: null, changes: [] }, asked = [];
  const api = (m, u) => { asked.push(u); return u.startsWith("/class/weekly") ? weekly : u === "/class/pulse" ? { smallest: 10, weeks: [] } : u === "/class/ideas" ? { smallest: 10, weeks: [{ week: 10, alike: 12, ai: null, groups: [] }, { week: 11, alike: 21, ai: 9, groups: [{ name: "Group <1>", alike: 30, ai: 8 }] }, { week: 12, open: true }] } : undefined; };
  const p = await cls("faculty", api); p.run('go("packs")'); await p.settle(); const t = p.$("#pk").textContent;
  assert.match(t, /Whole class219/); assert.match(t, /Group <1>308/); assert.match(t, /Week 10: like each other 12Week 11: like each other 21, like the AI's idea 9/);
  asked.length = 0; const ta = await cls("ta", api); ta.run('go("packs")'); await ta.settle(); assert.ok(!asked.includes("/class/ideas")); assert.doesNotMatch(ta.$("#pk").textContent, /How alike/);
});
test("student: the common idea note is plain, is not a mark, and is absent when the server sends nothing", async () => {
  const p = await cls("student", () => undefined), src = require("fs").readFileSync(require("path").join(__dirname, "..", "studio-moves.js"), "utf8");
  const note = new Function(/const commonNote=.*;/.exec(src)[0] + "return commonNote")();
  assert.equal(note({}), ""); assert.equal(note({ commonIdea: null }), ""); assert.match(note({ commonIdea: true }), /Many classmates.*This isn't a mark/); assert.match(note({ commonIdea: false }), /wasn't one of the most common/);
  assert.equal((src.match(/commonNote\(d\)/g) || []).length, 1); assert.ok(p);
});
