// Week 3: Business Prompting. The fields are explained in content/index.js.
module.exports = {
  week: 3,
  topic: "Business Prompting",
  lesson: {
    comps: ["critical", "design", "communication", "creativity", "prompt", "ailit"],
    ag: [],
    read: { id: "2d", n: "3.1", t: "Prompt Engineering for Business" },
    build: "Lab 2: improve one prompt three times and check it against a control total",
    reflect: "Which change to your prompt made the biggest difference?",
    due: "Jan 31",
  },
  mission: {
msg: "Our reps paste sales tables into chatbots and get mush back. Show me what a good prompt looks like, and how it gets better.",
    task: "Engineer one business prompt: improve it three times, one change at a time, and test it on data it hasn't seen.",
    steps: [
      "Open Practice, then Prompt Lab, and pick \"Caption a chart\". Say who asked, what decision it supports and what the prompt must not do.",
      "Write version 1 the way a busy rep would. Check its numbers against the table: how many rows, and what total?",
      "Change one thing (the reader, the data, the format or a rule) and run it again. Do it twice more. No AI connected? Use the Prompt repair bench in this week's lab and copy its change log.",
      "Keep a change log: what you changed, what happened, any number that was wrong.",
      "Test the best version with one number removed from the table. It should say the number is missing.",
      "Lab 2: use your best version's rules on the city budget table in this week's practice set. Show the row count and the control total next to the AI's answer.",
      "Save your best version to your Prompt library.",
      "Submit the change log and one sentence telling the reps which version to use and why.",
    ],
  },
  value: {
    who: "Reps who write summaries every week",
    number: "Minutes per summary, and wrong numbers found",
    cost: "An hour to test and improve one prompt",
    risk: "A fluent summary with a wrong total",
  },
  focus: ["prompt", "ailit"],
  topicRow: "Changes one thing at a time and shows what each change did.",
  skills: {
    critical: "Check the row count, the control total and every number in each version's output.",
    design: "Change one thing at a time, then test the best version on a table with a missing number.",
    communication: "Keep a change log another rep could follow: what changed, what happened, which version to use.",
    creativity: "Try one prompt change the AI didn't suggest, and say why you kept or rejected it.",
  },
  rubric: ["critical", "design", "communication", "creativity"],
  requiredMoves: ["judge", "design", "say", "stretch"],
  creative: "w03-creative",
};
