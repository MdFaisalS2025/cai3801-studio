// Week 1: Introduction to AI & Analytics. The fields are explained in content/index.js.
module.exports = {
  week: 1,
  topic: "Introduction to AI & Analytics",
  lesson: {
    comps: ["critical", "design", "communication", "creativity", "ailit", "agentic"],
    ag: [],
    read: { id: "1d", n: "1.1", t: "AI and Analytics: The Map", more: ["1a", "1b", "1c"] },
    build: "Classify five business systems, then sketch your final project",
    reflect: "Where have you already met AI at work or in school?",
    due: "Jan 17",
  },
  mission: {
msg: "Welcome to Superstore's analytics team. Before you touch our data, I need you to speak the language. Here are five systems we run or are thinking of buying. Tell me what each one really is.",
    task: "Classify five systems and say which of the four questions settles each one.",
    steps: [
      "The weekly Sales by Region dashboard the managers read on Mondays.",
      "The fraud score our bank puts on every card payment before it clears.",
      "An email assistant that drafts replies to suppliers; a buyer edits and sends them.",
      "A Make scenario that emails the same sales report every Monday at 8 a.m.",
      "A research tool that picks its own sources, drafts a competitor brief, then waits for approval.",
      "For each: analytics, predictive AI, copilot, automation, AI workflow or agent? Name the question that decides it (what it produces, who chooses the next step, can it act, who approves).",
      "Pick one of the five. Describe the simplest version that would still do the job, and one thing it must not do without a person.",
      "Sketch your final project in two lines: a decision your region's manager makes often, and the number that would help them make it.",
      "Write me three sentences on that system: what it can do and where it must stop.",
    ],
  },
  skills: {
    critical: "Classify each system and name the question that settles it.",
    design: "Pick one system, describe the simplest version that would still do the job, and say what it must not do without a person.",
    communication: "Tell Dana in three sentences what that system can do and where it must stop.",
    creativity: "Suggest one use for that system the AI didn't name, and say why you kept or rejected it.",
  },
  rubric: ["critical", "design", "communication", "creativity"],
  requiredMoves: ["judge", "design", "say", "stretch"],
  creative: "w01-creative",
};
