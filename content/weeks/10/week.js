// Week 10: AI Agents & Automation. The fields are explained in content/index.js.
module.exports = {
  week: 10,
  topic: "AI Agents & Automation",
  lesson: {
    comps: ["critical", "design", "communication", "creativity", "agentic"],
    ag: ["ag-tools", "ag-instructions", "ag-hitl"],
    read: { id: "7a", n: "10.1", t: "Agentic AI for Business: Workflow or Agent?", more: ["3b", "3c"] },
    build: "Lab 8: draft first, publish only after approval",
    reflect: "Where does your design need a person?",
    due: "Mar 28",
  },
  mission: {
msg: "Every Monday someone builds the same customer report by hand. Automate it, but nothing goes out until a person says yes.",
    task: "Lab 8: build two stages in Make. Stage one drafts. Stage two publishes only after approval.",
    steps: [
      "Decide first: workflow or agent? List the steps, mark where a fixed rule runs out, and pick a level on the autonomy dial.",
      "Stage one: read the checked rows from the Sheet, have the AI draft the report, and save it as a draft. Stop if a total is missing.",
      "Record the approval: who said yes, when, and to which draft.",
      "Stage two: start only from an approved draft. Check consent, recipient and duplicates just before sending. Send to yourself or a sample address, never a real customer.",
      "Remove a total on purpose and show that the run stops. Then try to send without approval and show that it holds.",
      "Say how you'd run it again without sending the report twice.",
      "Write a short hold message: what is stopped, why, who decides, and what happens next.",
      "Submit the link to your report, a screenshot of both stages, the two failed runs and your one-paragraph recommendation.",
    ],
  },
  value: {
    who: "The person who builds the report by hand",
    number: "Hours saved each Monday",
    cost: "Build time, and a person to approve",
    risk: "A wrong report reaches real customers",
  },
  focus: ["agentic"],
  topicRow: "Shows a run that stops on a missing total and a send that waits for approval.",
  skills: {
    critical: "Find where an unsafe message could go out, and show the run stopping.",
    design: "Justify workflow or agent, and add an approval gate and a stop rule.",
    communication: "Write a hold message: what is stopped, why, who decides, what happens next.",
    creativity: "Add a step or gate the AI didn't suggest, and say why you kept or rejected it.",
  },
  rubric: ["critical", "design", "communication", "creativity"],
  requiredMoves: ["judge", "design", "say", "stretch"],
  creative: "w10-creative",
};
