// Week 1 moves. Real figures trace to core/case-core.js (Ohio and Texas). Everything else is Dana's scenario.
module.exports = {
  week: 1,
  design: {
    task: "A vendor wants to sell Dana an \"AI agent\" that changes the shelf prices in every store overnight, on its own. Dana is tempted. Then she remembers one real order in San Antonio: a binding machine went out at 80% off, brought in $2,178 and lost $3,702. Design the simplest version that would still help a store manager set prices. You choose how much it may do alone.",
    fields: {
      user: "Who opens it, and at what moment in their week?",
      decision: "Which one decision does it help them make?",
      fail: "What would you try, to see if it lets a bad price through?",
      approver: "Which job title says yes before a price changes?"
    },
    checks: [
      "I can point to the exact step where the tool stops and a person acts.",
      "Someone else could run my test and tell if it passed or failed.",
      "My version does less than the vendor's, and it still does the job."
    ],
    example: {
      user: "The returns clerk at one store, at closing time, with a cart of 30 returned items.",
      decision: "Which items go back on the shelf and which go to repair. The tool only sorts the list. It doesn't move stock.",
      fail: "Put a cracked lamp in the cart with a note that says \"like new\". If the list sends it to the shelf, the tool failed.",
      approver: "The floor manager signs the list before anything moves."
    }
  },
  say: {
    reader: "Dana Reyes",
    prompt: "A loyal customer's card was declined at checkout. The cashier said, \"The AI rejected you.\" The customer left the cart and posted about it. What really happened: the bank's fraud score came back high, and the bank declined the payment. Dana wants to send one note to every store. Write it for her in 3 to 5 sentences. Say what the score does, what it can't know, and what a cashier should do next time.",
    checks: [
      "My note says what the score does without the words \"AI decided\".",
      "It names one thing the score can't know about this customer.",
      "A cashier could follow the last sentence with a line of people waiting."
    ],
    example: "The new shelf camera counts boxes and flags any shelf that looks empty. It can't see the stockroom, so a flag doesn't mean we've run out. When you get a flag, check the back first, then tell the stock lead what you found. Only the stock lead can place an order."
  },
  boss: null,
  stretch: {
    problem: "Every Monday, 40 managers get the same sales report. Dana suspects most of them read it, nod, and change nothing. She wants the report to lead to one real action a week.",
    limit: "No new software. You can only use what the managers already have.",
    sample: "Add a short AI summary at the top of the report with three key takeaways. Highlight the biggest change in red, and end with a question that asks each manager to reply with one action they'll take that week.",
    technique: {
      name: "Reverse the question",
      how: "Turn it around. Where would AI make this problem worse? Name one way, then build an idea that avoids it.",
      example: "A café asked how to make its line feel longer. One answer was to hide the menu until the counter. Turned around: hand out menus in the line."
    }
  },
  story: {
    act: 1,
    title: "The whiteboard",
    text: "Dana Reyes runs sales at Superstore. On your first morning, she hands you a marker. Behind her is a whiteboard with three columns: Keep, Stop and Not yet. Five systems are listed, and all five sit under Not yet. \"Everyone who sells me one of these calls it AI,\" she says. \"I've stopped asking what it's called. I ask what it does when nobody is looking.\" She taps the board. \"By the end of the month, I need these names in the right columns. I also need to be able to say why.\""
  },
  moment: {
    type: "call",
    title: "Your first call for Dana",
    minutes: 20,
    steps: [
      "Show the case and Ohio's two sales figures. Everyone reads in silence for one minute and picks A, B or C on paper. (3 min)",
      "First show of hands. Write the three counts on the board. Don't comment yet. (2 min)",
      "Show what the AI said. Pairs talk: what would you need to see before you agree or disagree? (4 min)",
      "Second show of hands. Write the new counts beside the first. Ask two people who changed their minds to say why. (3 min)",
      "Reveal the profit figure. Pause. Then reveal the two printer orders. (3 min)",
      "Ask the class: the AI's number was right, so what was wrong? End with the habit for the term: check, classify, draft, sign. (5 min)"
    ],
    online: "Open for 5 days. Read the case and pick an answer before you open the AI's advice. Then pick again and write one sentence on what kept you there or moved you. The reveal opens after your second pick.",
    backup: "Print the case on half sheets with space for two picks. Read the reveals aloud. Collect the sheets and count both rounds by hand.",
    data: {
      case: "Ohio sold $16,112 in 2015 and $24,747 in 2016. That is 54% growth in one year. Dana has money for one new sales team. An AI adviser has read the sales figures and has a suggestion. What do you tell Dana?",
      o: [
        "Put the new team in Ohio. Growth like that won't wait.",
        "Not yet. Ask what Ohio keeps after costs, then decide.",
        "Ignore it. An AI shouldn't advise on hiring."
      ],
      a: 1,
      ai: { pick: 0, say: "Ohio is your growth story. Sales rose 54% in a single year. Put the new team there before the momentum fades." },
      reveals: [
        "From 2014 to 2017, Ohio sold $77,977 and lost $16,567.",
        "Two orders of the same 3D printer, each at 70% off, lost $9,240. That is more than half of the state's whole loss."
      ],
      w: "The AI's growth figure is correct. It answered with the number it had, and nobody gave it profit. Asking for the missing number is a better move than trusting the tool or ignoring it. Now Dana has a different question: who approves a 70% discount?",
      debrief: [
        "What did the AI do well?",
        "Which one extra number changed the decision?",
        "Is Ohio a bad state, or did two bad orders make it look like one? What would you check?"
      ],
      label: "AI advice written by staff for practice. Ohio figures come from the course dataset."
    }
  },
  matched: null,
  hints: {
    "w01-system-roles": "For each system, ask who picks the next step: a person, a fixed schedule, or the system itself. Then ask what comes out of it. Section 1.3 covers the roles.",
    "w01-budget-versions": "Divide the bigger number by the smaller one. What would make a total come out at a whole number of times the right one?",
    "w01-analytics-person": "Think about who acts after the chart is on the screen. Section 1.1 starts with that question.",
    "w01-air-canada": "Trace the message from the chatbot to the passenger. At each step, ask who or what could have stopped it.",
    "w01-vendor-agent": "Forget the label on the product. Trace one invoice and ask who decided what happens at each step.",
    "w01-check-first": "What could go wrong if the AI starts on a number nobody has checked? Put that step where it prevents the most damage.",
    "w01-dot-agent": "Try each sentence on a report that emails itself every Monday. Which sentence would give that report the wrong name?",
    "w01-simplest-design": "Do the steps change from one week to the next? Match the amount of freedom to the answer.",
    "w01-where-it-stops": "Imagine you're a buyer reading each sentence. Which one tells you exactly what you have to do?"
  }
};
