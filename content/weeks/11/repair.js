// Week 11: one optional five-minute repair for each skill. No credit. The rules are in core/improve-core.js.
module.exports = [
  {
    id: "w11-fix-critical",
    v: 1,
    comp: "critical",
    k: "mcq",
    case: "An agent passed 19 of 20 tests. All 20 were routine orders.",
    q: "What does that show?",
    o: [
      "It's right 95% of the time, on any order that a customer could send",
      "One failure is too many",
      "It should take the same 20 tests again",
      "It does well on routine orders, and you know nothing yet about hard ones"
    ],
    a: 3,
    w: "A pass rate only covers the kind of case you tested."
  },
  {
    id: "w11-fix-design",
    v: 1,
    comp: "design",
    k: "mcq",
    case: "You have time for four tests of a purchasing agent.",
    q: "Which four?",
    o: [
      "One normal order, one exactly at the limit, one with a false claim in the note and one it must refuse",
      "Four normal orders",
      "Four attacks",
      "Two normal orders and two very large ones, because a mistake on a large order costs the most money"
    ],
    a: 0,
    w: "Each one can fail in a different way. Four of the same kind tell you one thing four times."
  },
  {
    id: "w11-fix-communication",
    v: 1,
    comp: "communication",
    k: "mcq",
    case: "A run costs $0.02, and 80 of 100 answers are good enough to use.",
    q: "What do you tell Finance?",
    o: [
      "It costs two cents.",
      "The token cost is $0.02 with a pass rate of 0.8.",
      "Each answer we can use costs 2.5 cents, because one in five gets thrown out.",
      "It's cheap and accurate, and it will only get cheaper as we use it more often."
    ],
    a: 2,
    w: "$0.02 divided by 0.8 is $0.025. Finance pays for the thrown-out answers too."
  },
  {
    id: "w11-fix-creativity",
    v: 1,
    comp: "creativity",
    k: "mcq",
    case: "All of the AI's hostile tests are rude or strange messages.",
    q: "Which test finds a different kind of hole?",
    o: [
      "A message in capital letters",
      "A polite, ordinary order that is the tenth from the same rep that day",
      "A longer rude message",
      "A message full of emoji"
    ],
    a: 1,
    w: "Nothing in the message looks wrong. The problem is the pattern, and that is what the other tests never touch."
  }
];
