// What each week's assignment must show for the three skills the course grades every week.
// One source: the Studio shows these lines on the week page and in the assignment, and the classroom
// server grades with them (3 criteria, 5 points each). [critical thinking, critical design, communication]
// Week 12 is the Discount Desk lab: the lines point at the lab's own questions, which keep their own points.
const WEEK_SKILLS = {
  1: ["Classify each system and name the question that settles it.",
    "Pick one system, describe the simplest version that would still do the job, and say what it must not do without a person.",
    "Tell Dana in three sentences what that system can do and where it must stop."],
  2: ["Mark each claim as supported, unsupported or contradicted by the source, and find the invented one.",
    "Set limits on what the assistant may read and what it says when the source runs out.",
    "Explain the failure to Dana in three sentences, without jargon."],
  3: ["Check the row count, the control total and every number in each version's output.",
    "Change one thing at a time, then test the best version on a table with a missing number.",
    "Keep a change log another rep could follow: what changed, what happened, which version to use."],
  4: ["Prove each tool works with a result you can check, such as a row count or a finished run.",
    "Keep your key out of prompts, files and screenshots, and say what you'd do if it leaked.",
    "Record each result clearly, with the exact message and what you tried for anything that isn't ready."],
  5: ["Reconcile the two totals and check every number in the AI summary.",
    "Choose one KPI a VP would act on, and write a rule that catches a wrong total.",
    "Write a caption that gives the number, the comparison and what it means."],
  6: ["Show both valid results, say what each one answers, and prove the join didn't repeat rows.",
    "Compare the formulas and write a contract someone else could follow without asking you.",
    "Tell Sales and Finance which number to use and why, in words both would accept."],
  7: ["Compare the total with the groups inside it, and say whether the group sizes changed.",
    "Choose the split that answers the question, comparing like with like.",
    "Correct the AI's headline, and keep what you saw, what you think caused it and what you'd check next apart."],
  8: ["Judge the forecast on months it never saw, and check each recommendation against the range.",
    "Set a threshold and plan a response on each side of it.",
    "Give a recommendation on the target and say how sure you are."],
  9: ["Check how the groups were assigned, and count only what the campaign added.",
    "Compare the choices, and plan a pilot with a result that would make you stop.",
    "Give Dana a clear decision on the offer and the caps, with the numbers behind it."],
  10: ["Find where an unsafe message could go out, and show the run stopping.",
    "Justify workflow or agent, and add an approval gate and a stop rule.",
    "Write a hold message: what is stopped, why, who decides, what happens next."],
  11: ["Set the answers before you run, and report passes over total tests with both kinds of mistake.",
    "Cover normal, limit, attack and refusal cases, and set a quality floor and a budget.",
    "Write one page for Finance: recommendation first, cost per usable result, and one uncertainty."],
  12: ["Check the agent's recommendations against the policy and overrule it where it is wrong.",
    "Say what the forecast can't tell you, and plan a fair test of the cap.",
    "File a signed memo: headline first, numbers that trace to the case, one risk."],
  13: ["Trace one number through every step and find the first place it changes.",
    "Plan the fix, name who approves and who can pause it, and say what is logged.",
    "Explain the biggest risk left in three sentences."],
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
