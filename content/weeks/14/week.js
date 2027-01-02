// Week 14: Executive Presentation. The fields are explained in content/index.js.
module.exports = {
  week: 14,
  topic: "Executive Presentation",
  lesson: {
    comps: ["critical", "design", "communication", "creativity", "story", "agentic", "descriptive"],
    ag: ["ag-hitl", "ag-eval"],
    read: { id: "8a", n: "14.1", t: "What a Strong Project Proves" },
    build: "Final project: brief your manager, then the Pricing Desk agent",
    reflect: "What would you build next?",
    due: "Apr 25",
  },
  mission: {
msg: "You're ready for a region of your own. Your regional manager wants a briefing, and then an agent that holds the line on price.",
    task: "Final project: brief your regional manager, then build the Pricing Desk agent.",
    steps: [
      "Part 1: connect Sales Data and Zip Code, and check total Sales is $2,297,201 before filtering to your region. If it is higher, look for repeated postal codes, as in Week 6.",
      "Build the five sheets and the dashboard, and answer Q1 to Q8.",
      "Part 2: set the policy from your what-if, build the Pricing Desk agent and run the three tests. Add two of your own: a quote exactly at the minimum, and a product with no policy.",
      "Fill in the evidence portfolio below and add it to your submission.",
      "Rehearse with a classmate: the decision, the results, one failed test and what a person did about it. Time it at five minutes or less. Section 14.2 has a plan.",
      "Record a 3 to 5 minute briefing: headline, a map click and the slider, one live request, one decision you'd keep for a person, and one limitation you can defend.",
      "Submit the documents and the video link as the Final Project assignments ask.",
    ],
  },
  value: {
    who: "The regional manager who decides",
    number: "Profit from your price change",
    cost: "The build, the checks and the approvals",
    risk: "The change is approved and nobody owns it",
  },
  focus: ["story", "agentic"],
  topicRow: "The evidence, the agent's tests and the recommendation all use the same numbers.",
  skills: {
    critical: "Check your totals and results against a baseline before you present them.",
    design: "Demonstrate the policy, the human gate and one safe failure.",
    communication: "Give an executive recommendation and defend one limitation.",
    creativity: "Present one option beyond the AI's first answer, and say why you kept or rejected it.",
  },
  rubric: ["critical", "design", "communication", "creativity"],
  requiredMoves: ["judge", "design", "say", "stretch"],
  creative: "w14-creative",
};
