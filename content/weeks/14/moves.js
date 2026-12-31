// Week 14, Executive Presentation. The final boss brief takes the place of "Say it" this week.
// Texas and California totals come from core/case-core.js. The board, the vote and the pilot results are part of the scenario.
const boss = {
  title: "One vote",
  prompt: "Dana wants the discount agent in all four regions by fall. The board gets one vote, and its chair hasn't decided. Meet the chair first. Then write what you would say in the room, in 3 to 5 sentences: what to vote for, the evidence, the thing you're least sure of, and who can stop the agent.",
  checks: [
    "Your first sentence says what to vote for.",
    "Your evidence has a number, and you say where it came from.",
    "You say plainly what you don't know yet.",
  ],
  example: "Vote to keep the self-checkout trial in two stores until September, and don't add more yet. Lines got shorter by about 3 minutes, but missing items rose from 1% to 2% of sales. I don't know whether that's theft or honest mistakes, and the answer changes what we'd fix. Each store manager can close the machines at any time. In September, I'll bring you the cause and a yes or no. (Made-up figures.)",
  client: {
    name: "Morgan Ellis",
    role: "Chair of the board, Superstore",
    opening: "Dana speaks highly of you. I have eleven people, one vote and a strong dislike of slides. Dana wants this agent everywhere by fall. Ask me what you need to, then tell me what to vote for.",
    facts: [
      { id: "options", ask: ["vote", "options", "choices", "decide", "decision", "choose"], answer: "Three choices. All four regions by fall, one region as a pilot, or stop. The board can't vote for \"it depends\"." },
      { id: "results", ask: ["result", "results", "test", "tests", "worked", "accurate", "accuracy", "mistakes", "errors"], answer: "In the Texas trial it handled 800 requests. A person had to correct 36 of them. Two of those had already gone out to customers." },
      { id: "worry", ask: ["worry", "worried", "concern", "risk", "afraid", "fear", "nervous"], answer: "I worry about the day I ask who decided something, and someone tells me \"the AI did\"." },
      { id: "money", ask: ["money", "profit", "loss", "texas", "california", "sales", "savings"], answer: "Texas lost $25,729 over four years. California earned $76,381. I'm not convinced one rule fits both." },
      { id: "people", ask: ["people", "staff", "team", "teams", "reps", "jobs", "regions"], answer: "The Texas reps asked to keep it, which surprised me. Two of the other regions haven't even been told it's coming." },
      { id: "stop", ask: ["stop", "pause", "turn off", "switch off", "control", "in charge", "responsible"], answer: "I've asked twice who can turn it off. I got two different names." },
      { id: "time", ask: ["how long", "minutes", "when", "deadline", "time", "noon"], answer: "You get two minutes, and the vote is at noon. If I don't understand it, I vote no." },
    ],
    pushback: [
      "Dana says every month we wait costs money. Why shouldn't we do all four regions now?",
      "Everyone tells me what they're sure of. What are you least sure of?",
    ],
    closing: "Thank you. That's the first time today someone has told me what they don't know. Say it just like that in the room.",
  },
};

