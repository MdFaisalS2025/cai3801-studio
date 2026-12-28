// Boss brief 1, week 4. The first and easiest one. The course data file has 9,993 rows; 19,986 is exactly double.
// The team, the shared key and the dates are part of the scenario.
module.exports = {
  title: "Ready for Monday?",
  prompt: "Dana's sales team starts using its new tools on Monday: Tableau, Make and an AI assistant. Everyone says they're ready. Meet Dana and find out what \"ready\" means. Then write Dana 3 to 5 sentences: who starts on Monday, what has to be fixed first, and how each person can show their tools work.",
  checks: [
    "Your first sentence answers the question: everyone, some people or nobody.",
    "You name one problem that can't wait until Monday, and what to do about it today.",
    "Your proof is something a person can show, not something they can say.",
  ],
  example: "Dana, open the new checkout at two registers on Saturday and keep the other four on the old one. Two cashiers have each rung up a $20 sale and refunded it, and the drawer matched. The others have only watched the video. Fix one thing today: the manager's code is taped to register 3, so take it down and change it. Each cashier moves over once they've done the same $20 test with someone watching. (Made-up figures.)",
  client: {
    name: "Dana Reyes",
    role: "VP of Sales, Superstore",
    opening: "Good timing. The team starts with the new tools on Monday, and I'm told we're ready. You sound like someone who'd want to check. What would you like to know?",
    facts: [
      { id: "people", ask: ["how many", "team", "people", "reps", "everyone", "who"], answer: "Twelve reps. Nine told me they're ready. Three haven't answered." },
      { id: "proof", ask: ["ready", "proof", "test", "tested", "tried", "check", "how do you know", "sure"], answer: "They said so in the chat. I haven't seen anyone run anything. Is that a problem?" },
      { id: "data", ask: ["data", "rows", "tableau", "file", "numbers", "dataset"], answer: "Two reps opened the sales file in Tableau. One got 9,993 rows and the other got 19,986. They both told me it worked." },
      { id: "key", ask: ["key", "password", "account", "login", "access", "security", "safe", "share"], answer: "One rep was really helpful. They posted their AI key in the team chat, so nobody else had to set one up." },
      { id: "date", ask: ["monday", "when", "deadline", "first", "report", "start", "use it for"], answer: "We start Monday at 9. The first report goes to customers on Wednesday, so there isn't much room for surprises." },
    ],
    pushback: [
      "Nine out of twelve is 75%. That's a pass where I come from. Isn't it?",
      "If I hold some people back, they'll think they failed. How do I say it?",
    ],
    closing: "That helps. Write it down for me: who starts, what we fix today, and what each person has to show. Keep it short enough to paste into the team chat.",
  },
};
