// Week 4 moves, with the first boss brief. Texas yearly sales trace to core/case-core.js.
// The two pilots are Dana's scenario. The supplier email figures match the Week 1 lab.
module.exports = {
  week: 4,
  design: {
    task: "Last Monday the reporting tool showed a green \"Success\". The report went to 40 managers. One region was missing, and nobody noticed until Wednesday. Design a two-minute check that a new hire can run every Monday before the report goes out. It has to catch a run that looks fine and isn't.",
    fields: {
      user: "Who runs the check, and what do they know on day one?",
      decision: "What makes them send, and what makes them hold?",
      fail: "How would you break a test file on purpose, to see if the check notices?",
      approver: "Who can release a report that is on hold?"
    },
    checks: [
      "My check compares the result with a number known before the run.",
      "It would catch a missing region even when the tool says \"Success\".",
      "A new hire could do it in two minutes without asking me."
    ],
    example: {
      user: "A volunteer at a food bank who prints the delivery list on Saturday morning.",
      decision: "Print it only if the number of families matches the number on Friday's sign-up sheet. If it doesn't, hold the van.",
      fail: "Take one family out of a practice copy. If the volunteer still prints it, the check isn't clear enough.",
      approver: "The Saturday coordinator. They call the missing family before the van leaves."
    }
  },
  say: {
    reader: "Dana Reyes",
    prompt: "Dana asks if your team is ready for the first graded lab. Three of your four tools passed a test with a known answer. Make said \"Success\" but returned 3 rows instead of 4. Tell Dana where you stand in 3 to 5 sentences: what works, what doesn't, how you know, and what you'll do next.",
    checks: [
      "I give the proof for \"ready\", not just the word.",
      "I say what I expected and what I got from the tool that failed.",
      "Dana knows what happens next, who does it and by when."
    ],
    example: "Two of our three printers are ready for the event. Each one printed the 10-badge test sheet with every name right. The third printed 9 badges and showed no error, so we don't trust it yet. I'm testing it again tonight with a new cable. If it misses one more, we'll run the event on two printers and start an hour earlier."
  },
  boss: {
    title: "Boss brief 1: one pilot stays",
    prompt: "Dana can pay for one AI pilot this spring. The other goes off. Pilot 1 drafts 100 supplier emails a day, and a buyer reads each one. Pilot 2 answers about 40 customer refund questions a day. It is the one that made up the 90-day policy, and it now reads the real one. Meet Dana first and ask questions. The facts that matter most aren't on this page. Then write your brief in 5 sentences: which pilot stays, two facts that decide it, what must be tested before it runs, who acts when it's wrong, and what would change your mind.",
    checks: [
      "My first sentence names the pilot that stays.",
      "I used at least one fact that Dana only told me when I asked.",
      "My test has a pass mark that someone else could check.",
      "I named what would make me switch to the other pilot."
    ],
    example: "Keep the scheduling tool in the stores and drop the one that writes job ads. The scheduling tool saves each manager about two hours a week, and they already read every schedule before it's posted. The job ad tool is popular, but nobody has time to check what it promises. Before it runs, test the scheduling tool on one past week where we know who was double-booked, and it must find all three. The store manager fixes any bad shift the same day, and if managers stop reading the schedules, I'd turn it off.",
    client: {
      name: "Dana Reyes",
      role: "VP of Sales, Superstore",
      opening: "Thanks for making time. I can keep one pilot this spring, and I have to tell my CEO which one on Monday. Everyone here has already picked a side. Ask me what you need to know.",
      facts: [
        { id: "goal", ask: ["goal", "success", "why", "matter", "hope", "outcome", "priority"], answer: "I want one win I can prove by summer. A small one with numbers beats a big one I can only describe." },
        { id: "time", ask: ["minutes", "hours", "save", "faster", "supplier", "email", "draft"], answer: "Writing supplier emails by hand took 500 minutes a day across the team. Reading the drafts takes 100. It's dull work, and nobody misses it." },
        { id: "errors", ask: ["wrong", "error", "mistake", "accurate", "accuracy", "test", "tested", "right"], answer: "Six supplier drafts in 100 are wrong, and a buyer catches about five of those. We gave the refund assistant 20 questions we already knew the answers to. It got 17. All three misses were about damaged items." },
        { id: "review", ask: ["review", "check", "checks", "person", "human", "approve", "reads", "staff", "desk"], answer: "Buyers already read every supplier draft. Nobody on the returns desk has time to read refund replies before they go out. I could move someone, but only for an hour a day." },
        { id: "harm", ask: ["worst", "risk", "harm", "happens", "cost of", "damage", "complaint"], answer: "If a supplier email is wrong, we apologize. If a refund reply is wrong, a customer has a promise in writing, and I'll honor it." },
        { id: "sale", ask: ["when", "deadline", "date", "sale", "spring", "busy", "volume"], answer: "The spring sale starts in three weeks. Refund questions usually double after a sale. That's the best argument for the refund assistant, and the best argument against it." },
        { id: "budget", ask: ["budget", "money", "price", "pay", "cost", "afford"], answer: "They cost about the same to run. Price won't settle this one for you." },
        { id: "ceo", ask: ["ceo", "team", "opinion", "prefer", "favorite", "side", "people"], answer: "My CEO likes the refund assistant, because customers can see it. My buyers like the email tool, because it gave them their afternoons back. Neither of those is a reason yet." }
      ],
      pushback: [
        "Someone will tell me the other pilot is easier to fix. Why isn't that enough?",
        "You say it will be tested. What score would make you say no?",
        "Suppose the person who checks it calls in sick during the sale. What happens that day?"
      ],
      closing: "Good. Send me the five sentences. I'll read them on Monday before I walk into my CEO's office, so put the answer first."
    }
  },
  stretch: {
    problem: "New hires at Superstore lose most of their first two days to logins, access requests and setup errors. By the time everything works, they've forgotten why they were excited to start. Dana wants the first two days back.",
    limit: "No new budget, and the IT team can't take on any extra work.",
    sample: "Build a simple onboarding checklist with links, screenshots and common error messages. Send it before the first day so new hires can start early. Pair each person with a buddy who can answer questions, and update the checklist every month.",
    technique: {
      name: "Take something away",
      how: "Remove one step from the way it works today. Then say what does its job.",
      example: "A clinic took out the sign-in desk. Patients now check in by text from the parking lot."
    }
  },
  story: {
    act: 1,
    title: "One column left",
    text: "The whiteboard is nearly empty. Two names are left, and there is room under Keep for one. On one side is a quiet tool that drafts supplier emails. Nobody outside the building has ever heard of it. On the other is the refund assistant, repaired, famous and slightly feared. Dana has a meeting with her CEO on Monday. \"I've been given a lot of opinions this week,\" she says, and slides a chair toward you. \"I'd like a reason.\" Then she takes the cap off the marker and waits."
  },
  moment: {
    type: "vote",
    title: "Three answers, no names",
    minutes: 20,
    steps: [
      "Show the question and the four Texas sales figures. Everyone writes their own one-sentence answer first. (4 min)",
      "Show replies A, B and C with no source named. Vote for the one you'd send to Dana. One vote each. (3 min)",
      "Before the count, check it: every number in all three replies is correct. Find a different way to tell them apart. (5 min)",
      "Close the vote and show the result once. Open the notes on each reply. (4 min)",
      "Agree as a class on two questions you'd ask of any AI tool before you rely on it. Keep them for the boss brief. (4 min)"
    ],
    online: "Open for 5 days. Write your own answer, then vote. The notes on each reply open when the vote closes. Post nothing with your name on it. If your section has no class this week, everyone uses this version.",
    backup: "Print the three replies on colored paper. Students hold up the color they'd send. Count twice: before and after the notes are read aloud.",
    data: {
      title: "Which answer would you send to Dana?",
      prompt: "Dana asked: \"Is Texas growing?\" All three replies used the same figures.\n\nTexas sales by year\n2014: $50,625\n2015: $34,456\n2016: $41,687\n2017: $43,422",
      options: [
        {
          id: "a",
          text: "\"Yes! Texas sales are up 26% since 2015, with two straight years of growth. The momentum is clear, and Texas is well placed for a strong year ahead.\"",
          reveal: "The 26% is correct. It starts the clock in 2015, the worst year, and never mentions 2014. A true number can still mislead."
        },
        {
          id: "b",
          text: "\"Partly. Sales have risen two years in a row, from $34,456 to $43,422. They are still 14% below 2014, when Texas sold $50,625. I'd find out what happened in 2015 before calling it growth.\"",
          reveal: "It uses all four years, answers the question and says what to look into next. It is also the least exciting of the three."
        },
        {
          id: "c",
          text: "\"There isn't enough evidence to say if Texas is growing. A full answer would need customer numbers, market size and competitor sales.\"",
          reveal: "Careful, honest and not much use. The table does answer Dana's question. A tool that hides behind \"not enough evidence\" can fail you too."
        }
      ],
      debrief: "No reply made up a number, so \"is it accurate?\" wasn't enough to choose. Ask two more questions. What did it leave out? Did it answer what was asked? You didn't know where each reply came from, so you had to judge the work and not the brand.",
      label: "Replies written by staff for practice. They don't come from any named AI model. Texas figures come from the course dataset."
    }
  },
  matched: null,
  hints: {
    "w04-setup-order": "Ask what each step needs before it can work. Which account do the others depend on?",
    "w04-prove-ready": "For each one, ask what the tool actually did with data you could check. Section 4.3 explains a known-answer test.",
    "w04-shared-laptop": "Treat the key like a password on a computer that other people use. See Section 4.1.",
    "w04-next-step": "Read each message word by word. What does it say is wrong: the key, the limit, who can see it, or the computer?",
    "w04-card-request": "What does this course say about paying for tools? Then ask who can tell you if you're on the right page.",
    "w04-ask-for-help": "Read each message as the helper. Could you start fixing the problem without writing back?",
    "w04-dot-leaked-key": "Picture a stranger who already copied the key. Does each sentence still hold? See Section 4.1.",
    "w04-first-run": "Work out how many steps each plan would use, then compare it with the monthly limit. What do you need to learn from the first run?"
  }
};
