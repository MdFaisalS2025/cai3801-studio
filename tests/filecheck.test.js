// "Check my file" for the week 5 lab. Made-up files only; the state totals are the ones the lab already uses.
const { test } = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const { open, boot } = require("./studio-page.js");
const page = open({ persona: "student" });
const check = (text, st = "Ohio", enc = "utf8") => { const b = enc === "utf16le" ? Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, "utf16le")]) : Buffer.from(text); page.win.__b = Uint8Array.from(b); page.win.__s = st; return JSON.parse(page.run("JSON.stringify(FILECHECK.check(Uint8Array.from(__b),__s))")); };
const got = (r, id) => (r.find((x) => x.id === id) || {}).is;
const OHIO = 77977, crosstab = (extra = "", sep = "\t") => ["Category" + sep + "Sales", `Furniture${sep}${sep === "," ? '"$24,302"' : "$24,302"}`, `Office Supplies${sep}20000`, `Technology${sep}33675`].join("\r\n") + "\r\n" + extra;

test("a clean Tableau crosstab passes, as UTF-16 with tabs or as a CSV", () => {
  for (const r of [check(crosstab(), "Ohio", "utf16le"), check(crosstab("", ","))]) {
    assert.deepEqual([got(r, "table"), got(r, "sales"), got(r, "total"), got(r, "totals"), got(r, "twice"), got(r, "blank"), got(r, "secret")], ["ok", "ok", "ok", "ok", "ok", "ok", "ok"]);
    assert.equal(got(r, "rows"), "unsure", "a summary can't show whether a row is missing");
  }
});
test("a grand total row, a repeated row, a blank, a wrong state and a missing row are each found", () => {
  const g = check(crosstab(`Grand Total\t${OHIO}\r\n`)); assert.equal(got(g, "totals"), "look"); assert.equal(got(g, "total"), "look"); assert.match(g.find((x) => x.id === "total").say, /without the total row/);
  const d = check(crosstab("Technology\t33675\r\n")); assert.equal(got(d, "twice"), "look"); assert.equal(got(d, "total"), "look");
  assert.equal(got(check(crosstab("Other\t\r\n")), "blank"), "look");
  assert.equal(got(check(crosstab(), "Texas"), "total"), "look");
  assert.equal(got(check(crosstab().replace(/Technology.*\r\n/, "")), "total"), "look");
});
test("a file of order lines is compared with the known row count", () => {
  const lines = (n) => "Row ID,Order ID,Sales\n" + Array.from({ length: n }, (_, i) => `${i + 1},US-${i},${i ? 100 : OHIO - 100 * (n - 1)}`).join("\n");
  assert.equal(got(check(lines(468)), "rows"), "ok"); assert.equal(got(check(lines(467)), "rows"), "look");
});
test("what it can't read it says it can't, and never calls it right", () => {
  for (const [t, want] of [["", "look"], ["just some words", "look"], ["PK\u0003\u0004zip", "look"]]) { const r = check(t); assert.equal(got(r, "table"), want); assert.equal(r.length, 1); }
  const wide = check("Category\tJan\tFeb\r\nFurniture\t1\t2\r\n"); assert.equal(got(wide, "sales"), "unsure"); assert.equal(got(wide, "total"), "unsure");
  const two = check("Category\tSales\tSales\r\nA\t1\t2\r\n"); assert.equal(got(two, "sales"), "unsure");
});
test("a key left in the file is pointed out and never shown", () => {
  const k = "sk-" + "a1B2".repeat(8), r = check(crosstab(`${k}\t1\r\n`)); assert.equal(got(r, "secret"), "look"); assert.ok(!JSON.stringify(r).includes(k));
});
test("quotes, brackets for negatives and thousands marks are read as numbers", () => {
  assert.deepEqual(JSON.parse(page.run(`JSON.stringify(['$1,234.50','(12)','-3','12%','','n/a','1 234'].map(FILECHECK.num))`)), [1234.5, -12, -3, null, null, null, 1234]);
});
test("the file stays in the browser", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "studio-filecheck.js"), "utf8");
  assert.ok(!/fetch|XMLHttp|CLS\.(post|call|get)|sendBeacon|localStorage|save\(|logEvent/.test(src));
});
test("students see it only when the setting is on; staff can try it and are told about the 30 files; the demo has none", async () => {
  const at = async (role, fileCheck) => { const b = role && boot(role); if (b) b.class.features = { serverMarking: false, fileCheck }; const p = open({ boot: b, persona: role || "student", api: () => undefined }); await p.settle(); p.run('ST.labw=5;go("labs")'); await p.settle(); return p; };
  assert.equal((await at("student", false)).$("#fcIn"), null); assert.equal((await at(null)).$("#fcIn"), null);
  const on = await at("student", true); assert.ok(on.$("#fcIn")); assert.match(on.$("#fc").textContent, /never leaves your computer/); assert.match(on.$("#fc").textContent, /isn't graded/);
  const ta = await at("ta", false); assert.ok(ta.$("#fcIn")); assert.match(ta.$("#fc").textContent, /30 real files/);
  on.run('ST.labw=4;go("labs")'); await on.settle(); assert.equal(on.$("#fcIn"), null, "one lab only");
});
