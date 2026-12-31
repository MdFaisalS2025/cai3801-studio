// Week 5: Descriptive Analytics. The fields are explained in content/index.js.
module.exports = {
  week: 5,
  topic: "Descriptive Analytics",
  lesson: {
    comps: ["critical", "design", "communication", "creativity", "descriptive", "story", "prompt"],
    ag: [],
    read: { id: "4a", n: "5.1", t: "Reconcile Before You Chart", more: ["4c", "6a", "6b", "6c"] },
    build: "Lab 3: Tableau to Make, then audit the AI summary",
    reflect: "Describe a time a total fooled you.",
    due: "Feb 14",
  },
  mission: {
msg: "Before anyone charts anything for me, I want proof the numbers are right. Use your state.",
    task: "Lab 3: send Tableau results to Make, then audit every number in the AI summary.",
    steps: [
      "Open the Superstore data in Tableau and filter to your state (from the first letter of your last name).",
      "Compare the row count and SUM(Sales) with your crosstab export. Look for blanks and wrong data types. If the totals differ, find the subtotal rows.",
      "Pick one KPI a VP would act on. Chart its trend and one exception.",
      "Put the crosstab in a Google Sheet. In Make, send the rows to the AI and ask for a three-bullet summary. Reading 10.3 shows each module.",
      "Check every number in the summary against Tableau. Fix any that don't match.",
      "Write one rule that would catch a wrong total next time, and show it catching a copy with one row duplicated.",
      "Submit the link, your control total, the corrected summary, your rule, and a caption telling me what the exception means.",
    ],
  },
  value: {
    who: "Dana, who acts on one number a week",
    number: "The one number you choose to watch",
    cost: "Two minutes to check each export",
    risk: "A doubled total that looks like growth",
  },
  focus: ["descriptive", "story"],
  topicRow: "The row count and total match Tableau, and the KPI is worked out correctly.",
  skills: {
    critical: "Reconcile the two totals and check every number in the AI summary.",
    design: "Choose one KPI a VP would act on, and write a rule that catches a wrong total.",
    communication: "Write a caption that gives the number, the comparison and what it means.",
    creativity: "Propose a KPI or view the AI didn't offer, and say why you kept or rejected it.",
  },
  rubric: ["critical", "design", "communication", "creativity"],
  requiredMoves: ["judge", "design", "say", "stretch"],
  creative: "w05-creative",
};
