// What a page does when someone else signs in, when its own sign-in ends, and when the network drops. Fictional people.
const { test } = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const { open, boot } = require("./studio-page.js");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8"), K = "w12-build", TEXT = "My plan is to cap the discount at ten percent and ask a person above that.";
const me = (id, state, rev) => { const b = boot("student"); b.user.id = id; b.user.name = id + " Example"; b.state = Object.assign({}, b.state, state ? { studio: state } : {}); b.revs = { studio: rev || 0, companion: 0, lab: 0 }; return b; };
/** A server for one browser. srv.who: who is signed in now; srv.down: no network; srv.lose: the next save arrives but its answer is lost. */
function world() { const db = {}, srv = { who: "maya", down: false, lose: false, puts: [], other: 0 }; let page = "";
  srv.api = (m, p, x) => { const from = page; if (srv.down) throw new Error("offline");
    if (srv.who && from !== srv.who) { srv.other++; return { status: 409, body: { error: "other_account", message: "x" } }; }
    if (p === "/whoami") return { user: srv.who ? { id: srv.who } : null };
    if (!srv.who) return { status: 401, body: { error: "unauthenticated", message: "Please sign in." } };
    if (m === "PUT") { const k = srv.who + p, was = db[k] || { rev: 0, data: null }; srv.puts.push([srv.who, p]); if (x.baseRev !== was.rev) return { status: 409, body: { error: "stale", rev: was.rev, data: was.data } };
      db[k] = { rev: was.rev + 1, data: x.data }; if (srv.lose) { srv.lose = false; throw new Error("offline"); } return { rev: was.rev + 1 }; }
    return p === "/me/events" ? { ok: true } : p === "/me/progress" ? { lines: [], weeks: [], ai: {} } : undefined; };
  srv.studio = (id) => db[id + "/me/state/studio"];
  srv.load = async (id, local) => { const s = srv.studio(id), p = open({ boot: me(id, s && JSON.parse(JSON.stringify(s.data)), s && s.rev), local, api: (m, u, x) => { page = p ? p.heads[p.heads.length - 1]["x-cai-user"] : id; return srv.api(m, u, x); } }); await p.settle(); return p; };
  return srv; }
const write = async (p, text) => { p.run(`keepDraft(${JSON.stringify(K)},{txt:${JSON.stringify(text)}})`); await p.settle(1600); };
const box = (p) => Object.assign({}, p.win.localStorage), draft = (p) => p.run(`draftOf(${JSON.stringify(K)}).txt`), unsent = (p, id) => Object.keys(box(p)).filter((k) => k.startsWith("cai-unsent:" + id + ":"));

