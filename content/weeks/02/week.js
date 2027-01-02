// Week 2: How Generative AI Works. The fields are explained in content/index.js.
module.exports = {
  week: 2,
  topic: "How Generative AI Works",
  lesson: {
    comps: ["critical", "design", "communication", "creativity", "genai", "llm", "context", "prompt"],
    ag: [],
    read: { id: "2a", n: "2.1", t: "Tokens, Context and Temperature", more: ["2b", "2c"] },
    build: "Lab 1: find out why the assistant made up a policy",
    reflect: "When would a company not want an LLM in the loop?",
    due: "Jan 24",
  },
  mission: {
msg: "Our assistant told a customer we give refunds within 90 days. We don't. Before I switch it back on, tell me why it said that.",
    task: "Lab 1: compare two replies, find the invented claim, and explain why the model wrote it.",
    steps: [
      "The customer asked: \"Can I return a lamp I bought 45 days ago?\" Our policy says: \"Returns are accepted within 30 days with a receipt.\" The assistant that wrote Reply 1 was never given it.",
      "Reply 1: \"Yes! We accept returns within 90 days, so you're all set.\" Reply 2: \"Our policy allows returns within 30 days, so a 45-day return isn't covered. A manager can review exceptions.\"",
      "Mark every claim in both replies as supported, unsupported or contradicted by the source. One claim in Reply 2 isn't in the source either. Find it.",
      "The instructions said: \"Be friendly and always help the customer.\" Which words made the invented answer more likely?",
      "Each reply reads 1,500 tokens and writes 100. At $0.80 and $3.20 per million, what would 10,000 replies a month cost?",
      "Set two limits: what the assistant may read, and what it must say when the policy doesn't answer.",
      "Name one group of customers this assistant might treat unfairly, and how you'd check.",
      "Submit your marked claims, the cost, your two limits, and three sentences telling me what went wrong.",
    ],
  },
  value: {
    who: "Customers, and the clerk who fixes mistakes",
    number: "Wrong answers per 100 replies",
    cost: "A clerk's time to check replies",
    risk: "A promise in writing that Dana has to honor",
  },
  focus: ["llm", "genai"],
  topicRow: "Works out the token cost correctly and says why the model filled the gap.",
  skills: {
    critical: "Mark each claim as supported, unsupported or contradicted by the source, and find the invented one.",
    design: "Set limits on what the assistant may read and what it says when the source runs out.",
    communication: "Explain the failure to Dana in three sentences, without jargon.",
    creativity: "Offer a fix beyond the AI's first suggestion, and say why you kept or rejected it.",
  },
  rubric: ["critical", "design", "communication", "creativity"],
  requiredMoves: ["judge", "design", "say", "stretch"],
  creative: "w02-creative",
};
