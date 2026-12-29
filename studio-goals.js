/* The weekly goal, the extra review case, "Caught it" marks, the two-question check-in and asking the TA for help.
   Runs after studio-progress.js. Uses addSlot (studio.src.html), CLS (studio-server.js) and MVS (studio-moves.js).
   The figures come from the server in steps of 10. Nothing here knows an exact number or anyone's name. */
const GOALS=(()=>{
const WHO={group:"Your TA group",course:"The whole course"};
/* one sentence that says everything the picture shows */
const sentence=f=>`${WHO[f.who]}: ${f.label} finished this week.${f.met?" Goal met.":""}`;
const goalLabel=t=>t>=90?"90% or more":t+"%";
/* the open demo works its marks out from the saved answers and the sample history, by the server's rule */
function demoMarks(weeks,sampleAi,from){const out=[];for(const d of weeks)if(d.week>=from)for(const v of d.items){const tries=v.attempts.filter(a=>a.stage!=="before"),last=tries[tries.length-1];let how=null;
  if(v.item.k==="call"){if(last&&v.reveal)how=last.correct?(v.reveal.ai.pick===v.reveal.a?"kept":"overruled"):null;else if(!last)how={caught:"overruled",trusted:"kept"}[sampleAi[v.id]]||null;}
  else if(v.item.k==="spot"&&v.done&&tries[0]&&tries[0].correct)how="found";
  if(how)out.push({itemId:v.id,week:d.week,how,q:v.item.q||v.item.case});}return out;}
return {WHO,sentence,goalLabel,demoMarks};
})();

