// Week 7: the class plan, for instructors and TAs. It never reaches a student's page.
module.exports = {
  week: 7,
  short: [
    "Hand out the table and the memo. Don't say how many lines are wrong. (1 min)",
    "Work alone. Mark lines and name the problem. (6 min)",
    "Compare in threes. Keep only what you can prove from the table. (4 min)",
    "Go through the key. Spend the time on good lines that were marked wrong. (6 min)",
    "Rewrite the worst line. (3 min)"
  ],
  build: [
    {
      step: "Start with the total.",
      q: "Total margin fell from 12.5% to 9.2%. Did margin fall in every group?",
      o: [
        "Yes",
        "No",
        "You can't tell yet"
      ],
      a: 2,
      usual: "Yes. A total can fall while every group gets better.",
      done: "The total is on the board with a question mark, not a cause."
    },
    {
      step: "Split it into groups.",
      q: "Group A sold $500 and made $100. This year it sold $200 and made $44. Is its margin up or down?",
      o: [
        "Up",
        "Down"
      ],
      a: 0,
      usual: "Down, because profit fell. The margin went from 20% to 22%.",
      done: "Students divide each group's profit by its own sales."
    },
    {
      step: "Check the size of each group.",
      q: "Group B's margin is 6%. It went from half of sales to 80%. What does that do to the total?",
      o: [
        "Nothing",
        "Pulls it down",
        "Pulls it up"
      ],
      a: 1,
      usual: "Nothing, because Group B's own margin went up, from 5% to 6%.",
      done: "Next to each margin is that group's share of sales, for both years."
    },
    {
      step: "Write the caption.",
      q: "This year the margins are 22% and 6%. Why isn't the total 14%?",
      o: [
        "The groups are not the same size",
        "Someone rounded",
        "The data is wrong"
      ],
      a: 0,
      usual: "The data is wrong. The two margins can't simply be averaged.",
      done: "The caption keeps what was seen apart from what might explain it."
    }
  ],
  launch: "Start Lab 5. Each student splits one trend by group and shows a TA the group sizes.",
  errors: [
    {
      see: "Averages the group rates.",
      reply: "Add up the profit, add up the sales, then divide. An average of rates treats a small group and a big one the same."
    },
    {
      see: "Can't find a reversal and makes one up.",
      reply: "Not every state has one, and that's fine. Say so, and use the reversal table in this week's practice."
    },
    {
      see: "Writes \"discounts caused the loss\".",
      reply: "You saw them together. Say that, then say what you'd check to know if one caused the other."
    }
  ]
};
