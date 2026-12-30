/* The private progress record and the story chapters.
   Runs after studio-moves.js. Uses addView and addSlot (studio.src.html), and MVS for the week's moves.
   Nothing here compares a student with the class, and no figure is written as a score. */

/* ---- plain functions, tested in tests/progress.test.js ---- */
const PROG=(()=>{
/* how often a first try is right, in words. A share is never shown as a percent, because it isn't a grade. */
const often=x=>x>=.88?"almost always":x>=.66?"most of the time":x>=.45?"about half the time":x>=.2?"less than half the time":"not often yet";
const change=(now,was)=>was==null||now==null?"":now-was>.04?"up from last week":was-now>.04?"down from last week":"about the same as last week";
const toGo=n=>{const k=Math.max(1,10-n);return `${k} more answer${k===1?"":"s"} and this line appears`;};
/* one sentence of advice from the calls on the AI. missed: followed a wrong AI. doubted: turned down a right one. */
function advice(a){const n=a.caught+a.missed+a.trusted+a.doubted,t=k=>k===1?"once":k===2?"twice":k+" times";
  if(!n)return "Make your first call in a Judge it move and it appears here.";
  if(n<4)return "A few more calls and a pattern will show.";
  if(a.missed>a.doubted)return `You went along with a wrong AI ${t(a.missed)}. Before you agree, check one number or rule yourself.`;
  if(a.doubted>a.missed)return `You turned down a right AI ${t(a.doubted)}. Before you overrule it, find the line of evidence that says it's wrong.`;
  if(!a.missed)return "You overruled the AI when it was wrong and kept it when it was right. Keep checking before you agree.";
  return "You trust it too much about as often as too little. Write down what would change your mind before you look at its answer.";}
/* act 2 of 4, chapter 3 of 5 */
function chapters(moves,upTo){return Object.keys(moves).map(Number).sort((a,b)=>a-b).filter(w=>moves[w]&&moves[w].story&&w<=upTo).map(w=>Object.assign({week:w},moves[w].story));}
function place(moves,w){const all=chapters(moves,99),me=all.find(c=>c.week===w);if(!me)return null;const act=all.filter(c=>c.act===me.act);return {act:me.act,acts:Math.max(...all.map(c=>c.act)),n:act.indexOf(me)+1,of:act.length};}
/* the opening of a chapter: whole sentences, about two lines */
function opening(text,max){const parts=String(text).split(/(?<=[.!?]["”’]?\s+)(?=["“]?[A-Z0-9])/);let a="",i=0;while(i<parts.length&&(i===0||(a+parts[i]).trim().length<=(max||170)))a+=parts[i++];return [a.trim(),String(text).slice(a.length).trim()];}
return {often,change,toGo,advice,chapters,place,opening};
})();

