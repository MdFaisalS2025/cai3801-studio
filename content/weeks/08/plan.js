// Week 8: the class plan, for instructors and TAs. It never reaches a student's page.
module.exports = {
  week: 8,
  short: [
    "Open the contest and read the three years of sales. (3 min)",
    "Find the pattern and the odd month, alone. (5 min)",
    "Enter 12 forecasts. (5 min)",
    "Show the hidden months and the simple guess. (4 min)",
    "Ask when the extra work would be worth paying for. (3 min)"
  ],
  build: [
    {
      step: "Build the forecast and add the target.",
      q: "The Texas target is $10,000 a month. How many months next year does the forecast put above it?",
      o: [
        "None",
        "Three",
        "Six"
      ],
      a: 0,
      usual: "Three, because three high ends pass $10,000. The middles don't.",
      done: "The forecast, the range and the target line are on one chart."
    },
    {
      step: "Read the range.",
      q: "March is forecast at $6,555, and the high end is $13,764. What do you tell purchasing?",
      o: [
        "Plan for $13,764",
        "Ignore March",
        "Plan for $6,555 and be ready for less or more"
      ],
      a: 2,
      usual: "Plan for $13,764. The high end is possible, not expected.",
      done: "The student says the middle and the range in one sentence."
    },
    {
      step: "Check it against a simple guess.",
      q: "MASE is 0.83. What does that mean?",
      o: [
        "It's wrong 83% of the time",
        "Its average miss is smaller than the simple guess's",
        "It's 83% accurate"
      ],
      a: 1,
      usual: "It's 83% accurate. Below 1 means it beats the simple guess.",
      done: "The MASE is written down in plain words."
    },
    {
      step: "Plan both ways.",
      q: "When do you decide what to do if sales come in low?",
      o: [
        "When it happens",
        "Now, with the number that starts the plan"
      ],
      a: 1,
      usual: "When it happens. By then the stock is ordered.",
      done: "There is one number, one plan above it and one below."
    }
  ],
  launch: "Start Lab 6. Each student adds the target line for their own state and reads one month's range to a TA.",
  errors: [
    {
      see: "Reports only the middle number.",
      reply: "What are the low and high ends for that month? Add them and say what changes for Dana."
    },
    {
      see: "Says \"95% accurate\".",
      reply: "The band isn't a grade. It says where most results should land. Try one sentence that starts with \"Sales will probably be between\"."
    },
    {
      see: "The AI's recommendation uses one number.",
      reply: "This plan works only if the forecast is exact. Ask what happens at the low end, then rewrite it."
    }
  ]
};
