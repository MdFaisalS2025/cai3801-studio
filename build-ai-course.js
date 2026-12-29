// Course text for the server's named AI tasks: site/ai-course.json (build-site.js runs this).
// The browser names a reading part or an exercise by its key and the server looks the text up here, so nobody can
// send their own "source". Everything in the file is already on the public pages: no answer keys, no private items.
const fs = require("fs"), path = require("path"), vm = require("vm");
const read = (f) => fs.readFileSync(path.join(__dirname, f), "utf8").replace(/\r\n/g, "\n");
function slice(text, from, to, what) {
  const a = text.indexOf(from), b = text.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error("build-ai-course.js: can't find " + what);
  return text.slice(a, b);
}
/** Runs page code that only declares things, and returns some of its values. */
function values(files, names) {
  const ctx = vm.createContext({ window: {}, document: { addEventListener() {} }, ST: {} });
  for (const code of files) vm.runInContext(code, ctx);
  return JSON.parse(vm.runInContext(`JSON.stringify([${names.join(",")}])`, ctx));
}
function course() {
  const page = read("companion.html"), eng = read("tutor-engine.js");
  const [ch] = values([
    read("reviewed-reading-content.js"),
    slice(page, "const UNITS=[", "\nconst fmtT=", "the readings"),
    slice(page, "function reviewedText(", "\n", "reviewedText"),
    slice(eng, "function secText(", "\n", "secText"),
    slice(eng, "const CH=[];", "const BM=", "the reading parts"),
  ], ["CH.map(c=>[c.key,(c.id?`Reading ${numOf(c.id)} \"${R[c.id].t}\", ${c.label}`:c.label)+': '+c.h,c.txt])"]);
  const [prompts, facts] = values([read("studio-practice.js")], ["PROMPT_TASKS.map(({id,title,brief})=>({id,title,brief}))", "VP_FACTS.map(f=>({ask:f[2].source,answer:f[3]}))"]);
  const [projects] = values([read("studio-build.js")], ["PROJECTS.map(({id,title,brief,sig,ret,data})=>({id,title,brief,sig,ret,data}))"]);
  const { WEEKS } = require("./content/index.js");
  const parts = Object.fromEntries(ch.map(([k, src, text]) => [k, { src, text }]));
  if (Object.keys(parts).length !== ch.length) throw new Error("build-ai-course.js: two reading parts share a key");
  return { parts, prompts, facts, projects,
    weeks: WEEKS.map((w) => ({ week: w.week, topic: w.topic, reflect: w.lesson.reflect, say: w.moves && w.moves.say ? { reader: w.moves.say.reader, prompt: w.moves.say.prompt, checks: w.moves.say.checks } : null })) };
}
module.exports = { course };
if (require.main === module) {
  const out = path.join(__dirname, "site");
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, "ai-course.json"), JSON.stringify(course()));
}
