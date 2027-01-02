// Week 14: the class plan, for instructors and TAs. It never reaches a student's page.
module.exports = {
  week: 14,
  short: [
    "Hold the meeting with the chair. (6 min)",
    "Write what you'd say. Start with the vote. (5 min)",
    "In groups of three, one presents, one is the chair and one times it. (7 min)",
    "The timer says the recommendation back in one sentence. (2 min)"
  ],
  build: [
    {
      step: "Say the decision first.",
      q: "How soon should the board hear what you want?",
      o: [
        "At the end",
        "After the evidence",
        "In the first sentence"
      ],
      a: 2,
      usual: "After the evidence. Some of them will have stopped listening.",
      done: "The first sentence names the vote."
    },
    {
      step: "Show one safe failure.",
      q: "You have one minute left. What do you show?",
      o: [
        "Another chart",
        "A request the agent refused, and who it went to",
        "The agent's settings"
      ],
      a: 1,
      usual: "Another chart.",
      done: "The demo includes one request that stopped."
    },
    {
      step: "Bring the business case.",
      q: "You have a row for each week in your value ledger. How many go in the pitch?",
      o: [
        "All of them",
        "The one or two that prove the point"
      ],
      a: 1,
      usual: "All of them, to show the work.",
      done: "One number, its cost and its risk are ready to say out loud."
    }
  ],
  launch: "Time one full rehearsal. It must be five minutes or less. Then check that the video link opens in a private browser window after you sign in with a USF account.",
  errors: [
    {
      see: "The video link doesn't open.",
      reply: "I can't open your link. Change the sharing to anyone at USF, test it in a private window and send it again."
    },
    {
      see: "The pitch starts with background.",
      reply: "Your best sentence is in the middle. Move the decision to the front and see what you can cut."
    },
    {
      see: "The price formula gives an odd profit.",
      reply: "Set the price change to 0%. Profit must equal the original. If it doesn't, fix that before anything else."
    }
  ]
};
