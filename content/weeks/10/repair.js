// Week 10: one optional five-minute repair for each skill. No credit. The rules are in core/improve-core.js.
module.exports = [
  {
    id: "w10-fix-critical",
    v: 1,
    comp: "critical",
    k: "mcq",
    case: "The agent's log says \"Report sent\". The customer says nothing arrived.",
    q: "What do you do first?",
    o: [
      "Trust the log",
      "Send it again right away, since the customer is waiting",
      "Look in the sent folder for the message and the address",
      "Ask the agent if it's sure"
    ],
    a: 2,
    w: "The log is what the agent says it did. The sent folder shows what happened, and checking first avoids a second copy."
  },
  {
    id: "w10-fix-design",
    v: 1,
    comp: "design",
    k: "mcq",
    case: "An agent writes a refund email, sends it and then pays the money.",
    q: "Where does the approval go?",
    o: [
      "Before anything is sent or paid, showing the amount, the customer and the rule",
      "After the payment, so nothing slows down, with a weekly list of every refund that went out",
      "Before the agent writes the email",
      "Once a month, on a sample"
    ],
    a: 0,
    w: "A person should see the facts before the step that can't be undone. Approving before the email exists means approving nothing."
  },
  {
    id: "w10-fix-communication",
    v: 1,
    comp: "communication",
    k: "mcq",
    case: "The Monday report stopped because Ohio's total is missing.",
    q: "Which message do you send?",
    o: [
      "Error 402. Run stopped.",
      "Something seems to be wrong with Ohio again. Can someone please take a look at it when they get a chance, so that we can send it?",
      "The report is late. Sorry!",
      "The Monday report is on hold because Ohio's total is missing. Priya in Finance decides by 11 a.m. You don't need to do anything."
    ],
    a: 3,
    w: "It says what stopped, why, who decides and what the reader should do."
  },
  {
    id: "w10-fix-creativity",
    v: 1,
    comp: "creativity",
    k: "mcq",
    case: "The AI's bargaining agent opens low and gives a little ground each round.",
    q: "Which agent has the opposite style?",
    o: [
      "One that opens even lower",
      "One that explains its limit, makes one fair offer and doesn't move",
      "One that gives ground more slowly, and only after the third round",
      "One that does the same, politely"
    ],
    a: 1,
    w: "The others change the numbers or the tone. This one changes how it bargains."
  }
];
