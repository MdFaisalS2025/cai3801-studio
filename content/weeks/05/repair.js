// Week 5: one optional five-minute repair for each skill. No credit. The rules are in core/improve-core.js.
module.exports = [
  {
    id: "w05-fix-critical",
    v: 1,
    comp: "critical",
    k: "mcq",
    case: "The Ohio dashboard shows $77,977 in sales. The Sheet you sent to the AI adds up to $85,864. Tables in Ohio sold $7,887.",
    q: "What most likely happened?",
    o: [
      "The AI rounded the numbers",
      "The Tables rows are in the Sheet twice",
      "Ohio's sales grew by about $8,000 after the export",
      "The Grand Total row was added in"
    ],
    a: 1,
    w: "The Sheet is $7,887 too high, which is exactly the Tables total. An extra Grand Total row would add $77,977."
  },
  {
    id: "w05-fix-design",
    v: 1,
    comp: "design",
    k: "mcq",
    case: "A store manager opens the dashboard at 8 a.m. to choose one product to check before the doors open.",
    q: "Which number belongs at the top left?",
    o: [
      "Total sales since 2014, in large type and with a trend line",
      "A list of all 17 product lines",
      "The product that lost the most yesterday, next to a normal day",
      "The number of products in the store"
    ],
    a: 2,
    w: "It answers the choice they have to make, and it comes with something to compare it to."
  },
  {
    id: "w05-fix-communication",
    v: 1,
    comp: "communication",
    k: "mcq",
    case: "Phones in Ohio sold $14,635 from 2014 to 2017 and lost $2,779.",
    q: "Which caption should Dana get?",
    o: [
      "Phones are Ohio's best seller.",
      "Ohio Phones: sales $14,635, profit −$2,779.",
      "Phones are failing in Ohio, and customers there clearly don't want them any more at this price.",
      "Phones lead Ohio's sales at $14,635 but lost $2,779, so check the discounts before promoting them."
    ],
    a: 3,
    w: "It gives the numbers, the catch and what to do next. The second one is true, but leaves Dana to work out why it matters."
  },
  {
    id: "w05-fix-creativity",
    v: 1,
    comp: "creativity",
    k: "mcq",
    case: "Dana says nobody reads the weekly email with the sales chart.",
    q: "Which idea changes the form, and not just the email?",
    o: [
      "A red card on the one shelf that lost money yesterday",
      "A shorter email",
      "The same email, with a cleaner chart and a better title",
      "The same email, sent every day"
    ],
    a: 0,
    w: "The other three still need someone to open an email. The card is where the decision is made."
  }
];
