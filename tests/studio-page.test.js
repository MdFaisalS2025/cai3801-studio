// What the built Studio page keeps, asks and announces. Run node build-site.js first, then: node --test tests/
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const { open, boot, Ev } = require("./studio-page.js");
const LONG = "I built the approval flow, tested it against the control total and one row is still not sure.";
const RUB = [{ id: "c1", name: "Critical thinking", d: "Checks the claim.", max: 5, min: 1, comp: "critical" }, { id: "c2", name: "Communication", d: "Says it plainly.", max: 5, min: 1, comp: "communication" }];
const sub = (id, x) => Object.assign({ id, userId: "s1", name: "Riley Morgan " + id, section: "001", key: "w10-build", week: 10, text: "Text of " + id, submittedAt: "2027-03-26T12:00:00Z", status: "submitted", rubric: RUB, ai: { crit: [{ id: "c1", ai: 3, conf: 0.9 }, { id: "c2", ai: 4, conf: 0.9 }], flags: [] }, rev: 1, version: 1 }, x || {});
const queueApi = (subs, seen) => (m, p, b) => {
  if (seen) seen.push([m, p, b]);
  if (p.startsWith("/class/queue")) return { items: subs, rubrics: {}, total: subs.length, cursor: 0, nextCursor: null, prevCursor: null, counts: { scope: { total: subs.length, reviewed: 0 }, status: {}, section: {}, week: {} } };
  if (/^\/subs\/[^/]+$/.test(p)) return { sub: subs.find((s) => p.endsWith(s.id)) };
  if (p.startsWith("/class/snapshot")) return boot("ta").snapshot;
  if (/^\/(canvas-files|class\/(roster|groups|accesslog))/.test(p)) return null; /* the page draws its "did not load" state */
  if (/review$/.test(p)) return { sub: Object.assign({}, subs.find((s) => p.includes(s.id)), { status: "released", ta: b.scores, comment: b.comment, rev: 2 }) };
  if (p.includes("/discuss/")) return { week: 12, group: "A", prompt: "What did you check?", posts: [], people: [], groups: {}, escalated: [], podMembers: [] };
  return /participation/.test(p) ? undefined : { invites: [], notes: [], subs: [] };
};

const inMode = (role, gradebook) => { const b = boot(role); b.class.features = { gradebook }; return b; };
test("every text patch over a page still finds its text", async () => {
  for (const role of ["student", "ta", "faculty"]) for (const live of ["", "studio", "canvas"]) {
    const p = open(live ? { boot: inMode(role, live), api: queueApi([sub("a", { status: "faculty", why: "flagged" })]) } : { persona: role });
    await p.settle();
    const views = p.run(`[...new Set(PERSONAS[ST.persona].nav.map(n=>n[0]))].filter(v=>v!=="tutor").concat(ST.persona==="student"?["week","practice","prompt","trainer","agent","role","verify","review","library"]:[])`);
    for (const v of views) { p.run(`go(${JSON.stringify(v)},{})`); await p.settle(); assert.ok(p.html().length > 100, `${role} ${v} is empty`); }
    assert.equal(p.run('[...SWAP_MISS].join(" and ")'), "", `${role}, ${live || "demo"}`);
  }
});

test("in a Canvas class, changes made before the move become the draft, and leaving the page saves typing", async () => {
  const b = inMode("student", "canvas"); b.state = { studio: { done: { "w3-build": true }, reflect: { "w3-build": "sent" }, rev: { "w3-build": { txt: "changed", gev: "", aiuse: "None" } } } };
  const p = open({ boot: b, api: queueApi([]) }); await p.settle(); p.run('go("week",{week:3,opened:{3:"w3-build"}})'); await p.settle();
  assert.equal(p.$("#txt").value, "changed"); assert.equal(p.run('!!ST.rev["w3-build"]'), false);
  p.type("#txt", "changed again"); p.fire("pagehide"); assert.equal(p.run('ST.reflect["w3-build"]'), "changed again");
});

test("typed scores stay with their submission when the queue redraws, and clear once confirmed", async () => {
  const p = open({ persona: "ta" }); await p.settle(); p.run('go("queue")'); await p.settle();
  const ids = p.$$("[data-sel]").map((b) => b.dataset.sel), first = p.run("ST.sel");
  p.type('[data-score="c1"]', "2"); p.run("render()");
  assert.equal(p.$('[data-score="c1"]').value, "2");
  p.click(`[data-sel="${ids.find((x) => x !== first)}"]`); p.click(`[data-sel="${first}"]`);
  assert.equal(p.$('[data-score="c1"]').value, "2");
  p.type("#fb", "Clear work, and the control total is right."); p.click("#confirmStay");
  assert.equal(p.run(`ST.queue.find(s=>s.id==="${first}").ta.c1`), 2);
  assert.equal(p.run("Object.keys(QDRAFT).length"), 0);
});

test("a blank score is asked for, not saved as 1", async () => {
  const p = open({ persona: "ta" }); await p.settle(); p.run('go("queue")'); await p.settle();
  p.type("#fb", "Clear work, and the control total is right."); p.type('[data-score="c2"]', ""); p.click("#confirmStay");
  assert.equal(p.run("ST.queue.find(s=>s.id===ST.sel).status"), "ai_suggested");
  assert.ok(p.doc.activeElement === p.$('[data-score="c2"]'));
});

test("in a class, scores and feedback survive a class data refresh and a reload of the list", async () => {
  const p = open({ boot: boot("ta"), api: queueApi([sub("a"), sub("b")]) }); await p.settle(); p.run('go("queue")'); await p.settle();
  p.click('[data-sel="a"]'); await p.settle(); p.type('[data-score="c1"]', "5"); p.type("#fb", "Half a comment"); p.doc.activeElement.blur();
  p.click('[data-sel="b"]'); await p.settle(); change(p, '[data-qf="sort"]', "name"); await p.settle();
  p.click('[data-sel="a"]'); await p.settle();
  assert.equal(p.$('[data-score="c1"]').value, "5"); assert.equal(p.$("#fb").value, "Half a comment");
});

const change = (p, s, v) => { const e = p.$(s); e.value = v; e.dispatchEvent(new Ev("change")); };
const week = async (st, x) => { const p = open(Object.assign({ persona: "student", state: Object.assign({ view: "week", week: 10, opened: { 10: "w10-build" } }, st || {}) }, x || {})); await p.settle(); return p; };
test("the evidence link and the AI answer are part of the draft, and the AI answer is required", async () => {
  const p = await week();
  assert.ok(!p.$('input[name="aiuse"]:checked'), "no answer is chosen for the student");
  p.type("#txt", LONG); p.type("#gev", "https://example.edu/work"); p.click('[data-savetxt="w10-build"]');
  assert.equal(p.run('!!ST.done["w10-build"]'), false); assert.equal(p.doc.activeElement.name, "aiuse");
  p.click('input[value="Ideas"]'); p.run('go("home")'); p.run('go("week",{week:10})');
  assert.equal(p.$("#gev").value, "https://example.edu/work"); assert.equal(p.$('input[name="aiuse"]:checked').value, "Ideas"); assert.equal(p.$("#txt").value, LONG);
  p.click('[data-savetxt="w10-build"]'); assert.equal(p.run('ST.aiuse["w10-build"]'), "Ideas");
});

