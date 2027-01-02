// Week 6: Data & Business Context. The fields are explained in content/index.js.
module.exports = {
  week: 6,
  topic: "Data & Business Context",
  lesson: {
    comps: ["critical", "design", "communication", "creativity", "context", "descriptive"],
    ag: [],
    read: { id: "2f", n: "6.1", t: "Context Engineering for Business", more: ["2b"] },
    build: "Lab 4: two valid answers from one table, and a metric contract",
    reflect: "Which word at your job or school means different things to different people?",
    due: "Feb 21",
  },
  mission: {
msg: "Sales says our margin is 30%. Finance says 13.6%. They used the same table. Settle it, so I never have this meeting again.",
    task: "Lab 4: show two valid results from one dataset, then write the metric contract that settles which one to use.",
    steps: [
      "In your state's data, work out profit margin two ways: the average of each order's margin, and total profit divided by total sales.",
      "Explain in one sentence what question each number answers.",
      "Do \"Fix the join\" in this week's lab. Compare rows and total Sales before and after, and fix any repeated or missing code.",
      "Write the metric contract: name, formula, what one row is, rows to leave out, unit, owner and date.",
      "Ask an AI for the margin twice: once with only the data, once with your contract first. No key? Say what you'd expect from each and why.",
      "Do the context pack exercise in this week's practice set and bring your notes here with its button.",
      "Submit both margins, the contract, the two AI answers, and two sentences telling Sales and Finance which number to use.",
    ],
  },
  value: {
    who: "Sales and Finance, who argue every month",
    number: "Meetings lost to two versions of margin",
    cost: "An afternoon to write the contract",
    risk: "Everyone agrees on a rule that nobody follows",
  },
  focus: ["context", "descriptive"],
  topicRow: "The contract names the formula, what one row is, what to leave out and the owner.",
  skills: {
    critical: "Show both valid results, say what each one answers, and prove the join didn't repeat rows.",
    design: "Compare the formulas and write a contract someone else could follow without asking you.",
    communication: "Tell Sales and Finance which number to use and why, in words both would accept.",
    creativity: "Suggest a way to settle the two margins beyond the AI's first answer, and say why you kept or rejected it.",
  },
  rubric: ["critical", "design", "communication", "creativity"],
  requiredMoves: ["judge", "design", "say", "stretch"],
  creative: "w06-creative",
};
