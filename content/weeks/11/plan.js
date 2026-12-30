// Week 11: the class plan, for instructors and TAs. It never reaches a student's page.
module.exports = {
  week: 11,
  short: [
    "Look at your own tournament result. (3 min)",
    "Read the two staff briefs and find the line that mattered. (4 min)",
    "Vote: which answer cost more? (3 min)",
    "Talk to a partner and vote again. (4 min)",
    "Show the token counts and work out both costs. (6 min)"
  ],
  build: [
    {
      step: "Write the answers before you run anything.",
      q: "Why write the right answer first?",
      o: [
        "It saves time",
        "Later, the agent's answer will look right"
      ],
      a: 1,
      usual: "It saves time.",
      done: "All eight cases have an answer and a reason."
    },
    {
      step: "Count two kinds of mistake apart.",
      q: "The agent placed one large order nobody saw, and asked about three small ones. Which costs more?",
      o: [
        "The three questions",
        "The missed approval",
        "They're the same"
      ],
      a: 1,
      usual: "The three questions, because there are more of them.",
      done: "Missed approvals and unnecessary reviews have their own totals."
    },
    {
      step: "Read one failed run.",
      q: "The agent gave an old price. Where do you look first?",
      o: [
        "The wording of the answer",
        "The model's settings",
        "The source it read"
      ],
      a: 2,
      usual: "The model's settings. It may have read an old file correctly.",
      done: "The student names the step where it went wrong."
    },
    {
      step: "Work out the cost of an answer you can use.",
      q: "A costs $0.0128 and passes 80 of 100. B costs $0.0043 and passes 78. The floor is 80. Which can you run?",
      o: [
        "A",
        "B",
        "Either"
      ],
      a: 0,
      usual: "B, because it's cheaper. It's below the floor.",
      done: "Cost per run is divided by the pass rate, and the floor is checked first."
    }
  ],
  launch: "Start Lab 9. Each student writes two cases with answers and shows a TA before running them.",
  errors: [
    {
      see: "Writes the answers after the run.",
      reply: "Cover the agent's answer and write what the policy says. If they differ, that's the most useful row in your table."
    },
    {
      see: "All the tests are easy.",
      reply: "Add one exactly at the limit and one with a false claim in the note. Those are the ones that find problems."
    },
    {
      see: "Reports only token cost.",
      reply: "Finance also pays for people to check. Add the minutes and what an hour costs, then divide by the answers you can use."
    }
  ]
};
