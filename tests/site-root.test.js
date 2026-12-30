// The hosted site opens on the Studio, and the old Canvas mock-up agrees with the week data.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const { WEEKS } = require("../content/index.js");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8").replace(/\r\n/g, "\n");
const labOf = (w) => { const m = /^Lab (\d+)/.exec(WEEKS.find((x) => x.week === w).lesson.build); return m && +m[1]; };

test("the site's front page is the Studio, and the mock-up keeps its own address", () => {
  const b = read("build-site.js");
  assert.match(b, /\["index\.html", "studio\.html"\]/);
  assert.match(b, /\["waypoint\.html", "waypoint\.html"\]/);
});

test("the mock-up takes its term, due dates and lab numbers from the week data", () => {
  const html = read("waypoint.html");
  assert.ok(!/Fall 2026|F26|Aug 28|Sep 2\d|Oct \d|Nov \d/.test(html.split("const COMP_HTML=")[0] + html.split("/* module items")[1]), "an old date or term is left");
  const data = JSON.parse(/const WEEK_INFO=(\{.*?\});/.exec(html)[1]);
  for (const x of WEEKS) assert.deepEqual(data[x.week], { topic: x.topic, due: x.lesson.due, ...(labOf(x.week) ? { lab: labOf(x.week) } : {}) });
  assert.deepEqual([labOf(8), labOf(9)], [6, 7], "forecast and discount cap");
  const src = read("waypoint.src.html");
  assert.ok(!/Lab \d/.test(src), "a lab number is typed by hand");
});
