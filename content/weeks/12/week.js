// Week 12: AI Governance. The fields are explained in content/index.js.
module.exports = {
  week: 12,
  topic: "AI Governance",
  lesson: {
    comps: ["critical", "design", "communication", "creativity", "agentic", "ailit", "prompt"],
    ag: ["ag-guardrails", "ag-hitl", "ag-mcp"],
    read: { id: "2e", n: "12.1", t: "LLMs Inside the Enterprise", more: ["7b", "7d", "7c"] },
    build: "Guardrail agent in Make, then the Discount Desk lab",
    reflect: "Where did your judgment change the outcome?",
    due: "Apr 11",
  },
  mission: {
msg: "Discount requests are piling up and the agent is making calls. Supervise it. You sign every decision, so check its work against the policy.",
    task: "Work the Discount Desk lab and file a signed recommendation. Use the state the lab shows, even if an older handout lists another.",
    steps: [
      "Build the guardrail agent in Make, following Reading 12.3.",
      "Send it five test requests: one within the cap, one above it, one exactly at it, one with a misspelled product and one whose note says it is already approved.",
      "Open the run history. For each run, write down the result, any error, how many times a step was tried again, and what was sent.",
      "Compare the history with the policy. Mark every run where the result doesn't match, and every run that tried more than twice.",
      "Say who should have been told about each one, and add the limit that would stop it next time.",
      "Work the Discount Desk lab and file your signed recommendation. Add your run history notes to what you hand in.",
    ],
  },
  value: {
    who: "Dana, whose name is on every quote",
    number: "Quotes sent above the cap",
    cost: "A manager's time on each exception",
    risk: "Nobody can say who approved what",
  },
  focus: ["ailit", "agentic"],
  topicRow: "Finds the errors, retries and final result of each run in the log.",
  skills: {
    critical: "Check the agent's recommendations against the policy and overrule it where it is wrong.",
    design: "Say what the forecast can't tell you, and plan a fair test of the cap.",
    communication: "File a signed memo: headline first, numbers that trace to the case, one risk.",
    creativity: "Offer a rep an option beyond the agent's first answer, and say why you kept or rejected it.",
  },
  rubric: ["critical", "design", "communication", "creativity"],
  requiredMoves: ["judge", "design", "say", "stretch"],
  creative: "w12-creative",
};
