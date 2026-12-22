// What each week's assignment must show for the three skills the course grades every week.
// One source: the Studio shows these lines on the week page and in the assignment, and the classroom
// server grades with them (3 criteria, 5 points each). [critical thinking, critical design, communication]
// Week 12 is the Discount Desk lab: the lines point at the lab's own questions, which keep their own points.
const WEEK_SKILLS = {
  1: ["Classify each system and name the question that settles it.",
    "Pick one system, describe the simplest version that would still do the job, and say what it must not do without a person.",
    "Tell Dana in three sentences what that system can do and where it must stop."],
  2: ["Check every number in each version's output against the table.",
    "Change one thing at a time, then test the best version on a table with a missing number.",
    "Keep a change log another rep could follow: what changed, what happened, which version to use."],
  3: ["Rank the sources, say which one governs and why, and name what is missing.",
    "Build a context pack, then compare the answers with and without it, including one question it can't answer.",
    "Write an answer for Legal that names its source and says what is still unknown."],
  4: ["Reconcile the two totals and explain any difference.",
    "Write one rule that would catch the problem next time, and show it catching a bad case.",
    "Tell Dana what you checked, what changed, and which number to use."],
  5: ["Weigh at least two explanations for the loss against the data.",
    "Compare like with like: the same product or discount level across places.",
    "In your captions, keep what you saw, what you think caused it, and what you'd check next apart."],
  6: ["Judge the forecast on months it never saw, not on how well it fits the past.",
    "Say which months you held back and which simple guess the forecast has to beat.",
    "Give a recommendation on the target and say how sure you are."],
  7: ["Compare two caps and name the assumption both rely on.",
    "Plan a pilot with a comparison group and a result that would make you stop.",
    "Give Dana a clear go or no-go with the numbers behind it."],
  8: ["Match the dashboard's totals to your control totals.",
    "Sketch it for one reader and one decision, show it to someone, and say what you changed.",
    "Give each chart a headline, and write the main point in words for someone who can't see it."],
  9: ["Work out the cost per usable result, not just the cost per run.",
    "Set a quality floor, a monthly budget, and what happens when either is missed.",
    "Write one page for Finance: recommendation first, then the numbers and one uncertainty."],
  10: ["Say which steps you know finished and which you are not sure about.",
    "Add a check that stops the run, and a way to run it again without sending the report twice.",
    "Write a short incident note: what happened, who owns it, what happens next."],
  11: ["Justify how much the system decides, using how much the task varies and what a mistake costs.",
    "Sketch the tools it can use, when it stops, and where a person approves.",
    "Lead with your recommendation so a VP could decide from the first paragraph."],
  12: ["Check the agent's recommendations against the policy and overrule it where it is wrong.",
    "Say what the forecast can't tell you, and plan a fair test of the cap.",
    "File a signed memo: headline first, numbers that trace to the case, one risk."],
  13: ["Say which failure would cost the business most, and why.",
    "Cover normal, limit, attack and refusal cases, and say what the agent does when it can't decide.",
    "State in plain words what must be true before a pilot starts."],
  14: ["Check your totals and results against a baseline before you present them.",
    "Demonstrate the policy, the human gate and one safe failure.",
    "Give an executive recommendation and defend one limitation."],
};
const SKILL_NAMES = [["critical", "Critical thinking"], ["design", "Critical design"], ["communication", "Communication"]];
/** The week's grading rubric. The ids c1 to c3 are shared with older rubrics; the server keeps track of which one a submission used. */
function weekRubric(w) {
  const t = WEEK_SKILLS[w];
  return t ? SKILL_NAMES.map(([comp, name], i) => ({ id: "c" + (i + 1), name, comp, max: 5, d: t[i] })) : null;
}
if (typeof module !== "undefined") module.exports = { WEEK_SKILLS, SKILL_NAMES, weekRubric };
