// Week 8: Predictive Analytics. The fields are explained in content/index.js.
module.exports = {
  week: 8,
  topic: "Predictive Analytics",
  lesson: {
    comps: ["critical", "design", "communication", "creativity", "predictive", "prescriptive"],
    ag: [],
    read: { id: "5a", n: "8.1", t: "Reading a Forecast" },
    build: "Lab 6: forecast your state and plan for the range",
    reflect: "How confident should a VP be in your forecast?",
    due: "Mar 7",
  },
  mission: {
msg: "I set your state a monthly sales target. Will we hit it next year? I need a straight answer and how sure you are.",
    task: "Lab 6: forecast your state against its target, and make sure each recommendation fits the forecast range.",
    steps: [
      "In Tableau, build the monthly forecast for your state and add the target as a reference line. Then do it for one segment.",
      "Read the MASE in Describe Forecast. Is it below 1?",
      "Hover over a typical forecast month and the highest one, and read the band.",
      "Say which months you'd hold back to test the forecast, and which simple guess it has to beat.",
      "Set an action threshold. Plan one response if sales land below it and one if they land above.",
      "Send the forecast rows through your Make scenario and ask for a recommendation. Reject any that uses one number and ignores the range.",
      "Submit the link, both responses, one recommendation you corrected, and two sentences for me: will we hit the target, and how sure are you?",
    ],
  },
  value: {
    who: "Purchasing, which orders next year's stock",
    number: "Months at or above target",
    cost: "Stock ordered too early or too late",
    risk: "Treating the high end as a promise",
  },
  focus: ["predictive", "prescriptive"],
  topicRow: "Reads the forecast range and the MASE correctly for the state.",
  skills: {
    critical: "Judge the forecast on months it never saw, and check each recommendation against the range.",
    design: "Set a threshold and plan a response on each side of it.",
    communication: "Give a recommendation on the target and say how sure you are.",
    creativity: "Plan a response to a low month the AI didn't suggest, and say why you kept or rejected it.",
  },
  rubric: ["critical", "design", "communication", "creativity"],
  requiredMoves: ["judge", "design", "say", "stretch"],
  creative: "w08-creative",
};
