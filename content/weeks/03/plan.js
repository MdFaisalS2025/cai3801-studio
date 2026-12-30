// Week 3: the class plan, for instructors and TAs. It never reaches a student's page.
module.exports = {
  week: 3,
  short: [
    "Students answer the job themselves in one line. (3 min)",
    "First vote, with nobody talking. (3 min)",
    "Groups defend their pick. (5 min)",
    "Second vote, then reveal the hidden halves. (5 min)",
    "Each pair changes one thing in the best prompt. (4 min)"
  ],
  build: [
    {
      step: "Write version 1 the way a busy rep would.",
      q: "Before you read the AI's answer, what do you count first?",
      o: [
        "The words",
        "The rows and the total",
        "The sentences"
      ],
      a: 1,
      usual: "Nothing. Most people read the summary first and believe it.",
      done: "The row count and the total are on paper before the prompt runs."
    },
    {
      step: "Change one thing and run it again.",
      q: "You changed the reader, the format and a rule at once, and it got better. What did you learn?",
      o: [
        "All three help",
        "The rule helped",
        "You can't tell which one helped"
      ],
      a: 2,
      usual: "All three help.",
      done: "The change log has one change on each line."
    },
    {
      step: "Take one number out of the table.",
      q: "What should a good prompt make the AI do?",
      o: [
        "Say the number is missing",
        "Estimate it",
        "Leave the row out"
      ],
      a: 0,
      usual: "Leave the row out quietly. The total is then wrong and nobody knows.",
      done: "The AI's answer names the missing number."
    }
  ],
  launch: "Start Lab 2 with version 1. Each student shows a TA the row count and the total they'll check against.",
  errors: [
    {
      see: "Changes several things at once.",
      reply: "Go back one version and make only one of these changes. Then you'll know which one worked."
    },
    {
      see: "Says the output is \"better\" with no proof.",
      reply: "Better how? Give me one number that was wrong before and is right now."
    }
  ]
};
