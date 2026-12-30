// Week 7: one optional five-minute repair for each skill. No credit. The rules are in core/improve-core.js.
module.exports = [
  {
    id: "w07-fix-critical",
    v: 1,
    comp: "critical",
    k: "mcq",
    case: "Members return more orders than guests. This year, the return rate fell for members, from 10% to 9%, and for guests, from 4% to 3%. The total rate rose from 5% to 7%.",
    q: "How can all of this be true?",
    o: [
      "The total must be a mistake",
      "Guests return more than they used to",
      "Members now place a much bigger share of the orders",
      "The two rates should have been averaged, which gives 6%"
    ],
    a: 2,
    w: "Both groups got better, but the group with the higher rate got much bigger. Always check how the group sizes changed."
  },
  {
    id: "w07-fix-design",
    v: 1,
    comp: "design",
    k: "mcq",
    case: "Dana asks why Chairs lose money in Texas. You may show one split.",
    q: "Which one helps most?",
    o: [
      "Chairs sold, by color",
      "Chairs profit, by discount level",
      "Chairs sales, by month",
      "All Furniture profit, by state"
    ],
    a: 1,
    w: "It looks at the right product, the right measure and a cause Dana can act on."
  },
  {
    id: "w07-fix-communication",
    v: 1,
    comp: "communication",
    k: "mcq",
    case: "Machines in Ohio sold $8,978 and lost $11,378. The average discount was 70%.",
    q: "Which headline does the evidence support?",
    o: [
      "Discounts caused Ohio's Machines loss.",
      "Machines lose money everywhere, and Ohio's loss of $11,378 at 70% off is one more example of it.",
      "Ohio customers don't want machines.",
      "Ohio Machines lost $11,378 at an average of 70% off. We haven't tested whether the discount is the cause."
    ],
    a: 3,
    w: "It states what was seen and labels what isn't known. In New York, Machines made money, so \"everywhere\" is wrong."
  },
  {
    id: "w07-fix-creativity",
    v: 1,
    comp: "creativity",
    k: "mcq",
    case: "Binder sales fell in June. The AI says it's because a discount ended.",
    q: "Which rival explanation could you check?",
    o: [
      "Schools don't order in June, so compare with last June",
      "Customers are bored with binders",
      "The AI is wrong",
      "The discount should have been longer, or a little deeper"
    ],
    a: 0,
    w: "It fits the same facts, and one number could prove it wrong. The others can't be checked."
  }
];