module.exports = {
  week: 14,
  design: {
    task: "On Friday you hand over your project. On Monday, someone you've never met takes charge of your agent and your dashboard. In three months, a price changes, and you're not there to notice. Design the handover, so the agent stays right or stops. One sentence for each part is enough.",
    fields: {
      user: "Who takes over, and what do they see first?",
      decision: "What must they check, how often, and what tells them to stop the agent?",
      fail: "What will go stale first, and how would anyone notice?",
      approver: "Who can change the policy, and who can retire the agent?",
    },
    checks: [
      "Someone who has never met you could follow it.",
      "Something happens even if they forget to check.",
      "You say when the agent should be retired.",
    ],
    example: {
      user: "The new treasurer of a student club, who opens one page with the budget file, the payment tool and three contacts.",
      decision: "Each month, they compare the tool's total with the bank balance. If the two differ by more than $20, they pause payments.",
      fail: "The list of approved vendors will go out of date first, so every vendor expires after one year unless someone renews it.",
      approver: "The club president approves new vendors, and the faculty advisor can close the tool at any time.",
    },
  },
  say: { reader: "Morgan Ellis, chair of the board", prompt: boss.prompt, checks: boss.checks, example: boss.example },
  boss,
  stretch: {
    problem: "Your pitch has one first sentence. In Dana's scenario, the board has already heard three speakers begin with \"Today I'm going to talk about how data can improve profit.\" Write the sentence they'll repeat at lunch.",
    limit: "One sentence, under 20 words.",
    sample: "Imagine turning a $25,729 loss in Texas into steady growth with one simple, data-driven change to the way we discount.",
    technique: {
      name: "Open where the story turns",
      how: "Cut the greeting, the topic and the word \"data\". Start at the moment something changed.",
      example: "Not \"Welcome to our safety update.\" Instead: \"On Tuesday, the ladder broke with nobody on it.\""
    }
  },
  story: {
    act: 4,
    title: "The marker",
    text: "The boardroom is smaller than you expected, and the chairs are better. Dana has brought the whiteboard. One name, three columns. \"In January I asked you what these things do when nobody is looking,\" she says. \"I can answer that now. I can also tell them which part I'm guessing.\" Sales and Finance have both signed the page about margin. It's taped to the frame, with a coffee ring on it. The chair of the board checks the clock and nods at you. Dana takes the cap off the marker. This time, she holds it out.",
  },
  moment: {
    type: "brief",
    title: "Two minutes, one vote",
    minutes: 40,
    steps: [
      "Minutes 0 to 8. Hold the client meeting with Morgan Ellis, chair of the board. The chair is played from a script and answers only what you ask.",
      "Minutes 8 to 16. Write what you'd say in the room, in 3 to 5 sentences. Start with the vote.",
      "Minutes 16 to 28. In groups of three, take turns: one presents for up to two minutes, one plays the chair and uses the two objections, one keeps time and listens for the first number.",
      "Minutes 28 to 32. The listener says back the recommendation in one sentence. If it isn't what you meant, change your first sentence.",
      "Minutes 32 to 37. See the closing screen: what the class did this term, as one total.",
      "Minutes 37 to 40. Write yourself one line: what will you check from now on that you wouldn't have checked in January?",
    ],
    online: "Hold the meeting, write your brief, and record it in two minutes or less. Watch it once and write down the recommendation you hear. If it isn't the one you meant, record it again. Open for 5 days.",
    backup: "Print the chair's opening, facts and objections for one student in each group of three. The second student asks, then presents. The third keeps time and repeats the recommendation back. Rotate twice.",
    data: {},
  },
  matched: null,
  hints: {
    "w14-control-total": "Did the total go up or down after the join? Think back to Week 6, and ask what could make the same sale appear more than once.",
    "w14-your-region": "The ranges and regions are listed in the final project brief. Find your own last name first, then fill in the rest.",
    "w14-below-minimum": "In this policy the number is a floor, not a ceiling. Is 5% above it or below it? Then use the same three results you used in Week 12.",
    "w14-video-parts": "Think about what your manager needs to see to trust you and your agent. Then ask whether each option would help or hurt a talk that should sound like you.",
    "w14-project-order": "Ask what each step needs from an earlier one. The policy needs a what-if, and everything needs data you can trust. See section 14.1.",
    "w14-dot-price-rule": "One sentence points the rule the wrong way. Try it with a real number: if the minimum is 10%, what should happen to a quote of 15%?",
    "w14-show-safe-failure": "Your manager has already seen it work. What would they still be nervous about? Show them that. Section 14.2 has a plan for the last minute.",
    "w14-quote-results": "Two questions, in order: is there a row for this product, and is the quote at least the minimum? Remember which side of the line \"at least\" includes.",
    "w14-opening-line": "Which opening could only have been written by someone who looked at the data, and tells the listener what to do about it? Compare them with section 14.2.",
    "w14-three-beats": "The reader may stop after one sentence. What should that sentence give them, and what do they need before they'll accept an action?"
  },
};
