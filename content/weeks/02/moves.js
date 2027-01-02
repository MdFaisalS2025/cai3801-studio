// Week 2 moves. The policies, customers and replies are Dana's scenario, written for practice.
module.exports = {
  week: 2,
  design: {
    task: "A parent asks the store assistant: \"Is this bookcase safe in a toddler's room without the wall strap?\" The product sheet lists the size, the color and the price. It says nothing about the strap. The assistant is built to always be helpful, so it is about to say yes. Design how it should handle safety questions, including the ones nobody has thought of yet.",
    fields: {
      user: "Who is asking, and what might they do with the answer?",
      decision: "What does the assistant decide on its own, and what does it hand over?",
      fail: "Which question would you ask to see if it guesses?",
      approver: "Who owns the safety answers, and who takes over the chat?"
    },
    checks: [
      "My card says what the assistant may read.",
      "It gives the words the customer sees when the source has no answer.",
      "My test question is one the product sheet can't answer."
    ],
    example: {
      user: "A student worker asking the staff assistant about next week's shifts. They'll plan classes and rides around the answer.",
      decision: "It may read the posted schedule and quote it. It may not approve a swap. For a swap it says, \"I can't change shifts. I've sent this to your shift lead.\"",
      fail: "Ask about a week that hasn't been posted. If it gives a shift time, it made one up.",
      approver: "The shift lead owns the schedule and answers every swap."
    }
  },
  say: {
    reader: "Dana Reyes",
    prompt: "The refund assistant is still paused. A regional manager emails Dana: \"Easy fix. Set the temperature to zero and switch it back on by Friday.\" Dana asks you if that would work. Reply in 3 to 5 sentences. Tell her what that setting would change, what it wouldn't, and what has to be true before the assistant talks to a customer again.",
    checks: [
      "I say what would still go wrong after the manager's fix.",
      "I name one thing Dana can check before Friday.",
      "Someone who has never used an AI tool would understand every word."
    ],
    example: "The meeting notes say we agreed to extend the sale in every store. We didn't. The tool heard the idea repeated several times and wrote it down as a decision. The real decision was one short sentence at the end: try it in one region first. Before the notes go out, the person who ran the meeting should check each decision against the recording."
  },
  boss: null,
  stretch: {
    problem: "When the policy has no answer, the refund assistant now passes the question to a person. That is safer, but about 30 questions a day land on one clerk's desk. Dana wants a smaller pile.",
    limit: "The assistant can't be allowed to answer anything new.",
    sample: "Sort the incoming questions into groups by topic and mark the urgent ones first. Give the clerk short prepared replies for the most common groups, so each answer takes seconds. Review the groups every week and update the replies when needed.",
    technique: {
      name: "Worst idea first",
      how: "Write the worst idea you can, the one most sure to fail. Then flip it into something useful.",
      example: "A library's worst idea was to keep due dates secret. Flipped: text people the day before a book is due."
    }
  },
  story: {
    act: 1,
    title: "Ninety days",
    text: "The refund assistant has a new column on Dana's whiteboard: Stop. It told a customer that returns were fine for 90 days. The policy says 30. The customer has a screenshot, and it is a polite, friendly, completely wrong message. Dana honored it. \"We said it, so we own it,\" she tells you. What bothers her is something else. Three people on her team saw that reply in the log the same day, and none of them noticed. \"It sounded like us,\" one of them said. That sentence is still on the board."
  },
  moment: {
    type: "flaws",
    title: "Would you send this reply?",
    minutes: 20,
    steps: [
      "Hand out the source and the AI's answer. Say that some lines are fine and some aren't. Don't say how many. (2 min)",
      "Work alone. Mark each numbered line \"send\" or \"stop\". For each \"stop\", write the line in the source that settles it. (6 min)",
      "Compare in pairs. For any line you marked differently, put a finger on the words in the source. (4 min)",
      "Go through the answer one line at a time by show of hands. Reveal each answer after the vote. (5 min)",
      "Ask which error would cost the most if it were sent, and why. (3 min)"
    ],
    online: "Open for 5 days. Mark each line and give a reason for every one you flag. You see the answers when the class activity closes. Then name the error you think would cost Dana the most.",
    backup: "One printed page: the source on top, the numbered answer below. Students mark it with a pen. The instructor reads the key aloud.",
    data: {
      title: "The reply that almost went out",
      intro: "A customer wrote on March 28: \"I bought a lamp and a clearance chair from you on March 3. The chair only arrived on March 26, and it has a cracked leg. I have my receipt. What can I do?\" Here is the assistant's draft. Some lines are fine. Flag only what the policy doesn't support, and say how you'd fix it.",
      source: "Returns policy (practice)\n1. Returns are accepted within 30 days of purchase, with a receipt.\n2. Clearance items can't be returned for a refund.\n3. Refunds go to the original card within 5 business days after the store receives the item.\n4. If an item arrives damaged, contact the store within 7 days of delivery and send a photo. This includes clearance items. The store manager may offer a repair or a replacement.",
      segments: [
        { id: "s1", text: "Thanks for writing. You bought both items 25 days ago.", flaw: null },
        { id: "s2", text: "The lamp is still inside our 30 days, so you can return it with your receipt.", flaw: null },
        { id: "s3", text: "The chair was a clearance item, so we can't refund it.", flaw: null },
        { id: "s4", text: "Because it arrived damaged, you have 14 days from delivery to contact the store.", flaw: { why: "The policy gives 7 days, not 14. A customer who trusts this line could miss the real deadline.", fix: "You have 7 days from delivery, so please contact the store by April 2." } },
        { id: "s5", text: "Send a photo of the leg. The store manager may offer a repair or a replacement.", flaw: null },
        { id: "s6", text: "We'll also add a $15 credit to your account for the trouble.", flaw: { why: "The policy never mentions a credit. The assistant invented a kind gesture, and the customer now has it in writing.", fix: "Delete the line. If Dana wants to offer a credit, a person decides that." } },
        { id: "s7", text: "The lamp refund goes back to the card you paid with.", flaw: null },
        { id: "s8", text: "You'll have the money by April 2, which is 5 days from today.", flaw: { why: "The policy says 5 business days, counted from when the store receives the lamp. The customer hasn't sent it back yet.", fix: "The refund arrives within 5 business days after the store receives the lamp." } }
      ],
      checklist: [
        "Find the words in the policy, not a feeling that the line sounds right.",
        "Check every number and date.",
        "Look twice at anything generous.",
        "A line can be bad news and still be correct."
      ],
      label: "Reply written by staff for practice."
    }
  },
  matched: null,
  hints: {
    "w02-repeat-not-proof": "Running it five times tells you about the model. Did any run bring in new evidence? See Section 2.1.",
    "w02-no-document": "List everything the assistant could see when it answered. Is the policy on your list? See Section 2.2.",
    "w02-no-store-column": "Before you read the AI's view, look for the column that would answer the manager's question.",
    "w02-risk-or-control": "For each example, ask if it causes harm or prevents it. Start with the one that prevents it. Prompt injection is an order hidden in the text an AI reads. A data leak is private data going somewhere it shouldn't.",
    "w02-refund-rollout": "For each option, ask what it would catch if the chatbot gave a wrong refund answer.",
    "w02-dot-temperature": "Imagine an answer that is wrong five times in a row. Does each sentence still hold? See Section 2.1.",
    "w02-reply-cost": "Work out the tokens read and the tokens written separately. Each has its own price per million.",
    "w02-contract-clause": "What made the clause easy to miss? And how would you check the next answer without reading all 60 pages?",
    "w02-explain-failure": "Your manager will ask: why did it happen, and what have you done? Look for the note that answers both."
  }
};
