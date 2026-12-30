// Names and copy that must stay the same across navigation, headings and help.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const server = read("studio-server.js"), ux = read("studio-ux.js"), studio = read("studio.src.html");
const companion = read("companion.html"), desk = read("desk.src.html"), login = read("login.html");
const prompts = read("studio-prompts.js"), notify = read("studio-notify.js"), practice = read("studio-practice.js");

test("each staff page has one name in the menu, the heading and help", () => {
  for (const old of ["Roster & access", "Roster &amp; access", "Lesson planner", "Account & AI key", "AI key page"])
    for (const [n, t] of Object.entries({ server, ux, studio, companion })) assert.ok(!t.includes(old), `${n}: ${old}`);
  assert.match(ux, /\["roster","My students"\]/);
  assert.match(ux, /\["roster","Accounts &amp; invitations"\]/);
  assert.match(server, /TITLES\.roster=ROLE==="ta"\?"My students":"Accounts & invitations"/);
  assert.match(ux, /\["planner","Course plan"\]/);
  assert.match(studio, /planner:"Course plan"/);
});

test("the header holds no AI setup and the reader names the real class", () => {
  assert.ok(!server.includes(">Connect AI<"));
  assert.ok(!/eyebrow">Fall 2026/.test(companion), "no fixed term in the reader");
  assert.match(companion, /☰ <span class="ctx">Contents/);
  assert.ok(!desk.includes("by Friday"), "a scenario date must not read like a due date");
});

test("a dead link says how to recover and makes no promise about reply time", () => {
  assert.ok(!login.includes("Link expired"));
  assert.match(login, /This link no longer works[\s\S]{0,300}\/forgot/);
  assert.ok(!login.includes("within a day"));
});

test("Course plan saves one section at a time", () => {
  assert.ok(!server.includes("data-plsave"));
  assert.match(server, /data-plwk="\$\{l\.w\}">Save week/);
  assert.match(server, /beforeunload/);
});

test("failed loads offer a way back", () => {
  for (const s of ["data-qretry", "data-dretry", 'id="subErr"']) assert.ok(server.includes(s), s);
});

test("a graded assignment shows its feedback instead of a Submit button", () => {
  assert.match(server, /isReleased\(a\[0\]\)/);
  assert.match(server, /<b>Graded\.<\/b> This work is closed to changes/);
});

test("saved prompts without scoring details are scored when read", () => {
  assert.match(prompts, /if\(!p\.dims\)\{const s=pscore\(p\.text,null\)/);
});

test("Dot's card appears only on a start page", () => {
  assert.match(notify, /!N_HOME\(ST\.view\)/);
});

test("the Features page counts match the course", () => {
  const n = Number(/"(\d+) readings with checks/.exec(practice)[1]);
  assert.equal(n, [...new Set([...companion.matchAll(/\br:\[([^\]]*)\]/g)].flatMap((m) => m[1].match(/"\d[a-z]"/g) || []))].length);
});
