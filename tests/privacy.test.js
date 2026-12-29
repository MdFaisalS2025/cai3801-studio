// What the sign-in pages and the privacy page say about stored data, compared with what the server stores.
const test = require("node:test"), assert = require("node:assert");
const { openLogin } = require("./login-page.js");
const JOIN = { className: "CAI 3801", term: "Spring 2027", instructor: "Dr. Ada Quinn", sections: ["001"], savePrompts: false };

test("the page behind a personal link explains how data is used, in words and not in code", async () => {
  for (const [url, api] of [["/claim#tok", (p) => (p === "/claim/info" ? { className: "CAI 3801", savePrompts: false } : null)], ["/join/ABC", (p) => (p === "/join/ABC" ? JOIN : null)]]) {
    const p = await openLogin(url, api);
    assert.match(p.text, /How your data is used/, url);
    assert.ok(!/=>|\$\{|undefined|\[object/.test(p.text), url + ": " + p.text);
  }
});

/* Records with nothing in them about a student, and why. A new collection has to be named here or on the privacy page. */
const NOT_ABOUT_STUDENTS = { emails: "only says which account owns an address", tagroups: "names and owners of TA groups", bank: "questions", packs: "study packs staff write" };
/* What collections.js can't say in one word: these are deleted with the account by a hook in packs.js, though the list says keep. */
const HOOK_DELETES = ["topiccodes", "topickeys"];
const load = async () => ({ page: await openLogin("/privacy"), list: (await import("../platform/backend/classroom/collections.js")).COLLECTIONS });
const rowsOf = (page) => JSON.parse(page.run("JSON.stringify(KEEPS)"));

test("every collection that holds student data has a sentence on the privacy page", async () => {
  const { page, list } = await load(), rows = rowsOf(page), said = rows.flatMap((r) => r.in.split(" "));
  assert.equal(new Set(said).size, said.length, "a collection is described once");
  for (const c of list) assert.ok(said.includes(c.name) !== c.name in NOT_ABOUT_STUDENTS, `${c.name}: add it to KEEPS in login.html, or say in this test why it holds nothing about students`);
  for (const n of [...said, ...Object.keys(NOT_ABOUT_STUDENTS)]) assert.ok(list.some((c) => c.name === n), n + " is not a collection any more");
});
test("what the page says about downloads and deletion is what the server does", async () => {
  const { page, list } = await load();
  for (const r of rowsOf(page)) for (const n of r.in.split(" ")) {
    const c = list.find((x) => x.name === n), at = `${r.name} (${n})`;
    assert.equal(r.mine, c.student || c.owner === "account", at + ": Download my data");
    if (r.gone !== "none") assert.equal(r.klass, c.klass, at + ": the class download");
    if (r.gone === "none") assert.equal(c.owner, "none", at + ": holds no names");
    else if (r.gone === "kept") assert.equal(c.erase, "keep", at);
    else assert.ok(c.erase !== "keep" || HOOK_DELETES.includes(n), at + ": deleting an account does not remove it");
    if (r.gone === "deleted") assert.ok(!c.by && (c.erase === "delete" || c.owner === "list" || HOOK_DELETES.includes(n)), at + ": is it really all deleted?");
  }
});
test("each row says what is kept, who sees it and how long, in plain text", async () => {
  const { page } = await load(), rows = rowsOf(page);
  for (const r of rows) {
    for (const k of ["name", "what", "who"]) assert.ok(r[k] && r[k].length > 3, `${r.name}: ${k}`);
    assert.ok(page.text.includes(r.name) && page.text.includes(r.what), r.name);
    if (r.gone === "partly") assert.ok(r.left, r.name + ": say what is left");
  }
  assert.ok(!/—|–|\bFERPA\b|complian|we never|100%/i.test(page.text), "no claim about the law, and no long dashes");
  assert.ok(!/=>|\$\{|undefined|\[object/.test(page.text));
  for (const w of [/does not delete accounts or class records by itself/, /backups/, /file your instructor already downloaded/, /in this browser/i, /Google/, /sign out/]) assert.match(page.text, w);
});
test("the notice at sign-up names what surprises people, and matches the class", async () => {
  for (const asks of [true, false]) {
    const t = (await openLogin("/join/ABC", (p) => (p === "/join/ABC" ? { ...JOIN, savePrompts: asks } : null))).text;
    for (const w of [/reading time/, /practice answers/, /contact you/, /which staff member opened/, /drafts/, /download/i, /asks? your instructor to delete/i]) assert.match(t, w);
    assert.equal(/prompts you write/.test(t), asks);
  }
});
