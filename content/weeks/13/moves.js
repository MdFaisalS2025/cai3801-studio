// Week 13, Capstone Integration. Act 4 opens. $170,188 is total Texas sales in core/case-core.js; $340,376 is exactly double.
module.exports = {
  week: 13,
  design: {
    task: "In Dana's scenario, the practice board meeting starts in 20 minutes. Slide 3 says Texas sold $170,188. Slide 9 says $340,376. Same state, same four years, two analysts, and both slides look finished. Design the last check any deck must pass before it leaves the building. One sentence for each part is enough.",
    fields: {
      user: "Who runs the check, and how long before the meeting?",
      decision: "What does it compare, and what counts as a fail?",
      fail: "What mistake would still get through?",
      approver: "Who can send the deck out, and who can hold it back?",
    },
    checks: [
      "You say which number wins when two of them disagree.",
      "It would still work if both slides had the same wrong number.",
      "Someone who has never seen the deck could run it in 10 minutes.",
    ],
    example: {
      user: "The stage manager of a student theater runs it one hour before the doors open.",
      decision: "Tickets sold in the app must equal seats marked on the door list. A gap of even one seat is a fail.",
      fail: "Two people sold the same seat would still match in total, so the manager also looks for repeated seat numbers.",
      approver: "The stage manager opens the doors. The house manager can hold them for ten minutes without asking anyone.",
    },
  },
  say: {
    reader: "Dana Reyes, who will answer the board",
    prompt: "A board member has warned Dana that one question is coming: \"Which parts of this did the AI do, and how do you know they're right?\" Write the answer Dana should give about your own final project, in 3 to 5 sentences. Dana will say it out loud, so write it the way a person talks.",
    checks: [
      "You name one thing the AI did and one thing a person decided.",
      "You describe a check you really ran, and what it found.",
      "Read it aloud. It takes under 40 seconds.",
    ],
    example: "The AI sorted 400 survey comments into six topics and wrote a first summary. We chose the topics and we decided what to recommend. To check it, two of us sorted 50 comments by hand and compared. We disagreed with the AI on 7, mostly jokes it took seriously, so we read every comment in that topic ourselves. I trust the big topics. I would not trust it with sarcasm. (Made-up figures.)",
  },
  boss: null,
  stretch: {
    problem: "Dana can take one new proposal to the board. She liked several of the ideas you sent her this term and can't choose between them.",
    limit: "It must join two of your own Stretch ideas, and one person must be able to run it.",
    sample: "Join the held reports and the dashboard. Every report that is waiting for approval appears as a red tile next to the numbers it affects, with the name of the person who decides. One analyst checks the tiles each morning.",
    technique: {
      name: "Combine two ideas",
      how: "Take two ideas from your earlier weeks and join them. The new one should do something neither could do alone.",
      example: "\"Returns by text\" and \"a quiet hour for staff\" became one idea: text returns are all handled from 2 to 3 p.m."
    }
  },
  story: {
    act: 4,
    title: "The board has eleven chairs",
    text: "The whiteboard is back, with the same three columns as in January: Keep, Stop and Not yet. This time there's one name on it, the discount agent, under Not yet. \"I don't get to move it,\" Dana says. \"The board does, in two weeks.\" She flips through the practice deck, slows down, flips back, then lays slide 3 beside slide 9 without a word. Somewhere between the data and the slides, Texas had a very good year that never happened. \"Better today,\" she says, \"than in front of eleven people.\"",
  },
  moment: {
    type: "portfolio",
    title: "Pick four, defend one",
    minutes: 30,
    steps: [
      "Minutes 0 to 6. Open your portfolio. Pick your best Judge, Design, Say and Stretch pieces from the term. Pick what shows your thinking, not only what turned out right.",
      "Minutes 6 to 10. Under each one, finish this sentence: \"This shows I can ...\"",
      "Minutes 10 to 14. Choose the piece you'd change most today. Write what you'd do differently, and what you know now that you didn't then.",
      "Minutes 14 to 20. In pairs, take turns presenting one piece in 90 seconds.",
      "Minutes 20 to 26. Your partner asks one question: \"What would prove you wrong?\" Answer it with something you could check.",
      "Minutes 26 to 30. Write down the question you found hardest. Bring a better answer to the final brief.",
    ],
    online: "Build your portfolio and write the four sentences. Record a 90-second walk through one piece, then answer \"What would prove you wrong?\" in two sentences. Open for 5 days. Only you and course staff can see it.",
    backup: "Bring four printed or handwritten pieces. Clip a card to each one with \"This shows I can ...\". Work in pairs with a phone timer: 90 seconds to present, 60 seconds for the question.",
    data: {
      picks: [
        { move: "judge", ask: "A time you overruled an answer, or kept one that was right, and could say why." },
        { move: "design", ask: "A design where you planned for something going wrong." },
        { move: "say", ask: "Something you wrote that a busy person could act on." },
        { move: "stretch", ask: "An idea you wouldn't have got from the first AI answer." },
      ],
      finish: "This shows I can",
      revisit: "What would you change today, and what do you know now that you didn't then?",
      question: "What would prove you wrong?",
    },
  },
  matched: null,
  hints: {
    "w13-trace-one-number": "Read down the column and stop at the first row that differs from the one above it. How big is the jump? Section 13.2 shows how to follow a number.",
    "w13-tool-jobs": "Follow a sales figure from the raw data to the page a manager reads. Which tool cuts the data down, which one holds it, which one moves it, and which one shows the result?",
    "w13-where-to-check": "A mistake can come in with the data or appear in the writing. What would each check catch, and what would it miss? See section 13.2.",
    "w13-filter-targets": "For each control, ask which sheets should change when someone uses it. If a sheet already has its own State filter, a second one can cause trouble.",
    "w13-map-click": "What question does the forecast answer, and should a click on another state change that question? Then ask what a map click is connected to.",
    "w13-missing-sales": "How far apart are the two totals? The dashboard is the lower one.",
    "w13-say-the-finding": "Read each one aloud to someone who can't see the screen. Which leaves them knowing what you found, not only what you drew?",
    "w13-safe-fallback": "Nobody can see the stock right now. For each option, ask what it costs if the guess is wrong, and whether a person would find out. Section 13.1 covers safe fallbacks.",
    "w13-dot-no-check": "Two sentences describe how the workflow is built. One makes a promise about the result. Has anything in this course earned that promise? See section 13.2."
  },
};
