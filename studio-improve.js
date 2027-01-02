/* Dana's message with its value line, "Repair one skill", and the value ledger. All three are ungraded and shown to the student only.
   Runs after studio-progress.js. Uses IMPROVE (core/improve-core.js, the same rules as the server), MVS, REPAIRS and MISSIONS. */
/* the note beside a check that repeats last week's repair. studio-moves.js calls it on every redraw */
let improveMark=()=>"";
(function(){
if(!MVS)return;
const I=IMPROVE,live=!!window.CLS,F=live?CLS.features:{improve:true,ledger:true},API=MVS.API;
const NAME={critical:"Critical thinking",design:"Critical design",communication:"Communication",creativity:"Creativity"};
const q=s=>document.querySelector(s),first=live?F.firstWeek||1:1;
let D=null,err="",at=0,busy=false,loading=false,sends=0,pickSkill={},edit={},msg={};

/* ---- Dana's message, with who gains and what it costs ---- */
const VAL=[["who","Who gains"],["number","The number that moves"],["cost","What it costs"],["risk","What could go wrong"]];
addSlot({view:"week",role:"student",after:".story",html(){const w=ST.week||NOW,m=MISSIONS[w];if(!m||live&&w>NOW)return "";
  return `<section class="impm" aria-labelledby="impM"><h3 id="impM">This week's message from Dana</h3><p>${esc(m.msg)}</p>${m.value?`<dl>${VAL.map(([k,t])=>`<div><dt>${t}</dt><dd>${esc(m.value[k])}</dd></div>`).join("")}</dl>`:""}</section>`;}});
if(!F.improve&&!F.ledger)return;

/* ---- the record: from the server, or worked out here with the same rules in the open demo ---- */
function local(){const S=ST.improve||(ST.improve={rep:{},led:{}}),p=API.progress(),item=r=>(REPAIRS[r.week]||[]).find(x=>x.id===r.itemId);
  return {week:NOW,improve:{weakest:I.weakest(p.lines),items:Object.fromEntries(I.REPAIR_WEEKS.filter(w=>w<=NOW).map(w=>[w,(REPAIRS[w]||[]).map(x=>MARK.redactItem(x,"demo"))])),
    records:Object.values(S.rep).sort((a,b)=>a.week-b.week).map(r=>{const back=r.skill&&!r.early?I.recheckOf(r.skill,LSETS[r.week+1]):null;let seen=null;
      if(back&&r.week+1<=NOW){const d=API.week(r.week+1),v=back.itemId&&d.items.find(x=>x.id===back.itemId),a=v&&v.done?v.attempts.filter(x=>x.stage!=="before")[0]:null;seen=back.move?d.moves[back.move].done?"done":null:a?a.correct?"right":"wrong":null;}
      return Object.assign({},r,{back,seen,reveal:r.right!=null&&item(r)?MARK.revealItem(item(r)):null});})},
    ledger:Object.values(S.led).sort((a,b)=>a.week-b.week)};}
function saveLocal(path,b){const S=ST.improve,no=m=>{throw new Error(m);},now=new Date().toISOString();
  if(path==="/me/ledger")S.led[b.week]=Object.assign({at:now},b);
  else{const r=S.rep[b.week]||{week:b.week,skill:null,itemId:null,tries:0,right:null,text:"",note:null};
    if(b.note)r.note=b.note;else if(b.rule!==undefined)r.text=b.rule;
    else{const it=REPAIRS[b.week].find(x=>x.id===b.itemId),c=MARK.markItem(it,"only",{pick:b.pick}).correct;if(c===null)no("Choose an answer first.");Object.assign(r,{skill:it.comp,itemId:it.id,tries:r.tries+1});r.right=c?true:r.tries>=I.REPAIR_TRIES?false:null;}
    r.at=now;if(r.right!=null&&r.early===undefined){const k=r.week+1<=NOW&&I.recheckOf(r.skill,LSETS[r.week+1]),d=k&&API.week(r.week+1);r.early=!!(k&&(k.move?d.moves[k.move].done:(d.items.find(x=>x.id===k.itemId)||{}).done));}S.rep[b.week]=r;}
  save();return local();}
function load(force){if(!live){D=local();return;}if(busy||loading||!force&&Date.now()-at<30000)return;loading=true;const was=sends;
  fetch("/api/c/me/improve").then(r=>r.ok?r.json():null,()=>null).then(d=>{loading=false;if(was!==sends)return;at=Date.now();if(d){D=d;err="";}else if(!D)err="Your repairs didn't load.";paint();});}
async function send(path,body,w,focus){if(busy)return;busy=true;sends++;msg[w]="";
  try{if(live){const r=await fetch("/api/c"+path,{method:"POST",headers:{"content-type":"application/json","x-cai-csrf":"1"},body:JSON.stringify(body)}),j=await r.json().catch(()=>null);if(!r.ok||!j)throw new Error(j&&j.message||"The class server didn't answer. Try again.");D=j;at=Date.now();}
    else D=saveLocal(path,body);edit={};DRAFT.drop(did(w));}
  catch(e){msg[w]=e instanceof TypeError?"You seem to be offline. Your text is still here.":e.message;}
  busy=false;paint(msg[w]?"#impErr":focus);}

/* ---- what is typed is kept until it is saved ---- */
const did=w=>"i"+MV.nn(w)+"-improve",draft=w=>{const s=DRAFT.get(did(w));return s.d||(s.d={});};
const field=(w,k,label,o)=>{const v=draft(w)[k]!==undefined?draft(w)[k]:o&&o.v||"";return `<div class="impf"><label for="imp-${k}">${label}</label>${o&&o.help?`<span class="small soft" id="imph-${k}">${o.help}</span>`:""}<${o&&o.long?"textarea rows=\"2\"":"input type=\"text\" autocomplete=\"off\""} id="imp-${k}" maxlength="${o&&o.max||200}" data-impf="${w}|${k}" ${o&&o.help?`aria-describedby="imph-${k}"`:""} ${o&&o.long?`>${esc(v)}</textarea>`:`value="${esc(v)}">`}</div>`;};
const errHTML=w=>`<p id="impErr" class="imperr" role="alert" tabindex="-1">${esc(msg[w]||"")}</p>`;

/* ---- Repair one skill ---- */
const recOf=w=>D&&D.improve&&D.improve.records.find(r=>r.week===w);
const backWords=r=>!r.back?"":r.back.move?`You use it again in "Stretch it" in week ${r.week+1}.`:`A question on it comes back in week ${r.week+1}. Look for "Your recheck".`;
const seenWords=r=>r.seen==="right"?"Right on the first try in the recheck.":r.seen==="wrong"?"The recheck still caught you. Read your rule again.":r.seen==="done"?`Used again in week ${r.week+1}.`:r.week+1<=NOW&&r.back?`Recheck: week ${r.week+1}, not done yet.`:"";
function repairHTML(w){const kind=I.kindOfWeek(w);if(!F.improve||!kind||!D||!D.improve||w<first||w>NOW)return "";
  const d=MVS.WK[w];if(!d||!d.moves||!d.moves.judge.done&&!recOf(w))return "";
  const r=recOf(w),ended=!!d.ended,head=(t,x)=>`<section class="gcard imp" aria-labelledby="impR"><h3 id="impR" tabindex="-1">${t}</h3>${x||""}`;
  if(kind==="note"){if(r&&r.note&&!edit.note)return `${head("Your note to yourself")}<p><b>What got in the way:</b> ${esc(r.note.hard)}</p><p><b>Next week:</b> ${esc(r.note.next)}</p>${ended?"":'<button class="link" data-imp="editnote">Change it</button>'}</section>`;
    if(ended)return "";return `${head("Two lines before you move on",'<p class="small soft">About five minutes. Only you see this, and it isn\'t graded.</p>')}<form data-impform="note|${w}">${field(w,"hard","What got in your way this week?",{long:true,max:500,v:r&&r.note?r.note.hard:""})}${field(w,"next","What will you do differently next week?",{long:true,max:500,v:r&&r.note?r.note.next:""})}${errHTML(w)}<button class="btn sm">Save my note</button></form></section>`;}
  const items=D.improve.items[w]||[],weak=D.improve.weakest,skill=r&&r.skill||pickSkill[w]||weak,it=items.find(x=>x.comp===skill);if(!items.length||ended&&!r)return "";
  const choose=r&&r.skill?"":`<fieldset class="impk"><legend>${weak?"Skill":"Choose the skill you want to work on"}</legend>${I.IMPROVE_SKILLS.map(k=>`<label><input type="radio" name="impskill" value="${k}" data-impskill="${w}" ${k===skill?"checked":""}> ${NAME[k]}</label>`).join("")}</fieldset>`;
  const intro=`<p class="small soft">About five minutes. Only you see this. It isn't graded, and it never changes your answers or your credit.</p>${!r&&weak?`<p>Your first tries so far point to <b>${NAME[weak].toLowerCase()}</b>. You can choose another one.</p>`:""}`;
  if(!it)return `${head("Repair one skill",intro)}${choose}</section>`;
  const over=r&&r.right!=null,ask=`<p>${esc(it.case)}</p><h4 id="impQ">${esc(it.q)}</h4>`;
  if(!over)return `${head("Repair one skill",intro)}${choose}<form data-impform="pick|${w}|${it.id}">${r?`<p class="impno" id="impTry" tabindex="-1"><b>Not yet.</b> Look at the case again. You have one more try.</p>`:""}${ask}<div class="mvopts" role="radiogroup" aria-labelledby="impQ">${it.o.map(o=>`<label><input type="radio" name="imppick" value="${esc(o.id)}"> <span>${esc(o.t)}</span></label>`).join("")}</div>${errHTML(w)}<button class="btn sm">Check</button></form></section>`;
  const right=it.o.find(o=>o.id===r.reveal.a);
  return `${head(`${r.text?"Repaired":"Repair"}: ${NAME[skill].toLowerCase()}`)}${ask}<p class="mvwhy ${r.right?"ok":""}" id="impDone" tabindex="-1"><span><b>${r.right?"Right.":"Not this time."}</b> ${r.right?"":`The answer is: ${esc(right?right.t:"")} `}${esc(r.reveal.w)}</span></p>
   ${r.text&&!edit.rule?`<p><b>Your rule:</b> ${esc(r.text)}</p><p class="small soft">${backWords(r)}</p>${ended?"":'<button class="link" data-imp="editrule">Change my rule</button>'}`:ended?"":`<form data-impform="rule|${w}">${field(w,"rule","What will you check next time? Write one rule for yourself.",{long:true,max:500,v:r.text})}${errHTML(w)}<button class="btn sm">Save my rule</button></form>`}</section>`;}
improveMark=(w,id)=>{const r=recOf(w-1);return r&&r.back&&r.back.itemId===id?`<span class="impback">Your recheck${r.text?`. Your rule: ${esc(r.text)}`:""}</span>`:"";};

/* ---- the value ledger ---- */
const rowOf=w=>D&&D.ledger&&D.ledger.find(r=>r.week===w);
const ledgerTable=()=>`<div class="tw" tabindex="0" role="region" aria-label="Your value ledger"><table class="t"><thead><tr><th scope="col">Week</th>${VAL.map(([,t])=>`<th scope="col">${t}</th>`).join("")}<th scope="col">How sure</th></tr></thead><tbody>${D.ledger.map(r=>`<tr><th scope="row">${r.week}</th>${VAL.map(([k])=>`<td>${esc(r[k])}</td>`).join("")}<td>${esc(I.SURE[r.sure]||"")}</td></tr>`).join("")}</tbody></table></div>`;
function ledgerHTML(w){if(!F.ledger||!D||!D.ledger||w<first||w>NOW)return "";const d=MVS.WK[w],r=rowOf(w);if(!d||!d.moves||!d.moves.say.done&&!r)return "";const ended=!!d.ended;
  const last=w===14?"The board will ask this. Use your own project.":"One row a week. By week 14, this is your business case.";
  const file=D.ledger.length>=1&&w>=13?`<div class="row"><button class="btn sm ${r?"":"alt"}" data-imp="case">Download my business case</button><span class="small soft">One page, made in your browser.</span></div>`:"";
  if(r&&!edit.led||ended)return r||file?`<section class="gcard imp" aria-labelledby="impL"><h3 id="impL" tabindex="-1">Your value ledger</h3>${r?`<dl class="impdl">${VAL.map(([k,t])=>`<div><dt>${t}</dt><dd>${esc(r[k])}</dd></div>`).join("")}<div><dt>How sure</dt><dd>${esc(I.SURE[r.sure])}</dd></div></dl>`:""}${file}<div class="row">${ended?"":'<button class="link" data-imp="editled">Change this row</button>'}</div>${D.ledger.length>1?`<details><summary>All my rows (${D.ledger.length})</summary>${ledgerTable()}</details>`:""}</section>`:"";
  const v=r||{},s=draft(w).sure||v.sure;
  return `<section class="gcard imp" aria-labelledby="impL"><h3 id="impL" tabindex="-1">Add a row to your value ledger</h3><p class="small soft">Two minutes, about this week's lab. ${last} Only you see it, and it isn't graded.</p>
   <form data-impform="led|${w}">${field(w,"who","Who gains from it?",{v:v.who})}${field(w,"number","Which number would move, and by how much?",{v:v.number})}${field(w,"cost","What does it cost, in money or time?",{v:v.cost})}${field(w,"risk","What could go wrong?",{v:v.risk})}<fieldset class="impk"><legend>How sure are you?</legend>${Object.entries(I.SURE).map(([k,t])=>`<label><input type="radio" name="impsure" value="${k}" data-impsure="${w}" ${k===s?"checked":""}> ${t}</label>`).join("")}</fieldset>${errHTML(w)}<button class="btn sm">Save this row</button></form>${file}</section>`;}

/* ---- on the page ---- */
const weekHTML=w=>repairHTML(w)+ledgerHTML(w);
function progHTML(){if(!F.improve)return "";if(!D||!D.improve)return err?`<section class="card"><h3>Your repairs</h3><p>${esc(err)}</p></section>`:"";const L=D.improve.records.filter(r=>r.skill);
  return `<section class="card" aria-labelledby="impP"><h3 id="impP">Your repairs</h3><p class="small soft">One skill at a time, with a recheck the next week. Shown only to you.</p>${L.length?`<ul class="impl">${L.map(r=>`<li><b>Week ${r.week}: ${NAME[r.skill].toLowerCase()}</b>${r.text?`<span>${esc(r.text)}</span>`:""}<span class="small soft">${seenWords(r)}</span></li>`).join("")}</ul>`:"<p>None yet. After you finish \"Judge it\", the week page offers one.</p>"}</section>${D.ledger&&D.ledger.length?`<section class="card" aria-labelledby="impPL"><h3 id="impPL">Your value ledger</h3>${ledgerTable()}<div class="row"><button class="btn sm alt" data-imp="case">Download as a business case</button></div></section>`:""}`;}
function paint(focus){const b=q("#impweek"),a=document.activeElement,typing=b&&a&&b.contains(a)&&/^(INPUT|TEXTAREA)$/.test(a.tagName);
  if(b&&ST.view==="week"&&(focus||!typing))b.innerHTML=weekHTML(ST.week||NOW);const p=q("#impprog");if(p)p.innerHTML=progHTML();if(focus){const e=q(focus);if(e)e.focus();}}
addSlot({view:"week",role:"student",after:"#mvBoard",html(){const w=ST.week||NOW;if(w>NOW||w<first)return "";load();return `<div id="impweek">${weekHTML(w)}</div>`;}});
addSlot({view:"progress",role:"student",html(){load();return `<div id="impprog">${progHTML()}</div>`;}});
MVS.AFTER.push(()=>{if(ST.view==="week")paint();});// the week's moves can finish loading after this card was drawn
document.addEventListener("input",e=>{const f=e.target.dataset&&e.target.dataset.impf;if(!f)return;const [w,k]=f.split("|");draft(+w)[k]=e.target.value;DRAFT.put(did(+w));});
document.addEventListener("change",e=>{const t=e.target.dataset||{};if(t.impskill){pickSkill[+t.impskill]=e.target.value;msg={};paint(`[name="impskill"][value="${e.target.value}"]`);}
  else if(t.impsure){draft(+t.impsure).sure=e.target.value;DRAFT.put(did(+t.impsure));}});
document.addEventListener("submit",e=>{const f=e.target.closest&&e.target.closest("[data-impform]");if(!f)return;e.preventDefault();
  const [kind,w0,id]=f.dataset.impform.split("|"),w=+w0,val=k=>{const i=f.querySelector("#imp-"+k);return i?i.value.trim():"";},miss=(m,sel)=>{f.querySelector("#impErr").textContent=m;const x=f.querySelector(sel);if(x)x.focus();};
  if(kind==="pick"){const p=f.querySelector('[name="imppick"]:checked');if(!p)return miss("Choose an answer first.",'[name="imppick"]');return send("/me/improve",{week:w,itemId:id,pick:p.value},w,"#impDone, #impTry");}
  if(kind==="rule"){const rule=val("rule"),m=I.ruleProblem(rule);return m?miss(m.text,"#imp-rule"):send("/me/improve",{week:w,rule},w,"#impR");}
  if(kind==="note"){const note={hard:val("hard"),next:val("next")},m=I.noteProblem(note);return m?miss(m.text,"#imp-"+m.at):send("/me/improve",{week:w,note},w,"#impR");}
  const s=f.querySelector('[name="impsure"]:checked'),row={who:val("who"),number:val("number"),cost:val("cost"),risk:val("risk"),sure:s?s.value:""},m=I.ledgerProblem(row);
  return m?miss(m.text,m.at==="sure"?'[name="impsure"]':"#imp-"+m.at):send("/me/ledger",Object.assign({week:w},row),w,"#impL");});
document.addEventListener("click",e=>{const t=e.target.closest&&e.target.closest("[data-imp]");if(!t)return;const k=t.dataset.imp;
  if(k==="case"){const c=window.CLS&&CLS.cls||{};evSave("business-case.html",EVD.caseFile({name:PERSONAS.student.name,course:c.name||"CAI 3801",term:c.term||termName(),date:evToday(),rows:D.ledger.map(r=>Object.assign({topic:LV(r.week).t,sureText:I.SURE[r.sure]},r))}));toast("Business case downloaded");return;}
  edit={[k.slice(4)]:true};paint(k==="editled"?"#imp-who":k==="editrule"?"#imp-rule":"#imp-hard");});

document.head.appendChild(Object.assign(document.createElement("style"),{textContent:`
.impm{margin-top:20px;border-left:4px solid var(--lime);padding:4px 0 4px 16px;display:flex;flex-direction:column;gap:10px;max-width:760px}.impm h3{font-size:18px}.impm p{font-size:17px;max-width:66ch}
.impm dl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 24px;margin:0}.impm dt,.impdl dt{font-size:14px;color:var(--muted);font-weight:700}.impm dd,.impdl dd{margin:0;overflow-wrap:anywhere}
#impweek,#impprog{display:flex;flex-direction:column;gap:20px}#impweek:empty,#impprog:empty{display:none}.imp form{display:flex;flex-direction:column;gap:14px;align-items:flex-start}.imp h4{font-size:17px}
.impf{display:flex;flex-direction:column;gap:4px;width:100%}.impf label{font-weight:700}.impf input,.impf textarea{width:100%;min-height:44px}.imp .mvopts{width:100%}
.impk{border:0;padding:0;margin:0;display:flex;flex-wrap:wrap;gap:4px 18px}.impk legend{font-weight:700;margin-bottom:4px}.impk label{display:inline-flex;gap:8px;align-items:center;min-height:32px}
.imperr:empty{display:none}.imperr{color:var(--loss);font-weight:600}.impno{border-left:4px solid var(--loss);padding-left:14px}.impback{background:color-mix(in srgb,var(--lime) 30%,var(--sheet));color:var(--ink);border-radius:6px;padding:0 8px;font-weight:700}
.impdl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 24px;margin:0}.impl{list-style:none;padding:0;display:flex;flex-direction:column}.impl li{display:flex;flex-direction:column;gap:2px;padding:10px 0;border-top:1.5px dashed var(--line);overflow-wrap:anywhere}.imp .link,.imp summary{min-height:28px}.imp summary{cursor:pointer;font-weight:700}
@media (max-width:640px){.impm dl,.impdl{grid-template-columns:minmax(0,1fr)}}`}));
})();
