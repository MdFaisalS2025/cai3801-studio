// Week 13: the class plan, for instructors and TAs. It never reaches a student's page.
module.exports = {
  week: 13,
  short: [
    "Open your portfolio and pick four pieces. (5 min)",
    "Finish the sentence \"This shows I can\" for each. (3 min)",
    "Present one piece in 90 seconds, then swap. (6 min)",
    "Ask your partner: \"What would prove you wrong?\" (4 min)",
    "Write down the hardest question. (2 min)"
  ],
  build: [
    {
      step: "Check the control total.",
      q: "Total sales should be $2,297,201. After the join you have $2,352,640. What do you suspect?",
      o: [
        "New orders",
        "Repeated postal codes",
        "A rounding error"
      ],
      a: 1,
      usual: "New orders. The file is fixed, so a higher total means repeated rows.",
      done: "The total matches before any filter is set."
    },
    {
      step: "Follow one number from start to end.",
      q: "The number is right in the Sheet and wrong in the report. Which step do you open?",
      o: [
        "The step between them",
        "The Sheet",
        "The slide"
      ],
      a: 0,
      usual: "The slide, because that's where someone noticed.",
      done: "The value at every step is written in one row."
    },
    {
      step: "Fix the first break, then run the rest again.",
      q: "You fixed the report by hand. Are you done?",
      o: [
        "Yes",
        "No, the next run will break it again"
      ],
      a: 1,
      usual: "Yes, because the number is right now.",
      done: "The step was fixed, and a new run gives the right value."
    }
  ],
  launch: "Start Checkpoint 1. Each student shows a TA one number with its value at two steps.",
  errors: [
    {
      see: "Fixes the slide, not the step.",
      reply: "The slide is right today. What will it show after the next run? Fix the first step where the number changes."
    },
    {
      see: "Writes \"no risks found\".",
      reply: "What did you check? List it, then name the part you'd worry about if you were away for a week."
    },
    {
      see: "The dashboard has no reader.",
      reply: "Who opens this, and what do they decide? Put the answer at the top and remove what doesn't help."
    }
  ]
};
