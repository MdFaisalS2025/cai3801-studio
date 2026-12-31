// Week 10: the class plan, for instructors and TAs. It never reaches a student's page.
module.exports = {
  week: 10,
  short: [
    "Read the deal. The seller's cost stays hidden. (2 min)",
    "Brief the agent. (5 min)",
    "Run it against the house agents and read the worst log. (5 min)",
    "Change one setting and run it again. (4 min)",
    "Ask how an agent could know when to walk away. (4 min)"
  ],
  build: [
    {
      step: "Draw the steps and mark who decides.",
      q: "The path is the same every Monday. Do you need an agent?",
      o: [
        "Yes",
        "No, a workflow does it"
      ],
      a: 1,
      usual: "Yes, because the AI writes the text. Writing one step doesn't make it an agent.",
      done: "Every step has a rule or a person next to it."
    },
    {
      step: "Stage one: draft and save. Stop if a total is missing.",
      q: "Ohio's total is missing. What should the run do?",
      o: [
        "Stop and say what's missing",
        "Send it with a blank",
        "Use last week's number"
      ],
      a: 0,
      usual: "Send it with a blank. Someone will read the blank as zero.",
      done: "The run stops on purpose, and the message names the missing total."
    },
    {
      step: "Record the approval.",
      q: "The manager approved the draft. Then someone changed a number. Is it still approved?",
      o: [
        "Yes",
        "No"
      ],
      a: 1,
      usual: "Yes. The approval was for the draft they read.",
      done: "The record has a name, a time and a draft number."
    },
    {
      step: "Stage two: check again, then send.",
      q: "The send step timed out. What do you do first?",
      o: [
        "Send it again",
        "Check whether it already went out"
      ],
      a: 1,
      usual: "Send it again. The customer may get it twice.",
      done: "A second run doesn't send a second copy."
    }
  ],
  launch: "Start Lab 8. Each student gets stage one to stop on a missing total and shows a TA the message.",
  errors: [
    {
      see: "The scenario \"doesn't run\".",
      reply: "Make runs only when you press Run once or turn the schedule on. Try Run once and send me what the first red module says."
    },
    {
      see: "Stage two sends without approval.",
      reply: "Add a filter before the send step that lets through only drafts marked approved. Then test it with one that isn't."
    },
    {
      see: "The hold message is an error code.",
      reply: "Write it for someone who has never seen Make: what stopped, why, who decides and when."
    }
  ]
};
