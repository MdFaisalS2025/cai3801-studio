// Studio pages for evidence: no browser confirm boxes, and the met or not met rubric on the page.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("questions on the evidence pages use the Studio's own dialog", () => {
  const s = read("studio-evidence.js");
  assert.ok(!/(^|[^.\w])confirm\(/m.test(s)); assert.ok((s.match(/await confirmDialog\(/g) || []).length >= 3);
});
