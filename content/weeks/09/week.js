// Week 9: Prescriptive Analytics. The fields are explained in content/index.js.
module.exports = {
  week: 9,
  topic: "Prescriptive Analytics",
  lesson: {
    comps: ["critical", "design", "communication", "creativity", "prescriptive", "diagnostic", "prompt"],
    ag: [],
    read: { id: "5b", n: "9.1", t: "What-If: The Discount Cap", more: ["5c"] },
    build: "Lab 7: a campaign memo and a discount cap",
    reflect: "Which assumption worries you most?",
    due: "Mar 14",
  },
  mission: {
msg: "Marketing wants to repeat its email offer, and discounts are losing money in your state. Tell me what to do about both.",
    task: "Lab 7: write a campaign memo that uses the control group, then recommend a discount cap.",
    steps: [
      "Use the campaign table in this week's practice set. Work out both conversion rates and the orders the offer added.",
      "Compare the added profit with the $2,000 cost. Say what would have happened without the offer.",
      "Check the test: were the groups picked at random, and are they the same size?",
      "Now the cap: build the Discount Cap what-if from the lab sheet and find the two products that lose the most profit to discounts.",
      "Set the cap to 80%, so nothing changes. Adjusted profit must equal the original profit. If it doesn't, fix the formula first.",
      "For each product, find the highest cap on the policy's list (10, 20, 30, 40, 45, 60 or 80%) where its profit is above zero. If a product already makes money, say so. It needs no cap.",
      "Name the assumption behind the what-if. Plan a pilot with a comparison group and a result that would make you stop.",
      "Submit the workbook link and a one-page memo: a clear decision on the offer and on the caps, the numbers behind each, and what you still don't know.",
    ],
  },
  value: {
    who: "The stores that lose money on discounts",
    number: "Profit on the two worst products",
    cost: "The $2,000 campaign, and any customers who leave",
    risk: "Customers may buy less at the higher price",
  },
  focus: ["prescriptive", "diagnostic"],
  topicRow: "With no change in the cap, the what-if gives back the original profit.",
  skills: {
    critical: "Check how the groups were assigned, and count only what the campaign added.",
    design: "Compare the choices, and plan a pilot with a result that would make you stop.",
    communication: "Give Dana a clear decision on the offer and the caps, with the numbers behind it.",
    creativity: "Offer Dana an option beyond the AI's first answer for the campaign or a cap, and say why you kept or rejected it.",
  },
  rubric: ["critical", "design", "communication", "creativity"],
  requiredMoves: ["judge", "design", "say", "stretch"],
  creative: "w09-creative",
};