(function(){
const live=!!window.CLS;if(live&&CLS.role!=="student")return;
const F=live?CLS.features:{serverMarking:true,groupGoal:true,courseGoal:true,groups:true,caughtItWeek:6};
if(!F.serverMarking&&!F.groups)return;
const D={goal:null,marks:null,pulse:{},at:{}};
const q=s=>document.querySelector(s);
/* one quiet read: these cards are extras, so a lost connection hides them instead of raising a message */
async function read(path){try{const r=await fetch("/api/c"+path,{headers:{"x-cai-csrf":"1"}});return r.ok?await r.json():null;}catch(e){return null;}}
function need(key,path,then){if(D.at[key]&&Date.now()-D.at[key]<60000)return;D.at[key]=Date.now();read(path).then(d=>{if(d){then(d);paint();}else D.at[key]=0;});}

/* ---- the weekly goal ---- */
function meter(f,target){const n=f.band/10;return `<div class="gmr"><p class="gmt"><b>${GOALS.WHO[f.who]}</b><span>${esc(f.label)}</span></p><div class="gmb" role="img" aria-label="${esc(GOALS.sentence(f))} The goal is ${GOALS.goalLabel(target)}.">${Array.from({length:10},(_,i)=>`<i class="${i<n?"on":i===n&&n===0?"few":""}${i===target/10-1?" goal":""}"></i>`).join("")}<span class="gmd" style="left:${Math.max(4,Math.min(96,f.band))}%">${dotSVG(f.met?"happy":"meh")}</span></div></div>`;}
function goalHTML(){const G=D.goal;if(!G||!G.figures.length)return "";const met=G.figures.some(f=>f.met);
  return `<section class="gcard" aria-labelledby="gH"><h3 id="gH">This week's goal${met?' <span class="ux-state done">Met</span>':""}</h3>
   <p>${met?"Enough people have finished this week's moves. An extra case is open.":`When ${GOALS.goalLabel(G.target)} of ${G.figures[0].who==="group"?"your group":"the course"} has finished this week's moves, an extra case opens.`}</p>
   ${G.figures.map(f=>meter(f,G.target)).join("")}
   <p class="small soft">Updated at most once a day, in steps of 10, and only after several people's work has changed. This figure doesn't show who has or hasn't finished. It never affects your credit.</p></section>`;}
function casesHTML(){const C=D.goal?D.goal.cases:[];if(!C.length)return "";
  return `<section class="gcard" aria-labelledby="gC"><h3 id="gC">Extra cases</h3><p class="small soft">For practice only. They aren't graded and nothing you think here is saved.</p>${C.map((c,i)=>`<details class="gcase" ${i?"":"open"}><summary>Week ${c.week}: ${esc(c.title)}</summary><p>${esc(c.case)}</p><p><b>${esc(c.ask)}</b></p><details><summary>See how a strong answer reads</summary><p>${esc(c.answer)}</p></details></details>`).join("")}</section>`;}

/* ---- the check-in: two optional questions after the fourth move, and a way to ask for help ---- */
const Q=[["clear","How clear was this week?",[["clear","Clear"],["mostly","Mostly clear"],["unclear","Not clear"]]],
  ["explain","Can you say what you judged, designed, communicated and stretched?",[["yes","Yes"],["partly","Partly"],["no","Not yet"]]]];
let edit=false,msg="";
const pulseOf=w=>live?D.pulse[w]:{open:true,answer:(ST.pulse||{})[w]||null,help:!!(ST.helpAsk||{})[w]};
const allDone=w=>{const d=MVS&&MVS.WK[w];return !!d&&MV.ALL.every(k=>d.moves[k].done);};
function pulseHTML(w){const P=pulseOf(w);if(!P||!F.serverMarking||!P.open||!allDone(w))return "";
  if(P.answer&&!edit)return `<section class="gcard" aria-labelledby="gP"><h3 id="gP">Thanks for telling us</h3><p>${esc(Q[0][2].find(x=>x[0]===P.answer.clear)[1])}, and ${esc({yes:"you can explain it",partly:"you can partly explain it",no:"you can't explain it yet"}[P.answer.explain])}. <button class="link" data-gedit>Change my answers</button></p></section>`;
  const a=P.answer||{};
  return `<section class="gcard" aria-labelledby="gP"><h3 id="gP">Two quick questions</h3><p class="small">Optional. It never changes your credit. Your teaching team never sees your answers or your name with them. After the week closes they see rounded totals for the whole class, and only if enough people answered.</p>
   <form data-gpulse="${w}">${Q.map(([k,t,o])=>`<fieldset class="gq"><legend>${esc(t)}</legend>${o.map(([v,l])=>`<label><input type="radio" name="g-${k}" value="${v}" ${a[k]===v?"checked":""}> ${esc(l)}</label>`).join("")}</fieldset>`).join("")}
   <p role="alert" class="gerr">${esc(msg)}</p><button class="btn sm">Send</button></form></section>`;}
function helpHTML(w){if(!F.groups||w!==NOW)return "";const P=pulseOf(w);if(!P)return "";
  return P.help?`<p class="ghelp" role="status"><b>You asked your TA to contact you.</b> They'll see your name when their next weekly list is made. <button class="link" data-ghelp="off">Take it back</button></p>`
    :`<p class="ghelp">Stuck this week? <button class="link" data-ghelp="on">I'd like my TA to contact me</button><span class="small soft">This is optional. Your TA will see your name when their next weekly list is made. If it can't wait, go to office hours.</span></p>`;}

/* ---- drawn on the week page ---- */
function weekHTML(w){return pulseHTML(w)+(w===NOW?goalHTML()+casesHTML():"")+helpHTML(w);}
function paint(){const b=q("#gweek");if(b&&ST.view==="week"){const f=document.activeElement&&b.contains(document.activeElement)&&document.activeElement.closest("form");if(!f)b.innerHTML=weekHTML(ST.week||NOW);}const m=q("#gmarks");if(m)m.innerHTML=marksHTML();}
function redraw(sel){const b=q("#gweek");if(!b)return;b.innerHTML=weekHTML(ST.week||NOW);const e=b.querySelector(sel);if(e){e.tabIndex=-1;e.focus();}}
addSlot({view:"week",role:"student",after:"#mvBoard",html(){const w=ST.week||NOW;edit=false;msg="";
  if(!live){D.goal={target:80,figures:[{who:"group",band:80,label:"80%",met:true},{who:"course",band:60,label:"60%",met:false}],cases:[CASE_SAMPLE]};}
  else{if(w===NOW&&(F.groupGoal||F.courseGoal)&&F.serverMarking)need("goal","/me/goal",d=>{D.goal=d;});if(w<=NOW)need("pulse"+w,"/me/pulse/"+w,d=>{D.pulse[w]=d;});}
  return `<div id="gweek">${weekHTML(w)}</div>`;}});
async function save(w,body,then){if(live){const r=await CLS.post("help" in body?"/me/contact-me":"/me/pulse",Object.assign({week:w},body));if(!r)return;D.pulse[w]=r;D.at["pulse"+w]=Date.now();}
  else{if("help" in body)(ST.helpAsk=ST.helpAsk||{})[w]=body.help;else(ST.pulse=ST.pulse||{})[w]=body;window.save();}then();}
document.addEventListener("submit",e=>{const f=e.target.closest&&e.target.closest("[data-gpulse]");if(!f)return;e.preventDefault();
  const v=k=>{const i=f.querySelector(`input[name="g-${k}"]:checked`);return i?i.value:"";},body={clear:v("clear"),explain:v("explain")};
  if(!body.clear||!body.explain){f.querySelector(".gerr").textContent="Answer both questions, or leave them empty and move on.";f.querySelector(`input[name="g-${body.clear?"explain":"clear"}"]`).focus();return;}
  save(+f.dataset.gpulse,body,()=>{edit=false;redraw("#gP");});});
document.addEventListener("click",e=>{const t=e.target.closest&&e.target.closest("[data-gedit],[data-ghelp]");if(!t)return;const w=ST.week||NOW;
  if("gedit" in t.dataset){edit=true;redraw("#gP");return;}
  save(w,{help:t.dataset.ghelp==="on"},()=>redraw(".ghelp"));});

/* ---- "Caught it" marks, on My progress ---- */
const HOW={overruled:["You overruled a wrong AI","×"],kept:["You kept a right AI","✓"],found:["You found the line that was wrong","!"]};
function marksHTML(){const M=D.marks;if(!M||!M.shown)return "";const n=M.marks.length;
  return `<section class="card" aria-labelledby="gM"><h3 id="gM">Caught it</h3><p class="small soft">One mark each time your final call on an AI's answer was right. This list is shown only to you. It earns no XP and no grade.</p>
   ${n?`<ul class="gmarks">${M.marks.slice().reverse().map(m=>`<li><span class="gstamp ${m.how}" aria-hidden="true">${HOW[m.how][1]}</span><span><b>${HOW[m.how][0]}</b><br><span class="small">Week ${m.week}: ${esc(m.q)}</span></span></li>`).join("")}</ul>`:`<p>No marks yet. They start with the week ${F.caughtItWeek} questions.</p>`}</section>`;}
if(F.serverMarking)addSlot({view:"progress",role:"student",html(){
  if(live)need("marks","/me/marks",d=>{D.marks=d;});
  else if(NOW>=F.caughtItWeek&&MVS)D.marks={shown:true,marks:GOALS.demoMarks(Array.from({length:NOW},(_,i)=>MVS.API.week(i+1)),mvSample().ai,F.caughtItWeek)};
  return `<div id="gmarks">${marksHTML()}</div>`;}});

document.head.appendChild(Object.assign(document.createElement("style"),{textContent:`
#gweek,#gmarks{display:flex;flex-direction:column;gap:20px}#gweek:empty,#gmarks:empty{display:none}.gcard{display:flex;flex-direction:column;gap:12px;padding:18px 0;border-top:1.5px solid var(--line);max-width:680px}.gcard h3{font-size:22px;display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.gmr{display:flex;flex-direction:column;gap:22px}.gmt{display:flex;justify-content:space-between;gap:12px}.gmt span{font:800 20px/1 var(--h)}
.gmb{position:relative;display:grid;grid-template-columns:repeat(10,1fr);gap:3px;margin-bottom:6px}.gmb i{height:16px;border:1.5px solid var(--muted);border-radius:3px}.gmb .on{background:var(--link);border-color:var(--link)}.gmb .few{background:linear-gradient(135deg,var(--link) 50%,transparent 50%)}
.gmb .goal{position:relative}.gmb .goal:after{content:"";position:absolute;right:-4px;top:-7px;bottom:-7px;width:4px;border-radius:2px;background:var(--ink)}.gmd{position:absolute;top:-19px;width:30px;margin-left:-15px}.gmd svg{width:30px;height:30px;display:block}
.gcase{border:1.5px solid var(--line);border-radius:10px;padding:10px 14px}.gcase>summary{font-weight:700}.gcase summary{cursor:pointer;min-height:30px}.gcase p{margin:8px 0;max-width:66ch}.gcase details summary{color:var(--link);font-weight:600}
.gq{border:0;padding:0;margin:0 0 12px;display:flex;flex-wrap:wrap;gap:6px 18px}.gq legend{font-weight:700;margin-bottom:6px}.gq label{display:inline-flex;gap:8px;align-items:center;min-height:32px}.gerr:empty{display:none}.gerr{color:var(--loss);font-weight:600;margin:0 0 10px}
.ghelp{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:center}.ghelp .link,.gcard .link{min-height:28px}
.gmarks{list-style:none;padding:0;margin:0;display:flex;flex-direction:column}.gmarks li{display:flex;gap:14px;align-items:flex-start;padding:10px 0;border-top:1.5px dashed var(--line)}.gstamp{flex:none;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;font:800 18px/1 var(--h);border:2px solid var(--link);color:var(--link);transform:rotate(-8deg)}.gstamp.overruled{background:var(--link);color:var(--sheet)}`}));
})();