test("edits to submitted work are kept apart from it and marked unsent", async () => {
  const p = await week({ done: { "w10-build": true }, reflect: { "w10-build": LONG }, gev: { "w10-build": "https://example.edu/a" }, aiuse: { "w10-build": "None" } });
  p.type("#txt", LONG + " One more line."); p.fire("pagehide");
  assert.match(p.win.localStorage.getItem("studio-v1"), /One more line/, "leaving the page saves it");
  assert.equal(p.run('ST.reflect["w10-build"]'), LONG, "what was submitted is unchanged");
  p.run("render()"); assert.equal(p.$("#txt").value, LONG + " One more line."); assert.match(p.text(), /Unsent changes/);
  p.click('[data-savetxt="w10-build"]'); assert.match(p.run('ST.reflect["w10-build"]'), /One more line/); assert.doesNotMatch(p.text(), /Unsent changes/);
});

test("a failed submission leaves the changes unsent", async () => {
  const b = boot("student", { state: { studio: { view: "week", week: 10, opened: { 10: "w10-build" }, done: { "w10-build": true }, reflect: { "w10-build": LONG }, gev: { "w10-build": "https://example.edu/a" }, aiuse: { "w10-build": "None" } } } });
  const p = open({ boot: b, api: (m, u) => (u === "/me/submissions" ? undefined : u === "/me/grades" ? { subs: [] } : { rev: 1 }) }); await p.settle();
  p.type("#txt", LONG + " Fixed."); p.click('[data-savetxt="w10-build"]'); await p.settle();
  assert.equal(p.run('ST.reflect["w10-build"]'), LONG); assert.match(p.text(), /Unsent changes/); assert.match(p.text(), /Not submitted/);
});

test("a save the server puts off for a moment is sent again: progress, companion, lab and activity", async () => {
  let slow = true; const got = {};
  const p = open({ boot: boot("student"), api: (m, u, b) => { if (m === "GET") return undefined; if (slow) return { $status: 429 }; got[u] = b; return { rev: 1 }; } }); await p.settle();
  p.run('ST.goal="kept";save();LS.saveComp({note:"kept"});window.CAI_LAB.save({note:"kept"});logEvent("tried","w3-check",3)'); await p.settle(2000);
  assert.deepEqual(Object.keys(got), []); slow = false; await p.settle(15000);
  assert.equal(got["/me/state/studio"].data.goal, "kept"); assert.equal(got["/me/state/companion"].data.note, "kept"); assert.equal(got["/me/state/lab"].data.note, "kept"); assert.equal(got["/me/events"].events[0].object, "w3-check");
});

test("each state keeps its own lab work", async () => {
  const p = open({ persona: "student", state: { view: "labs", labw: 5 } }); await p.settle();
  const s = p.$("#labstate"), was = s.value, other = p.run(`LB_STATES.find(x=>x!=="${was}")`);
  p.run('lbLab(5).done[0]={note:"mine"};lbLab(7).i=2');
  const pick = (v) => change(p, "#labstate", v);
  pick(other); assert.equal(p.run("lbDoneN(5)"), 0); pick(was);
  assert.equal(p.run("lbDoneN(5)"), 1); assert.equal(p.run("lbLab(7).i"), 2);
});

test("a class keeps no tutor questions in the browser and clears old ones", async () => {
  const p = open({ boot: boot("student"), local: { tutorLog: "[1]" }, api: queueApi([]) }); await p.settle();
  assert.equal(p.win.localStorage.getItem("tutorLog"), null);
  const eng = fs.readFileSync(path.join(__dirname, "..", "tutor-engine.js"), "utf8"), fn = /function tlog\([^\n]*/.exec(eng)[0];
  for (const live of [true, false]) { const got = []; new Function("CLASSROOM", "localStorage", fn + ";tlog({q:'x'})")(live, { getItem: () => null, setItem: (k) => got.push(k) }); assert.equal(got.length, live ? 0 : 1); }
  assert.ok(fs.readFileSync(path.join(__dirname, "..", "companion.html"), "utf8").includes(fn), "run node sync-tutor.js");
});

test("participation is its own card on Home, outside the ungraded section", async () => {
  const part = { rules: { readMin: 5, read: 4, check: 3, reflect: 3 }, perWeek: 10, total: 20, max: 120, weeks: Array.from({ length: 12 }, () => ({ pts: 4, readMin: 3 })), standing: {} };
  const p = open({ boot: boot("student"), api: (m, u) => (u === "/me/participation" ? part : { notes: [], subs: [] }) }); await p.settle();
  const h = p.$$("#view h3").find((x) => /Participation this week/.test(x.textContent));
  assert.ok(h); assert.ok(!h.closest("details"));
});

test("a redraw keeps focus, the text cursor, open details and the scroll position", async () => {
  const p = await week({ week: 14, opened: { 14: "w14-build" } });
  const t = p.$('[data-port="decision"]'); t.focus(); t.setSelectionRange(2, 4); const d = p.$("details.sklbox"); d.open = true; p.win.scrollY = 300; p.run("render()");
  const n = p.doc.activeElement; assert.ok(n !== t); assert.equal(n.dataset.port, "decision"); assert.deepEqual([n.selectionStart, n.selectionEnd], [2, 4]);
  assert.equal(p.$("details.sklbox").open, true); assert.equal(p.win.scrollY, 300);
  const b = p.$('[data-step], [data-open]'); b.focus(); const key = b.dataset.open || b.dataset.step; p.run("render()"); assert.equal(p.doc.activeElement.dataset.open || p.doc.activeElement.dataset.step, key);
  p.run('go("lessons")'); assert.equal(p.doc.activeElement.localName, "h2", "a new page starts at its heading");
});

test("class data arriving in the background waits while someone is typing", async () => {
  const p = open({ boot: boot("faculty"), api: queueApi([]) }); await p.settle(); p.run('ST.rtab="students";go("roster")'); await p.settle();
  p.type("#rosterterm", "Ril"); const box = p.$("#rosterterm"); p.run("bgRender()"); assert.ok(p.$("#rosterterm") === box);
  box.blur(); p.run("bgRender()"); assert.ok(p.$("#rosterterm") !== box);
});

test("closing notifications returns focus only when the keyboard or the bell closed them", async () => {
  const p = await week();
  p.click("[data-bell]"); p.click("#txt"); assert.ok(!p.$("#npanel")); assert.ok(p.doc.activeElement === p.$("#txt"), "the field that was clicked keeps focus");
  p.run('go("home")'); p.click("[data-bell]"); p.key("Escape"); assert.equal(p.doc.activeElement.dataset.bell, "");
  p.click("[data-bell]"); p.click("[data-bell]"); assert.equal(p.doc.activeElement.dataset.bell, "");
});

test("the lab has an address, Back leaves it, and a link to a step opens that step", async () => {
  const p = await week({ week: 12, opened: {} }); p.run('go("lessons")'); p.run("LS.openLab(0)"); await p.settle();
  assert.equal(p.win.location.hash, "#lab"); assert.equal(p.run("ST.view"), "lab"); assert.equal(p.run("deskAt()"), 0);
  p.win.history.back(); await p.settle(); assert.equal(p.run("ST.view"), "lessons");
  const f = open({ persona: "student" }); await f.settle(); f.run("LS.openLab()"); await f.settle(); f.win.history.back(); await f.settle(); assert.equal(f.run("ST.view"), "home", "Back works from the first page too");
  const q = open({ persona: "student", hash: "#lab" }); await q.settle(); assert.equal(q.run("ST.view"), "lab");
});

test("class activity and the course plan can be read without color", async () => {
  const p = open({ persona: "faculty" }); await p.settle();
  p.run('ST.persona="ta";go("activity")'); let t = p.$("#view table");
  assert.ok(t && t.querySelector("caption")); assert.equal(t.querySelectorAll('th[scope="col"]').length, p.run("NOW") + 1); assert.equal(t.querySelectorAll('th[scope="row"]').length, 32);
  assert.ok(t.querySelectorAll("td").every((c) => /^[0-4]$/.test(c.textContent.trim())));
  p.run('ST.persona="faculty";go("planner")'); t = p.$("#view table"); const heads = t.querySelectorAll('th[scope="col"]').map((x) => x.textContent.trim());
  assert.equal(new Set(heads).size, heads.length, heads.join(", ")); assert.ok(t.querySelectorAll(".pdot i").every((d) => d.parentNode.textContent.trim()), "every dot has its name"); assert.equal(t.querySelectorAll('th[scope="row"]').length, 14);
  p.run('go("fhome")'); assert.ok(p.$$("#view svg").every((s) => s.getAttribute("aria-hidden") === "true" || s.closest('[aria-hidden="true"]') || (s.getAttribute("role") === "img" && s.getAttribute("aria-label"))));
});

test("help and labels match how the page behaves", async () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "studio-server.js"), "utf8"), comp = fs.readFileSync(path.join(__dirname, "..", "companion.html"), "utf8");
  assert.match(comp, /"4\.1 to 4\.3[^\n]*r:\["3a"\]/); assert.match(src, /openReading\('r-3a'\)">Read 4\.1 on API keys/);
  assert.ok(!/oldest work first/.test(src));
  const p = open(); await p.settle(); p.click('[data-persona="student"]');
  for (let w = 1; w < 12; w++) { p.run(`go("week",{week:${w},opened:{${w}:"w${w}-build"}})`); if (p.run(`!!ST.done["w${w}-build"]`)) assert.ok(p.$("#txt").value.length > 40, "week " + w); }
});

