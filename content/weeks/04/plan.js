// Week 4: the class plan, for instructors and TAs. It never reaches a student's page.
module.exports = {
  week: 4,
  online: true,
  short: [
    "Write your own one-sentence answer first. (4 min)",
    "Vote for one reply. (3 min)",
    "Read the notes when the vote closes, and write two questions you'd ask of any AI tool. (8 min)"
  ],
  build: [
    {
      step: "Tableau: open the course dataset.",
      q: "How do you know the file loaded in full?",
      o: [
        "It opened with no error",
        "It looks the same as the video",
        "It shows 9,993 rows and total sales of $2,297,201"
      ],
      a: 2,
      usual: "It opened with no error. A file can open with rows missing.",
      done: "The student wrote down both numbers."
    },
    {
      step: "Make: read one sample row and run it once.",
      q: "Make says \"Success\". Is it ready?",
      o: [
        "Yes",
        "Only if the row that came back is the row you sent"
      ],
      a: 1,
      usual: "Yes. A run can succeed and return the wrong thing.",
      done: "The table shows what was sent and what came back."
    },
    {
      step: "AI key: ask one question with a known answer.",
      q: "Which part of the key goes in the table?",
      o: [
        "All of it",
        "The last four characters",
        "None of it"
      ],
      a: 1,
      usual: "All of it, in a screenshot.",
      done: "A reply is recorded, and no screenshot shows the key."
    }
  ],
  launch: "There is no class this week. TAs hold online help hours and read the readiness tables as they arrive. Anyone with a tool that isn't ready gets a reply before Week 5.",
  errors: [
    {
      see: "A screenshot shows the full key.",
      reply: "Your key is visible, so please delete it now and make a new one. Then send the table again with only the last four characters."
    },
    {
      see: "Writes \"it works\" with no result.",
      reply: "What did you ask it to do, and what came back? Add both and you're done."
    },
    {
      see: "Asks for help with \"Make isn't working\".",
      reply: "Send me three things: the exact message, the step you were on and what you already tried."
    }
  ]
};
