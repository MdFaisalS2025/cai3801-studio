// My progress: words instead of percentages, a line only from 10 answers, and the story chapters.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { pageJs, WEEKS } = require("../build-weeks.js");
const src = fs.readFileSync(path.join(__dirname, "..", "studio-progress.js"), "utf8");
const part = src.split("(function(){\nif(!MVS)")[0].split("(function(){\r\nif(!MVS)")[0];
assert.notEqual(part, src);
const box = vm.createContext({});
vm.runInContext(part + "\nthis.PROG=PROG;", box);
const { PROG } = box;

test("a line counts down to 10 answers", () => {
  assert.equal(PROG.toGo(6), "4 more answers and this line appears");
  assert.equal(PROG.toGo(9), "1 more answer and this line appears");
});
test("how often a try is right is said in words, never as a figure", () => {
  for (let i = 0; i <= 100; i++) assert.ok(!/[\d%]/.test(PROG.often(i / 100)));
  assert.equal(PROG.change(0.7, null), ""); assert.equal(PROG.change(0.7, 0.5), "up from last week"); assert.equal(PROG.change(0.5, 0.52), "about the same as last week");
});
test("the advice follows the student's own calls", () => {
  const a = (caught, missed, trusted, doubted) => PROG.advice({ caught, missed, trusted, doubted });
  assert.match(a(0, 0, 0, 0), /first call/); assert.match(a(1, 1, 0, 0), /few more/);
  assert.match(a(2, 3, 2, 1), /wrong AI 3 times/); assert.match(a(2, 1, 2, 2), /right AI twice/); assert.match(a(3, 0, 3, 0), /Keep checking/); assert.match(a(3, 2, 3, 2), /about as often/);
});
test("the story runs in four acts, and only chapters up to a week are listed", () => {
  const c = vm.createContext({}); vm.runInContext(pageJs(WEEKS) + "\nthis.MOVES=MOVES;", c);
  assert.deepEqual({ ...PROG.place(c.MOVES, 12) }, { act: 3, acts: 4, n: 3, of: 3 });
  assert.deepEqual([...PROG.chapters(c.MOVES, 5).map((x) => x.week)], [1, 2, 3, 4, 5]);
  for (const x of PROG.chapters(c.MOVES, 14)) { const [a, b] = PROG.opening(x.text); assert.equal((a + " " + b).trim().replace(/\s+/g, " "), x.text.trim().replace(/\s+/g, " "), "week " + x.week); assert.ok(a); }
});
