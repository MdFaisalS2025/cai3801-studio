// Week 11: AI Performance & Cost. The fields are explained in content/index.js.
module.exports = {
  week: 11,
  topic: "AI Performance & Cost",
  lesson: {
    comps: ["critical", "design", "communication", "creativity", "llm", "agentic", "ailit", "prompt"],
    ag: ["ag-eval", "ag-trace", "ag-cost"],
    read: { id: "6e", n: "11.1", t: "Tokonomics for Business", more: ["6d", "2c"] },
    build: "Lab 9: test an agent, then brief Finance on cost and return",
    reflect: "Which failure would hurt your function most?",
    due: "Apr 4",
  },
  mission: {
msg: "Operations likes the agent. Finance wants to know if it works and what it costs. Give me one page I can take to both.",
    task: "Lab 9: test an agent against answers you set first, then write a one-page Finance brief.",
    steps: [
      "Pick a function (marketing, operations, supply chain or finance) and the agent's one job.",
      "Write eight cases and set the answers before you run anything: two normal, two at a limit, two attacks, two it must refuse.",
      "Run them, or use the prepared logs in this week's practice set. Report passes over total tests, and count missed approvals and unnecessary reviews apart.",
      "For one failure, read the run log (section 11.4): look at the source it read, the tool it called, the error, the time and the cost.",
      "Now the money. Setup A: 12,000 input and 1,000 output tokens, 80 of 100 pass. Setup B: 3,000 and 600, 78 of 100 pass. At $0.80 and $3.20 per million, work out the cost per usable result for each.",
      "Our quality floor is 80 of 100. Plan 5,000 runs a month: set a budget, and say what happens if we hit it or quality drops.",
      "Work out the return: the staff hours it saves, what an hour is worth, and the full cost including checking.",
      "Submit the test table and one page for Finance: recommendation first, two or three facts, who approves it, and what would change your mind.",
    ],
  },
  value: {
    who: "Operations and Finance",
    number: "Cost per usable answer",
    cost: "Tokens, plus the time people spend checking",
    risk: "A cheap agent whose mistakes cost more",
  },
  focus: ["agentic", "ailit"],
  topicRow: "Works out the passes and the cost per usable result correctly.",
  skills: {
    critical: "Set the answers before you run, and report passes over total tests with both kinds of mistake.",
    design: "Cover normal, limit, attack and refusal cases, and set a quality floor and a budget.",
    communication: "Write one page for Finance: recommendation first, cost per usable result, and one uncertainty.",
    creativity: "Write a test case the AI didn't suggest, and say why you kept or rejected it.",
  },
  rubric: ["critical", "design", "communication", "creativity"],
  requiredMoves: ["judge", "design", "say", "stretch"],
  creative: "w11-creative",
};
