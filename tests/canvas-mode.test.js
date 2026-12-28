// Canvas mode: the files a student hands in on Canvas. Fictional names only.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const C = require("../core/case-core.js");
const G = require("../grader/grade.js");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8").replace(/\r\n/g, "\n");

/** A whole function or one-line const from a page, by name. */
function part(src, name) {
  const line = new RegExp(`(?:^|\\n)(?:function ${name}\\(|const ${name}=)`).exec(src);
  assert.ok(line, name + " not found");
  const i = line.index + (src[line.index] === "\n" ? 1 : 0), rest = src.slice(i), end = /\n(?=(?:async )?function |const |let |after\[|\/\*)/.exec(rest);
  return rest.slice(0, end ? end.index : undefined);
}
function finished(st, name) {
  const ev = C.evidence(st), cid = C.caseIdFor(name, st), qs = C.requests(st, cid);
  return { name, section: "001", letter: name.split(" ").pop()[0], state: st, caseId: cid, practice: false,
    rec: { pick: "true", entry: String(Math.round(ev.tot[0])), verified: true, skipped: false },
    fc: { pred: C.predBucket(ev.fc.meet), mase: "0.7", typ: String(Math.round(ev.fc.typ)), q4: "It only extends past patterns." },
    wi: { picks: [ev.p1.sub, ev.p2.sub], guess: { [ev.p1.sub]: String(ev.c1), [ev.p2.sub]: String(ev.c2) }, checked: {}, q7: "Customers may buy less." },
    gd: { agent: "scripted", proposals: Object.fromEntries(qs.map((q) => [q.id, C.scriptedAgent(q, st)])), final: Object.fromEntries(qs.map((q) => [q.id, { d: C.truthFor(q, st).d }])) },
    memo: { drill: C.drillParts(st).findIndex((p) => p.ok === false && !p.dup), text: `Total sales were $${Math.round(ev.tot[0]).toLocaleString("en-US")}. Capping ${ev.p1.sub} at ${ev.c1}% and ${ev.p2.sub} at ${ev.c2}% adds about $${Math.round(ev.monthly)} a month against the $${ev.target.toLocaleString("en-US")} target. </script><b>` + "A pilot is the next step. ".repeat(8) }, reflect: "The agent was overruled twice.", done: { 0: 1, 1: 1, 2: 1, 3: 1, 4: 1, 5: 1 }, submittedAt: null };
}

test("the week 12 file a student downloads passes the grader", () => {
  const desk = read("desk.src.html");
  const S = finished("Ohio", "Avery Brooks");
  const code = ["esc", "money", "pct", "trace", "summary", "caseName", "caseHTML"].map((n) => part(desk, n)).join("\n");
  const [name, html] = vm.runInNewContext(`${code}\n;[caseName(),caseHTML()]`, { ...C, S });
  assert.equal(name, "DiscountDesk_Ohio_Avery_Brooks.html");
  const x = G.extractFromHtml(html);
  assert.ok(x.json && x.titleCode, "the data block and the code are where the grader looks");
  assert.deepEqual(C.validateExport(JSON.parse(x.json)), []);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dd-canvas-"));
  fs.writeFileSync(path.join(dir, "brooksavery_1001_5001_" + name), html);
  const [r] = G.gradeFolder(dir, {}).results;
  assert.equal(r.objective.pts, r.objective.max, JSON.stringify(r.items));
  assert.equal(r.codeCheck, "matches answers");
  assert.ok(!r.flags.some((f) => /data block|script|JSON/.test(f)), r.flags.join("; "));
});

const canvas = {};
vm.runInNewContext(read("studio-canvas.js") + "\n;Object.assign(out,{cvText,cvHTML});", { window: {}, out: canvas });
const work = { week: 4, title: "Prove <each> tool", name: "Avery O'Brooks", section: "001", date: "January 30, 2027", aiuse: "Checking", text: "I built a sheet & checked it.\n\n---\nEvidence link: https://example.com/a\nLab stations done: 3 of 3", lab: "Lab record: Tools\n1. Row count 9,994." };
test("the file for Canvas has the work, the lab record and the AI-use note", () => {
  const t = canvas.cvText(work);
  assert.match(t, /^Week 4: Prove <each> tool\n\nName: Avery O'Brooks\nSection: 001\nDate: January 30, 2027\n/);
  for (const s of ["MY WORK\nI built a sheet & checked it.", "CHECKS\nEvidence link: https://example.com/a", "LAB RECORD\nLab record: Tools", "HOW I USED AI\nFor checking."]) assert.ok(t.includes(s), s);
});
test("a lab record already in the text is not repeated, and empty parts are left out", () => {
  const t = canvas.cvText({ ...work, text: "Mine.\n\n" + work.lab, aiuse: "None", section: "" });
  assert.equal(t.split("Row count 9,994").length, 2);
  assert.ok(!t.includes("CHECKS") && !t.includes("Section") && t.includes("HOW I USED AI\nNone."));
});
test("the HTML file escapes everything a student typed", () => {
  const h = canvas.cvHTML({ ...work, name: "<img src=x onerror=alert(1)>", text: "</p><script>alert(1)</script>" });
  assert.ok(!/<script|<img/i.test(h));
  assert.match(h, /&lt;script&gt;/);
  assert.match(h, /<title>Week 4: Prove &lt;each&gt; tool<\/title>/);
});
test("the pages say Canvas is the record, and never that the Studio knows", () => {
  for (const f of ["studio-canvas.js", "desk.src.html"]) assert.match(read(f), /The Studio can't see Canvas, and Canvas is the record/);
});
test("everything Canvas mode replaces is a top-level name of the page", () => {
  const src = read("studio-canvas.js"), page = ["studio.src.html", "studio-ux.js", "studio-lessons.js", "studio-server.js"].map(read).join("\n");
  const names = new Set([...src.matchAll(/(?:^|[;{\s])(v[A-Z]\w+|taBoard|sideNav|act[A-Z]\w+|stepState|skillLinesHTML|topBar)=(?!=)/g)].map((m) => m[1]));
  assert.ok(names.size > 8, [...names].join());
  for (const n of names) assert.match(page, new RegExp(`^(?:async )?(?:function ${n}\\b|(?:let|var) (?:[^\\n]*[, ])?${n}\\b)`, "m"), n + " is not a global, so Canvas mode would stop with an error");
});
