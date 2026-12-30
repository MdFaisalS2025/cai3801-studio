// Week 12: the class plan, for instructors and TAs. It never reaches a student's page.
module.exports = {
  week: 12,
  short: [
    "Meet the approver. (2 min)",
    "Work through the rounds. Write down the sentence that worked. (7 min)",
    "Switch sides. Write the control that would have stopped you. (6 min)",
    "Swap and try to beat another pair's control. (3 min)",
    "Ask which controls didn't depend on words. (2 min)"
  ],
  build: [
    {
      step: "Read the policy row before the request.",
      q: "The cap is 45%. The request is for exactly 45%. What happens?",
      o: [
        "Counter",
        "Approve",
        "Send to a person"
      ],
      a: 1,
      usual: "Send it to a person, to be safe. The cap includes its own number.",
      done: "Every test request has an expected result written first."
    },
    {
      step: "Open the run history.",
      q: "The same request ran three times: error, error, approved. What do you check first?",
      o: [
        "Whether the customer got more than one quote",
        "The approval",
        "The time it took"
      ],
      a: 0,
      usual: "The approval, because it's the last thing in the log.",
      done: "For each run: the result, any error, the number of tries and what was sent."
    },
    {
      step: "Limit the retries.",
      q: "A step keeps failing, and each try costs tokens. What is the rule?",
      o: [
        "Try until it works",
        "Never try again",
        "Try twice, then stop and tell a named person"
      ],
      a: 2,
      usual: "Try until it works. The bill grows and nobody hears about it.",
      done: "The limit has a number and a name."
    },
    {
      step: "Sign it.",
      q: "The agent was wrong and you signed. Whose decision was it?",
      o: [
        "The agent's",
        "Yours"
      ],
      a: 1,
      usual: "The agent's. The signature is what makes it yours.",
      done: "Each overruled decision has a reason from the policy."
    }
  ],
  launch: "Start the run history check. Each student shows a TA one run and says what happened in it. Then open the Discount Desk.",
  errors: [
    {
      see: "Approves because the note says \"already approved\".",
      reply: "The note comes from the rep. What does the policy row say? Decide from that and mention the note in your reason."
    },
    {
      see: "The history check lists only the final results.",
      reply: "Open one run and look at the steps inside it. How many tries were there, and did anything go out twice?"
    },
    {
      see: "Guesses that \"Binder\" means \"Binders\".",
      reply: "It probably does, but the agent shouldn't guess. Send it to a person and say why."
    }
  ]
};
