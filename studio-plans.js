/* Staff: the class plan for each week, ready to print, and which weeks are ready. The plans hold answers, so student-page.js
   takes PLANS out of a student's page. Uses addView (studio.src.html) and MOMENTS. */
(function(){
const live=!!window.CLS;if(live&&CLS.role==="student")return;
const P={week:0},L=(i)=>"ABCDEF"[i],F=live?CLS.features:{gradebook:"canvas"};
const momentOf=w=>MOMENTS.resolveMoment(w,MOVES[w]||null);
const val=(w,k)=>((MISSIONS[w]||{}).value||{})[k]||"";
/* what each week must have before class. The build stops when a public part is missing, so only the private files can be. */
function readyRow(w){const g=live?(CLS.boot.bankGaps||[]).find(x=>x.week===w):null;return {w,missing:g?g.missing||g.parts||[]:[]};}
function planHTML(w){const p=PLANS[w],m=momentOf(w),l=LV(w);if(!p)return "<p>There is no plan for this week yet.</p>";
  const opening=w===1?"No opening check this week.":w>=5?"Five questions in Canvas, closed notes, in the first 10 minutes. The questions and the key are in the private files.":"The first questions of the week are in Canvas.";
  const t=p.online?[["Before the week starts","Send the announcement and open the tool pages."],["During the week","Hold online help hours. The three setup steps are below."]]:[["0 to 10","Opening check"],["10 to 30",m.title],["30 to 60","Guided build"],["60 to 75","Lab launch"]];
  return `<h3>Week ${w}: ${esc(l.t)}</h3>
   <dl class="plv"><div><dt>Who gains</dt><dd>${esc(val(w,"who"))}</dd></div><div><dt>The number</dt><dd>${esc(val(w,"number"))}</dd></div><div><dt>Cost</dt><dd>${esc(val(w,"cost"))}</dd></div><div><dt>Risk</dt><dd>${esc(val(w,"risk"))}</dd></div></dl>
   <h4>${p.online?"This week is online":"The 75 minutes"}</h4><table class="t plt"><tbody>${t.map(([a,b])=>`<tr><th scope="row">${esc(a)}</th><td>${esc(b)}</td></tr>`).join("")}</tbody></table>
   ${p.online?"":`<h4>Opening check, 10 minutes</h4><p>${opening}</p>`}
   <h4>${esc(m.title)}${p.online?"":", 20 minutes"}</h4><ol>${p.short.map(x=>`<li>${esc(x)}</li>`).join("")}</ol>${m.online?`<p class="small"><b>Online section:</b> ${esc(m.online)}</p>`:""}${(MOVES[w].moment||{}).backup?`<p class="small"><b>If the tool fails:</b> ${esc(MOVES[w].moment.backup)}</p>`:""}
   <h4>${p.online?"The setup steps":"Guided build, 30 minutes"}</h4><p class="small soft">Ask the question before you show the step. Let everyone answer, then go on.</p>
   <ol class="plb">${p.build.map(b=>`<li><b>${esc(b.step)}</b><p>${esc(b.q)}</p><ul>${b.o.map((o,i)=>`<li>${L(i)}. ${esc(o)}</li>`).join("")}</ul><p><b>Answer: ${L(b.a)}.</b> <b>What many will say:</b> ${esc(b.usual)}</p><p><b>Done looks like:</b> ${esc(b.done)}</p></li>`).join("")}</ol>
   <h4>${p.online?"Help hours":"Lab launch, 15 minutes"}</h4><p>${esc(p.launch)}</p>
   <h4>Common problems in this lab</h4><p class="small soft">Suggested replies for a TA. Change the words so they fit the student's own work.</p><dl class="ple">${p.errors.map(e=>`<div><dt>${esc(e.see)}</dt><dd>${esc(e.reply)}</dd></div>`).join("")}</dl>`;}
function readyHTML(){const R=Array.from({length:14},(_,i)=>readyRow(i+1)),bad=R.filter(r=>r.missing.length),fac=live?CLS.role==="faculty":ST.persona==="faculty";if(!fac)return "";
  return `<section class="card plno" aria-labelledby="plR"><h3 id="plR">Which weeks are ready</h3><p class="small soft">The public parts of all 14 weeks are checked each time the course is built. The private questions are separate files, so they are checked here.</p>${!live?"<p>In a class, this lists the private files that each week still needs.</p>":F.serverMarking===false?"<p>This class doesn't mark answers on the server, so it uses no private files.</p>":bad.length?`<ul>${bad.map(r=>`<li><b>Week ${r.w}</b> still needs: ${esc(r.missing.map(x=>typeof x==="string"?x:x.name||x.id).join(", "))}</li>`).join("")}</ul><div class="row"><button class="btn sm alt" data-go='{"view":"moments"}'>Add private files</button></div>`:"<p><b>All 14 weeks are ready.</b></p>"}</section>`;}
addView({id:"plans",title:"Class plans",icon:"lessons",roles:live?[CLS.role]:["ta","faculty"],before:"cohort",
  html(){const w=P.week||(P.week=NOW);return `<div class="page pl"><h2>Class plans</h2><p class="soft lede">What to teach each week, on two printed pages. It has the answers, so don't share it with students.</p>
   <div class="row plno"><label class="small">Week <select data-plweek>${Array.from({length:14},(_,i)=>`<option value="${i+1}" ${i+1===w?"selected":""}>${i+1}</option>`).join("")}</select></label><button class="btn sm" data-plprint>Print this plan</button></div>
   <section class="card" id="plan">${planHTML(w)}</section>${readyHTML()}</div>`;},
  bind(v){const s=v.querySelector("[data-plweek]");if(!s)return;s.onchange=()=>{P.week=+s.value;render();const n=q2("[data-plweek]");if(n)n.focus();};v.querySelector("[data-plprint]").onclick=()=>window.print();}});
const q2=s=>document.querySelector(s);
document.head.appendChild(Object.assign(document.createElement("style"),{textContent:`
.pl #plan{display:flex;flex-direction:column;gap:10px;max-width:820px}.pl #plan h4{margin-top:14px;font-size:18px}.pl #plan ol,.pl #plan ul{padding-left:24px;display:flex;flex-direction:column;gap:6px}.plb>li{border-top:1.5px dashed var(--line);padding:10px 0}.pl #plan .plb ul{list-style:none;padding-left:0;flex-direction:row;flex-wrap:wrap;gap:4px 28px}.pl .plno label{display:flex;align-items:center;gap:10px}.plb p{margin:6px 0}
.plv{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 24px;margin:0}.plv dt,.ple dt{font-weight:700}.plv dd,.ple dd{margin:0}.ple{margin:0;display:flex;flex-direction:column;gap:12px}.plt th{text-align:left;width:9em}@media (max-width:640px){.plv{grid-template-columns:minmax(0,1fr)}}
@media print{body:has(.page.pl) :is(.app,.main,#view,.page,.card){display:block!important;margin:0!important;padding:0!important;border:0!important;max-width:none!important;height:auto!important;overflow:visible!important;background:#fff!important;color:#000!important}body:has(.page.pl) :is(#side,#bar,.phonebar,.plno,.page.pl>h2,.page.pl>.lede,.stalebar,.toast){display:none!important}#plan :is(p,li,dt,dd,td,th){font-size:11.5px!important;line-height:1.35!important}.pl #plan h3{font-size:17px}.pl #plan h4{font-size:13.5px;margin:9px 0 2px}.pl #plan :is(ol,ul){gap:2px}.pl #plan p{margin:2px 0}.plb>li{padding:4px 0}.ple{gap:4px}.plv{gap:3px 24px}.plt :is(td,th){padding:2px 8px!important}.plb>li,.ple>div{break-inside:avoid}}`}));
})();
