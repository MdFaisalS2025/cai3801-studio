// Week 13: Capstone Integration. The fields are explained in content/index.js.
module.exports = {
  week: 13,
  topic: "Capstone Integration",
  lesson: {
    comps: ["critical", "design", "communication", "creativity", "agentic", "descriptive"],
    ag: ["ag-trace", "ag-eval"],
    read: { id: "9a", n: "13.1", t: "Agents Across the Business", more: ["8a"] },
    build: "Checkpoint 1: prove the pieces agree",
    reflect: "What did tracing one number teach you about your project?",
    due: "Apr 18",
  },
  mission: {
msg: "You present in two weeks. Before you polish anything, prove to me that the pieces agree with each other.",
    task: "Checkpoint 1: reconcile the workflow, evidence, approvals, tests and governance in your final project.",
    steps: [
      "Read the project brief in Reading 14.1, then start Part 1: connect Sales Data and Zip Code, and check that total Sales is $2,297,201 before you filter to your region.",
      "Pick one KPI. Follow it from the raw data to your sheet, to the dashboard and to the sentence you'd write about it. Write down the value at each step.",
      "If a value changes, fix the first step where it does, and run everything after it again.",
      "Lay out the dashboard for one reader and one decision. Reading 14.1 lists the five sheets.",
      "Fill in the checklist: control total, trace, the tests you plan to run on the agent, who approves, who can pause it, what is logged.",
      "Name one mismatch or risk you found and your plan to fix it. If you found none, say what you checked.",
      "Submit the checklist and links, and three sentences telling me the biggest risk left.",
    ],
  },
  value: {
    who: "The board, which has to trust one number",
    number: "Steps where the KPI still matches",
    cost: "A day to trace and fix",
    risk: "A mismatch found in front of the board",
  },
  focus: ["agentic", "descriptive"],
  topicRow: "One KPI has the same value at every step, or the first break is named and fixed.",
  skills: {
    critical: "Trace one number through every step and find the first place it changes.",
    design: "Plan the fix, name who approves and who can pause it, and say what is logged.",
    communication: "Explain the biggest risk left in three sentences.",
    creativity: "Offer a fix for your biggest mismatch beyond the AI's first answer, and say why you kept or rejected it.",
  },
  rubric: ["critical", "design", "communication", "creativity"],
  requiredMoves: ["judge", "design", "say", "stretch"],
  creative: "w13-creative",
};
