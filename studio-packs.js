/* The weekly summary and study pack for staff, the signed pack on the student's week page, and tutor topics.
   Runs after studio-goals.js. Uses addView and addSlot (studio.src.html), CLS (studio-server.js) and MVS (studio-moves.js). */
(function(){
const live=!!window.CLS,ROLE=live?CLS.role:null;
const read=id=>READING_T[id]||"Reading "+id;
const readLink=id=>`<button class="link" data-preads="${esc(id)}">${esc(read(id))}</button>`;

/* ---- a small made-up class for the open demo. It lives in this page only ---- */
const mem={packs:{},changes:{}};
function demo(method,path,body){const w=+path.split("/")[3],kind=path.split("/")[2],qs=(LSETS[w]||[]).map(i=>({id:i.id,q:i.q||i.case}));
  if(kind==="weekly")return {week:w,now:NOW,open:w>=NOW,smallest:10,missed:w>=NOW?[]:qs.slice(1,4).map((x,i)=>({...x,tried:"40 to 49",missed:["50%","40%","20%"][i]})),topics:w>=NOW?[]:[{topic:LV(w).acts[0][4].read,students:"20 to 29"}],questions:qs,pack:mem.packs[w]||null,change:mem.changes[w]||null,changes:Object.entries(mem.changes).map(([k,c])=>({week:+k,text:c.text}))};
  if(kind==="ideas")return {smallest:10,weeks:Array.from({length:NOW},(_,i)=>i+1===NOW?{week:NOW,open:true}:{week:i+1,alike:12+i,ai:9+i%3,groups:[{name:"Group 1",alike:11+i,ai:9},{name:"Group 2",alike:14+i,ai:10}]})};
  if(kind==="pulse")return {smallest:10,weeks:Array.from({length:NOW},(_,i)=>i+1===NOW?{week:NOW,open:true}:{week:i+1,answers:"40 to 49",clear:{clear:"50%",mostly:"40%",unclear:"almost no one"},explain:{yes:"60%",partly:"30%",no:"almost no one"}})};
  const by=PERSONAS[ST.persona].name;
  if(kind==="changes")return {change:mem.changes[w]={text:body.text,by,at:new Date().toISOString(),rev:body.rev+1}};
  if(path.endsWith("/sign"))return {pack:mem.packs[w]={...mem.packs[w],rev:body.rev+1,signed:body.on?{by,at:new Date().toISOString()}:null}};
  return {pack:mem.packs[w]={...body,week:w,rev:body.rev+1,editedBy:by,signed:null}};}
const get=p=>live?CLS.get(p):Promise.resolve(demo("GET",p)),post=(p,b)=>live?CLS.post(p,b):Promise.resolve(demo("POST",p,b));

/* ---- staff ---- */
if(!live||(ROLE!=="student"&&CLS.features.serverMarking)){
  const P={week:0,saved:"",d:null,pulse:null,ideas:null,draft:null,seq:0},EL=()=>document.getElementById("pk");
  const when=t=>new Date(t).toLocaleDateString([],{month:"short",day:"numeric"});
  const fresh=()=>P.d.pack?{title:P.d.pack.title,points:P.d.pack.points,items:P.d.pack.items.slice(),reads:P.d.pack.reads.slice()}
    :{title:`Week ${P.week} review`,points:"",items:P.d.missed.slice(0,5).map(x=>x.id),reads:[LV(P.week).acts[0][4].read,...(LV(P.week).acts[0][4].more||[])].slice(0,4)};
  async function load(w){P.week=w;P.d=null;P.draft=null;const n=++P.seq;paint();const fac=live?ROLE==="faculty":ST.persona==="faculty",[d,p,i]=await Promise.all([get("/class/weekly/"+w),get("/class/pulse"),fac?get("/class/ideas"):null]);if(n!==P.seq)return;
    P.d=d||{failed:true};P.pulse=p;P.ideas=i;if(d){P.draft=fresh();P.saved=JSON.stringify(P.draft);}paint();}
  function paint(focus){const el=EL();if(!el)return;const a=document.activeElement,k=focus||(a&&el.contains(a)&&a.dataset.k);el.innerHTML=body();if(k){const e=el.querySelector(`[data-k="${k}"]`);if(e)e.focus();}}
  const LATER="Totals appear after the week closes.";
  const LBL={clear:{clear:"Clear",mostly:"Mostly clear",unclear:"Not clear"},explain:{yes:"Yes",partly:"Partly",no:"Not yet"}};
  function pulseHTML(D){const x=P.pulse&&P.pulse.weeks.find(v=>v.week===P.week);
    const row=(q,k)=>`<tr><th scope="row" style="text-align:left">${q}</th>${Object.entries(LBL[k]).map(([v,l])=>`<td>${l}: <b>${esc(x[k][v])}</b></td>`).join("")}</tr>`;
    return `<section class="card"><h3>Check-in answers</h3>${!x||x.open?`<p>${LATER}</p>`:x.few?`<p>Fewer than ${D.smallest} students answered, so there is no total.</p>`:`<p class="small soft">${esc(x.answers)} students answered. The whole class together, never by name. Asking a TA for contact is separate and goes to the contact list.</p><div class="tw" tabindex="0" role="region" aria-label="Check-in answers"><table class="t"><caption class="sr-only">Check-in answers for week ${P.week}</caption>${row("How clear was the week?","clear")}${row("Can they explain their four moves?","explain")}</table></div>`}</section>`;}
  /* Faculty only: are the class's "Stretch it" ideas starting to sound the same? Wording only, one figure per group. */
  function ideasHTML(D){if(!P.ideas)return "";const L=P.ideas.weeks,x=L.find(v=>v.week===P.week),shown=L.filter(v=>v.alike!==undefined),has=n=>n!==null&&n!==undefined,v=n=>has(n)?n:"–",ai=x&&has(x.ai);
    return `<section class="card"><h3>How alike the ideas are</h3>${!x||x.open?`<p>${LATER}</p>`:x.few?`<p>Fewer than ${D.smallest} students handed in an idea, so there is no figure.</p>`:`<p class="small soft">From the "Stretch it" ideas for week ${P.week}. 0 means no shared words and 100 means the same words. It compares words, not how good an idea is.</p>
      <div class="tw" tabindex="0" role="region" aria-label="How alike the ideas are"><table class="t"><tr><th>Who</th><th class="n">Like each other</th>${ai?`<th class="n">Like the AI's idea</th>`:""}</tr><tr><td><b>Whole class</b></td><td class="n">${v(x.alike)}</td>${ai?`<td class="n">${v(x.ai)}</td>`:""}</tr>${x.groups.map(g=>`<tr><td>${esc(g.name)}</td><td class="n">${v(g.alike)}</td>${ai?`<td class="n">${v(g.ai)}</td>`:""}</tr>`).join("")}</table></div>`}
      ${shown.length>1?`<details><summary>Whole class, week by week</summary><p class="small soft">Tasks differ, so look for a steady rise over several weeks, not one high week.</p><ul>${shown.map(w=>`<li>Week ${w.week}: like each other ${v(w.alike)}${has(w.ai)?`, like the AI's idea ${v(w.ai)}`:""}</li>`).join("")}</ul></details>`:""}</section>`;}
  function packHTML(D){const d=P.draft,p=D.pack,dirty=!!p&&JSON.stringify(d)!==JSON.stringify(fresh()),miss=new Set(D.missed.map(x=>x.id)),qs=D.questions.slice().sort((a,b)=>miss.has(b.id)-miss.has(a.id));
    const own=[LV(P.week).acts[0][4].read,...(LV(P.week).acts[0][4].more||[])],reads=[...new Set([...own,...d.reads])];
    return `<section class="card" id="pkEdit"><h3>Study pack</h3><p data-k="state" tabindex="-1">${!p?"Not saved yet. Students see nothing until someone signs it off.":p.signed&&!dirty?`<b>Students can see this pack.</b> Signed off by ${esc(p.signed.by)}, ${esc(when(p.signed.at))}.`:p.signed?"<b>You have changes that aren't saved.</b> Saving takes the pack away from students until someone signs it off again.":`<b>Students can't see this yet.</b> Last saved by ${esc(p.editedBy)}. Read it through, then sign it off.`}</p>
      <label class="pkf">Title<input data-pf="title" data-k="title" maxlength="80" value="${esc(d.title)}"></label>
      <label class="pkf">What to review<textarea data-pf="points" data-k="points" rows="6" maxlength="1500" placeholder="One idea on each line. Point to the idea, not the answer.">${esc(d.points)}</textarea></label>
      <fieldset class="pkset"><legend>Practice questions, up to 8</legend>${qs.map(q=>`<label><input type="checkbox" data-pi="${esc(q.id)}" data-k="i-${esc(q.id)}" ${d.items.includes(q.id)?"checked":""}><span>${esc(q.q)}${miss.has(q.id)?" <b>(often missed)</b>":""}</span></label>`).join("")}</fieldset>
      <fieldset class="pkset"><legend>Readings</legend>${reads.map(r=>`<label><input type="checkbox" data-pr="${esc(r)}" data-k="r-${esc(r)}" ${d.reads.includes(r)?"checked":""}><span>${esc(read(r))}</span></label>`).join("")}</fieldset>
      <div class="row"><button class="btn sm" data-psave data-k="save">Save</button>${p?`<button class="btn sm alt" data-psign="${p.signed?"off":"on"}" data-k="sign" ${dirty?"disabled":""}>${p.signed?"Take it back":"Sign off and show students"}</button>`:""}<button class="link small" data-pload data-k="load">Load the saved version</button></div></section>`;}
  function body(){const D=P.d,sel=`<label class="small">Week <select data-pweek data-k="week">${Array.from({length:14},(_,i)=>`<option value="${i+1}" ${i+1===P.week?"selected":""}>${i+1}</option>`).join("")}</select></label>`;
    if(!D)return sel+'<p class="soft" role="status">Loading…</p>';
    if(D.failed)return sel+'<section class="card"><p>This did not load.</p><div class="row"><button class="btn sm" data-pweekagain>Try again</button></div></section>';
    return `${sel}
    <section class="card"><h3>Most missed on the first try</h3>${D.open?`<p>${LATER}</p>`:D.missed.length?`<ul class="pklist">${D.missed.map(x=>`<li><span>${esc(x.q)}</span><span class="small"><b>${esc(x.missed)}</b> missed it, of ${esc(x.tried)} students</span></li>`).join("")}</ul>`:`<p>No question was missed often, or fewer than ${D.smallest} students tried.</p>`}</section>
    <section class="card"><h3>Readings students asked the tutor about</h3>${D.open?`<p>${LATER}</p>`:D.topics.length?`<ul class="pklist">${D.topics.map(t=>`<li><span>${esc(read(t.topic))}</span><span class="small">${esc(t.students)} students</span></li>`).join("")}</ul>`:`<p>No reading was asked about by ${D.smallest} or more students.</p>`}</section>
    ${pulseHTML(D)}${ideasHTML(D)}${packHTML(D)}
    <section class="card"><h3>What we changed</h3><p>${D.change?`Logged by ${esc(D.change.by)}, ${esc(when(D.change.at))}.`:P.week<=D.now?"<b>Nothing logged for this week yet.</b> Write down one change you made to the course because of what you saw here.":"Log one change each week."}</p>
      <label class="pkf">One change this week<textarea data-pc data-k="change" rows="3" maxlength="400">${esc(P.change!==undefined?P.change:D.change?D.change.text:"")}</textarea></label><div class="row"><button class="btn sm" data-pchange data-k="logc">Save the change</button></div>
      ${D.changes.length?`<details><summary>All changes so far</summary><ul>${D.changes.map(c=>`<li>Week ${c.week}: ${esc(c.text)}</li>`).join("")}</ul></details>`:""}</section>`;}
  async function busy(b,p){b.disabled=true;const r=await p;b.disabled=false;return r;}
  async function click(e){const b=e.target.closest("button");if(!b)return;const d=b.dataset;
    if("preads" in d)return;if("pload" in d){if(await confirmDialog({title:"Load the saved version?",body:"What you typed here is dropped.",ok:"Load it",no:"Keep typing"})){P.change=undefined;load(P.week);}return;}if("pweekagain" in d)return load(P.week);
    if("psave" in d){const r=await busy(b,post("/class/packs/"+P.week,{...P.draft,rev:P.d.pack?P.d.pack.rev:0}));if(!r)paint("save");if(r){P.d.pack=r.pack;P.draft=fresh();P.saved=JSON.stringify(P.draft);toast("Saved. It needs a sign-off before students see it.");paint("state");}return;}
    if("psign" in d){const on=d.psign==="on",r=await busy(b,post(`/class/packs/${P.week}/sign`,{rev:P.d.pack.rev,on}));if(r){P.d.pack=r.pack;toast(on?"Students can see the pack now":"Students can't see the pack any more");paint("state");}return;}
    if("pchange" in d){const r=await busy(b,post("/class/changes/"+P.week,{text:EL().querySelector("[data-pc]").value,rev:P.d.change?P.d.change.rev:0}));if(r){P.change=undefined;P.d.change=r.change;P.d.changes=[...P.d.changes.filter(c=>c.week!==P.week),{week:P.week,text:r.change.text}].sort((x,y)=>x.week-y.week);toast("Change logged");paint("logc");}}}
  function input(e){const t=e.target,d=t.dataset;
    if("pweek" in d){if(e.type==="change"){const w=+t.value;if(P.draft&&JSON.stringify(P.draft)!==P.saved||P.change!==undefined){confirmDialog({title:"Change week without saving?",body:`What you wrote for week ${P.week} isn't saved.`,ok:"Change week",no:"Stay here"}).then(y=>{if(y){P.change=undefined;load(w);}else paint("week");});return;}load(w);}return;}
    if("pc" in d){P.change=t.value;return;}
    if("pf" in d)P.draft[d.pf]=t.value;
    else if(e.type==="change"&&("pi" in d||"pr" in d)){const l="pi" in d?P.draft.items:P.draft.reads,id=d.pi||d.pr,i=l.indexOf(id);if(t.checked&&i<0){if(l.length>=(d.pi?8:6)){t.checked=false;toast(`Choose up to ${d.pi?8:6}.`);return;}l.push(id);}if(!t.checked&&i>=0)l.splice(i,1);}
    else return;
    const s=EL().querySelector("[data-psign]");if(s)s.disabled=JSON.stringify(P.draft)!==JSON.stringify(fresh());}
  addView({id:"packs",title:"Weekly summary",icon:"lessons",roles:live?[ROLE]:["ta","faculty"],before:"cohort",
    html:()=>`<div class="page"><h2>Weekly summary</h2><p class="soft lede">What the class found hard, the study pack that answers it, and what you changed. Totals are rounded and set once, when the week closes, so they never point at one student.</p><div id="pk">${P.d||P.week?body():""}</div></div>`,
    bind:()=>{const el=EL();el.addEventListener("click",click);el.addEventListener("input",input);el.addEventListener("change",input);if(!P.week||!P.d)load(P.week||Math.max(1,NOW-1));}});
}
document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("[data-preads],[data-pjudge]");if(!b)return;if("preads" in b.dataset)openReading("r-"+b.dataset.preads);else MVS.openMove(+b.dataset.pjudge,"judge");});

/* ---- student: signed packs on the week page ---- */
if(!live||(ROLE==="student"&&CLS.features.serverMarking)){
  let packs=live?[]:[{week:NOW-1,title:`Week ${NOW-1} review`,points:"Say who can stop the work, and when.\nCheck a rule at its limit, not only in the middle.",items:LSETS[NOW-1].slice(1,3).map(i=>({id:i.id,q:i.q||i.case})),reads:[LV(NOW-1).acts[0][4].read]}],at=0;
  const html=()=>{const w=ST.week||NOW,L=packs.filter(p=>p.week===w||(w===NOW&&p.week===w-1));if(!L.length)return "";
    return L.map(p=>`<section class="gcard" aria-labelledby="pkH${p.week}"><h3 id="pkH${p.week}">${esc(p.title)}</h3><p class="small soft">A study pack from your teaching team. It isn't graded.</p><ul>${p.points.split(/\n+/).filter(x=>x.trim()).map(x=>`<li>${esc(x)}</li>`).join("")}</ul>
      ${p.items.length?`<details><summary>${p.items.length} question${p.items.length===1?"":"s"} worth another look</summary><ul>${p.items.map(i=>`<li>${esc(i.q)}</li>`).join("")}</ul><button class="btn sm alt" data-pjudge="${p.week}">Open week ${p.week} questions</button></details>`:""}
      ${p.reads.length?`<p>Read again: ${p.reads.map(readLink).join(", ")}</p>`:""}</section>`).join("");};
  const paint=()=>{const el=document.getElementById("pkS");if(el)el.innerHTML=html();};
  addSlot({view:"week",role:"student",after:"#gweek",html(){if(live&&Date.now()-at>60000){at=Date.now();fetch("/api/c/me/packs",{headers:{"x-cai-csrf":"1"}}).then(r=>r.ok?r.json():null).then(d=>{if(d){packs=d.packs;paint();}else at=0;},()=>{at=0;});}
    return `<div id="pkS">${html()}</div>`;}});
}

/* ---- tutor topics: the week and the reading the tutor used first. Never the question ---- */
if(live&&ROLE==="student"&&CLS.features.serverMarking){
  const ID=Object.fromEntries(Object.entries(READING_T).map(([id,t])=>[t,id])),ask=LS.sample;
  LS.sample=async(input,opts)=>{const out=await ask(input,opts);try{const m=/\nSOURCES:\n\[S1\] Reading [\d.]+ "([^"\n]+)"/.exec(String(Array.isArray(input)&&input[0]&&input[0].content));if(m&&ID[m[1]])fetch("/api/c/me/topics",{method:"POST",headers:{"content-type":"application/json","x-cai-csrf":"1"},body:JSON.stringify({week:NOW,topic:ID[m[1]]})}).catch(()=>{});}catch(e){}return out;};
  addSlot({view:"aikey",role:"student",html:()=>'<section class="card"><h3>What the tutor counts</h3><p class="small">When you ask the tutor, the Studio notes which reading it used, not your question. To count you once, the server turns your account into a code that is deleted when the week closes. After that, staff see only a rounded number for readings that enough different students asked about. The Studio also counts how many questions you asked. That count is in your own download, and staff do not see it.</p></section>'});
}
document.head.appendChild(Object.assign(document.createElement("style"),{textContent:`
#pk{display:flex;flex-direction:column;gap:18px;min-width:0}#pkS{display:flex;flex-direction:column;gap:20px}#pkS:empty{display:none}#pkS li{margin:4px 0}
.pklist{list-style:none;margin:0;padding:0}.pklist li{display:flex;flex-wrap:wrap;gap:4px 18px;justify-content:space-between;padding:10px 0;border-top:1px solid var(--line)}.pklist li>span:first-child{flex:1 1 320px;min-width:0}
.pkf{display:flex;flex-direction:column;gap:6px;font-weight:600;margin:12px 0}.pkf input,.pkf textarea{width:100%;font-weight:400}.pkset{border:0;padding:0;margin:12px 0;min-width:0}.pkset legend{font-weight:600;margin-bottom:6px}.pkset label{display:flex;gap:10px;align-items:flex-start;padding:6px 0;min-height:32px}.pkset input{margin-top:4px;flex:none}`}));
})();
