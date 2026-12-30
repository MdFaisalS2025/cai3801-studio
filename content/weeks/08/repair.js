// Week 8: one optional five-minute repair for each skill. No credit. The rules are in core/improve-core.js.
module.exports = [
  {
    id: "w08-fix-critical",
    v: 1,
    comp: "critical",
    k: "mcq",
    case: "Ohio's forecast for November is $5,170. The range runs from $1,106 to $9,234. The target is $6,500.",
    q: "What can you say?",
    o: [
      "Ohio will hit the target, because the range reaches $9,234",
      "Ohio will miss the target",
      "The range is so wide that the forecast is useless",
      "A miss is more likely, but hitting the target is possible"
    ],
    a: 3,
    w: "The middle is below the target and the range includes it. Both facts belong in the answer."
  },
  {
    id: "w08-fix-design",
    v: 1,
    comp: "design",
    k: "mcq",
    case: "New staff need three weeks of training. New York's October sales could land anywhere from $9,564 to $30,518.",
    q: "Which plan fits the range?",
    o: [
      "Hire for the highest number",
      "Check sales three weeks ahead, with one plan if they're above a set number and another if they're below",
      "Hire for the middle of the range, train everyone by the first of October and hope the month is close to it",
      "Wait until October is over"
    ],
    a: 1,
    w: "It decides the trigger now and leaves time to act on it."
  },
  {
    id: "w08-fix-communication",
    v: 1,
    comp: "communication",
    k: "mcq",
    case: "Pennsylvania's target is $5,500 a month. The forecast puts September at $6,545 and November at $6,366, and the low end of both is about $2,000. The other ten months are below target.",
    q: "What do you tell Dana?",
    o: [
      "We'll hit the target twice, in September and in November, because both forecasts are above $5,500.",
      "The model's MASE is 0.76.",
      "Two months are forecast above target, September and November, and either could still fall short.",
      "Nobody can know."
    ],
    a: 2,
    w: "It answers the question, names the months and says how sure you are."
  },
  {
    id: "w08-fix-creativity",
    v: 1,
    comp: "creativity",
    k: "mcq",
    case: "The forecast says November sales will double. The AI says to order more stock.",
    q: "Which second effect did it miss?",
    o: [
      "Order the stock earlier",
      "Returns could double in January, when the returns desk has the fewest people",
      "Order even more stock, because a month that good may well come again soon",
      "Sales will be higher"
    ],
    a: 1,
    w: "It asks \"and then what?\" The others stay on the first effect."
  }
];
