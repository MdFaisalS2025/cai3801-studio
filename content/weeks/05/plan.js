// Week 5: the class plan, for instructors and TAs. It never reaches a student's page.
module.exports = {
  week: 5,
  short: [
    "Show the weak chart. Ask what Dana would do after seeing it. (2 min)",
    "Pairs sketch a better one. (6 min)",
    "Vote for makeover A or B. (3 min)",
    "One person defends each. Show the result and the notes. (6 min)",
    "Everyone rewrites the title of their own sketch. (3 min)"
  ],
  build: [
    {
      step: "Compare the row count and the total with the control total.",
      q: "The Texas control total is $170,188. Your export adds up to $340,376. What happened?",
      o: [
        "A total row was added in",
        "The state filter is off",
        "Sales doubled"
      ],
      a: 0,
      usual: "The filter is off. The export is exactly double, which points to a total row.",
      done: "The two totals match, or the student can name the rows that don't belong."
    },
    {
      step: "Choose one number to watch.",
      q: "Pennsylvania's sales went from $20,246 to $42,688. Should Dana watch sales?",
      o: [
        "Yes, they doubled",
        "No, the state lost $15,293 in the same years"
      ],
      a: 1,
      usual: "Yes, because the growth is real.",
      done: "The number comes with a comparison and a reason."
    },
    {
      step: "Send the rows to the AI in Make.",
      q: "The summary has three numbers. How many do you check?",
      o: [
        "One, as a sample",
        "The one that looks odd",
        "All three"
      ],
      a: 2,
      usual: "One, as a sample. The wrong one often looks fine.",
      done: "Each number has a check mark or a correction next to it."
    },
    {
      step: "Copy one row and test your rule.",
      q: "Which rule catches a row that appears twice?",
      o: [
        "Look for odd numbers",
        "Compare the row count and the total with the control",
        "Ask the AI to check"
      ],
      a: 1,
      usual: "Ask the AI to check. It saw the same doubled rows.",
      done: "The rule fails on the copy and passes on the original."
    }
  ],
  launch: "Start Lab 3. Each student filters to their own state and shows a TA a total that matches.",
  errors: [
    {
      see: "The export is higher than Tableau.",
      reply: "Look for the word Total in your export. If those rows are included, take them out and add it up again."
    },
    {
      see: "The caption describes the chart.",
      reply: "You told me what the chart is. Now tell me what it found: one number, one comparison and what Dana should do."
    },
    {
      see: "The AI summary was handed in unchecked.",
      reply: "Pick the first number in the summary. Where is it in Tableau? Do the same for the rest and mark each one."
    }
  ]
};
