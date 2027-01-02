// Week 8, Predictive Analytics: the four moves, Dana's story and the class activity.
// Texas figures come from core/case-core.js (forecast and monthly sales). The contest shop is made up.
const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const SALES = [
  [412, 520, 455, 463, 318, 214, 226, 598, 541, 489, 447, 371],
  [447, 561, 502, 508, 342, 240, 243, 655, 583, 536, 488, 398],
  [489, 608, 1187, 541, 377, 259, 268, 702, 634, 577, 521, 433],
];

module.exports = {
  week: 8,
  design: {
    task: "Texas passed $10,000 in monthly sales only once in 48 months: September 2014, at $19,135. The Studio's forecast for next November is about $5,900, but the range runs from $0 to about $13,400. In Dana's scenario, a temporary delivery crew has to be booked by October 15. Design the alert that tells Dana whether to book. One sentence for each part is enough.",
    fields: {
      user: "Who reads the alert, and on what day?",
      decision: "What choice does it change, and at what number?",
      fail: "How could it be wrong, and what would that cost?",
      approver: "Who has the final say on booking the crew?",
    },
    checks: [
      "Your trigger is a number someone can see before October 15.",
      "You thought about both mistakes: a crew with nothing to do, and orders with no crew.",
      "You say what happens if the alert stays quiet.",
    ],
    example: {
      user: "The shift lead at a campus food pantry reads it at 9 every Monday before finals.",
      decision: "If sign-ups pass 140 by Monday morning, the pantry orders 60 extra meal boxes. At 140 or below, it places the normal order.",
      fail: "Students who sign up late would be missed, and people would leave with nothing. That is worse than a few leftover boxes, so the trigger is set low.",
      approver: "The pantry manager approves any order above $300. The alert never places an order itself.",
    },
  },
  say: {
    reader: "Dana Reyes",
    prompt: "A regional manager looks at the Texas forecast and says: \"March, September and November can all pass $10,000. That's three shots at the target.\" The high ends of those months are $13,764, $11,381 and $13,401. The middles are $6,555, $3,963 and $5,915. Dana is about to repeat the line to the whole team. Write Dana 3 to 5 sentences: is \"three shots\" a fair reading, how sure are you, and what should Dana say instead?",
    checks: [
      "Your first sentence says whether the line is fair.",
      "You use one middle and one high end, and say which is which.",
      "You don't promise the target, and you don't rule it out.",
    ],
    example: "Dana, please don't tell the team that June returns will drop. The middle of the forecast is 310, a little under last June's 325, but the range runs from 240 to 380. A drop and a rise both fit. I'd say: \"Plan for about 310, and be ready for more.\" I'm fairly sure June will be busy, because it has been the peak three years running. I'm much less sure of the exact number. (Made-up figures.)",
  },
  boss: null,
  stretch: {
    problem: "Suppose the New York forecast is right and October sales reach about $20,000, more than twice a typical month. Everyone is planning for the sales. What else would change at Superstore that nobody has planned for?",
    limit: "You can't talk about sales or revenue.",
    sample: "The warehouse and delivery teams will need more hours. Plan extra shifts in September, order packing supplies early, and tell customers that delivery may take longer, so a busy month doesn't turn into complaints.",
    technique: {
      name: "Ask \"and then what?\"",
      how: "Suppose it comes true. Ask \"and then what?\" twice, and build your idea on the second answer.",
      example: "A free delivery offer doubles the orders. And then? Twice as many boxes come back. And then? Refunds are a week late."
    }
  },
  story: {
    act: 2,
    title: "A round number",
    text: "The spring sale is over and the boxes in the hallway are gone. Dana turns the calendar to a clean page and writes $10,000 across the top. That's what she wants from Texas, every month, all next year. \"Why ten?\" you ask. She thinks about it for longer than she'd like. \"It was round,\" she says. Purchasing orders next year's stock on Friday and would like something better than round. Dana hands you the calendar. \"Tell me if that's a goal or a wish. If the honest answer is a range, bring me a range.\"",
  },
  moment: {
    type: "contest",
    title: "Beat last year",
    minutes: 25,
    steps: [
      "Minutes 0 to 3. Open the contest. You see three years of monthly sales for a made-up shop. The next 12 months are hidden.",
      "Minutes 3 to 9. On your own, find the pattern that repeats, the direction it's heading, and the month that doesn't belong. Decide what to do about that month.",
      "Minutes 9 to 14. Enter 12 forecasts and two sentences on how you got them. You have 5 tries, and your best one counts.",
      "Minutes 14 to 18. In pairs, compare one month where you disagree. What did each of you assume?",
      "Minutes 18 to 22. See how you did against the simple guess: same month last year. If nobody will enter online, your instructor closes the contest now and the hidden months show. Otherwise they show after the online days.",
      "Minutes 22 to 25. Class question: the simple guess was free. When would your extra work be worth paying for?",
    ],
    online: "The contest stays open for 5 days. Enter 12 forecasts and your two sentences on your own. You have 5 tries. Each try tells you if you're ahead of the simple guess. Your average miss shows when the contest closes. Post one line in the week's discussion: which month was hardest, and why? Leave out your score.",
    backup: "Print the 36 monthly values as a table with 12 blank rows below. Students write 12 forecasts and two sentences, then swap papers. Read the 12 hidden values aloud. Partners add the 12 misses, ignoring plus and minus, and divide by 12. Do the same for last year's values and compare.",
    data: {
      title: "Campus Cart: the next 12 months",
      intro: "Campus Cart is a made-up shop, and so is every number here. Sales are in units a month.",
      train: SALES.flatMap((year, y) => year.map((value, m) => ({ period: `Year ${y + 1} ${M[m]}`, value }))),
      periods: M.map(m => `Year 4 ${m}`),
      answers: [538, 641, 566, 602, 398, 291, 287, 738, 672, 609, 553, 461],
      baseline: SALES[2],
      baselineName: "Same month last year",
      tries: 5,
      twist: "Year 3 March was one hotel buying supplies for a new building. It was a real sale, and it didn't happen again. The simple guess expected another one.",
    },
  },
  matched: {
    q: "A shop sold 40, 42, 41, 160 and 43 lamps in the last five months. The 160 was one hotel furnishing its rooms. Which plan for next month is best supported?",
    o: [
      "Plan for about 65, the average of all five months",
      "Plan for about 42, and note that a single big order could still change things",
      "Plan for 160, because it shows what demand can reach",
      "Make no plan, because one month was unusual",
    ],
    a: 1,
    w: "Four of the five months sit between 40 and 43. The hotel order was real, but nothing suggests it repeats every month. Plan for the usual level and say out loud what could break the plan.",
    comp: "predictive",
  },
  hints: {
    "w08-mase": "MASE is a comparison, not a percentage. Ask what your errors are being compared with, and which side of 1 is better. Section 8.1 has the worked idea, and 8.2 explains the scale.",
    "w08-share-of-target": "You want the forecast month as a share of the target. Which of the two numbers goes on the bottom?",
    "w08-forecast-limits": "Ask what a forecast is built from. Does it hold anything about how customers would react to a change nobody has tried? See section 8.3.",
    "w08-forecast-steps": "Build the view before you ask anything of it. What has to be on the chart before a forecast can be drawn, and before its error can be read?",
    "w08-stock-to-target": "Go down the rows and compare the two columns each time. Then ask which column says what is likely, and which says what someone hopes for.",
    "w08-read-the-band": "For each line, ask whether a range could tell you that. Then ask whether a sales figure could really take that value. Section 8.3 covers what an interval promises.",
    "w08-dot-mase": "Two sentences describe what a forecast shows and one gives a rule for reading a score. Test each against section 8.1, and check which way every comparison points.",
    "w08-holdout": "Two columns measure two different things: months a model has seen and months it hasn't. Which one is closer to the job Dana needs done? Divide within that column. Section 8.2 covers this.",
    "w08-vendor-baseline": "Is 12% good? You can't tell from one number alone. What would you hold it up against? See the start of section 8.2.",
    "w08-second-shift": "Mark $11,000 on the range from $7,000 to $11,800. Then ask what each plan does if sales end up on either side of the mark. Section 8.3 covers staged commitments.",
    "w08-answer-for-dana": "Dana asked a yes or no question about a range. Which reply answers it and still shows how sure you are?"
  },
};