(function(){
if(!MVS)return;
const API=MVS.API,ALL=MV.ALL,SHORT={judge:"Judge",design:"Design",say:"Say",stretch:"Stretch"};
let P=null,err="",at=0,loading=null,tick=-1;
/* after a failure, nothing asks again for 15 seconds unless the student does */
function load(force){if(API.local){if(force||!P||tick!==MVS.TICK.n){P=API.progress();tick=MVS.TICK.n;}return;}
  if(loading||((P||err)&&Date.now()-at<15000))return;const was=JSON.stringify([P&&P.weeks,err]);
  loading=API.progress().then(d=>{if(!d||!Array.isArray(d.weeks))throw new Error("The class server didn't answer.");P=d;err="";},e=>{throw e;}).catch(e=>{err=e.message;}).then(()=>{loading=null;at=Date.now();
    const r=document.querySelector("#pgroot");if(r&&ST.view==="progress"){r.innerHTML=body();drawSlots("progress");}
    else if(was!==JSON.stringify([P&&P.weeks,err]))again();});}
/* pages that say how a week stands are drawn again when the record arrives, with the focus left where it was */
function again(){if(ST.persona!=="student"||!(["home","myactivity","lessons"].includes(ST.view)||ST.view==="week"&&weekState(ST.week||NOW).done))return;
  const key=e=>e.tagName+JSON.stringify(Object.assign({},e.dataset)),a=document.activeElement,k=a&&a.closest&&a.closest("#view")?key(a):"";bgRender();
  if(!k||a.isConnected)return;const e=[...document.querySelectorAll("#view "+a.tagName)].find(x=>key(x)===k);if(e){if(/^H\d$/.test(e.tagName))e.setAttribute("tabindex","-1");e.focus({preventScroll:true});}}
/* one week's moves for Home, the schedule, My activity and Dot. The week page's own copy wins when it is newer. */
weekMoves=function(w){if(ST.persona!=="student")return null;load();if(w>NOW)return {state:"later",left:[]};
  const row=P&&P.weeks.find(x=>x.week===w),wk=!API.local&&MVS.WK[w]&&MVS.WK[w].moves&&MVS.WK[w].required?MVS.WK[w]:null,d=wk&&(!row||(MVS.SEEN[w]||0)>at)?wk:row,ended=!!(P&&P.ended||wk&&wk.ended);
  if(!d)return {state:P||err?"fail":"wait",left:[],ended};
  return {state:"ok",moves:d.moves,required:d.required,left:d.required.filter(k=>!d.moves[k].done),credited:d.credited,corrected:!!d.corrected,ended};};
weekMovesReady=function(){if(ST.persona!=="student")return null;load();return loading;};

/* ---- eight skill lines: where a first try usually lands, as a point on a line ---- */
function strip(l){const X=v=>14+v*252,x=X(l.right),was=l.lastWeek==null?null:X(l.lastWeek);
  return `<svg class="pgs" viewBox="0 0 280 40" role="img" aria-label="${esc(l.name)}: right on the first try ${PROG.often(l.right)}${l.lastWeek==null?"":", "+PROG.change(l.right,l.lastWeek)}"><line x1="14" x2="266" y1="22" y2="22" class="ax"/>${[0,.25,.5,.75,1].map(v=>`<line x1="${X(v)}" x2="${X(v)}" y1="17" y2="27" class="ax"/>`).join("")}${was!=null&&Math.abs(was-x)>4?`<circle cx="${was}" cy="22" r="6" class="was"/><line x1="${was}" x2="${x}" y1="22" y2="22" class="mvd"/>`:""}<circle cx="${x}" cy="22" r="10" class="pt"/><circle cx="${x-3}" cy="20.5" r="1.6" class="eye"/><circle cx="${x+3}" cy="20.5" r="1.6" class="eye"/></svg>`;}
function lineHTML(l){const n=`${l.answered} answer${l.answered===1?"":"s"}`;
  if(!l.shown)return `<li class="wait"><b>${esc(l.name)}</b><svg class="pgs" viewBox="0 0 280 40" aria-hidden="true">${Array.from({length:10},(_,i)=>`<circle cx="${23+i*26}" cy="22" r="6" class="${i<l.answered?"on":"off"}"/>`).join("")}</svg><span class="small">${PROG.toGo(l.answered)}</span></li>`;
  const c=PROG.change(l.right,l.lastWeek);return `<li><b>${esc(l.name)}</b>${strip(l)}<span class="small">Right on the first try <b>${PROG.often(l.right)}</b>${c?`, ${c}`:""}. <span class="soft">${n}</span></span></li>`;}
/* ---- the student's calls on the AI: one mark for each call ---- */
function callsHTML(a){const cell=(k,t,d)=>`<div class="pgc ${k}"><p><b>${t}</b> <span class="pgn">${a[k]}</span></p><p class="small soft">${d}</p><span class="tally" aria-hidden="true">${'<i></i>'.repeat(Math.min(30,a[k]))}</span></div>`;
  return `<div class="pgq">${cell("caught","Caught","The AI was wrong and you overruled it")}${cell("missed","Missed","The AI was wrong and you went along")}${cell("trusted","Trusted rightly","The AI was right and you kept it")}${cell("doubted","Doubted wrongly","The AI was right and you turned it down")}</div><p class="pgadv"><span aria-hidden="true">${dotSVG("happy")}</span><span>${PROG.advice(a)}</span></p>`;}
/* ---- moves done, week by week ---- */
function weeksHTML(ws){const done=w=>ALL.filter(k=>w.moves[k].done).length,n=ws.filter(w=>w.credited).length,upTo=ws.filter(w=>w.week<=NOW);
  const svg=`<svg class="pgw" viewBox="0 0 400 118" role="img" aria-label="${n} of 14 weeks have every move that counts. The table below lists each week.">${ALL.map((k,j)=>`<text x="0" y="${92-j*24}">${SHORT[k]}</text>`).join("")}${ws.map((w,i)=>{const x=62+i*24;return ALL.map((k,j)=>`<rect x="${x}" y="${78-j*24}" width="19" height="19" rx="4" class="${w.moves[k].done?"on":w.week>NOW?"far":"off"}"/>`).join("")+`<text x="${x+9.5}" y="113" text-anchor="middle" class="${w.week===NOW?"now":""}">${w.week}</text>`;}).join("")}</svg>`;
  return `${svg}
   <p>${n?`<b>${n} week${n===1?"":"s"} count${n===1?"s":""} so far.</b> `:""}A week counts when all its moves are done by the due date.</p>
   <details class="pgt"><summary>Every week as a table</summary><div class="tw"><table class="t"><thead><tr><th scope="col">Week</th>${ALL.map(k=>`<th scope="col">${SHORT[k]}</th>`).join("")}<th scope="col">Counts</th></tr></thead><tbody>${upTo.map(w=>`<tr><th scope="row"><button class="link" data-go='{"view":"week","week":${w.week}}'>Week ${w.week}</button></th>${ALL.map(k=>`<td>${w.moves[k].done?"Done":w.moves[k].have?w.moves[k].have+" of "+w.moves[k].need:"Open"}</td>`).join("")}<td>${w.credited?"Yes":!w.required.length?"Not needed":w.corrected?"Corrected":done(w)===4&&w.late?"Late":"Not yet"}</td></tr>`).join("")}</tbody></table></div></details>`;}
function nextHTML(ws){const w=ws.find(x=>x.week===NOW)||ws[0];if(!w)return "";const k=w.required.find(x=>!w.moves[x].done);
  return k?`<p class="pgnext"><span><b>Next:</b> ${MVS.NAME[k]} in Week ${w.week}.</span> <button class="btn sm" data-pgopen="${w.week}|${k}">Open it</button></p>`:`<p class="pgnext"><span><b>This week's moves are done.</b></span></p>`;}
function badges(){const got=BADGES.filter(b=>b.test()).length;return `<details class="pgt"><summary>Badges (${got} of ${BADGES.length})</summary><p class="small soft">Private and just for fun. They never count toward a grade.</p><div class="badges">${BADGES.map(b=>`<div class="badge ${b.test()?"":"locked"}"><span class="hex" aria-hidden="true">${esc(b.t)}</span>${esc(b.n)}<span class="sr-only">${b.test()?", earned":", not earned yet"}</span></div>`).join("")}</div></details>`;}
function body(){const head=`<h2>My progress</h2><p class="soft lede">This page is shown only to you. Your teaching team can see which steps you finished and how you did on each skill. It isn't a grade, and right or wrong never changes your credit.</p>${API.local?'<p class="note">Sample history for Maya, so you can see a full page. What you answer in this demo is added to it.</p>':""}`;
  if(!P)return head+(err?`<div role="alert"><p>${esc(err)}</p><button class="btn sm" data-pgretry="1">Try again</button></div>`:'<p role="status">Getting your record…</p>');
  const on=P.lines.filter(l=>l.shown),off=P.lines.filter(l=>!l.shown);
  return `${head}${nextHTML(P.weeks)}
   <section class="card" aria-labelledby="pgA"><h3 id="pgA">You and the AI</h3>${callsHTML(P.ai)}</section>
   <section class="card" aria-labelledby="pgL"><h3 id="pgL">Eight skills</h3><p class="small soft">Where your first tries land. Newer weeks weigh more. A line appears after 10 answers, because fewer say little.</p>${on.length?`<ul class="pgl"><li class="pgax" aria-hidden="true"><span></span><span class="tiny soft"><span>rarely right</span><span>almost always</span></span><span></span></li>${on.map(lineHTML).join("")}</ul>`:""}${off.length?`<ul class="pgl">${off.map(lineHTML).join("")}</ul>`:""}</section>
   <section class="card" aria-labelledby="pgW"><h3 id="pgW">Weekly moves</h3>${weeksHTML(P.weeks)}</section>${badges()}`;}
addView({id:"progress",title:"My progress",icon:"skills",roles:["student"],before:"skills",html(){load(true);return `<div class="page pg" id="pgroot">${body()}</div>`;}});
/* My progress takes the place of My skills in the menu, and old links to that page lead here */
{const _s=studentSide;studentSide=function(p){const on=ST.view==="progress";return _s(p).replace(/<button class="nv [^"]*" data-v="skills"[^>]*>([\s\S]*?)<span>[^<]*<\/span><\/button>/,(m,ic)=>`<button class="nv ${on?"on":""}" data-v="progress" ${on?'aria-current="page"':""}>${ic}<span>My progress</span></button>`);};}
window.addEventListener("click",e=>{const t=e.target.closest&&e.target.closest('[data-v="skills"],[data-pgopen],[data-pgretry]');if(!t||ST.persona!=="student")return;e.preventDefault();e.stopImmediatePropagation();
  if(t.dataset.pgopen){const [w,k]=t.dataset.pgopen.split("|");MVS.openMove(+w,k);}else if(t.dataset.pgretry){err="";at=0;load();render();}else go("progress");},true);
if(ST.view==="skills")ST.view="progress";
{const _w=weekDone;weekDone=function(w){return _w(w).replace("Your skills chart moved.","").replace("See my skills","My progress");};}

/* ---- the story: this week's chapter at the top of the week, earlier ones inside it ----
   Registered after the moves card, so it lands above it. In a class, a chapter opens with its week. */
function storyHTML(){const w=ST.week||NOW,s=(MOVES[w]||{}).story,p=PROG.place(MOVES,w);if(!s||!p)return "";
  const where=`<p class="stk"><b>Act ${p.act}</b> of ${p.acts}<span class="stp" aria-hidden="true">${Array.from({length:p.of},(_,i)=>`<i class="${i<p.n?"on":""}"></i>`).join("")}</span><span>Chapter ${p.n} of ${p.of}</span></p>`;
  if(!API.local&&w>NOW)return `<section class="story" aria-label="The story">${where}<p>This chapter opens in Week ${w}.</p></section>`;
  const [a,b]=PROG.opening(s.text),old=PROG.chapters(MOVES,w-1);
  return `<section class="story" aria-labelledby="stH">${where}<h3 id="stH">${esc(s.title)}</h3><p class="sto">${esc(a)}</p>${b?`<details><summary>Read the rest</summary><p>${esc(b)}</p></details>`:""}${old.length?`<details class="stold"><summary>Earlier chapters (${old.length})</summary>${[...old].reverse().map(c=>`<article><h4>Week ${c.week}: ${esc(c.title)}</h4><p>${esc(c.text)}</p></article>`).join("")}</details>`:""}</section>`;}
addSlot({view:"week",role:"student",after:".ux-factrow",html:storyHTML});

document.head.appendChild(Object.assign(document.createElement("style"),{textContent:`
.story{background:var(--board);color:#fff;border-radius:16px;padding:clamp(16px,3vw,26px);display:flex;flex-direction:column;gap:8px;background-image:linear-gradient(rgba(255,255,255,.05) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.05) 1px,transparent 1px);background-size:24px 24px}
.story h3{color:#fff;font-size:clamp(24px,3.2vw,32px);font-weight:800}.story h4{color:var(--lime);font-size:16px}.story p{max-width:66ch}.sto{font-size:17px}
.stk{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center;font-size:14px;color:#dfeee6}.stk b{color:var(--lime)}.stp{display:inline-flex;gap:5px}.stp i{width:9px;height:9px;border-radius:50%;border:1.5px solid var(--lime)}.stp .on{background:var(--lime)}
.story summary{cursor:pointer;font-weight:700;color:var(--lime);min-height:32px;display:list-item;padding:4px 0;width:fit-content}.story :focus-visible{outline-color:var(--lime)}.story article{padding:10px 0;border-top:1px dashed rgba(255,255,255,.3)}
.page.pg{max-width:900px}.pgnext{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;font-size:18px}
.pgq{display:grid;grid-template-columns:1fr 1fr;border:1.5px solid var(--edge);border-radius:14px;overflow:hidden;background:var(--sheet)}:root[data-theme="dark"] .pgq{border-color:var(--muted)}.pgc{padding:14px 18px;min-width:0;display:flex;flex-direction:column;gap:4px}.pgc:nth-child(odd){border-right:1.5px dashed var(--line)}.pgc:nth-child(-n+2){border-bottom:1.5px dashed var(--line)}.pgc.caught,.pgc.trusted{background:color-mix(in srgb,var(--lime) 22%,var(--sheet))}.pgn{font:800 26px/1 var(--h);margin-left:6px}.pgc.caught .soft,.pgc.trusted .soft{color:var(--ink)}
.tally{display:flex;flex-wrap:wrap;gap:4px;min-height:14px;margin-top:auto}.tally i{width:4px;height:14px;border-radius:2px;background:var(--link)}.missed .tally i,.doubted .tally i{background:none;border:1.5px solid var(--muted);width:5px}
.pgadv{display:flex;gap:12px;align-items:center;font-size:17px;max-width:68ch}.pgadv svg{width:40px;height:40px}
.pgl{list-style:none;padding:0;display:flex;flex-direction:column}.pgl li{display:grid;grid-template-columns:150px minmax(0,280px) minmax(0,1fr);gap:4px 20px;align-items:center;padding:6px 0;border-bottom:1.5px dashed var(--line)}.pgl .pgax{border:0;padding:0}.pgax>span:nth-child(2){display:flex;justify-content:space-between}.pgs{width:100%;max-width:280px;height:auto;display:block}
.pgs .ax{stroke:var(--muted);stroke-width:1.5}.pgs .pt{fill:var(--dot)}.pgs .eye{fill:var(--sheet)}.pgs .was{fill:none;stroke:var(--muted);stroke-width:1.5;stroke-dasharray:2 3}.pgs .mvd{stroke:var(--link);stroke-width:3}.pgs .on{fill:var(--muted)}.pgs .off{fill:none;stroke:var(--muted);stroke-width:1.5}
.pgw{width:100%;max-width:600px;height:auto;display:block}.pgw .on{fill:var(--link)}.pgw .off,.pgw .far{fill:none;stroke:var(--muted);stroke-width:1.2}.pgw .far{stroke-dasharray:2 3}.pgw text{font:600 12px var(--b);fill:var(--muted)}.pgw .now{fill:var(--ink);font-weight:800;text-decoration:underline}
.pgt summary{cursor:pointer;font-weight:700;min-height:32px}.pgt .link{min-height:28px}
@media (max-width:640px){.pgl li{grid-template-columns:minmax(0,1fr)}.pgax{display:none!important}.pgc{padding:12px}.pgc:nth-child(odd){border-right-color:var(--line)}}`}));
})();
