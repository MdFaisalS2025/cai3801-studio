// Week 9: the class plan, for instructors and TAs. It never reaches a student's page.
module.exports = {
  week: 9,
  short: [
    "Pairs write three things they must know. (2 min)",
    "Hold the client meeting in the Studio. (7 min)",
    "Each student writes the brief, decision first. (6 min)",
    "Swap. Underline the decision and circle the number. (3 min)",
    "Ask which question got the most. (2 min)"
  ],
  build: [
    {
      step: "Test the formula before you use it.",
      q: "Texas Binders sell at 80% off and lost $14,705. Set the cap to 80%. What should adjusted profit show?",
      o: [
        "$0",
        "−$14,705",
        "A small gain"
      ],
      a: 1,
      usual: "$0. Nothing changed, so profit must be what it was.",
      done: "Adjusted profit equals original profit at 80%. If it doesn't, the formula gets fixed first."
    },
    {
      step: "Lower the cap.",
      q: "At which of these caps do Texas Binders first make money?",
      o: [
        "60%",
        "45%",
        "20%"
      ],
      a: 1,
      usual: "60%. At 60% they still lose about $5,700.",
      done: "The highest cap with a profit above zero is written down."
    },
    {
      step: "Turn it into a monthly number.",
      q: "The Binders cap adds $15,825 in sales over four years. How much is that a month?",
      o: [
        "About $1,319",
        "About $330",
        "About $3,956"
      ],
      a: 1,
      usual: "About $1,319. That divides by 12, but the data covers 48 months.",
      done: "The student divided by 48."
    },
    {
      step: "Use the control group.",
      q: "2,000 customers got the offer and 120 bought. Another 1,000 got nothing and 40 bought. How many orders did the offer add?",
      o: [
        "120",
        "80",
        "40"
      ],
      a: 2,
      usual: "120. Without the offer, 4% would have bought anyway, which is 80 of the 2,000.",
      done: "The rate without the offer is taken away before anything else."
    }
  ],
  launch: "Start Lab 7. Each student sets the cap to 80% and shows a TA that nothing changed.",
  errors: [
    {
      see: "Adjusted profit is wrong at an 80% cap.",
      reply: "At 80%, nothing should change. Start with list price, sales divided by 1 minus the discount, and check it on one order."
    },
    {
      see: "Counts every order as caused by the offer.",
      reply: "Some of these people would have bought anyway. What does the group without the offer tell you?"
    },
    {
      see: "States the result as a promise.",
      reply: "The what-if keeps the same number of units. What if fewer people buy? Name that and say how you'd test it."
    }
  ]
};