test("removing an account asks in the app's own dialog, and only the right email deletes", async () => {
  const seen = [], p = open({ boot: boot("faculty"), api: queueApi([], seen) }); await p.settle(); p.run('ST.rtab="students";go("roster")'); await p.settle();
  p.click('[data-rdel="s1"]'); await p.settle(); assert.ok(p.$("#askDlg").open);
  p.click("[data-askok]"); await p.settle(); assert.ok(!!p.$("#askDlg"), "stays open until the email matches"); assert.ok(!seen.some((x) => /delete$/.test(x[1])));
  p.click("[data-askno]"); await p.settle(); assert.ok(!p.$("#askDlg")); assert.equal(p.doc.activeElement.dataset.rdel, "s1");
  p.click('[data-rdel="s1"]'); await p.settle(); p.type("#askT", "riley@example.edu"); p.click("[data-askok]"); await p.settle(); assert.deepEqual(seen.find((x) => /delete$/.test(x[1]))[2], { confirm: "riley@example.edu" });
  p.click("[data-ractive]"); await p.settle(); p.click("[data-askok]"); await p.settle(); assert.ok(seen.some((x) => /active$/.test(x[1])));
  p.run('go("planner")'); p.type("#pp-read", "9"); p.run('go("fhome")'); await p.settle(); assert.equal(p.run("ST.view"), "planner"); p.click("[data-askno]"); await p.settle(); assert.equal(p.run("ST.view"), "planner");
  p.run('go("fhome")'); await p.settle(); p.click("[data-askok]"); await p.settle(); assert.equal(p.run("ST.view"), "fhome");
});

