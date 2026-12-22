// Names and copy that must stay the same across navigation, headings and help.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const server = read("studio-server.js"), ux = read("studio-ux.js"), studio = read("studio.src.html");
const companion = read("companion.html"), desk = read("desk.src.html"), login = read("login.html");

test("each staff page has one name in the menu, the heading and help", () => {
  for (const old of ["Roster & access", "Roster &amp; access", "Lesson planner", "Account & AI key", "AI key page"])
    for (const [n, t] of Object.entries({ server, ux, studio, companion })) assert.ok(!t.includes(old), `${n}: ${old}`);
  assert.match(ux, /\["roster","My students"\]/);
  assert.match(ux, /\["roster","Roster &amp; invitations"\]/);
  assert.match(server, /TITLES\.roster=ROLE==="ta"\?"My students":"Roster & invitations"/);
  assert.match(ux, /\["planner","Course plan"\]/);
  assert.match(studio, /planner:"Course plan"/);
});

test("the header holds no AI setup and the reader names the real class", () => {
  assert.ok(!server.includes(">Connect AI<"));
  assert.ok(!/eyebrow">Fall 2026/.test(companion), "no fixed term in the reader");
  assert.match(companion, /☰ Contents/);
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
