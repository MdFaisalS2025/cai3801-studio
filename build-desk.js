// Builds discount-desk.html from desk.src.html by inlining the shared case core (core/case-core.js).
// Usage: node build-desk.js
const fs = require("fs");
const path = require("path");
const dir = __dirname;
// Same output on Windows and Linux: line endings end up inside the embedded strings.
const read = (p) => fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const src = read(path.join(dir, "desk.src.html"));
const core = read(path.join(dir, "core", "case-core.js"));
if (!src.includes("/*__CORE__*/")) throw new Error("desk.src.html has no /*__CORE__*/ placeholder");
const safety = read(path.join(dir, "core", "safety.js"));
if (!src.includes("/*__SAFETY__*/")) throw new Error("desk.src.html has no /*__SAFETY__*/ placeholder");
if (/<\/script/i.test(core + safety)) throw new Error("core must not contain a closing script tag");
const out = src.replace("/*__CORE__*/", () => core).replace("/*__SAFETY__*/", () => "const SAFETY=(()=>{const module={exports:{}};\n" + safety + "\nreturn module.exports;})();");
fs.writeFileSync(path.join(dir, "discount-desk.html"), out);
console.log("wrote discount-desk.html", (out.length / 1024).toFixed(1) + " KB");
