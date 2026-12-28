// The fifteen competencies staff see, and the eight lines students see. One source for the page, the server and the tests.
// Every practice item and rubric row carries exactly one id from COMPETENCIES.
const COMPETENCIES = [
  { id: "critical", name: "Critical thinking", line: "critical" },
  { id: "design", name: "Critical design", line: "design" },
  { id: "communication", name: "Communication", line: "communication" },
  { id: "creativity", name: "Creativity", line: "creativity" },
  { id: "ailit", name: "AI literacy and responsible use", line: "foundations" },
  { id: "genai", name: "Generative AI", line: "foundations" },
  { id: "llm", name: "Language models: tokens and cost", line: "foundations" },
  { id: "prompt", name: "Prompting", line: "working" },
  { id: "context", name: "Context and sources", line: "working" },
  { id: "descriptive", name: "Descriptive analytics", line: "analytics" },
  { id: "diagnostic", name: "Diagnostic analytics", line: "analytics" },
  { id: "predictive", name: "Predictive analytics", line: "analytics" },
  { id: "prescriptive", name: "Prescriptive analytics", line: "analytics" },
  { id: "story", name: "Data storytelling", line: "analytics" },
  { id: "agentic", name: "Agentic AI", line: "agentic" },
];
const SKILL_LINES = [
  { id: "critical", name: "Critical thinking" },
  { id: "design", name: "Critical design" },
  { id: "communication", name: "Communication" },
  { id: "creativity", name: "Creativity" },
  { id: "foundations", name: "AI foundations" },
  { id: "working", name: "Working with AI" },
  { id: "analytics", name: "Analytics" },
  { id: "agentic", name: "Agentic AI" },
];
// Tags from before January 2027. Read only: old records keep their id and get a name and a line here. Never tag new work with one.
const OLD_COMPETENCIES = {
  computational: { name: "Computational thinking", line: "analytics" },
  systems: { name: "Systems thinking", line: "critical" },
  aiconcepts: { name: "AI & analytics concepts", line: "foundations" },
  responsible: { name: "Responsible AI", line: "foundations" },
};
const compById = Object.fromEntries(COMPETENCIES.map((c) => [c.id, c]));
const isCompetency = (id) => Object.hasOwn(compById, id);
/** The name of a competency, a student line or an old tag. Anything else comes back unchanged. */
function competencyName(id) {
  if (isCompetency(id)) return compById[id].name;
  if (Object.hasOwn(OLD_COMPETENCIES, id)) return OLD_COMPETENCIES[id].name;
  return (SKILL_LINES.find((l) => l.id === id) || { name: String(id ?? "") }).name;
}
/** The student line a competency, or an old tag, belongs to. Null when the id is unknown. */
function lineOf(id) {
  if (isCompetency(id)) return compById[id].line;
  if (Object.hasOwn(OLD_COMPETENCIES, id)) return OLD_COMPETENCIES[id].line;
  return SKILL_LINES.some((l) => l.id === id) ? id : null;
}
/** Levels by competency, averaged into the eight lines. A competency with no level yet (0) doesn't pull its line down. */
function lineLevels(levels) {
  return Object.fromEntries(SKILL_LINES.map((l) => {
    const v = COMPETENCIES.filter((c) => c.line === l.id).map((c) => levels[c.id] || 0).filter(Boolean);
    return [l.id, v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : 0];
  }));
}
if (typeof module !== "undefined") module.exports = { COMPETENCIES, SKILL_LINES, OLD_COMPETENCIES, isCompetency, competencyName, lineOf, lineLevels };
