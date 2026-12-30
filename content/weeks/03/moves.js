// Week 3 moves. Ohio product figures trace to core/case-core.js. The region table is the Week 3 lab's practice table.
module.exports = {
  week: 3,
  design: {
    task: "Every Friday at 4:45 pm, tired sales reps paste a table into a chatbot and ask for a Monday product note. Dana wants one shared prompt for all of them. The tables they paste are messy. One had a Total row. One had a blank where a profit figure should be. One had a customer's home address in it. Design the shared prompt before you write a word of it.",
    fields: {
      user: "Who pastes it, and what state are they in when they do?",
      decision: "What will the Monday reader decide from the note?",
      fail: "Which messy table would you use to try to break it?",
      approver: "Who may change the shared prompt, and who reads the note before it goes out?"
    },
    checks: [
      "My card deals with at least one of the three messy tables.",
      "It says what the rep must take out before pasting.",
      "My test has a right answer I'd know before I run it."
    ],
    example: {
      user: "A club treasurer, the night before a meeting, pasting a list of 60 expenses.",
      decision: "Which one expense the club should talk about tomorrow. The prompt asks for that single item and the reason.",
      fail: "Paste a list where the same pizza order appears twice. It should flag the repeat, not add both.",
      approver: "The club president reads the note first. Only the treasurer edits the prompt, and keeps the old version."
    }
  },
  say: {
    reader: "Dana Reyes",
    prompt: "A rep's AI summary said: \"Total sales are $22,500, up 12% on last quarter.\" Dana forwarded it to her CEO ten minutes ago. You check the table. It has five regions that add up to $21,000, and no figures for last quarter at all. Write to Dana in 3 to 5 sentences. Say what is wrong, what she should send now, and the one line you'd add to the reps' prompt so it doesn't happen again.",
    checks: [
      "The correct total is in my first two sentences.",
      "I treat the wrong total and the invented growth as two different problems.",
      "I wrote the exact line to add to the prompt, ready to paste."
    ],
    example: "Please don't send the caption that says Furniture is unprofitable. The table shows $18,854 in profit on $741,718 of sales, so Furniture earns about 2.5 cents per dollar. That is thin, but it isn't a loss. You could send: \"Furniture earns 2.5 cents per dollar of sales.\" I've added a line to the prompt: \"Show the profit figure next to any claim about profit.\""
  },
  boss: null,
  stretch: {
    problem: "Good prompts disappear at Superstore. A rep writes one that works, uses it twice, and loses it in a chat window. The next rep starts from nothing. Dana wants good prompts to spread by themselves.",
    limit: "No new app and no training session.",
    sample: "Create a shared document where reps save their best prompts, sorted by task. Ask each team lead to add one a week and mark the most useful ones with a star. Mention the top prompt in the Friday email so people remember to look.",
    technique: {
      name: "Change the reader",
      how: "Rewrite one idea for a store manager who has 20 seconds. Keep only what survives.",
      example: "A gym cut its one-page safety guide to one line on each machine: \"Stop if it clicks.\""
    }
  },
  story: {
    act: 1,
    title: "Friday, 4:45 pm",
    text: "Dana lets you watch a rep write the Monday note. It takes them nine seconds. They paste a table, type \"what's our best product?\", copy the answer and reach for their coat. The answer says Phones. It sounds great. You look at the table again and see the profit column nobody asked about. \"Is that wrong?\" the rep asks. It isn't, exactly. The rep asked for \"best\" and got one meaning of it. Dana has been standing in the doorway. \"So who picked that meaning?\" she says. Nobody has an answer."
  },
  moment: {
    type: "vote",
    title: "Prompt battle",
    minutes: 25,
    steps: [
      "Before class: finish at least five runs in the Week 3 prompt repair lab. You need your own feel for what helps.",
      "Show the table and the job. Give the class one minute to answer it themselves. (3 min)",
      "Show the choices. Each one hides its other half: a prompt without its reply, or a reply without its prompt. Everyone votes on their own. (4 min)",
      "Small groups defend their pick. They may use only what's on the screen, since nobody has seen the hidden half yet. (5 min)",
      "Press Vote again. Everyone votes a second time, and the first vote is kept. Then close it, reveal the hidden halves one at a time, and compare the two votes. (6 min)",
      "Each pair changes one thing in the prompt they liked best, and reads the new line aloud. (7 min)"
    ],
    online: "Open for 5 days. Read the choices and vote once. Then change one line in a prompt of your own and say in a sentence what you expect it to fix. The results and the hidden halves show when voting closes.",
    backup: "Tape the choices to the walls. Students vote by standing next to one. Count, let them talk, then let people move and count again. Read the hidden halves aloud last.",
    data: {
      title: "Which prompt would you hand to every rep?",
      prompt: "The job: tell the Ohio manager which product to push on Monday.\n\nOhio, 2014 to 2017\nPhones: sales $14,635, profit −$2,779\nChairs: sales $9,864, profit −$637\nMachines: sales $8,978, profit −$11,378\nAccessories: sales $8,223, profit $1,453\nPaper: sales $2,146, profit $744",
      options: [
        {
          id: "a",
          text: "\"You are a world-class retail analyst with 20 years of experience. Think deeply and carefully. Study the table and write an insightful, professional recommendation about which products deserve our focus.\"",
          reveal: "\"Ohio shows a dynamic mix with several exciting opportunities. Phones and Chairs are clear leaders and deserve focus, while Machines offer strong potential.\" It sounds expensive. It recommends three products that lose money, because nothing in the prompt says what \"deserve\" means."
        },
        {
          id: "b",
          text: "\"For our Ohio manager, using only the table below, name the best-selling product and give the reason in two sentences. If a number is missing, say so.\"",
          reveal: "\"Phones are the best-selling product, with $14,635 in sales. That is about 48% more than Chairs, the next highest.\" Every word is true and every instruction was followed. The manager would still push a product that lost $2,779."
        },
        {
          id: "c",
          text: "\"ohio table below. which product makes us the most after costs? use the profit column. 2 sentences, its for the manager. warn me if something sells a lot but loses money\"",
          reveal: "\"Push Accessories, which made $1,453 on $8,223 of sales. Phones sell the most but lost $2,779, so look at their price before you promote them.\" The messiest prompt gave the most useful note. It said what \"best\" means and asked for a warning."
        }
      ],
      debrief: "Prompt B has a reader, a source, a format and a rule. It fails because it asks the wrong question very well. Prompt C has typos, but it defines the word that matters. Phones are the top seller in all five course states we checked. In Ohio and Pennsylvania they lose money.",
      label: "Prompts and replies written by staff for practice. Ohio figures come from the course dataset."
    }
  },
  matched: null,
  hints: {
    "w03-standing-rules": "The rule applies to every request, not just this one. Which place is read every time? See Section 3.1.",
    "w03-prompt-parts": "Read each example and ask which question it answers: what, for whom, from what, in what shape, or with what limit?",
    "w03-keep-out": "For each one, ask what would happen if a stranger could read it. Who could be hurt?",
    "w03-one-change": "If the answer gets better after your change, you want to know what caused it. Section 3.3 covers testing a revision.",
    "w03-invented-numbers": "Imagine the AI follows each part exactly. Which part would put something untrue in front of the VP?",
    "w03-dot-polite": "For each sentence, ask what the model would know after it that it didn't know before.",
    "w03-wrong-row": "The row number let you find one mistake. What does that tell you about the figures you haven't opened yet?",
    "w03-test-before-use": "Your prompt has only met a clean table so far. What will the reps' tables look like on a bad day? See Section 3.3.",
    "w03-total-row": "Count the departments yourself, then add their budgets. Do both numbers match the reply?",
    "w03-note-to-reps": "Picture a rep with ten minutes and a table that has a gap in it. Which note tells them what to do?"
  }
};
