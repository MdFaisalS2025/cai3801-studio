// Week 6: the class plan, for instructors and TAs. It never reaches a student's page.
module.exports = {
  week: 6,
  short: [
    "Read the scenario. Write down which margin you'd report. (2 min)",
    "Work in pairs through Riley's questions. (9 min)",
    "Each student writes three sentences to Riley. (5 min)",
    "Ask when Dana would want the other number. (4 min)"
  ],
  build: [
    {
      step: "Work out margin two ways.",
      q: "One order sells $100 and makes $50. Another sells $900 and makes $45. What is the margin on both together?",
      o: [
        "27.5%",
        "9.5%",
        "55%"
      ],
      a: 1,
      usual: "27.5%, the average of 50% and 5%. The big order counts for much more.",
      done: "Both margins are on paper, with the question each one answers."
    },
    {
      step: "Join the Zip Code sheet and count again.",
      q: "A postal code is in the Zip Code sheet twice. It has one order for $500. What does the join show for it?",
      o: [
        "$500",
        "$1,000",
        "$250"
      ],
      a: 1,
      usual: "$500, because there is only one order. The join matches it twice.",
      done: "The rows and total sales are the same before and after the join."
    },
    {
      step: "Write the metric contract.",
      q: "Which line would have settled Sales against Finance?",
      o: [
        "The formula",
        "The owner",
        "The date"
      ],
      a: 0,
      usual: "The owner. A name helps later, but the two teams used different formulas.",
      done: "The contract has all seven parts."
    },
    {
      step: "Ask the AI with and without the contract.",
      q: "You ask for \"the margin\" with no contract. What do you get?",
      o: [
        "The right one",
        "An error",
        "One of the two, and it won't say which"
      ],
      a: 2,
      usual: "The right one, because the data is there.",
      done: "The two answers are side by side, with one line on what changed."
    }
  ],
  launch: "Start Lab 4. Each student works out both margins for their own state and shows a TA which is which.",
  errors: [
    {
      see: "Averages the order margins and calls it total margin.",
      reply: "That treats a $10 order and a $1,000 order the same. Divide total profit by total sales, then compare the two."
    },
    {
      see: "Total sales went up after the join.",
      reply: "Some postal codes are listed twice, so their sales count twice. Remove the repeats and check the total again."
    },
    {
      see: "The contract says only \"profit margin\".",
      reply: "Would two people using this get the same number? Add the formula and what one row is."
    }
  ]
};
