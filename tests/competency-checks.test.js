const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const checks = require("../content/competency-checks.js");
const { WEEKS } = require("../content/index.js");

test("optional competency checks remain outside required weekly practice", () => {
  assert.equal(checks.length, 15);
  assert.equal(new Set(checks.map((item) => item.id)).size, checks.length);
  const requiredIds = new Set(WEEKS.flatMap((week) => week.items.map((item) => item.id)));
  for (const item of checks) {
    assert.ok(item.week >= 1 && item.week <= 14);
    assert.equal(requiredIds.has(item.id), false, `${item.id} duplicates a required item id`);
    assert.equal(item.options.length, 4);
    assert.ok(item.answer >= 0 && item.answer < item.options.length);
  }
  assert.equal(checks.filter((item) => item.competency === "creativity").length, 14);
  assert.equal(checks.filter((item) => item.competency === "critical-design").length, 1);
});

test("shared reading references stay attached to their home and reuse weeks", () => {
  assert.deepEqual(WEEKS[1].lesson.read.more, ["2b", "2c"]);
  assert.deepEqual(WEEKS[5].lesson.read.more, ["2b"]);
  assert.deepEqual(WEEKS[10].lesson.read.more, ["6d", "2c"]);
  assert.equal(WEEKS[13].lesson.read.n, "14.1");
  assert.equal(WEEKS[13].lesson.read.id, "8a");
});

test("the built Studio includes student check-ins and aggregate staff monitoring", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "studio.html"), "utf8");
  for (const marker of ["assessmentEnabled", "assessmentMonitoringEnabled", "Week ${week} assessment", "Week 1 to Week 14 change", "Week 1 baseline completion", "/class/assessment-completion"]) {
    assert.ok(html.includes(marker), `built Studio is missing ${marker}`);
  }
});