test("the page looks for a local model only after someone asks for one", async () => {
  const p = open({ persona: "faculty", host: "localhost" }); await p.settle();
  assert.deepEqual(p.fetched.filter((u) => /11434/.test(u)), []);
  p.run('go("settings")'); p.click("[data-localai]"); await p.settle(); assert.ok(p.fetched.some((u) => /11434/.test(u)));
  assert.match(p.text(), /isn't running/); assert.equal(p.win.localStorage.getItem("cai-local-ai"), null, "a failed try isn't repeated on every load");
  const shim = fs.readFileSync(path.join(__dirname, "..", "ollama-shim.js"), "utf8"); let hits = 0;
  const w = { location: { hostname: "localhost" }, localStorage: { getItem: () => null } }; new Function("window", "location", "localStorage", "fetch", shim)(w, w.location, w.localStorage, () => { hits++; return Promise.reject(new Error("off")); });
  assert.equal(hits, 0);
});

const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
test("field, right and wrong borders stand out in light and dark", () => {
  const css = fs.readFileSync(path.join(__dirname, "..", "studio.html"), "utf8").split("</style>")[0];
  const read = (dark) => { const v = {}; for (const m of css.matchAll(/(:root(?:\[data-theme="dark"\])?)\{([^}]*)\}/g)) if (dark || m[1] === ":root") for (const d of m[2].matchAll(/--([\w-]+):\s*(#[0-9a-f]{3,6})\b/gi)) v[d[1]] = d[2].length === 4 ? "#" + [...d[2].slice(1)].map((c) => c + c).join("") : d[2]; return v; };
  for (const dark of [false, true]) { const v = read(dark); for (const k of ["field", "gain", "loss"]) for (const on of ["sheet", "paper"]) assert.ok(ratio(v[k], v[on]) >= 3, `${dark ? "dark" : "light"} ${k} on ${on}`); }
  assert.ok(!/border(-color)?:[^;}]*#b3261e/.test(css), "one fixed red can't work on both backgrounds");
  for (const s of [/\.right::after\{content:"✓ [A-Z]/, /\.wrong::after\{content:"✗ [A-Z]/]) assert.match(css, s);
});

test("the Prompt Lab accepts the real Technology margin and its example keeps the mistake to catch", async () => {
  const p = open({ persona: "student" });
  const [data, ok, bad] = JSON.parse(p.run(`(()=>{const t=PROMPT_TASKS.find(x=>x.id==="caption");return JSON.stringify([t.data,checkNumbers("17.4%",t.allowed)[0].ok,checkNumbers(t.example,t.allowed).filter(n=>!n.ok).map(n=>n.raw)]);})()`));
  const [sales, profit] = /Technology[^$]*\$([\d,]+), profit \$([\d,]+)/.exec(data).slice(1).map((v) => +v.replace(/,/g, ""));
  assert.equal((100 * profit / sales).toFixed(1), "17.4"); assert.equal(ok, true); assert.deepEqual([...bad], ["21%"]);
});

test("the reviewer tour only names buttons the page has", async () => {
  const p = open({ persona: "student" }); await p.settle(); p.run("CMT={}");
  p.click('[data-act="tour"]'); assert.ok(!/Leave feedback/.test(p.doc.getElementById("tourDlg").textContent));
});

test("a Canvas class keeps every text patch with released and waiting work", async () => {
  const b = inMode("student", "canvas"); b.grades = [{ key: "w3-build", week: 3, status: "released", releasedAt: "2027-02-10T12:00:00Z", scores: { c1: 4, c2: 4, c3: 4 }, comment: "Clear.", rubric: [] }, { key: "w5-build", week: 5, status: "pending" }];
  const p = open({ boot: b, api: queueApi([]) }); await p.settle();
  for (const v of ["home", "grades", "help", "myactivity"]) { p.run(`go("${v}",{})`); await p.settle(); }
  p.run('go("week",{week:6,opened:{6:"w6-build"}})'); await p.settle();
  assert.equal(p.run('[...SWAP_MISS].join(" and ")'), "");
});

test("Prompt insights and Features fold their detail without losing any", async () => {
  const p = open({ persona: "faculty" }); await p.settle(); p.run('go("features",{})');
  for (const [g, n, d] of JSON.parse(p.run("JSON.stringify(FEATURES)"))) assert.ok(p.text().includes(g) && p.text().includes(n) && p.text().includes(d), n);
  assert.equal(p.$$("details.fold").some((d) => d.open), false); p.click('[data-ff="Live"]'); assert.ok(p.$$("details.fold").every((d) => d.open));
  p.run('go("pinsights",{})'); for (const h of ["Class average by week", "Which parts students use", "AI fluency: the 4Ds", "What students ask the tutor", "Prompt gallery"]) assert.ok(p.text().includes(h), h);
  assert.equal(p.$("#pgal").open, false); p.click("[data-pf]"); assert.equal(p.$("#pgal").open, true, "a filter opens the prompts it filters"); p.run("render()"); assert.equal(p.$("#pgal").open, true);
});

test("Apply shows one stage at a time, keeps what was typed, and opens the stage a missing answer is on", async () => {
  const p = await week(), shown = () => p.$$("[data-apsec]").filter((s) => !s.hidden).map((s) => s.dataset.apsec).join();
  assert.equal(shown(), "1"); p.click('[data-apstage="w10-build|2"]'); assert.equal(shown(), "2"); assert.equal(p.doc.activeElement.id, "ap2");
  p.type("#txt", LONG); p.click('.apnav [data-apstage="w10-build|3"]'); assert.equal(shown(), "3"); assert.equal(p.$("#txt").value, LONG);
  p.click('[data-savetxt="w10-build"]'); assert.equal(shown(), "2", "the link is missing"); assert.equal(p.doc.activeElement.id, "gev");
  p.type("#gev", "https://example.edu/work"); p.click('[data-savetxt="w10-build"]'); assert.equal(shown(), "3", "the AI answer is missing"); assert.equal(p.doc.activeElement.name, "aiuse");
  p.run('go("home")'); p.run('go("week",{week:10})'); assert.equal(shown(), "3"); assert.equal(p.$("#txt").value, LONG);
  p.click('.apnav [data-apstage="w10-build|1"]'); assert.equal(p.$$(".apnav [aria-current]").length, 1);
});
test("in Canvas mode the last stage keeps Copy, Download and the tick, and saved work opens on it", async () => {
  const b = inMode("student", "canvas"); b.state = { studio: { view: "week", week: 6, opened: { 6: "w6-build" }, done: { "w6-build": true }, reflect: { "w6-build": LONG } } };
  const p = open({ boot: b, api: queueApi([]) }); await p.settle();
  for (const s of ["[data-cvcopy]", "[data-cvdown]", "[data-cvsave]", "[data-cvhand]"]) { const e = p.$(s); assert.ok(e, s); const sec = e.closest("[data-apsec]"); assert.equal(sec.dataset.apsec, "3"); assert.equal(sec.hidden, false); }
  assert.match(p.$("#ap3").textContent, /Check and hand in/);
});

const side = (p) => p.$$("#side .nv span").map((s) => s.textContent.replace(/ Week \d+$/, "").trim());
test("the student menu has seven places at most, leaves out what is off, and links every other page from its group", async () => {
  const p = open({ persona: "student" }); await p.settle(); const off = !p.run('!!EXTRA_VIEWS.moments');
  const want = ["Home", "This week", "Practice", "Labs", ...(off ? [] : ["Class activities"]), "Readings & tutor", "My progress"];
  assert.deepEqual(side(p).slice(1, 1 + want.length), want);
  for (const n of p.run('PERSONAS.student.nav.map(n=>n[0])')) { if (n === "tutor" || n === "skills") continue; p.run(`go("${n}")`); await p.settle(); assert.ok(n === "home" || p.$$("#side [aria-current]").length === 1, n); assert.ok(p.$(`#side [data-v="${n}"]`) || p.$(`.subnav [data-v="${n}"]`), n + " has no link"); }
  p.run('go("prompt")'); assert.ok(p.$('.subnav [data-v="practice"]').getAttribute("aria-current")); p.click('.subnav [data-v="library"]'); assert.equal(p.run("ST.view"), "library");
});
test("every old student address still opens a page", async () => {
  const same = ["home", "lessons", "labs", "practice", "review", "library", "build", "grades", "myactivity", "myprompts", "prompt", "trainer", "agent", "role", "verify", "lab", "progress", "moves", "tutor"];
  for (const [hash, view] of [...same.map((v) => [v, v]), ["week-5", "week"], ["skills", "progress"], ["discuss", "moments"], ["help", "home"], ["queue", "home"], ["nonsense", "home"]]) {
    const p = open({ persona: "student", hash: "#" + hash }); await p.settle(); assert.equal(p.run("ST.view"), view, hash);
  }
  const b = boot("student"); b.class.features = Object.assign({}, b.class.features, { pods: false });
  for (const [hash, view] of [["discuss", "moments"], ["help", "help"], ["aikey", "aikey"], ["skills", "skills"]]) { const p = open({ boot: b, hash: "#" + hash, api: queueApi([]) }); await p.settle(); assert.equal(p.run("ST.view"), view, hash); assert.ok(p.html().length > 100, hash); }
  const c = open({ boot: inMode("student", "canvas"), api: queueApi([]) }); await c.settle(); c.run('go("grades")'); assert.match(c.text(), /Grades are in Canvas/); assert.ok(!c.$('.subnav [data-v="grades"]'));
});
test("Account and Help sit under the student's name, and the phone bar's More opens the menu and takes focus back", async () => {
  const p = open({ boot: boot("student"), api: queueApi([]) }); await p.settle(); const s = side(p);
  assert.deepEqual(s.slice(-3), ["Account", "Help", "Sign out"]);
  assert.deepEqual(p.$$("#phonebar span").map((x) => x.textContent), ["Home", "This week", "Practice", "Readings", "More"]);
  p.click(".phmore"); assert.equal(p.$(".phmore").getAttribute("aria-expanded"), "true"); p.click(".ux-close"); assert.ok(p.doc.activeElement === p.$(".phmore"));
  const f = open({ persona: "faculty" }); await f.settle(); assert.equal(f.$("#phonebar").hidden, true); assert.ok(!f.$(".subnav"));
});

test("the first visit asks for one call, once, and it changes no XP, badge, streak or record", async () => {
  const count = 'JSON.stringify([myXP(),BADGES.map(b=>!!b.test()),weekStreak(),(ST.events||[]).length,ST.quiz,ST.done,ST.ls||null])';
  const p = open({ boot: boot("student"), api: queueApi([]) }); await p.settle();
  const was = p.run(count), sent = p.calls.length; assert.ok(p.$(".ux-first")); p.click('[data-firstpick="approve"]');
  assert.match(p.$(".ux-first").textContent, /An AI chose/); assert.equal(p.doc.activeElement.id, "uxFcr"); assert.equal(p.run("ST.seenStart"), true);
  assert.equal(p.run(count), was); p.click('.ux-first [data-act="hidestart"]'); assert.ok(!p.$(".ux-first")); assert.equal(p.doc.activeElement.id, "uxToday"); await p.settle();
  assert.equal(p.calls.slice(sent).some((c) => /events|answers/.test(JSON.stringify(c))), false);
  const skip = open({ persona: "student" }); await skip.settle(); skip.click('.ux-first [data-act="hidestart"]'); skip.run('go("week")'); skip.run('go("home")'); assert.ok(!skip.$(".ux-first"));
  const b = boot("student", { state: { studio: { homeSeen: true } } }), again = open({ boot: b, api: queueApi([]) }); await again.settle(); assert.ok(!again.$(".ux-first"), "a returning student never sees it");
});
test("Home has a line with all 14 weeks, and each opens its week", async () => {
  const p = open({ persona: "student" }); await p.settle(); const w = p.$$(".ux-line button"); assert.equal(w.length, 14);
  assert.equal(p.$$('.ux-line [aria-current="date"]').length, 1); assert.match(w[13].getAttribute("aria-label"), /^Week 14: .+, coming up$/); p.click(w[2]); assert.equal(p.run("ST.view+ST.week"), "week3");
});

test("the menu, Home, first call, Practice and This week work in the page a server-marked class gets", async () => {
  const { studentPage } = await import("../platform/backend/classroom/student-page.js");
  const html = studentPage(fs.readFileSync(path.join(__dirname, "..", "studio.html"), "utf8")), b = boot("student"); b.class.features = { serverMarking: true, moves: true };
  const q = queueApi([]), p = open({ boot: b, html, api: (m, u, x) => (u === "/me/progress" ? progress({}) : /progress|moves|moments|packs|goal|portfolio/.test(u) ? undefined : q(m, u, x)) }); await p.settle();
  assert.equal(p.run("LSETS[12].length"), 0, "no practice data in this page");
  assert.ok(p.$(".ux-first")); p.click('[data-firstpick="counter"]'); assert.match(p.$(".ux-first").textContent, /Good call/); p.click('.ux-first [data-act="hidestart"]');
  for (const v of p.run("PERSONAS.student.nav.map(n=>n[0])").concat(["week", "review", "prompt", "trainer", "agent", "role", "verify"])) { p.run(`go("${v}")`); await p.settle(); if (v !== "tutor") assert.ok(p.html().length > 100, v); assert.doesNotMatch(p.text(), /undefined|NaN/, v); }
  for (const w of [1, 12, 14]) { p.run(`go("week",{week:${w}})`); await p.settle(); assert.match(p.text(), new RegExp("Week " + w)); }
  assert.equal(p.run('[...SWAP_MISS].join(" and ")'), "");
});

test("a reading has one toolbar: the Studio's Back and Next go into the reader's own bar and work from there", async () => {
  const p = open({ persona: "student", state: { view: "week", week: 11 } }); await p.settle(); const sent = [];
  p.$("#compFrame").contentWindow = { CompanionAPI: { open() {}, bar: (x) => sent.push(x) } }; p.run("compReady=true;NOW<14");
  p.click('[data-open="w11-read"]'); await p.settle(); const bar = sent[sent.length - 1]; assert.equal(p.run("ST.view"), "tutor");
  assert.ok(p.$("#readBack").classList.contains("hidden")); assert.deepEqual([...bar.filter((x) => x.run).map((x) => x.t + " " + x.more)], ["← Back to Week 11", "Get ahead to Week 12"]);
  bar[0].run(); assert.equal(p.run("ST.view+ST.week"), "week11");
});
test("one word per idea on student pages", async () => {
  const p = open({ persona: "student" }); await p.settle();
  for (const v of p.run("PERSONAS.student.nav.map(n=>n[0])").concat("week", "review")) { if (v === "tutor") continue; p.run(`go("${v}")`); await p.settle(); assert.doesNotMatch(p.text() + p.$("#side").textContent, /Course schedule|Desk Tutor|Course companion|weekly build|Practice tools/, v); }
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, "..", "companion.html"), "utf8"), /Desk Tutor/);
});

/* Every student page has to be in the menu, in the links above a page, or behind a button on a page that is. */
const lost = async (p) => {
  const all = [...new Set([...p.run("SPAGES"), ...p.run("PERSONAS.student.nav.map(n=>n[0])"), ...p.run('Object.values(EXTRA_VIEWS).filter(v=>v.roles.includes("student")).map(v=>v.id)'), ...p.run('SLOTS.filter(s=>!s.role||s.role==="student").map(s=>s.view)')])].map((v) => p.run(`sPage(${JSON.stringify(v)})`));
  const seen = new Set(["home"]), todo = ["home"], links = () => [...p.$$("#side button"), ...p.$$("#view button")].map((b) => b.dataset.v || (b.dataset.go && JSON.parse(b.dataset.go).view) || (/^w12-lab$/.test(b.dataset.open || "") && "lab")).filter(Boolean);
  const add = (v) => { v = p.run(`sPage(${JSON.stringify(v)})`); if (!seen.has(v)) { seen.add(v); todo.push(v); } };
  while (todo.length) { const v = todo.shift(); if (v === "tutor" || v === "lab") continue; p.run(`go("${v}",${v === "week" ? "{week:NOW}" : "{}"})`); await p.settle(); links().forEach(add); }
  for (const v of new Set(all)) if (!seen.has(v)) for (const from of [...seen]) { // a page a feature opens with its own button
    if (from === "tutor" || from === "lab" || seen.has(v)) continue; p.run(`go("${from}",${from === "week" ? "{week:NOW}" : "{}"})`); await p.settle(); const n = p.$$("#view button[data-mvx], #view button[data-pf], #view button[data-pgopen]").length;
    for (let i = 0; i < n && !seen.has(v); i++) { const b = p.$$("#view button[data-mvx], #view button[data-pf], #view button[data-pgopen]")[i]; if (!b) break; b.click(); await p.settle(); if (p.run("ST.view") === v) seen.add(v); else if (p.run("ST.view") !== from) { p.run(`go("${from}")`); await p.settle(); } }
  }
  // a Canvas class with no old grades has no grades page to link to; its old address says where grades are
  return [...new Set(all)].filter((v) => !seen.has(v) && !(v === "grades" && !p.run('PERSONAS.student.nav.some(n=>n[0]==="grades")')));
};
test("no student page is out of reach, in the demo and in a Studio, Canvas and server-marked class", async () => {
  const demo = open({ persona: "student" }); await demo.settle(); const week = (n) => JSON.parse(demo.run(`JSON.stringify(answersApi().week(${n}))`)); // the same shape the server sends
  const q = queueApi([]), api = (m, u, x) => (/^\/me\/weeks\//.test(u) ? week(+u.split("/").pop()) : /progress|moves|moments|packs|goal|portfolio/.test(u) ? undefined : q(m, u, x));
  const { studentPage } = await import("../platform/backend/classroom/student-page.js");
  const on = inMode("student", "canvas"); Object.assign(on.class.features, { serverMarking: true, groupGoal: true, courseGoal: true, fileCheck: true, groups: true, pods: false });
  for (const o of [{ persona: "student" }, { boot: boot("student"), api }, { boot: inMode("student", "canvas"), api }, { boot: on, api, html: studentPage(fs.readFileSync(path.join(__dirname, "..", "studio.html"), "utf8")) }]) {
    const p = open(o); await p.settle(); assert.deepEqual([...await lost(p)], []);
  }
  const p = open({ persona: "student" }); await p.settle(); p.run('addView({id:"orphan",title:"Orphan",roles:["student"],nav:false,html:()=>"<div class=page><h2>Orphan</h2></div>"})');
  assert.deepEqual([...await lost(p)], ["orphan"], "the check notices a page nobody links to");
});
test("the portfolio has its own link on My progress, and Check my file shows on Labs and the week 5 page", async () => {
  const p = open({ persona: "student" }); await p.settle(); p.run('go("progress")'); await p.settle(); p.click('.subnav [data-v="portfolio"]'); await p.settle();
  assert.equal(p.run("ST.view"), "portfolio"); assert.equal(p.$('#side [data-v="progress"]').getAttribute("aria-current"), "true");
  const b = boot("student"); b.class.features = { fileCheck: true }; const q = queueApi([]), c = open({ boot: b, api: (m, u, x) => (/progress|moves|moments|packs|goal/.test(u) ? undefined : q(m, u, x)) }); await c.settle();
  c.run('go("labs",{labw:5})'); await c.settle(); assert.ok(c.$("#fc"), "Labs, week 5"); c.run('go("week",{week:5,labw:null,opened:{5:"w5-build"}})'); await c.settle(); assert.ok(c.$("#fc"), "the week 5 assignment");
  assert.ok(c.$("#fc").closest('[data-apsec="1"]'), "in the first stage, next to the lab");
});
test("Course overview comes first in the instructor's menu, with grading here or in Canvas", async () => {
  for (const mode of ["studio", "canvas"]) { const p = open({ boot: inMode("faculty", mode), api: queueApi([]) }); await p.settle(); const t = p.$$("#side .nv span").map((b) => b.textContent.trim()); assert.equal(t[1], "Course overview", mode); assert.ok(t.includes("Term evidence"), mode); }
});
test("no staff menu lists a page twice", async () => {
  for (const persona of ["ta", "faculty"]) { const p = open({ persona }); await p.settle(); const t = p.$$("#side button").map((b) => b.textContent.trim()); assert.equal(new Set(t).size, t.length, persona + ": " + t.filter((x, i) => t.indexOf(x) !== i)); }
});
test("a message on screen is inside the main landmark, and the page names its language", async () => {
  const p = open({ persona: "student" }); await p.settle(); p.run('toast("Saved")');
  assert.ok(p.$("#content").contains(p.$(".toast"))); assert.match(p.$(".toast").textContent, /Saved/);
  assert.match(fs.readFileSync(path.join(__dirname, "..", "studio.html"), "utf8"), /^<html lang="en">/);
});
test("a class that keeps no prompts has no card about them, and TA help fits TA groups", async () => {
  const b = boot("faculty"); b.class.features = { serverMarking: true }; const f = open({ boot: b }); await f.settle(); f.run('go("fhome")'); assert.ok(!/How the class prompts AI/.test(f.text()));
  const t = boot("ta"); t.class.features = { groups: true, serverMarking: true }; const p = open({ boot: t }); await p.settle(); p.run('go("help")'); assert.match(p.text(), /Your instructor sends password reset links/);
});
test("the prompt note says who keeps prompts, and it is true for a student's own key, a local AI, the course AI and no AI", async () => {
  const KEPT = "The course doesn't save them. This browser keeps them until you sign out.";
  const note = async (features, ai, consent) => { const b = boot("student"); b.class.features = features; b.user.promptConsent = consent; const p = open({ boot: b, api: queueApi([]) }); await p.settle(); p.run(`Object.assign(AI,${JSON.stringify(ai)})`); return p.run("promptVisibility()"); };
  const never = { serverMarking: true };
  const own = await note(never, { provider: "byok", vendor: "gemini" }), local = await note(never, { provider: "ollama" }), course = await note({ ...never, aiSource: "usf" }, { provider: "server" }), off = await note({ ...never, aiSource: "off" }, { provider: null });
  for (const t of [own, local, course, off]) { assert.ok(t.includes(KEPT), t); assert.doesNotMatch(t, /stay in this browser|isn't saved/); }
  assert.match(own, /goes from this browser to Gemini/); assert.match(local, /AI on this computer/); assert.match(course, /through our server to the course's own AI/); assert.match(off, /AI is off in this class, so nothing is sent to one/);
  assert.ok((await note({}, { provider: "server" }, false)).includes(KEPT));
  const shared = await note({}, { provider: "server" }, true); assert.ok(!shared.includes("doesn't save")); assert.match(shared, /can see the prompts you write/); assert.doesNotMatch(shared, /isn't saved/);
});
test("the log of what students did is called Student activity, apart from Class activities, and its old address works", async () => {
  const p = open({ persona: "ta", hash: "#activity" }); await p.settle(); assert.equal(p.run("ST.view"), "activity"); assert.equal(p.$("#view h2").textContent, "Student activity"); assert.match(p.doc.title, /^Student activity/);
  const names = p.$$("#side button").map((b) => b.textContent.trim()); assert.ok(names.includes("Student activity") && names.includes("Class activities")); assert.ok(!names.includes("Class activity"));
  const c = open({ boot: inMode("ta", "canvas"), hash: "#activity", api: queueApi([]) }); await c.settle(); assert.equal(c.$("#view h2").textContent, "Student activity");
});
test("a TA's group card comes under the page title on Overview and My students", async () => {
  const b = inMode("ta", "canvas"); b.class.features.groups = true; b.snapshot.groups = [{ id: "g1", name: "Group 1", n: 2, joined: 2, via: "own" }]; const p = open({ boot: b, api: queueApi([]) }); await p.settle();
  for (const v of ["tahome", "roster"]) { p.run(`go("${v}")`); await p.settle(); const t = p.$$("#view h2, #view h3").map((h) => h.tagName + h.textContent); assert.match(t[0], /^H2/, v); assert.ok(t.includes("H3Your group"), v); }
});

/* what /me/progress sends: weeks 1 to 12. at: { week: [moves done] }; x: { week: fields of that week } */
const ALLM = ["judge", "design", "say", "stretch"];
const progress = (at, x, more) => ({ lines: [], ai: { caught: 0, missed: 0, trusted: 0, doubted: 0 }, ended: false, weeks: Array.from({ length: 12 }, (_, i) => { const w = i + 1, d = at[w] || at.all || [];
  return Object.assign({ week: w, required: ALLM, moves: Object.fromEntries(ALLM.map((k) => { const need = k === "judge" ? 5 : 1; return [k, { need, have: d.includes(k) ? need : 0, done: d.includes(k) }]; })), credited: ALLM.every((k) => d.includes(k)), late: false, corrected: false }, (x || {})[w]); }), ...more });
const STEPS = (...ws) => Object.fromEntries(ws.flatMap((w) => ["read", "practice", w === 12 ? "lab" : "build", "reflect"].map((k) => [`w${w}-${k}`, true])));
const moving = async (state, answer, features, extra) => { const b = boot("student", { state: { studio: { homeSeen: true, seenStart: true, nday: 0, nwelcomed: true, nseenWeek: 12, ...state } } }); b.class.features = { serverMarking: true, gradebook: "canvas", ...features }; Object.assign(b, extra);
  const q = queueApi([]), box = { answer }; const p = open({ boot: b, api: (m, u, y) => (u === "/me/progress" ? box.answer : /^\/me\/weeks|moments|packs|goal|portfolio/.test(u) ? undefined : q(m, u, y)) }); p.box = box; await p.settle(); return p; };
test("Home doesn't call a week done while its moves are open, and the next required move comes next", async () => {
  const p = await moving({ done: STEPS(12) }, progress({ 12: ["judge"] })); p.run('go("home")'); await p.settle(); const t = p.text();
  assert.match(t, /4 of 4 steps done · 1 of 4 moves done/); assert.doesNotMatch(t, /This week is done|All four steps are done|Preview week 13|Week 12 counts/);
  assert.match(p.$(".ux-next").textContent, /Start Design it/); assert.equal(p.$('.ux-line [aria-current="date"]').querySelector("i").textContent, "");
  p.click(".ux-next [data-pgopen]"); await p.settle(); assert.equal(p.run("ST.view+ST.mv.w+ST.mv.m"), "moves12design");
  p.run('go("myactivity")'); await p.settle(); assert.doesNotMatch(p.text(), /This week is done/); assert.match(p.text(), /1 of 4 moves done/); assert.match(p.$(".mynow .btn").textContent, /Start Design it/);
  p.run('go("lessons")'); await p.settle(); assert.match(p.$(".srow.now .ws").textContent, /3 moves left/);
});
test("a week is done when its steps and moves are done, and it counts only when the server says so", async () => {
  const all = { all: ALLM }, done = STEPS(...Array.from({ length: 12 }, (_, i) => i + 1));
  const home = async (x, more) => { const p = await moving({ done }, progress(all, x, more)); p.run('go("home")'); await p.settle(); return p; };
  const p = await home(); assert.match(p.text(), /This week is done\. Week 12 counts\./); assert.match(p.text(), /Preview week 13/); assert.match(p.text(), /Caught up/);
  p.run('go("myactivity")'); await p.settle(); assert.match(p.text(), /This week is done\. Week 12 counts\./);
  assert.match((await home({ 12: { credited: null } })).text(), /This week is done\. There is no due date yet/);
  assert.match((await home({ 12: { credited: false, late: true } })).text(), /This week is done\. It isn't counted yet/);
  assert.match((await home({ 12: { credited: false, corrected: true } })).text(), /Your instructor changed the credit/);
  const old = await home({ 5: { moves: progress({}).weeks[4].moves, credited: false } }); assert.match(old.$("#uxMiss").parentNode.textContent, /Week 5.*4 moves left/); assert.doesNotMatch(old.text(), /Caught up/);
  const practice = await home({ 12: { required: [], moves: progress({}).weeks[11].moves, credited: false } }); assert.match(practice.text(), /This week is done\./); assert.doesNotMatch(practice.text(), /counts/);
  const over = await home({ 12: { moves: progress({}).weeks[11].moves, credited: false } }, { ended: true }); assert.match(over.text(), /The class has ended/); assert.ok(!over.$(".ux-next .btn")); assert.ok(!over.$("#uxMiss"));
});
test("moves that haven't loaded, or didn't, never count as done", async () => {
  const done = STEPS(...Array.from({ length: 12 }, (_, i) => i + 1)), p = await moving({ done }, undefined); p.run('go("home")'); await p.settle();
  const claims = /This week is done|Caught up|Week 12 counts|moves done/; assert.doesNotMatch(p.text(), claims); assert.match(p.text(), /Your moves didn't load/); assert.equal(p.$$(".ux-line .done").length, 0);
  const asked = p.calls.filter((c) => c[1] === "/me/progress").length; p.run("render()"); await p.settle(); assert.equal(p.calls.filter((c) => c[1] === "/me/progress").length, asked, "no request loop");
  p.run('go("lessons")'); await p.settle(); assert.equal(p.$$(".ws.done").length, 0); p.run('go("myactivity")'); await p.settle(); assert.doesNotMatch(p.text(), claims);
  p.box.answer = progress({ all: ALLM }); p.click("[data-pgretry]"); await p.settle(); assert.match(p.text(), /This week is done/);
  const slow = await moving({ done }, new Promise(() => {})); slow.run('go("home")'); await slow.settle(); assert.match(slow.text(), /Checking your moves/); assert.doesNotMatch(slow.text(), claims);
});
test("a class without moves, and the open demo, keep their own rule for a done week", async () => {
  const b = boot("student", { state: { studio: { homeSeen: true, done: STEPS(12) } } }), p = open({ boot: b, api: queueApi([]) }); await p.settle(); p.run('go("home")'); await p.settle();
  assert.match(p.text(), /All four steps are done/); assert.doesNotMatch(p.text(), /move/); assert.equal(p.run("wkStatus(12)[1]"), "Complete");
  const d = open({ persona: "student" }); await d.settle(); assert.match(d.$(".ux-today").textContent, /of 4 moves done/); assert.match(d.$(".ux-next").textContent, /Judge it/); assert.equal(d.run("wkStatus(7)[1]===\"Complete\"&&!weekMoves(7).left.length||weekMoves(7).left.length>0"), true);
});
test("Dot only says what is true, and never 'the next step'", async () => {
  const say = async (state, answer) => { const p = await moving(state, answer); return JSON.parse(p.run("JSON.stringify(ST.nlog||[])")); };
  const cheer = (l) => l.some((n) => n.sub === "cheer");
  assert.equal(cheer(await say({ done: STEPS(12) }, progress({ 12: ["judge"] }))), false); assert.equal(cheer(await say({ done: STEPS(12) }, undefined)), false); assert.equal(cheer(await say({ done: STEPS(12) }, progress({ all: ALLM }))), true);
  const p = await moving({ done: STEPS(12), nwelcomed: false }, progress({ all: ALLM })), w = JSON.parse(p.run("JSON.stringify(ST.nlog[0])"));
  assert.equal(w.sub, "welcome"); assert.match(w.body, /Week 12 is done/); assert.equal(w.act.label, "Open Week 12"); assert.doesNotMatch(w.body + w.act.label, /next step|Next:/);
  p.run(`for(const [k,N] of Object.entries(NUDGES))for(const t of [...N.playful,...N.plain]){const c=nCtx();if(k!=="welcome"&&!c.next&&/\\{next|\\{todo|\\{stepName/.test(t))continue;const x=nFill(t,c);if(/\\{|undefined|the next step/.test(x))throw new Error(x);}`);
  const m = await moving({ done: STEPS(12), nwelcomed: false }, progress({ 12: ["judge"] })), n = JSON.parse(m.run("JSON.stringify(ST.nlog[0])")); assert.equal(n.act.label, "Start: Design it"); m.run("nRun(ST.nlog[0])"); await m.settle(); assert.equal(m.run("ST.view+ST.mv.m"), "movesdesign");
  const old = open({ persona: "student", state: { nday: 0, nlog: [{ id: "n1", kind: "reminders", title: "Meet Dot", body: "Hi", at: "2027-04-01T12:00:00Z", act: { open: null, label: "Start: the next step" } }] } }); await old.settle(); assert.doesNotMatch(old.run("nItemHTML(ST.nlog.find(n=>n.id==='n1'))"), /next step/);
});
test("Make one call is only for a student with no work on record", async () => {
  const first = async (studio, x) => { const b = boot("student", { state: { studio } }); Object.assign(b, x); const p = open({ boot: b, api: queueApi([]) }); await p.settle(); return !!p.$(".ux-first"); };
  assert.equal(await first({}), true); assert.equal(await first({ done: { "w3-read": true } }), false); assert.equal(await first({ reflect: { "w3-build": "A draft" } }), false);
  assert.equal(await first({}, { grades: [{ key: "w3-build", week: 3, status: "pending" }] }), false);
  const mv = async (answer) => !!(await moving({ homeSeen: false, seenStart: false }, answer)).$(".ux-first");
  assert.equal(await mv(progress({})), true); assert.equal(await mv(progress({ 3: ["say"] })), false); assert.equal(await mv(undefined), false, "not known, so not claimed");
});
test("staff menus sit under short headings, keep every page, and the two roster pages have names that differ", async () => {
  const b = inMode("faculty", "canvas"); b.class.features.groups = true; const p = open({ boot: b, api: queueApi([]) }); await p.settle();
  const heads = p.$$("#side .navg"); assert.deepEqual(heads.map((g) => p.doc.getElementById(g.getAttribute("aria-labelledby")).textContent), ["Today", "Grading", "Students", "Course", "You"]);
  for (const g of heads) assert.equal(g.getAttribute("role"), "group");
  const ids = p.$$("#side [data-v]").map((x) => x.dataset.v); for (const v of p.run("PERSONAS.faculty.nav.map(n=>n[0])")) assert.ok(ids.includes(v) || v === "features", v);
  const t = p.$('.navg[aria-labelledby="ng-students"]').textContent; assert.match(t, /Accounts & invitations/); assert.match(t, /Canvas roster and TA groups/);
  for (const v of ["roster", "groups"]) { p.run(`go("${v}")`); await p.settle(); assert.equal(p.$("#view h2").textContent.trim(), p.$('#side [aria-current="page"] span').textContent.trim(), v); }
  const a = open({ persona: "ta" }); await a.settle(); assert.deepEqual(a.$$("#side .navh").map((x) => x.textContent), ["Today", "Grading", "Students", "Course"]);
});
test("a week that doesn't load is asked for once, not in a loop, and Try again asks again", async () => {
  const p = await moving({}, progress({})), n = () => p.calls.filter((c) => c[1] === "/me/weeks/12").length; p.run('MVS.openMove(12,"judge")'); await p.settle();
  const was = n(); assert.ok(was <= 2, was + " requests"); assert.match(p.text(), /Try again/); p.click('[data-mvx="reload|12"]'); await p.settle(); assert.equal(n(), was + 1);
});
test("a tap on the phone bar while a page slides in ends the slide and counts", async () => {
  const p = open({ boot: boot("student"), api: queueApi([]) }); await p.settle(); const at = p.$('#phonebar [data-v="practice"]'); assert.ok(at);
  p.win.__at = at; p.run("window.__skip=0;go.vt={skipTransition(){window.__skip++;}};document.elementFromPoint=()=>window.__at;document.querySelector('#phonebar').getBoundingClientRect=()=>({top:700});");
  const tap = (y) => p.run("(()=>{const e=new Event('click',{bubbles:true});e.clientX=100;e.clientY=" + y + ";document.documentElement.dispatchEvent(e);})()");
  tap(300); await p.settle(); assert.equal(p.run("window.__skip"), 0); assert.notEqual(p.run("ST.view"), "practice");
  tap(720); await p.settle(); assert.equal(p.run("window.__skip"), 1); assert.equal(p.run("ST.view"), "practice");
});
test("the readings frame says its language, and the readings' lists have headings in order", () => {
  const src = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "studio.src.html"), "utf8"), comp = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "companion.html"), "utf8");
  assert.match(src, /f\.srcdoc=COMP_HTML\.replace\([^;]*<html lang="en">/); assert.ok(!/class="it"[^\n]*<h4/.test(comp));
});
test("a save says whose page it is, and a page from another sign-in says so and stops", async () => {
  const b = boot("student"), base = queueApi([]); let puts = [];
  const p = open({ boot: b, api: (m, u, x) => { if (m === "PUT" && u === "/me/state/studio") { puts.push(x); return { status: 409, body: { error: "other_account" } }; } return base(m, u, x); } });
  await p.settle(); p.run("save()"); await p.settle(1600);
  assert.ok(puts.length); assert.equal(puts[0].owner, b.user.id); assert.match(p.$(".stalebar").textContent, /signed in with another account/);
  const n = puts.length; p.run("save()"); await p.settle(1600); assert.equal(puts.length, n);
});
