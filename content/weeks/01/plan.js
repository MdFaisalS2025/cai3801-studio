// Week 1: the class plan, for instructors and TAs. It never reaches a student's page.
module.exports = {
  week: 1,
  short: [
    "Sort systems 1 to 3 alone, then compare in pairs. (6 min)",
    "Vote on system 4 and system 5. (4 min)",
    "Reveal the AI's answer. Each pair keeps or overrules it, with a reason. (6 min)",
    "Ask which of the four questions settled the most cases. (4 min)"
  ],
  build: [
    {
      step: "Name what each system produces: a report, a prediction, a text or an action.",
      q: "The bank's fraud score runs on every card payment. What is it?",
      o: [
        "Predictive AI",
        "Analytics",
        "An agent"
      ],
      a: 0,
      usual: "An agent, because a payment gets blocked. The score only predicts. The bank's rule blocks.",
      done: "Every system has one of the four words next to it."
    },
    {
      step: "Ask who chooses the next step.",
      q: "An assistant drafts supplier replies, and a buyer edits and sends them. What is it?",
      o: [
        "An agent",
        "An automation",
        "A copilot"
      ],
      a: 2,
      usual: "An agent, because it writes on its own. The buyer still chooses what happens next.",
      done: "Students can point to the person or the rule that decides."
    },
    {
      step: "Find the simplest version that would still do the job.",
      q: "The same five numbers go out every Monday. What is the simplest thing that works?",
      o: [
        "A chatbot",
        "A scheduled email",
        "An agent"
      ],
      a: 1,
      usual: "A chatbot, because it feels more modern.",
      done: "One system has a simpler version, and one thing it must not do alone."
    }
  ],
  launch: "Open the assignment. Before anyone leaves, each student has classified two systems and written one line about the final project.",
  errors: [
    {
      see: "Calls every system an agent.",
      reply: "Look at who chooses the next step. If the path is fixed, it isn't an agent. Try the four questions again on this one."
    },
    {
      see: "The final project line has no decision.",
      reply: "You named a topic. Now add who decides something and how often. For example: which product to discount, every month."
    }
  ]
};
