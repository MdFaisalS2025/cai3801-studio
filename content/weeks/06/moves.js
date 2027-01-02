// Week 6 moves. The five-state margins and the $2,296,919 control total are course data. The rest is Dana's scenario.
module.exports = {
  week: 6,
  design: {
    task: "Superstore's warehouse says 96% of orders are on time. In a customer survey, one in five said their order was late. Both are telling the truth. The warehouse stops the clock when the truck leaves. Customers stop it when the box arrives. On Friday, a bonus will be paid on this number. Design the definition of \"on time\" that everyone will use, in this fictional case.",
    fields: {
      user: "Who gets paid, praised or blamed because of this number?",
      decision: "What does the number decide, and which moment stops the clock?",
      fail: "Which awkward order would two people count differently?",
      approver: "Who owns the definition and can change it?"
    },
    checks: [
      "Two people could use my definition on the same order and agree.",
      "It says what to do with one awkward order, such as a split shipment.",
      "I said who loses out under my definition, and why it's still fair."
    ],
    example: {
      user: "Members of a campus gym, who lose their discount if they aren't \"active\".",
      decision: "Who keeps the discount next month. Active means at least four check-ins at the front desk in the last 30 days.",
      fail: "A member who comes to a class but forgets to check in. My rule counts class sign-in sheets too.",
      approver: "The membership manager. Changes start the next month, never in the middle of one."
    }
  },
  say: {
    reader: "Dana Reyes",
    prompt: "In this scenario, Dana is about to walk on stage with a slide that says total sales are $2,352,640. You know the control total is $2,296,919. Someone joined the Zip Code sheet, some postal codes were listed twice, and their sales counted twice. She has two minutes. Write 3 to 5 sentences: what to change on the slide, why the number was too high, and how she can be sure the new one is right.",
    checks: [
      "Dana could fix the slide after reading only my first sentence.",
      "I explain the repeated codes without using the word \"join\".",
      "I say what the new number was checked against."
    ],
    example: "Please use 640 customers in the report, not 800. The 800 counts every email address we have, and many people gave us two. The 640 counts accounts that paid at least once this year, which is what the board asked about. Finance's billing list has the same 640. I've written the definition under the table so nobody has to ask."
  },
  boss: null,
  stretch: {
    problem: "At Superstore, \"customer\" means one thing in Sales, another in Finance and a third in Shipping. New hires learn this by getting it wrong in a meeting. Dana wants people to notice the difference before it costs them.",
    limit: "No glossary and no new document. Nobody opens those.",
    sample: "Add a short definition that appears when someone moves the mouse over the word in a dashboard. Ask team leads to explain their version during onboarding, and have an AI assistant flag reports where the word could mean more than one thing.",
    technique: {
      name: "Borrow from another industry",
      how: "How would an airline or a hospital handle this? Borrow one thing it does.",
      example: "Hospital staff ask your name and birthday before every step. A warehouse borrowed that: drivers read the order number aloud before they leave."
    }
  },
  story: {
    act: 2,
    title: "One word, two lunches",
    text: "Sales and Finance used to eat at the same table. This week they don't. It started with one word on one slide: margin. Sales said 30%. Finance said 13.6%. Each side checked its own math, found it perfect, and decided the other side was hiding something. Dana shows you both spreadsheets. \"I looked for the mistake for an hour,\" she says. \"There isn't one. That's what worries me.\" She slides you a blank page. \"Write down what the word means. One page. I want everyone to sign it, and then I want lunch.\""
  },
  moment: {
    type: "teach",
    title: "Teach the confused analyst",
    minutes: 25,
    steps: [
      "Read the scenario and the table. Before you help Riley, write down which margin you'd report. (3 min)",
      "Work in pairs. One person reads Riley's lines, and the other picks a reply. Swap after each turn. (10 min)",
      "If Riley repeats a mistake, your reply told them something but didn't help them see it. Go back and try a question. (included)",
      "Alone, write your three sentences for Riley. No numbers from memory: use the table. (5 min)",
      "Read yours to another pair. They underline the words that show why the sizes of the states matter. (4 min)",
      "Class check: when would Dana want the other number? (3 min)"
    ],
    online: "Open for 5 days. Talk Riley through it on your own, then write your three sentences. The chat stays on your device. Only the three sentences are submitted.",
    backup: "Print Riley's lines on cards with the reply choices on the back. One student plays Riley. Students write the three sentences on paper.",
    data: {
      analyst: { name: "Riley" },
      scenario: "Riley is new on Dana's team. They worked out one margin for five states together, and the result scared them. Help Riley find the problem. Don't just hand over the answer.\n\nFive states, 2014 to 2017\nTexas: sales $170,188, profit −$25,729, margin −15.1%\nOhio: sales $77,977, profit −$16,567, margin −21.2%\nPennsylvania: sales $116,512, profit −$15,293, margin −13.1%\nNew York: sales $310,876, profit $74,039, margin 23.8%\nCalifornia: sales $457,688, profit $76,381, margin 16.7%",
      turns: [
        {
          id: "t1",
          say: "I've checked this three times. Our margin across the five states is −1.8%. We're losing money! Should I call Dana now, or wait until after lunch?",
          choices: [
            { t: "Call now. She needs to hear bad news fast.", ok: false, reply: "Okay, dialing. Wait, she'll ask how I got it. Can we go over that first?", next: "t1" },
            { t: "Before you call, show me how you got −1.8%.", ok: true, reply: "Sure. I took the five margins, added them up and divided by five.", next: "t2" },
            { t: "That's wrong. It's 8.2%.", ok: false, reply: "Oh. I'll change it, then. But my math is right, so what did I do wrong? I'd make the same mistake tomorrow.", next: "t1" }
          ]
        },
        {
          id: "t2",
          say: "Every state gets one vote. That seems fair to me. What's wrong with fair?",
          choices: [
            { t: "How much did Ohio sell, and how much did California sell?", ok: true, reply: "Ohio sold $77,977. California sold $457,688. Oh. That's almost six times as much.", next: "t3" },
            { t: "Averages are always misleading.", ok: false, reply: "Always? My grade is an average. I don't think that's the reason.", next: "t2" },
            { t: "Take Ohio out. It's dragging the number down.", ok: false, reply: "So I can drop any state I don't like? I don't want to explain that to the Ohio manager.", next: "t2" }
          ]
        },
        {
          id: "t3",
          say: "So Ohio has the same vote as a state almost six times its size. Then what should I add up instead?",
          choices: [
            { t: "Use the state in the middle.", ok: false, reply: "That's Pennsylvania, at −13.1%. Now we look even worse, and I still can't say what we earn on a dollar.", next: "t3" },
            { t: "Leave the margins alone. Just round them.", ok: false, reply: "−15, −21, −13, 24 and 17. The answer hardly moves. I don't think rounding was the problem.", next: "t3" },
            { t: "Imagine all the sales in one pile. What did the whole pile earn?", ok: true, reply: "All the profit is $92,831. All the sales are $1,133,241. That's 8.2%. We make money!", next: "t4" }
          ]
        },
        {
          id: "t4",
          say: "Great. So 8.2% is the real margin and −1.8% is garbage. I'll delete it.",
          choices: [
            { t: "What question does −1.8% answer?", ok: true, reply: "How a typical state is doing, if every state counts the same. And three of the five lose money. Dana might want to know that too.", next: "t5" },
            { t: "Yes, delete it.", ok: false, reply: "Gone. Hmm. Now the page says 8.2%, and nobody can tell that three states lose money.", next: "t4" },
            { t: "Send both and let Dana pick.", ok: false, reply: "Two numbers, both called margin, with no label? I think that's how the lunch thing started.", next: "t4" }
          ]
        },
        {
          id: "t5",
          say: "Next month I'll save time and ask an AI for \"the average margin\". Good plan?",
          choices: [
            { t: "Yes. It will know what you mean.", ok: false, reply: "I knew what I meant today, and I still picked the wrong one. How would it know which average I want?", next: "t5" },
            { t: "What would it need from you to pick the same formula every time?", ok: true, reply: "The formula, what one row is, what to leave out, and who to ask. I'll write that down first. Then I'll call Dana.", next: null },
            { t: "No. Never use AI for numbers.", ok: false, reply: "Then the next person does it by hand and picks their own formula. Isn't that the same problem?", next: "t5" }
          ]
        }
      ],
      misconceptions: [
        "Averaging rates gives the rate for the whole.",
        "If the arithmetic is right, the answer is right.",
        "When two numbers disagree, one of them must be garbage.",
        "An AI will know which formula the company uses."
      ],
      prompt: "Write three sentences to Riley. Say why −1.8% and 8.2% are both correct, which one Dana should use for \"what do we keep from each dollar?\", and what to write down before anyone calculates it again.",
      label: "Riley is a scripted character. State figures come from the course dataset."
    }
  },
  matched: {
    q: "Two stores report their margins. The North store sold $8,000 at a 5% margin. The South store sold $2,000 at a 25% margin. What does the company keep from each dollar of sales across both stores?",
    o: ["15 cents", "9 cents", "5 cents", "30 cents"],
    a: 1,
    w: "North earned $400 and South earned $500. That is $900 on $10,000 of sales, or 9 cents per dollar. The simple average, 15%, counts the small store as much as the big one.",
    comp: "critical"
  },
  hints: {
    "w06-context-pack": "Ask two things of every source. Who has the right to set this rule, and is it in force today? Then plan for sources that clash. See Section 6.1.",
    "w06-which-policy": "Read the dates and the scope of each document, then look at when and what the customer bought.",
    "w06-policy-gap-reply": "The rep needs what you know, where it comes from, what's still open and what happens next. Which reply has all four?",
    "w06-join-check": "You won't always be there to notice. Which rule compares two things that should match every time? See Section 6.3.",
    "w06-zip-join": "Write the sales next to each code, once for every matching row. Then ask what a fix has to change so next month is right too. See Section 6.3.",
    "w06-two-margins": "Add the two profits, then add the two sales figures. Divide only after you've added. See Section 6.2.",
    "w06-metric-contract": "Ask what two people need to get the same number, and who settles it when the rule changes. See Section 6.2.",
    "w06-dot-margin": "Think back to the 30% and the 13.6%. Would each sentence have helped to settle that argument? See Section 6.2."
  }
};
