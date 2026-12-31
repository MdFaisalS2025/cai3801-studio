// Copies tutor-engine.js into companion.html between the TUTOR markers, and sets each reading's
// minutes from the words a student sees (200 a minute, rounded up).
const fs = require("fs"), path = require("path");
const f = path.join(__dirname, "companion.html");
const html = fs.readFileSync(f, "utf8");
const a = html.indexOf("/* TUTOR-ENGINE:START */"), b = html.indexOf("/* TUTOR-ENGINE:END */");
if (a < 0 || b < a) throw new Error("tutor markers missing in companion.html");
const safety = fs.readFileSync(path.join(__dirname, "core", "safety.js"), "utf8");
const eng = "const SAFETY=(()=>{const module={exports:{}};\n" + safety + "\nreturn module.exports;})();\n" + fs.readFileSync(path.join(__dirname, "tutor-engine.js"), "utf8");
if (/<\/script/i.test(eng)) throw new Error("tutor-engine.js must not contain a closing script tag");

const WPM = 200;
const words = (v) => typeof v === "string" ? (v.replace(/<[^>]+>/g, " ").match(/\S+/g) || []).length
  : v && typeof v === "object" ? Object.values(v).reduce((n, x) => n + words(x), 0) : 0;
// Old sections named in replaceOld are never shown, so they don't count.
function readingWords(r, reviewed) {
  const hidden = new Set(reviewed.flatMap((s) => s.replaceOld || []));
  const text = ({ type, ...b }) => words(b);
  return words(r.def) + words(r.quote)
    + (r.sec || []).reduce((n, { fig, ...s }, k) => n + (hidden.has(k) ? 0 : words(s)), 0)
    + reviewed.reduce((n, s) => n + words(s.title) + (s.blocks || []).reduce((m, b) => m + text(b), 0), 0);
}
function withMinutes(page) {
  const i = page.indexOf("const R={"), j = page.indexOf("\nconst GLOSS_EXTRA");
  if (i < 0 || j < i) throw new Error("readings not found in companion.html");
  let body = page.slice(i, j);
  const R = (0, eval)("(" + body.slice(8).trim().replace(/;$/, "") + ")");
  const window = {};
  new Function("window", fs.readFileSync(path.join(__dirname, "reviewed-reading-content.js"), "utf8"))(window);
  for (const id of Object.keys(R)) {
    const min = Math.max(1, Math.ceil(readingWords(R[id], window.CAI_REVIEWED.readings[id] || []) / WPM));
    const re = new RegExp('(\\n"' + id + '":\\{t:"[^\\n]*?,min:)\\d+');
    if (!re.test(body)) throw new Error("no min: for reading " + id);
    body = body.replace(re, (_, head) => head + min);
  }
  return page.slice(0, i) + body + page.slice(j);
}

if (require.main === module) {
  fs.writeFileSync(f, withMinutes(html.slice(0, a) + "/* TUTOR-ENGINE:START */\n" + eng + "\n" + html.slice(b)));
  console.log("tutor and reading minutes synced into companion.html");
}
module.exports = { readingWords, WPM };
