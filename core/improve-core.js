// The rules of "Repair one skill" and the value ledger, shared by the page and the class server. Neither is graded,
// neither counts for credit, and a repair never changes an answer or a skill line.
const IMPROVE_SKILLS = ["critical", "design", "communication", "creativity"];
// Weeks with a repair exercise (content/weeks/NN/repair.js). Weeks 4, 9 and 12 have a short note, because their labs are longer or online.
const REPAIR_WEEKS = [5, 6, 7, 8, 10, 11, 13];
const NOTE_WEEKS = [4, 9, 12];
const REPAIR_TRIES = 2;
const MIN_RULE = 5; // different words in the student's own rule, and in each line of a note
const LEDGER_FIELDS = ["who", "number", "cost", "risk"];
const SURE = { guess: "A guess", some: "Some evidence", tested: "Tested it" };
const kindOfWeek = (w) => (REPAIR_WEEKS.includes(w) ? "repair" : NOTE_WEEKS.includes(w) ? "note" : null);
const distinct = (t) => new Set(String(t == null ? "" : t).toLowerCase().match(/[\p{L}\p{N}$%]+/gu) || []).size;
/** The skill to work on: the lowest of the four that already has a line, or null when none has one yet. */
function weakest(lines) {
  // Critical thinking has enough answers weeks before the others do. With nothing to compare it with, it isn't the weakest.
  const on = IMPROVE_SKILLS.map((id) => (lines || []).find((x) => x.id === id)).filter((l) => l && l.shown);
  const low = on.reduce((a, b) => (!a || b.right < a.right ? b : a), null);
  return low && on.some((l) => l.right > low.right) ? low.id : null;
}
/** Where the skill comes back next week: one of that week's checks, or "Stretch it" for creativity. items: [{ id, comp }] */
function recheckOf(skill, items) {
  if (skill === "creativity") return { move: "stretch" };
  const it = (items || []).find((x) => x.comp === skill);
  return it ? { itemId: it.id } : null;
}
/** What is missing: { at, text }, or null. */
function ruleProblem(t) { return distinct(t) >= MIN_RULE ? null : { at: "rule", text: `Write at least ${MIN_RULE} different words, so it helps you next week.` }; }
function noteProblem(n) { return ["hard", "next"].map((k) => (distinct(n && n[k]) >= MIN_RULE ? null : { at: k, text: `Write at least ${MIN_RULE} different words.` })).find(Boolean) || null; }
function ledgerProblem(r) {
  const at = LEDGER_FIELDS.find((k) => distinct(r && r[k]) < 2);
  if (at) return { at, text: "Fill in this part with at least two words." };
  return Object.hasOwn(SURE, (r && r.sure) || "") ? null : { at: "sure", text: "Choose how sure you are." };
}
if (typeof module !== "undefined") module.exports = { IMPROVE_SKILLS, REPAIR_WEEKS, NOTE_WEEKS, REPAIR_TRIES, LEDGER_FIELDS, SURE, kindOfWeek, weakest, recheckOf, ruleProblem, noteProblem, ledgerProblem };
