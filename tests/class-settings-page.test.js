// The faculty Class settings page: it covers every setting, with the server's own choices and limits.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { pathToFileURL } = require("url");
const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const server = () => import(pathToFileURL(path.join(root, "platform/backend/classroom/settings.js")).href);
const plain = (x) => JSON.parse(JSON.stringify(x));

function page(role = "faculty") {
  const views = [];
  const ctx = vm.createContext({ window: role ? { CLS: { role, features: {}, boot: {} } } : {}, document: { addEventListener() {} }, addView: (v) => views.push(v), addSlot() {}, esc: (s) => String(s), sessionStorage: { getItem: () => null, removeItem() {} } });
  if (role) ctx.CLS = ctx.window.CLS;
  vm.runInContext(read("studio-settings.js"), ctx);
  return { views, ctx, run: (s) => vm.runInContext(s, ctx) };
}
test("every setting is on the page once, with the server's choices and limits", async () => {
  const S = await server(), list = plain(page().run("CLASS_SETTINGS")).flatMap((g) => g.items);
  assert.deepEqual(list.map((x) => x.k).sort(), Object.keys(S.LEGACY).sort());
  for (const x of list) {
    if (S.CHOICES[x.k]) assert.deepEqual(x.opts.map((o) => o[0]), S.CHOICES[x.k], x.k);
    else if (S.RANGES[x.k]) assert.deepEqual(x.range, S.RANGES[x.k], x.k);
    else assert.equal(typeof S.LEGACY[x.k], "boolean", x.k);
    assert.equal((x.does.match(/[.!?](\s|$)/g) || []).length, 1, x.k + " has one sentence");
    assert.ok(!/\u2014/.test(JSON.stringify(x)), x.k);
  }
  assert.deepEqual(plain(page().run("CLASS_SETTINGS.map(g=>g.title)")), ["Where work is graded", "Tutor and AI", "TA groups", "Goals and activities"]);
});
test("faculty only, and never in the open demo", () => {
  assert.equal(page("faculty").views.length, 1); assert.deepEqual(plain(page("faculty").views[0].roles), ["faculty"]);
  assert.equal(page("ta").views.length, 0); assert.equal(page("student").views.length, 0); assert.equal(page(null).views.length, 0);
});
test("the page asks first when a change hides something students use, and not otherwise", async () => {
  const S = await server(), p = page();
  const ask = (from, to) => { p.ctx.A = { ...S.LEGACY, ...from }; p.ctx.B = to; return plain(p.run("settingWarnings(A,B)")).length; };
  assert.equal(ask({ gradebook: "studio" }, { gradebook: "canvas" }), 1);
  assert.equal(ask({ pods: true }, { pods: false }), 1); assert.equal(ask({ aiSource: "student" }, { aiSource: "off" }), 1);
  assert.equal(ask({ groupGoal: true }, { groupGoal: false }), 1); assert.equal(ask({ courseGoal: true, pods: true }, { courseGoal: false, pods: false }), 2);
  assert.equal(ask({ groups: false }, { groups: true }), 1); assert.equal(ask({ firstWeek: 1 }, { firstWeek: 4 }), 1);
  assert.equal(ask({ pods: false }, { pods: true }), 0); assert.equal(ask({ goalTarget: 80 }, { goalTarget: 85 }), 0); assert.equal(ask({ firstWeek: 4 }, { firstWeek: 1 }), 0);
});
test("turning server marking on says first that old practice doesn't count", async () => {
  const S = await server(), p = page(); p.ctx.A = { ...S.LEGACY }; p.ctx.B = { serverMarking: true };
  assert.match(plain(p.run("settingWarnings(A,B)")).join(" "), /already finished doesn't count/); assert.match(p.views[0].html(), /doesn't count toward weekly credit/);
});
test("the page warns about groups, and shows what it would send in full", () => {
  const p = page(), h = p.views[0].html();
  assert.match(h, /only after the roster is imported and the groups are set up/i);
  for (const t of ["Where work is graded", "Tutor and AI", "TA groups", "Goals and activities"]) assert.ok(h.includes(t), t);
  assert.ok(!/undefined/.test(h), h.match(/.{40}undefined.{40}/));
  assert.ok(!/aiSourceCard|data-aisave/.test(read("studio-server.js")), "the AI choice is in one place");
});
