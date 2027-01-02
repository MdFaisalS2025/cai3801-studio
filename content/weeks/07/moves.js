// Week 7 moves. State and product figures trace to core/case-core.js. "Usual discount" is the usual discount
// for that product line in that state, as in the Week 7 lab.
module.exports = {
  week: 7,
  design: {
    task: "A regional manager wants to replace the whole Ohio sales team. The evidence: Ohio lost $2,779 selling Phones, while New York made $13,399 on them. There is one more fact in the file. In Ohio, Phones usually go out at 40% off. In New York, they usually go out at full price. Design the one screen Dana should look at before anyone loses a job.",
    fields: {
      user: "Who will use this screen, and who will be judged by it?",
      decision: "Which split would make the comparison fair?",
      fail: "What could you see on the screen that would prove the manager right?",
      approver: "Who sets the discounts, and who decides what happens to the team?"
    },
    checks: [
      "My screen compares similar sales, not only two state totals.",
      "I said which result would support the manager and which wouldn't.",
      "The person who set the discounts appears on my card."
    ],
    example: {
      user: "A clinic director comparing two doctors. Both doctors will see the result.",
      decision: "Whether Dr. A really is slower. The screen splits visits into first visits and follow-ups, and compares each type.",
      fail: "If Dr. A is slower on both types of visit, the complaint holds. If they're equal, Dr. A just sees more new patients.",
      approver: "The scheduler decides who gets new patients. Only the director may change a doctor's hours."
    }
  },
  say: {
    reader: "Dana Reyes",
    prompt: "An AI wrote this headline for Dana: \"Texas customers are unprofitable. Consider leaving the state.\" Texas did lose $25,729 from 2014 to 2017. You split it by product line. Binders and Appliances lost $20,852 between them, on only 7% of Texas sales. Both usually sell at 80% off. Correct the headline for Dana in 3 to 5 sentences. Keep what you saw, what you think caused it and what you'd check next apart.",
    checks: [
      "A reader could tell which of my sentences is a guess.",
      "I didn't promise that fixing two product lines would fix all of Texas.",
      "My next check could prove my own guess wrong."
    ],
    example: "New York's sales fell from $80,321 in 2015 to $71,844 in 2016, then rose to $93,923 in 2017. The draft blamed a new competitor, but nothing in our data mentions one. My guess is that a few large orders moved from one year to the next. To test that, I'd compare the ten biggest orders in each year."
  },
  boss: null,
  stretch: {
    problem: "Tables sold $15,761 in Texas from 2014 to 2017 and lost $2,217. In every meeting, someone says \"it's the discounts\" and the talk ends there. Dana wants to know what else could explain the loss.",
    limit: "You can't mention discounts.",
    sample: "Rising costs are the likely reason. Suppliers and shipping may both have become more expensive, so each table leaves less profit than before. Compare costs by month, then ask for better prices where they rose the most.",
    technique: {
      name: "Find a rival explanation",
      how: "Find a second explanation that fits the same facts. Then name the number that would prove one of the two wrong.",
      example: "Ice cream sales fell and everyone blamed the new flavor. The rival: the bus stop outside had moved. The number: weekday sales against weekend sales."
    }
  },
  story: {
    act: 2,
    title: "Everyone has a reason",
    text: "Furniture had a bad quarter, and by nine o'clock Dana has collected six explanations. Sales blames freight. Freight blames returns. Somebody blames the weather. She has written all six on sticky notes and put them on your desk. \"Everyone was very sure,\" she says. \"That's how I know nobody checked.\" She peels off one more note and hands it to you. This one is blank. \"Bring me what happened first. Then bring me why, and tell me which part you're guessing.\" At the door she turns around. \"I can work with a good guess, if it's wearing a label.\""
  },
  moment: {
    type: "flaws",
    title: "The flawed diagnosis",
    minutes: 25,
    steps: [
      "Hand out the table and the memo. Don't say how many lines are wrong. Flagging a good line counts against you. (2 min)",
      "Work alone, without AI. For each line you flag, name the problem: the number, the logic, or a guess dressed as a fact. (8 min)",
      "Compare in threes. Keep only the flags that all three of you can defend from the table. (5 min)",
      "Submit, then go through the key. Spend the most time on the lines people flagged that were fine. (6 min)",
      "Rewrite the worst line so it's honest and still useful to Dana. Read two aloud. (4 min)"
    ],
    online: "Open for 5 days. Flag, explain and fix on your own, then submit. Rewrite one line for Dana. You see the key and your false alarms when the class activity closes.",
    backup: "One printed page, with the table on top and the numbered memo below. Students mark it in pen, and swap papers for the key.",
    data: {
      title: "Why do Tables lose money?",
      intro: "This memo is about to go to Dana. Some lines are sound and some aren't. For each line you flag, say what is wrong and how you'd fix it. False alarms count against you.",
      source: "Tables in five states, 2014 to 2017\nTexas: usual discount 30%, sales $15,761, profit −$2,217, margin −14.1%\nOhio: usual discount 40%, sales $7,887, profit −$2,715, margin −34.4%\nPennsylvania: usual discount 40%, sales $8,052, profit −$2,589, margin −32.1%\nNew York: usual discount 40%, sales $13,779, profit −$4,536, margin −32.9%\nCalifornia: usual discount 20%, sales $45,430, profit −$304, margin −0.7%",
      segments: [
        { id: "s1", text: "Tables lost money in all five states.", flaw: null },
        { id: "s2", text: "New York lost the most dollars, $4,536.", flaw: null },
        { id: "s3", text: "California did worst on margin, because it sold far more Tables than anyone else.", flaw: { why: "California sold the most, but its margin of −0.7% is the best of the five. The line mixes up size and rate.", fix: "California sold the most Tables and came closest to breaking even, at −0.7%." } },
        { id: "s4", text: "The three states that usually sell Tables at 40% off each lost 32 to 34 cents on every dollar of Tables they sold.", flaw: null },
        { id: "s5", text: "This proves that cutting the discount would make Tables profitable.", flaw: { why: "The deeper discounts and the worse margins go together in these five states. That fits the idea, but it isn't proof. Costs could differ, and a higher price could lose buyers.", fix: "Margins are worse where the usual discount is deeper. That makes discounts the first thing to test." } },
        { id: "s6", text: "Together, the five states lost about $12,360 on $90,909 of Table sales, or about 13.6%.", flaw: null },
        { id: "s7", text: "Reps in these states discount deeply because they're afraid of losing the account.", flaw: { why: "The table shows discounts, not reasons. Nobody asked the reps. It's a guess written as a fact.", fix: "We don't know why reps go to 40%. I'd ask five of them and read the notes on those orders." } },
        { id: "s8", text: "Next, we should compare orders for the same table at 20% off and at 40% off.", flaw: null }
      ],
      checklist: [
        "Check each number against the table. Is it a size or a rate?",
        "Look for the word \"because\". Does the table show it, or did the writer add it?",
        "Watch for \"proves\".",
        "Surprising and wrong aren't the same. Check before you flag."
      ],
      label: "Memo written by staff for practice. Table figures come from the course dataset."
    }
  },
  matched: {
    q: "Last year, online sales were 20% of the total and earned a 10% margin. Store sales were 80% and earned 30%. This year each is half of the total. Online now earns 12% and stores earn 31%. What happened to the total margin?",
    o: [
      "It rose, because both parts rose",
      "It fell from 26% to 21.5%, because more sales moved to the lower-margin group",
      "It stayed the same, because the changes cancel out",
      "It fell, because stores got worse"
    ],
    a: 1,
    w: "Last year: 20% of 10 plus 80% of 30 is 26%. This year: half of 12 plus half of 31 is 21.5%. Both groups improved, and the total still fell, because the mix changed.",
    comp: "critical"
  },
  hints: {
    "w07-diagnostic-question": "Three of these can be answered by reading a number off a chart. Which one needs an explanation?",
    "w07-tables-or-discounts": "If the product were the problem, what would you expect to see for a different product? Now look at the states.",
    "w07-change-formula": "You're measuring growth from a starting point. Which year is the starting point?",
    "w07-margin-drivers": "Match the signs first: which drivers would raise the margin, and which would lower it? The margin bridge in Reading 7.1 has the sizes. Discounts were the biggest driver.",
    "w07-no-prior-year": "What would the card need in order to show a change? Check which years the dataset covers.",
    "w07-sales-down-profit-up": "For each option, ask what it does to sales and what it does to the profit on each sale. You need the two to move in opposite directions.",
    "w07-dot-blames-product": "One sentence jumps from a pattern to a cause. What other explanation fits the same pattern? See Section 7.3.",
    "w07-fair-comparison": "What else could make one state's orders smaller? Look for the comparison that holds it still. See Section 7.3.",
    "w07-guess-as-fact": "For each sentence, try to point to the evidence in the order data. Is it there, or did the writer add it?",
    "w07-margin-reversal": "Compare each row with its own figure last year, one row at a time. Then compare how big the rows are. See Section 7.2."
  }
};
