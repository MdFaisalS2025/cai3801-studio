// Week 9, Prescriptive Analytics. Boss brief 2 takes the place of "Say it" this week.
// Texas figures come from core/case-core.js: totals, worst two products, caps, what-if and typical forecast month.
// Dana's accounts, reps, timing and 10% stop point are part of the scenario.
const boss = {
  title: "The Texas fix",
  prompt: "On Monday, Dana plans to cap discounts in every Texas store: 45% on Binders and 20% on Appliances. Meet Dana first and ask questions. Then write 3 to 5 sentences Dana can act on: what to do on Monday, the numbers behind it, the assumption that worries you most, and the result that would make you stop.",
  checks: [
    "Your first sentence is a decision: go everywhere, go as a test, or don't go.",
    "You say how much of the Texas loss the caps would win back, and whether that is all of it.",
    "Someone else could check your stop point without asking you.",
  ],
  example: "Dana, keep free shipping, but test a higher minimum order, $40 instead of $25, in Tampa and Orlando for eight weeks. An order under $40 costs $9 to ship and earns $6, so each one loses $3. I'm assuming most customers will add an item rather than leave, and nothing in our data proves that. Compare the two cities with Miami and Jacksonville. If orders fall more than 12% against them, go back to $25. (Made-up figures.)",
  client: {
    name: "Dana Reyes",
    role: "VP of Sales, Superstore",
    opening: "I've got ten minutes before I call the Texas stores. I want to cap discounts on Binders and Appliances everywhere on Monday. Help me do it right, or talk me out of it. What do you need to know?",
    facts: [
      { id: "loss", ask: ["loss", "lost", "losing", "profit", "money", "sales total"], answer: "Texas sold $170,188 over four years and lost $25,729 doing it. Binders lost $14,705 and Appliances lost $6,147. That's why I'm starting there." },
      { id: "caps", ask: ["cap", "caps", "what-if", "what if", "model", "gain", "recover"], answer: "45% on Binders, 20% on Appliances. The what-if says that adds $23,048 over the four years. It treats every customer as if they'd still buy." },
      { id: "customers", ask: ["customer", "customers", "client", "clients", "account", "leave", "still buy", "demand"], answer: "Honestly? Nobody has asked them. Two of our biggest accounts buy Binders along with everything else. If they go, more than Binders goes with them." },
      { id: "reps", ask: ["rep", "reps", "staff", "bonus", "commission", "salespeople"], answer: "Reps are paid on sales, not profit. To them, a cap looks like a pay cut." },
      { id: "target", ask: ["target", "goal", "forecast", "typical month", "10,000"], answer: "The target is $10,000 a month. A typical forecast month is $1,951, and the caps add about $480 to that. So no, this won't get us there by itself." },
      { id: "proof", ask: ["pilot", "test", "proof", "evidence", "measure", "success", "stop"], answer: "I'd want profit and units side by side, against similar cities that keep the old rules. If units fell more than 10%, I'd get nervous." },
      { id: "time", ask: ["when", "deadline", "how long", "quarter", "timing", "schedule"], answer: "I talk to the stores on Monday. Whatever we try has to show something by the end of the quarter." },
    ],
    pushback: [
      "The what-if says $23,048. Why would I wait a whole quarter for money I could start saving on Monday?",
      "A rep in Houston will tell me you've never sold a binder in your life. What do I say back?",
    ],
    closing: "Okay. Put it in writing. Decision first, then the number, then what would make us stop. If I can read it on the walk to the call, I'll use it.",
  },
};

module.exports = {
  week: 9,
  design: {
    task: "In April 2015, a San Antonio order sold a vacuum cleaner for $463, at 80% off, and lost $1,181. In Dana's scenario, the rep celebrated. Nothing on the screen showed that the loss was bigger than the sale. Design what a rep should see before a quote like that goes out. One sentence for each part is enough.",
    fields: {
      user: "Who sees it, and at what moment?",
      decision: "What choice does it put in front of them?",
      fail: "When would it give bad advice, and who gets hurt?",
      approver: "Who can say yes when the rep disagrees with it?",
    },
    checks: [
      "It gives the rep something useful to do next, not only a warning.",
      "You name a case where the warning is wrong and the discount is right.",
    ],
    example: {
      user: "A club treasurer booking a room at 11 at night, the day before the event.",
      decision: "Keep the large hall at $400, or switch to the $150 room that fits the 60 people signed up.",
      fail: "Sign-ups may double overnight and people end up standing in the hallway, so it also shows how fast the list grew this week.",
      approver: "The treasurer can book up to $200. Above that, the club president gets one message with both options and decides.",
    },
  },
  say: { reader: "Dana Reyes", prompt: boss.prompt, checks: boss.checks, example: boss.example },
  boss,
  stretch: {
    problem: "Texas Binders sold at an average of 80% off and lost $14,705. In Dana's scenario, the reps say the discount is the only reason customers call them back. Give customers another reason to call.",
    limit: "You can't change the price.",
    sample: "Offer a refill plan with every binding machine. The rep sets up a delivery of covers and combs each quarter, so the customer never runs out. Customers save time, reps get regular orders, and nobody needs an 80% discount to start a conversation.",
  },
  story: {
    act: 2,
    title: "I love that arrow",
    text: "Dana has a speech ready. Two caps, every Texas store, starting Monday. It's a good speech. The trouble is the slide behind it, where one tidy arrow points from red to green. \"I love that arrow,\" she says, \"which is how I know someone should check it.\" You look closer. There's a guess on that slide, and it isn't wearing a label. She clears a chair and pours two coffees. You have ten minutes. Dana will answer anything you ask, but she won't always tell you what you forgot to ask.",
  },
  moment: {
    type: "brief",
    title: "Ten minutes with Dana",
    minutes: 30,
    steps: [
      "Minutes 0 to 3. In pairs, write down the three things you must know before you'd advise Dana on the Texas caps.",
      "Minutes 3 to 11. Hold the client meeting in the Studio. Take turns asking. Dana is played from a script and only tells you what you ask about.",
      "Minutes 11 to 13. Answer Dana's two objections out loud to each other before you type anything.",
      "Minutes 13 to 20. Each of you writes a brief: 3 to 5 sentences, decision first.",
      "Minutes 20 to 25. Swap. Underline your partner's decision, circle the number, and put a star on the stop point. Anything missing goes back to them.",
      "Minutes 25 to 30. Class question: which question got you the most, and which one did you wish you'd asked?",
    ],
    online: "Hold the client meeting on your own, then write your brief. Before you hand it in, record yourself reading it once. If it runs over 45 seconds, cut it. Open for 5 days.",
    backup: "Print Dana's opening line and facts on cards for one student in each pair, who plays Dana and reveals a fact only when asked about it. Print the two objections separately. The other student asks, then writes the brief on paper.",
    data: {},
  },
  matched: null,
  hints: {},
};
