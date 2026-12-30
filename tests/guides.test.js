// The staff guides name things by the words on the screen. Every name in bold must still be in the app.
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const app = read("studio.html").replace(/&amp;/g, "&").replace(/\\"/g, '"');
const PLAIN = new Set(["bold", "Monday", "In class", "Before the weekend", "When something comes up", "Monday or Tuesday: contact list", "Before class", "Marking", "Rules that don't change", "Weekly credit", "Prompts and AI", "What TAs see", "Due dates", "Turning on marking on the server", "Canvas"]);
for (const f of ["docs/FACULTY-GUIDE.md", "docs/TA-GUIDE.md", "docs/RELEASE-NOTES.md"]) test(f + " uses the names on the screen", () => {
  assert.ok(!/Class activity\b/.test(read(f)), "the log is Student activity; the live weekly one is Class activities");
  const names = [...read(f).matchAll(/\*\*([^*]+)\*\*/g)].map((m) => m[1]); assert.ok(names.length > 12);
  assert.deepEqual(names.filter((n) => !PLAIN.has(n) && !/^[A-Z].*\.$/.test(n) && !app.includes(n)), []);
  assert.ok(!/—|–/.test(read(f)), "no long dashes");
});
