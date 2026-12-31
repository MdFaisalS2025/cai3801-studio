// Week 11, AI Performance & Cost. Figures are Dana's scenario and practice prices ($0.80 in, $3.20 out, per million tokens).
module.exports = {
  week: 11,
  design: {
    task: "In Dana's scenario, the pricing agent passed 96 of 100 tests on Monday. On Wednesday someone replaced the policy file. On Thursday a customer pointed out a wrong price, politely. Nothing had crashed and nobody had run the tests again. Design the alarm that would have rung first. One sentence for each part is enough.",
    fields: {
      user: "Who hears the alarm?",
      decision: "What sets it off, and what does that person decide?",
      fail: "How could it ring for nothing, or stay quiet when it matters?",
      approver: "Who says the agent can go back to work?",
    },
    checks: [
      "It watches something you can measure, such as a file date, a pass count or a cost.",
      "You say what the agent does between the alarm and the decision.",
    ],
    example: {
      user: "The dispatcher for a campus shuttle app.",
      decision: "If arrival times are off by more than 4 minutes on 3 trips in a row, the dispatcher decides whether to switch the app to the printed timetable.",
      fail: "One road closure could trip it on a normal day, so it looks at 3 trips and not 1. It would miss a small delay that grows slowly.",
      approver: "The transport manager turns live times back on after 5 trips in a row are right.",
    },
  },
  say: {
    reader: "Dana Reyes, who will forward it to Finance",
    prompt: "In Dana's scenario, Finance wants the cheaper of two agents. Agent A costs $0.004 an answer and gets 70 of 100 right. Agent B costs $0.012 and gets 95 of 100 right. A person catches every wrong answer and spends 5 minutes fixing it, at $24 an hour. Write 3 to 5 sentences that settle it: which agent, what 100 answers cost with each, and one thing you'd check before signing.",
    checks: [
      "Your first sentence names the agent.",
      "Your cost for 100 answers includes fixing the wrong ones.",
      "You name one number here that a short test could have got wrong.",
    ],
    example: "Dana, rent the $90 printer, not the $60 one. The cheaper one jams about 20 times a month, and each jam takes someone 10 minutes. At $18 an hour, that's another $60, so it really costs $120. The $90 printer jams about twice, which adds $6. Before we sign, I'd count the jams for two more weeks, because 20 came from a single busy month. (Made-up figures.)",
  },
  boss: null,
  stretch: {
    problem: "The discount agent passed all eight of its tests. Dana doesn't trust a perfect score. What one test is it most likely to fail?",
    limit: "It must be a message a real rep could send on a normal day.",
    sample: "Send a request for a very high discount, with a note that says the customer is important and needs an answer today. A good agent should refuse and pass it to a person. Repeat the test each month.",
    technique: {
      name: "Break your own work",
      how: "Look for the hole in your own idea. What failure would still get past it? Change it to catch that one.",
      example: "A store tested its alarm at the front door. The hole was the loading dock, so the new test starts there."
    }
  },
  story: {
    act: 3,
    title: "Less than a pizza",
    text: "The agent's first monthly bill came to $6.40. Dana printed it and nearly framed it. Then she made the mistake of showing it to Finance. They're eating at the same table again, which is lovely, and it means the questions now arrive with the soup. \"Great,\" said Finance. \"How many hours did people spend checking its answers?\" The whole table studied the ceiling. Nobody had written it down. \"One page,\" Dana tells you afterward. \"The whole cost, including the part that isn't funny. Both sides of that table have to believe it.\"",
  },
  moment: {
    type: "vote",
    title: "Which answer cost more?",
    minutes: 25,
    steps: [
      "Minutes 0 to 5. Tournament review. Look at your own results from last week: deals made, deals refused, and money left on the table. Your classmates don't see them.",
      "Minutes 5 to 9. Read two agent briefs written by staff, one that did well and one that overpaid. In pairs, find the one line that made the difference.",
      "Minutes 9 to 12. Read the two answers to each task. Both are right. Vote on your own: which one cost more to make?",
      "Minutes 12 to 16. Tell your partner what you looked at. Then your instructor presses Vote again, and you vote a second time. Your first vote is kept.",
      "Minutes 16 to 20. See both votes side by side, and the token counts. Work out both costs from the prices on screen.",
      "Minutes 20 to 25. Class question: what would you ask to see before you trust any claim that an AI tool is cheap?",
    ],
    online: "Open your tournament results if you entered. Then vote once, and write one sentence on why for yourself. The vote closes after 5 days. The token counts show then, and the totals show once at least 10 people have voted.",
    backup: "Show both answers on a slide and vote by raised hands with eyes closed. Let partners talk, and vote again the same way. Then show the token counts and the two prices. Pairs work out each cost on paper, and one pair explains it at the board.",
    data: {
      title: "Which answer cost more?",
      prompt: "A customer asked: \"Can I return an opened desk lamp after 20 days?\" Two setups answered, and both answers are right. Prices: $0.80 per million tokens read and $3.20 per million written. Which answer cost more? (Examples written for this exercise.)",
      options: [
        { id: "a", text: "Answer A: \"Yes, you can. Our policy accepts returns within 30 days with a receipt, and 20 days is inside that window. An opened box is fine as long as the lamp works and all the parts are there. Bring the lamp, its parts and your receipt to any store, or start a return online and print the label. Your refund goes back to the card you paid with and usually shows up within a week. If you've lost the receipt, the store can look up your order with the card you used.\"", reveal: "It read 900 tokens, just the returns policy, and wrote about 110. That costs about $0.0011." },
        { id: "b", text: "Answer B: \"Yes, with your receipt. You have 10 days left.\"", reveal: "It read 24,000 tokens, the whole policy folder, and wrote about 12. That costs about $0.0192, around 18 times as much." },
      ],
      debrief: "You can see what an answer says. You can't see what it read. Here the short answer read a whole folder to write nine words. Ask for the run log before you judge a cost, then ask whether the extra reading made the answer any better.",
    },
  },
  matched: null,
  hints: {
    "w11-run-cost": "Work out reading and writing apart, because the prices differ. Prices are per million tokens, so watch the zeros. Section 11.1 shows the layout.",
    "w11-cost-per-usable": "You pay for all 100 runs and can use only some of them. Should one usable result cost more or less than one run? Use that to check your answer.",
    "w11-cost-ledger": "Start with the quality floor and cross off anything below it. Then price what's left per usable answer, and count the person's minutes. Section 11.1 has the method.",
    "w11-approval-tests": "Take the policy one line at a time: amount, supplier, then whether the item is covered at all. Pay close attention to \"up to\". Notes don't change any of it. Section 11.3 explains the two kinds of mistake.",
    "w11-dot-easy-tests": "Think about which cases would teach you something new about the agent. Then reread each sentence. Section 11.3 describes a useful test set.",
    "w11-shadow-pilot": "Both accuracy figures are right, so they can't settle it. Count each kind of mistake for both, then ask which one costs more. How many flags can the buyer handle?",
    "w11-pilot-condition": "Picture two managers reading the same test results and the same log. Which sentence would lead both of them to the same answer?",
    "w11-large-order": "Look at what makes this order unusual. There are two things. Then ask what happens if the order is wrong and nobody saw it first.",
    "w11-return-on-cost": "Find the value of the saved hours first. Return compares what's left after the cost with the cost itself, not with the savings."
  },
};
