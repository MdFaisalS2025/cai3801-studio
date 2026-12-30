// Week 13: one optional five-minute repair for each skill. No credit. The rules are in core/improve-core.js.
module.exports = [
  {
    id: "w13-fix-critical",
    v: 1,
    comp: "critical",
    k: "mcq",
    case: "Profit is $9,400 in Tableau, $9,400 in the Sheet, $9,040 in the AI's report and $9,040 on the slide.",
    q: "What do you fix?",
    o: [
      "The slide",
      "Tableau",
      "The report step, and then run everything after it again",
      "All four places, because you can't trust any of them now"
    ],
    a: 2,
    w: "The number changes first in the report. The slide only copied it."
  },
  {
    id: "w13-fix-design",
    v: 1,
    comp: "design",
    k: "mcq",
    case: "You have one day left and two problems: a chart uses the wrong color, and nobody can pause the agent.",
    q: "What do you do?",
    o: [
      "Give someone a way to pause the agent, and test it",
      "Fix the color, because everyone will see it",
      "Fix neither, and mention both",
      "Spend half a day on each"
    ],
    a: 0,
    w: "One is untidy. The other means a mistake can't be stopped."
  },
  {
    id: "w13-fix-communication",
    v: 1,
    comp: "communication",
    k: "mcq",
    case: "Dana asks for the biggest risk left in your project.",
    q: "Which answer do you give?",
    o: [
      "There are always some risks with AI.",
      "The workflow is fully reliable now. We tested it many times this week, and every run gave the right result.",
      "AI can make mistakes, so please be careful.",
      "The report step changed a total once. Every run now compares it with the control total, and you can pause it."
    ],
    a: 3,
    w: "It names one risk, what catches it and what Dana can do."
  },
  {
    id: "w13-fix-creativity",
    v: 1,
    comp: "creativity",
    k: "mcq",
    case: "You have two ideas: a red tile for reports on hold, and one number on Dana's lock screen.",
    q: "Which proposal really joins them?",
    o: [
      "Do the tile now and the lock screen later",
      "When a report is on hold, Dana's lock screen number turns red and names who decides",
      "Show both ideas on one slide, with the red tile on the left and the lock screen on the right",
      "Pick the better one"
    ],
    a: 1,
    w: "The new idea does something neither could do alone: the hold finds Dana."
  }
];