test("every call to the class server says whose page it is", async () => {
  const w = world(), p = await w.load("maya"); await write(p, TEXT); p.run('nFetch();logEvent("read","r-1a",1)'); await p.settle(2000);
  assert.ok(p.calls.length > 2); p.heads.forEach((h, i) => assert.equal(h["x-cai-user"], "maya", p.calls[i].join(" ")));
  assert.equal(w.studio("maya").data.reflect[K], TEXT); assert.deepEqual(unsent(p, "maya"), [], "saved work isn't left in the browser");
  // one place: no other way out of the page, and no second copy of the real fetch
  for (const f of fs.readdirSync(path.join(__dirname, "..")).filter((x) => /^studio-.*\.js$|^studio\.src\.html$|^companion\.html$/.test(x))) { assert.ok(!/sendBeacon|XMLHttpRequest|EventSource\(|new WebSocket/.test(read(f)), f); if (f !== "studio-account.js") assert.ok(!/window\.fetch|x-cai-user/.test(read(f)), f); }
});
test("someone else signs in: one notice, nothing more is sent, the work waits for its owner and the other person never gets it", async () => {
  const w = world(), a = await w.load("maya"); w.who = "riley"; await write(a, TEXT);
  assert.equal(a.$$(".stalebar").length, 1); assert.match(a.$(".stalebar").textContent, /Someone else signed in in this browser\. This page has stopped saving\./); assert.match(a.$(".stalebar").textContent, /Sign in again/);
  const n = a.calls.length; await write(a, TEXT + " More."); a.run('nFetch();logEvent("read","r-1a",1);CLS.get("/me/grades")'); await a.settle(16000);
  assert.equal(a.calls.length, n, "no saving and no asking"); assert.equal(a.$$(".stalebar").length, 1); assert.ok(!w.studio("riley"));
  const b = await w.load("riley", box(a)); await write(b, "Riley's own words about pricing."); assert.ok(!JSON.stringify(w.studio("riley")).includes("My plan")); assert.ok(!b.run("JSON.stringify(ST)").includes("My plan")); assert.ok(!b.html().includes("My plan"));
  w.who = "maya"; const c = await w.load("maya", box(b)); await c.settle(1600);
  assert.equal(draft(c), TEXT + " More."); assert.equal(w.studio("maya").data.reflect[K], TEXT + " More."); assert.deepEqual(unsent(c, "maya"), []); assert.ok(!c.run("JSON.stringify(ST)").includes("Riley's own words"));
});
test("the sign-in ends while typing: the page stays, and the same person gets the words back once", async () => {
  const w = world(), a = await w.load("maya"); a.win.location.href = "here"; w.who = null; await write(a, TEXT);
  assert.equal(a.win.location.href, "here", "the page isn't pulled away"); assert.match(a.$(".stalebar").textContent, /You're signed out/);
  w.who = "maya"; a.doc.dispatchEvent(new a.win.Event("visibilitychange")); await a.settle(1600);// signed in again in another tab
  assert.ok(!a.$(".stalebar")); assert.equal(w.studio("maya").data.reflect[K], TEXT); assert.equal(w.studio("maya").rev, 1, "saved once"); assert.deepEqual(unsent(a, "maya"), []);
});
test("offline: the work waits in the browser, survives a closed tab, and a save whose answer was lost isn't taken for another tab", async () => {
  const w = world(), a = await w.load("maya"); w.down = true; await write(a, TEXT); assert.equal(unsent(a, "maya").length, 1);
  w.down = false; const b = await w.load("maya", box(a)); await b.settle(1600); assert.equal(draft(b), TEXT); assert.equal(w.studio("maya").data.reflect[K], TEXT); assert.deepEqual(unsent(b, "maya"), []);
  w.lose = true; await write(b, TEXT + " One."); assert.equal(unsent(b, "maya").length, 1); await write(b, TEXT + " Two."); await b.settle(16000);
  assert.ok(!b.$(".stalebar"), "no false warning"); assert.equal(w.studio("maya").data.reflect[K], TEXT + " Two."); assert.deepEqual(unsent(b, "maya"), []);
});
test("two tabs: what the older tab wrote is added after a reload, and the same box changed in both is shown, not dropped", async () => {
  const w = world(), a = await w.load("maya"), b = await w.load("maya"); await write(a, "The first tab wrote this plan.");
  b.run('keepDraft("w12-reflect",{txt:"A thought from the second tab."})'); await write(b, "The second tab wrote another plan."); assert.match(b.$(".stalebar").textContent, /added when you reload/);
  const c = await w.load("maya", box(b)); await c.settle(1600); const s = w.studio("maya").data.reflect;
  assert.equal(s["w12-reflect"], "A thought from the second tab."); assert.equal(s[K], "The first tab wrote this plan."); assert.match(c.$("#clashDlg").innerHTML, /The second tab wrote another plan\./);
  c.click('[data-clash="done"]'); assert.deepEqual(unsent(c, "maya"), []);
});
test("another person's waiting work and move answers go after 14 days, their AI text at once", async () => {
  const w = world(), old = { "cai-unsent:riley:studio:t": '{"at":1,"data":{}}', "cai-aitext:riley:move:w12-say": '{"send":{}}', "cai-aitext:riley:studio": '{"a":1}' };
  const p = await w.load("maya", old); assert.deepEqual(Object.keys(box(p)).filter((k) => /riley/.test(k)).sort(), ["cai-aitext:riley:move:w12-say", "cai-seen:riley", "cai-unsent:riley:studio:t"]);
  const q = await w.load("maya", Object.assign(box(p), { "cai-seen:riley": String(Date.now() - 15 * 86400000) })); assert.deepEqual(Object.keys(box(q)).filter((k) => /riley:/.test(k)), []);
});
test("signing out while offline clears nothing and says so", async () => {
  const w = world(), a = await w.load("maya"); a.win.location.href = "here"; w.down = true; await write(a, TEXT);
  a.click('[data-act="signout"]'); await a.settle(); assert.equal(a.win.location.href, "here"); assert.equal(unsent(a, "maya").length, 1); assert.equal(draft(a), TEXT);
});
test("signing out after the sign-in already ended still clears the AI text, and keeps only the unsent work", async () => {
  for (const known of [true, false]) { const w = world(), a = await w.load("maya", { "cai-aitext:maya:companion": '{"q":"AI WORDS"}', "cai-aitext:maya:move:w12-say": '{"send":{}}' });
    a.win.location.href = "here"; w.who = null; if (known) await write(a, TEXT); else a.run(`keepDraft(${JSON.stringify(K)},{txt:${JSON.stringify(TEXT)}})`);
    a.click('[data-act="signout"]'); await a.settle(); a.click('[data-choose="go"]'); await a.settle(1600);
    assert.equal(a.win.location.href, "/login"); assert.ok(!JSON.stringify(box(a)).includes("AI WORDS"), "known: " + known); assert.equal(unsent(a, "maya").length, 1); assert.ok("cai-aitext:maya:move:w12-say" in box(a)); }
});
test("the sign-in page offers to sign the other person out", () => { const s = read("login.html"); assert.match(s, /location\.hash==="#switch"\)return signedInAs\(me\.user,true\)/); assert.match(read("studio-account.js"), /"\/login#switch"/); });
test("a move answer still on its way goes out when its owner is back, from any page, with the same id", async () => {
  const b = me("maya"); b.class = Object.assign({}, b.class, { features: Object.assign({}, b.class.features, { serverMarking: true }) }); const sent = [];
  const api = (m, p, x) => { if (/participation/.test(p)) return undefined; if (p === "/me/answers") { sent.push(x); throw new Error("offline"); } return p.startsWith("/me/weeks/") ? { week: 12, open: true, items: [], written: {}, required: [], moves: { judge: { need: 1, have: 0, done: false }, design: {}, say: {}, stretch: {} } } : { lines: [], weeks: [], ai: {}, notes: [] }; };
  const p = open({ boot: b, api, local: { "cai-aitext:maya:move:w12-say": JSON.stringify({ send: { stage: "only", response: { text: TEXT }, sendId: "same-id-0001" } }) } }); await p.settle();
  assert.equal(p.run("ST.view"), "home"); assert.ok(sent.length >= 1); assert.ok(sent.every((x) => x.sendId === "same-id-0001" && x.itemId === "w12-say"));
});
test("old AI text from the server is kept under its owner's name, and the server is told whose page kept it", async () => {
  const b = me("maya"); b.oldText = { studio: require("../core/ai-text.js").split("studio", { wfb: { a: "OLDTEXT" } }).ai };
  const p = open({ boot: b, api: (m, u) => (/kept$/.test(u) ? { ok: true } : undefined) }); await p.settle();
  const i = p.calls.findIndex(([m, u]) => m === "POST" && u === "/me/state/studio/kept"); assert.ok(i >= 0); assert.equal(p.heads[i]["x-cai-user"], "maya");
  assert.ok(Object.keys(box(p)).filter((k) => box(p)[k].includes("OLDTEXT")).join() === "cai-aitext:maya:studio");
});
test("the draft line says where the words are, and a hand-in while signed out asks for a sign-in", async () => {
  const w = world(), p = await w.load("maya"); p.run('go("week",{week:10,opened:{10:"w10-build"}})'); p.click('[data-apstage="w10-build|2"]'); await p.settle();
  w.down = true; if (p.$("#gev")) p.type("#gev", "https://example.edu/work"); p.type("#txt", TEXT); await p.settle(16000); assert.match(p.$("#wc").textContent, /kept in this browser/);
  w.down = false; p.win.dispatchEvent(new p.win.Event("online")); await p.settle(1600); assert.match(p.$("#wc").textContent, / saved /);
  p.click('[data-apstage="w10-build|3"]'); p.$('input[name="aiuse"][value="None"]').click(); w.who = null; p.click('[data-savetxt="w10-build"]'); await p.settle();
  assert.match(p.$("#subErr").textContent, /Sign in again, then retry/); assert.equal(p.run('!!ST.done["w10-build"]'), false);
});
