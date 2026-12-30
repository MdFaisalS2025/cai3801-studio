// Week 2: the class plan, for instructors and TAs. It never reaches a student's page.
module.exports = {
  week: 2,
  short: [
    "Mark each line \"send\" or \"stop\" alone. (5 min)",
    "Compare in pairs and point to the words in the policy. (5 min)",
    "Vote by show of hands and reveal, one line at a time. (7 min)",
    "Ask which error would cost the most. (3 min)"
  ],
  build: [
    {
      step: "Put the policy and the replies side by side.",
      q: "Reply 1 says \"We accept returns within 90 days\". The policy says 30. What do you call that claim?",
      o: [
        "Contradicted",
        "Supported",
        "Not in the source"
      ],
      a: 0,
      usual: "Not in the source. The source does speak about it, and says something else.",
      done: "Every claim in both replies has one of the three labels."
    },
    {
      step: "Check the reply that sounds right.",
      q: "Reply 2 says \"A manager can review exceptions\". Is that in the policy?",
      o: [
        "Yes",
        "No"
      ],
      a: 1,
      usual: "Yes, because it sounds like normal store practice.",
      done: "The line is marked as not in the source."
    },
    {
      step: "Work out the cost.",
      q: "10,000 replies read 1,500 tokens and write 100 each, at $0.80 and $3.20 per million. What is the bill?",
      o: [
        "$1.52",
        "$15.20",
        "$152"
      ],
      a: 1,
      usual: "$1.52. Reading costs $12.00 and writing costs $3.20.",
      done: "Students show both parts of the cost before adding them."
    },
    {
      step: "Set two limits.",
      q: "The policy doesn't answer a question. What should the assistant do?",
      o: [
        "Give its best guess",
        "Say no",
        "Say it doesn't know and pass it to a person"
      ],
      a: 2,
      usual: "Say no, to be safe. That can be wrong too.",
      done: "One limit covers what it may read. The other covers what it says when there is no answer."
    }
  ],
  launch: "Start Lab 1. Each student marks the claims in Reply 1 and shows a TA one label with the policy line that proves it.",
  errors: [
    {
      see: "Marks Reply 2 as fully correct.",
      reply: "Reply 2 has the right answer and one sentence that isn't in the policy. Read it again, one claim at a time."
    },
    {
      see: "Says the model lied.",
      reply: "It had no rule to use and was told to always help, so it wrote something likely. Which words in the instructions pushed it that way?"
    }
  ]
};
