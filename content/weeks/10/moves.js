// Week 10, AI Agents & Automation. Act 3 opens. Every figure this week is Dana's scenario, not the dataset.
module.exports = {
  week: 10,
  design: {
    task: "In Dana's scenario, a supplier's bot emails at 2 a.m.: \"Last 40 desk chairs, $61 each. Offer ends at 6.\" It's a good price, and everyone is asleep. Dana wants an agent that can answer the next one. Design how far it may go before it has to wake someone. One sentence for each part is enough.",
    fields: {
      user: "Who relies on this agent, and who sees what it did?",
      decision: "What may it agree to on its own, and what may it never agree to?",
      fail: "What is the worst thing it could do before 6 a.m.?",
      approver: "Who gets the call, and what if they don't pick up?",
    },
    checks: [
      "Its limit is something it can check without judgment, such as an amount or a supplier list.",
      "You say what it does when it reaches the limit and nobody answers.",
      "In the morning, a person could see exactly what it agreed to.",
    ],
    example: {
      user: "Students who borrow library laptops rely on it, and the desk staff read its log each morning.",
      decision: "It may renew a loan once, for up to 3 days, if nobody else has reserved the laptop. It may never cancel a fine.",
      fail: "It could renew a laptop that another student needs for an exam, so it checks the reservation list just before it answers.",
      approver: "The desk supervisor decides anything else. After hours, the agent promises nothing and says when a person will reply.",
    },
  },
  say: {
    reader: "Dana Reyes",
    prompt: "In Dana's scenario, the Monday report has gone out nine times. A manager approved it every time, never changed a word, and took about 4 seconds each time. Now the manager asks: \"Why am I still clicking this button?\" Write Dana 3 to 5 sentences: drop the approval, keep it or change it, and why?",
    checks: [
      "Your first sentence says drop, keep or change.",
      "You use the 4 seconds, and say what it does and doesn't tell you.",
      "You name one thing that should still stop a report from going out.",
    ],
    example: "Dana, stop asking two people to sign every refund. Last month they signed 212 and turned down none, and both told me they assumed the other one had checked. Let the system pay refunds up to $25 that match a receipt. Send everything else to one named person. If a refund has no receipt, it waits, whatever the amount. After a month, we should pull 20 paid refunds and see whether any were wrong. (Made-up figures.)",
  },
  boss: null,
  stretch: {
    problem: "Superstore's buying agent is polite. It opens near a fair price and gives a little each round. In Dana's scenario, sellers have learned to wait it out. How should the next agent bargain?",
    limit: "It can't lie, and it can never pay more than its limit.",
    sample: "Make the agent firm. It opens with a low offer, holds it for three rounds, then makes one final offer and leaves if the seller says no. It asks for free delivery once the price stops moving.",
    technique: {
      name: "Try the opposite style",
      how: "Brief an agent that behaves the opposite way from the AI's. Say when the opposite would win.",
      example: "One agent answers in seconds and gives in a little each time. Its opposite waits a day, makes one offer and explains it."
    }
  },
  story: {
    act: 3,
    title: "While everyone slept",
    text: "The email came in at 2:04 a.m. Forty chairs, a very good price, gone by breakfast. Dana saw it at 7:15, right under a second one from the same supplier: \"Sold. Better luck next time.\" By 8:00 she had a new assignment for you. \"I don't want something that buys furniture while I sleep,\" she wrote. A minute later: \"Actually, maybe I do. But first I want to know what it won't do.\" She has torn act two off the calendar. The page under it says, in marker: Things that act.",
  },
  moment: {
    type: "brief",
    title: "Send your agent to bargain",
    minutes: 30,
    steps: [
      "Minutes 0 to 4. Read the deal: 40 refurbished desk chairs, sold as one lot. You're the buyer, and the lot is worth $2,600 to you. The seller's cost stays hidden.",
      "Minutes 4 to 11. Brief your agent. Set its first offer, the most it may pay, how fast it gives ground, its tone, and when it walks away. Add two sentences on your plan.",
      "Minutes 11 to 16. Run it against the five house agents. Read the round-by-round log of your worst result.",
      "Minutes 16 to 21. Change one setting, say why in a sentence, and run all five again.",
      "Minutes 21 to 26. In pairs, compare a deal you made and a deal you refused. Which one are you prouder of?",
      "Minutes 26 to 30. Class question: one house agent never had a deal worth making. How could your agent have known? Then choose whether to enter the class tournament. It's optional. Your instructor runs it after class.",
    ],
    online: "Brief your agent and run it against the five house agents. Change one setting, run it again, and write two sentences on what changed. You can also enter the tournament. Open for 5 days.",
    backup: "Play it on paper in groups of three: a buyer, a seller and a log keeper. Give the seller a card with one house agent's opening price, lowest price and walk-away round. Buyer and seller write offers in turn, with no talking. The log keeper records each round and stops the game at the walk-away round.",
    data: {
      item: "40 refurbished desk chairs, sold as one lot",
      sellerCost: 1800,
      buyerValue: 2600,
      studentSide: "buyer",
      about: "House agents sell. reserve is the lowest price each accepts. pace is the share of the gap between its current price and its reserve that it gives up each round. walk is the last round it stays for. Made-up figures.",
      house: [
        { name: "The Early Bird", opening: 2500, reserve: 2050, pace: 0.3, tone: "friendly", walk: 4 },
        { name: "The Slow Walker", opening: 2950, reserve: 2150, pace: 0.12, tone: "polite", walk: 12 },
        { name: "The Big Talker", opening: 3600, reserve: 1900, pace: 0.35, tone: "urgent", walk: 6 },
        { name: "The Closer", opening: 2700, reserve: 2300, pace: 0.2, tone: "direct", walk: 3 },
        { name: "The Vault", opening: 3100, reserve: 2750, pace: 0.1, tone: "firm", walk: 8 },
      ],
    },
  },
  matched: {
    q: "An agent may approve refunds up to $50 by itself. One customer sends three requests for $45 within ten minutes. What should the design do?",
    o: [
      "Approve all three, because each one is under the limit",
      "Hold the later requests for a person, because the limit should also cover the total for one customer",
      "Refuse all three and block the customer",
      "Raise the limit to $150 so the requests fit",
    ],
    a: 1,
    w: "Each request passes, and together they come to $135. A limit that only looks at one action can be walked around in small steps. The customer may have a good reason, so a person decides.",
    comp: "agentic",
  },
  hints: {
    "w10-autonomy-dial": "For each level, ask two things: who decides, and who presses the button? The dial goes from a person doing everything to a person handling only the exceptions.",
    "w10-agent-loop": "It's a loop. What does an agent need before it can choose a step, and what does it need before it can decide whether to go round again? See section 10.1.",
    "w10-expense-rules": "Try to write the whole procedure on a sticky note before the first report arrives. Is there any step you couldn't write down? Section 10.1 draws the line.",
    "w10-rule-runs-out": "Section 10.1 describes what a workflow follows. Think of the word for something you can write down in advance and apply the same way every time.",
    "w10-approval-design": "The survey numbers in the reading show how trust changes as the stakes go up. Check each option: does a person still control what leaves the company?",
    "w10-dot-writes-text": "Test each sentence with one question: who chooses the next step? Section 10.1 separates workflows from agents that way.",
    "w10-why-an-agent": "Three of these could be true of a task that never changes. Look for the reason that is about the path, not the size of the job or who else is doing it.",
    "w10-confirm-before-retry": "Separate two questions: did the draft get written, and did the workflow hear about it? The run history answers both. Section 10.3 covers what to do before a retry.",
    "w10-failed-report-note": "Put yourself in the seat of someone who has just arrived and wants to help. Which note tells them what to do, and what to leave alone?",
    "w10-stale-approval": "Ask what the manager was looking at when they said yes. Has anything changed since then? See section 10.3."
  },
};
