// Repair one skill, the value ledger and the class plans, as pages. The demo and a class use the same rules.
const { test } = require("node:test"), assert = require("node:assert/strict");
const { open, boot } = require("./studio-page.js"), { WEEKS } = require("../content/index.js");
const doJudge = (w) => `(()=>{const o=MVS.API.week.bind(MVS.API);MVS.API.week=x=>{const d=o(x);if(x===${w}){d.moves.judge.done=true;d.moves.say.done=true;}return d;};})()`;

test("the demo: Dana's value line, a repair with two tries, a rule, and the recheck a week later", async () => {
  const p = open({ persona: "student" }); await p.settle(); p.run(doJudge(7)); p.run('go("week",{week:7})'); await p.settle();
  assert.match(p.$(".impm").textContent, /Who gains.*What could go wrong/s);
  const it = WEEKS[6].repairs.find((x) => x.comp === "design"), skill = p.$('[name="impskill"][value="design"]'); skill.click(); await p.settle();
  assert.match(p.$("#impweek").textContent, new RegExp(it.q.slice(0, 20)));
  p.$("[data-impform]").dispatchEvent(p.run('new Event("submit",{bubbles:true,cancelable:true})')); assert.match(p.$("#impErr").textContent, /Choose an answer/);
  const pick = async (i) => { p.$$('[name="imppick"]')[i].click(); p.$('[data-impform^="pick"]').dispatchEvent(p.run('new Event("submit",{bubbles:true,cancelable:true})')); await p.settle(); };
  await pick((it.a + 1) % 4); assert.match(p.$("#impTry").textContent, /one more try/); assert.ok(!p.$("#impweek").textContent.includes(it.w));
  await pick(it.a); assert.ok(p.$("#impDone").textContent.includes(it.w));
  p.type("#imp-rule", "Compare <b>like</b> with like, same months"); p.$('[data-impform^="rule"]').dispatchEvent(p.run('new Event("submit",{bubbles:true,cancelable:true})')); await p.settle();
  assert.match(p.$("#impweek").textContent, /Compare <b>like<\/b> with like/); assert.match(p.$("#impweek").textContent, /Your recheck/);
  assert.match(p.run(`improveMark(8,IMPROVE.recheckOf("design",LSETS[8]).itemId)`), /Your recheck.*&lt;b&gt;like/s); assert.equal(p.run('improveMark(8,"w08-other")'), "");
  p.run('go("progress")'); await p.settle(); assert.match(p.$("#impprog").textContent, /Week 7: critical design/);
});

test("the ledger: a missing part is named, a row is kept, and the business case holds every row as text", async () => {
  const p = open({ persona: "student" }); await p.settle(); p.run(doJudge(7)); p.run('go("week",{week:7})'); await p.settle();
  const send = async () => { p.$('[data-impform^="led"]').dispatchEvent(p.run('new Event("submit",{bubbles:true,cancelable:true})')); await p.settle(); };
  p.type("#imp-who", "Ohio store managers"); await send(); assert.match(p.$('[data-impform^="led"] #impErr').textContent, /at least two words/);
  for (const [k, v] of [["number", "Margin up 2 points"], ["cost", "Two days"], ["risk", "Fewer <i>sales</i>"]]) p.type("#imp-" + k, v);
  await send(); assert.match(p.$('[data-impform^="led"] #impErr').textContent, /how sure/); p.$('[name="impsure"][value="some"]').click(); await send();
  assert.match(p.$("#impweek").textContent, /Your value ledger.*Fewer <i>sales<\/i>.*Some evidence/s);
  const html = p.run(`EVD.caseFile({name:"Maya",course:"CAI 3801",term:"Spring",date:"May 1",rows:[{week:6,topic:"A",who:"a",number:"b",cost:"c",risk:"<script>",sureText:"x"},{week:14,topic:"B",who:"Dana",number:"n",cost:"c",risk:"r",sureText:"Tested it"}]})`);
  assert.match(html, /Week 14: B/); assert.match(html, /How I got here/); assert.ok(!html.includes("<script>"));
});

test("class plans: staff open all 14 with the answers, and which weeks still need private files", async () => {
  const b = boot("faculty"); b.class.features = { serverMarking: true, gradebook: "canvas" }; b.bankGaps = [{ week: 7, missing: ["the errors to find"] }];
  const p = open({ boot: b, persona: "faculty" }); await p.settle();
  for (const k of WEEKS) { p.run(`go("plans");`); const s = p.$("[data-plweek]"); s.value = String(k.week); s.onchange(); await p.settle(); const t = p.$("#plan").textContent; for (const x of [...k.plan.short, k.plan.build[0].q, k.plan.build[2].done, k.plan.launch, k.plan.errors[1].reply, k.value.risk]) assert.ok(t.includes(x), `week ${k.week}: ${x}`); }
  assert.match(p.$(".plno[aria-labelledby]").textContent, /Week 7 still needs: the errors to find/);
});
