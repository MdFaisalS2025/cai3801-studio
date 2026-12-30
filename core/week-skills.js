// What each week's assignment must show for the three skills the course grades every week.
// One source: the Studio shows these lines on the week page and in the assignment, and the classroom
// server grades with them (3 criteria, 5 points each). [critical thinking, critical design, communication]
// Week 12 is the Discount Desk lab: the lines point at the lab's own questions, which keep their own points.
const WEEKLY_MAP = require("./weekly-map.json");
function weeklySkillsFromMap(map) {
  return Object.fromEntries(map.weeks.map((week) => [week.week, [...week.skillDefinitions]]));
}
const WEEK_SKILLS = weeklySkillsFromMap(WEEKLY_MAP);
const WEEK_REPORTING_SKILLS = Object.fromEntries(WEEKLY_MAP.weeks.map((week) => [week.week, week.reportingSkills]));
const SKILL_NAMES = [["critical", "Critical thinking"], ["design", "Critical design"], ["communication", "Communication"]];
/** The week's grading rubric. The ids c1 to c3 are shared with older rubrics; the server keeps track of which one a submission used. */
function weekRubric(w) {
  const t = WEEK_SKILLS[w];
  return t ? SKILL_NAMES.map(([comp, name], i) => ({ id: "c" + (i + 1), name, comp, max: 5, d: t[i] })) : null;
}
if (typeof module !== "undefined") module.exports = { WEEK_SKILLS, WEEK_REPORTING_SKILLS, SKILL_NAMES, weekRubric, weeklySkillsFromMap };
