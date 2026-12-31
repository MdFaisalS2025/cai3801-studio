// The fourteen weeks, in the Spring 2027 order. This folder is the only place public week content is edited.
//
//   weeks/NN/week.js    the lesson, Dana's message and steps, the four skill lines, the rubric rows and the required moves.
//                       lesson: { comps, ag, read, build, reflect, due }. comps lists every competency the week practices.
//                       value: who gains, which number moves, the cost and the risk. focus: the main topic competency, and one more at most.
//                       topicRow: what the lab must show for the main topic (the fifth rubric row).
//                       creative: the id of the week's marked creativity question. It lives in the private question bank.
//   weeks/NN/items.js   the practice set. Item kinds are explained at the top of studio-lessons.js. Every item also has:
//                         id        permanent. Never change it or give it to another item
//                         v         raise it when the wording or the key changes
//                         was       its place before ids existed, so saved work still opens. null for newer items
//                         comp      one id from core/competencies.js
//                         move      "judge" for quick checks
//                         measured  true when a computer can mark it, false for free text
//   weeks/NN/moves.js   the week's moves, class activity and hints (docs/FEATURE-CONTRACT.md). Optional until it is written.
//                       hints are keyed by item id and reach the page and the server as item.hint.
//   weeks/NN/repair.js  four short exercises for "Repair one skill", one for each core skill (weeks 5, 6, 7, 8, 10, 11 and 13)
//   weeks/NN/plan.js    the class plan for instructors and TAs. It never reaches a student's page
//
// The keys here are public and fit low-stakes practice only. Private questions belong in the bank collection, never here.
const fs = require("fs");
const path = require("path");
const NN = (w) => String(w).padStart(2, "0");
const load = (w) => {
  const dir = path.join(__dirname, "weeks", NN(w)), file = path.join(dir, "moves.js");
  const moves = fs.existsSync(file) ? require(file) : null, hints = (moves && moves.hints) || {};
  const items = require(path.join(dir, "items.js")).map((it) => (typeof hints[it.id] === "string" ? { ...it, hint: hints[it.id] } : it));
  const other = (f) => (fs.existsSync(path.join(dir, f)) ? require(path.join(dir, f)) : null);
  return { ...require(path.join(dir, "week.js")), items, moves, repairs: other("repair.js"), plan: other("plan.js") };
};
module.exports = { NN, WEEKS: Array.from({ length: 14 }, (_, i) => load(i + 1)) };
