// The weekly summary for staff, signed study packs for students, and what the tutor sends.
const { test } = require("node:test"), assert = require("node:assert/strict");
const { open, boot, Ev } = require("./studio-page.js");
const Q = "Which <i>total</i> is right?";
const weekly = (o) => ({ week: 11, now: 12, open: false, smallest: 10, missed: [{ id: "w11-a", q: Q, tried: "10 to 19", missed: "60%" }], topics: [{ topic: "4a", students: "20 to 29" }], questions: [{ id: "w11-a", q: Q }, { id: "w11-b", q: "Another?" }], pack: null, change: null, changes: [], ...o });
async function cls(role, api, features) { const b = boot(role); b.class.features = { serverMarking: true, ...features }; const p = open({ boot: b, persona: role, api }); await p.settle(); return p; }

test("staff: totals wait for the week to close, and saving a change to a signed pack says it hides the pack", async () => {
  let pack = null, D = weekly(); const sent = [];
  const p = await cls("ta", (m, u, b) => { if (m === "POST") { sent.push([u, b]); pack = u.endsWith("/sign") ? { ...pack, rev: pack.rev + 1, signed: b.on ? { by: "Jamie Fox", at: "2027-03-30T12:00:00Z" } : null } : { ...b, week: 11, rev: b.rev + 1, editedBy: "Jamie Fox", signed: null }; return { pack }; }
    return u.startsWith("/class/weekly") ? D : u === "/class/pulse" ? { smallest: 10, weeks: [{ week: 11, answers: "10 to 19", clear: { clear: "almost everyone", mostly: "almost no one", unclear: "almost no one" }, explain: { yes: "50%", partly: "50%", no: "almost no one" } }] } : undefined; });
  p.run('go("packs")'); await p.settle();
  assert.match(p.$("#pk").textContent, /60% missed it, of 10 to 19 students/); assert.match(p.$("#pk").textContent, /almost everyone/); assert.match(p.$("#pk").textContent, /Which <i>total/);
  p.type('[data-pf="points"]', "Look at the total row."); p.click("[data-psave]"); await p.settle();
  assert.deepEqual(sent[0], ["/class/packs/11", { title: "Week 11 review", points: "Look at the total row.", items: ["w11-a"], reads: sent[0][1].reads, rev: 0 }]);
  assert.match(p.$('[data-k="state"]').textContent, /can't see this yet/); assert.equal(p.doc.activeElement, p.$('[data-k="state"]'));
  p.click("[data-psign]"); await p.settle(); assert.match(p.$('[data-k="state"]').textContent, /Students can see this pack/);
  p.type('[data-pf="title"]', "New title"); assert.equal(p.$("[data-psign]").disabled, true, "an unsaved change can't be signed");
  D = weekly({ open: true, missed: [], topics: [] }); p.$("[data-pweek]").value = "12"; p.$("[data-pweek]").dispatchEvent(new Ev("change")); await p.settle();
  assert.match(p.$("#askDlg").textContent, /isn't saved/, "typed text is never dropped without asking"); p.click("[data-askok]"); await p.settle();
  assert.equal(p.$("#pk").textContent.match(/Totals appear after the week closes\./g).length, 3);
});
test("student: a signed pack is drawn as text, and nothing is drawn without one", async () => {
  const packs = [{ week: 11, title: "Week 11 <b>review</b>", points: "One\n<img src=x onerror=alert(1)>", items: [{ id: "w11-a", q: Q }], reads: ["4a"] }];
  const p = await cls("student", (m, u) => (u === "/me/packs" ? { packs } : undefined)); p.run('go("week",{week:NOW})'); await p.settle();
  assert.match(p.$("#pkS").textContent, /Week 11 <b>review<\/b>/); assert.equal(p.$("#pkS img"), null); assert.match(p.$("#pkS").textContent, /Reconcile Before You Chart/);
  const none = await cls("student", (m, u) => (u === "/me/packs" ? { packs: [] } : undefined)); none.run('go("week",{week:NOW})'); await none.settle();
  assert.equal(none.$("#pkS").innerHTML, "");
  const old = await cls("student", () => undefined, { serverMarking: false }); old.run('go("week",{week:NOW})'); await old.settle(); assert.equal(old.$("#pkS"), null);
});
test("the tutor sends the week and a reading id, and never the question", async () => {
  const b = boot("student"); b.class.features = { serverMarking: true };
  const p = open({ boot: b, persona: "student", api: () => undefined }); await p.settle();
  const src = p.run("LS.sample.toString()"); assert.match(src, /me\/topics/);
  assert.ok(/body:JSON\.stringify\(\{week:NOW,topic:ID\[m\[1\]\]\}\)/.test(src), "only the week and the id");
  // the companion still writes the line this reads
  const comp = require("fs").readFileSync(require("path").join(__dirname, "..", "companion.html"), "utf8");
  assert.ok(comp.includes('"\\n\\nSOURCES:\\n"+srcBlock(hits)') && comp.includes('`[S${j+1}] ${c.id?`Reading ${numOf(c.id)} "${R[c.id].t}"'));
  p.run('go("aikey")'); await p.settle(); assert.match(p.text(), /not your question/);
});
