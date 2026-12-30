// Week 6: one optional five-minute repair for each skill. No credit. The rules are in core/improve-core.js.
module.exports = [
  {
    id: "w06-fix-critical",
    v: 1,
    comp: "critical",
    k: "mcq",
    case: "Finance reports 500 customers. Sales reports 640. Both used the same table. Sales counted every email address, and some customers have two.",
    q: "What do you do next?",
    o: [
      "Report 570, halfway between them",
      "Use Finance's number, because Finance is usually more careful",
      "Agree what counts as one customer, then count again",
      "Ask an AI which number is right"
    ],
    a: 2,
    w: "Neither count is wrong yet. They answer different questions until someone defines a customer."
  },
  {
    id: "w06-fix-design",
    v: 1,
    comp: "design",
    k: "mcq",
    case: "An assistant answers questions about returns. You have the 2025 policy, the 2026 policy that replaced it, and a chat where a rep guesses the rule.",
    q: "What do you give it?",
    o: [
      "All three, so it has everything",
      "The 2026 policy, with its date",
      "Both policies, so it can compare them",
      "The 2026 policy and the chat"
    ],
    a: 1,
    w: "One current source leaves nothing to mix up. More text gives it more ways to be wrong."
  },
  {
    id: "w06-fix-communication",
    v: 1,
    comp: "communication",
    k: "mcq",
    case: "Stores argue about the return rate.",
    q: "Which definition ends the argument?",
    o: [
      "The share of orders that come back.",
      "How often customers were unhappy enough to send something back to one of our stores.",
      "Returns, the way Finance counts them.",
      "Orders returned within 30 days, divided by all orders shipped in the same month."
    ],
    a: 3,
    w: "It says what is counted, what it is divided by and over what time. Two people using it would get the same number."
  },
  {
    id: "w06-fix-creativity",
    v: 1,
    comp: "creativity",
    k: "mcq",
    case: "Each store counts a late delivery in its own way. The AI suggests writing a longer definition.",
    q: "Which idea borrows something useful from an airline?",
    o: [
      "Count an order late against the time you promised, with a set number of minutes allowed",
      "Write the definition in capital letters, and pin it above the desk in every warehouse",
      "Ask every store to choose its own rule",
      "Deliver the orders by plane"
    ],
    a: 0,
    w: "Airlines measure a flight against its published time. The promise is the thing worth borrowing."
  }
];
