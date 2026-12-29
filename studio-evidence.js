/* Portfolio, study packs, Canvas files, term report.
   Runs after the rest of the Studio. Uses addView and addSlot (studio.src.html) and CLS (studio-server.js). */
/* ---- Canvas files (faculty): setup files, weekly practice credit and imports. The rules are on the server (canvas-files.js). ---- */
/* ---- met or not met lines: what a student sees before handing in, when work is graded here with rubric version 4 ---- */
if(window.CLS&&CLS.features.metRubric&&CLS.features.gradebook!=="canvas")(function metLines(){
  const _lines=skillLinesHTML;skillLinesHTML=w=>_lines(w,false);
  const _panel=actPanel;actPanel=function(l,a){return _panel(l,a).replace("graded on these three, 5 points each","each one is marked met or not met");};
})();
(function canvasFilesPage(){
  if(!window.CLS||CLS.role!=="faculty")return;
  let D=null,failed=false,busy=false;
  /* what each card is showing: the chosen file's text and the server's answer about it */
  const C={gb:null,miss:null,out:null,credit:null,course:"",week:0,mweek:"",oweek:0};
  const n=(x,one,many)=>`${x} ${x===1?one:many||one+"s"}`,when=t=>t?new Date(t).toLocaleString([],{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}):"";
  const draw=focus=>{if(ST.view!=="canvasfiles")return;render();const f=focus&&document.querySelector(focus);if(f)f.focus();};
  async function load(){if(busy)return;busy=true;const r=await CLS.get("/canvas-files");busy=false;failed=!r;if(r){D=r;if(!D.courses.some(c=>c.id===C.course))C.course=D.courses[0]?D.courses[0].id:"";
    if(!C.week){const ready=D.weeks.filter(w=>w.ready);C.week=ready.length?ready[ready.length-1].week:D.firstWeek;C.oweek=C.week;}}draw();}
  const problems=(L,name)=>L&&L.length?`<div class="panel cvprob"><p class="small"><b>${n(L.length,"thing")} to look at</b></p><ul class="small">${L.slice(0,60).map(p=>`<li>${typeof p==="string"?esc(p):`<b>${esc(p.name)}</b>: ${esc(p.why)}`}</li>`).join("")}</ul>${L.length>60?`<p class="tiny soft">And ${L.length-60} more.</p>`:""}</div>`:"";
  const weekSel=(id,cur,any)=>`<select id="${id}">${any?`<option value="">In the file</option>`:""}${Array.from({length:14},(_,i)=>i+1).map(w=>`<option value="${w}" ${w===+cur?"selected":""}>Week ${w}</option>`).join("")}</select>`;
  const courseSel=id=>D.courses.length>1?`<label class="small">Canvas course <select id="${id}">${D.courses.map(c=>`<option value="${esc(c.id)}" ${c.id===C.course?"selected":""}>${esc(c.label)}</option>`).join("")}</select></label>`:"";
  const pick=(k,label)=>`<label class="small">${label} <input type="file" accept=".csv,text/csv" data-cffile="${k}"></label>`;
  const steps=a=>`<ol class="small cfsteps">${a.map(x=>`<li>${x}</li>`).join("")}</ol>`;

  function modeCard(){const cv=D.gradebook==="canvas",o=D.open;
    return `<section class="card"><h3>Where this class hands in and grades work</h3><p><b>${cv?"Canvas":"The Studio"}</b></p>
      ${cv?`<p class="small">Students copy or download their work from the Studio and hand it in on Canvas. Grades live only in Canvas.</p>${o?`<p class="small">${n(o,"submission")} from before the move ${o===1?"is":"are"} still open. <button class="btn sm alt" data-cfclose>Close ${o===1?"it":"them"}</button></p>`:""}<details class="small"><summary>Use the Studio instead</summary><p>Students would submit here and TAs would grade here. Grades then need a file to reach Canvas.</p><button class="btn sm alt" data-cfmode="studio">Switch to the Studio</button></details>`
      :`<p class="small">Move the class to Canvas and students hand in there. Released grades stay readable here.</p>${o?`<p class="small"><b>${n(o,"submission")} still open.</b> Release ${o===1?"it":"them"} in the grading queue, or close ${o===1?"it":"them"}. Students then hand closed work in on Canvas.</p><div class="row"><button class="btn sm alt" data-v="queue">Open the queue</button><button class="btn sm alt" data-cfclose>Close ${o===1?"it":"all "+o}</button></div>`:`<button class="btn sm" data-cfmode="canvas">Switch to Canvas</button>`}`}</section>`;}
  function gbCard(){const g=C.gb;
    return `<section class="card" id="cf-gb"><h3>1. Students and columns from Canvas</h3><p class="small">The Studio needs Canvas's own IDs, so credit goes to the right student. Scores in the file are not stored.</p>
      ${steps(["In Canvas, open <b>Grades</b>, then <b>Export</b>, then <b>Export Entire Gradebook</b>.","Choose that file here and check the numbers.","Save it. Do the same for each Canvas course, and again whenever you add a column."])}
      ${D.courses.length?`<div class="tw"><table class="t"><tr><th>Canvas course</th><th class="n">Students</th><th>Practice columns</th><th>Uploaded</th><th aria-label="Actions"></th></tr>${D.courses.map(c=>`<tr><td>${esc(c.label)}</td><td class="n">${c.students}</td><td class="small">${c.weeks.length?(c.weeks.length===1?"Week ":"Weeks ")+c.weeks.join(", "):"None yet"}</td><td class="small">${esc(when(c.importedAt))}</td><td class="n"><button class="link small" data-cfremove="${esc(c.id)}" aria-label="Remove ${esc(c.label)}">Remove</button></td></tr>`).join("")}</table></div>`:""}
      ${pick("gb","Gradebook file (CSV)")}
      ${g?`<div role="status">${g.r.ok?`<p class="small"><b>${esc(g.name)}</b>: ${n(g.r.students,"student")}, sections ${esc(g.r.sections.join(", ")||"none")}, ${g.r.columns.length?`practice columns for ${g.r.columns.length===1?"week":"weeks"} ${g.r.columns.map(c=>c.week).join(", ")}`:"no practice columns yet"}.${g.r.replaces?` This replaces ${esc(g.r.replaces)}.`:""}</p>`:`<p class="small"><b>${esc(g.name)}</b> can't be used.</p>`}${problems(g.r.problems)}</div>${g.r.ok?'<button class="btn sm" data-cfsave="gb">Save students and columns</button>':""}`:""}</section>`;}
  function setupCard(){
    return `<section class="card" id="cf-setup"><h3>2. Setup files for Canvas</h3><p class="small">Try each file in a Canvas test course first.</p>
      <div class="cfgrid"><div><h4>Practice columns</h4><p class="small">Adds one gradebook column for each week. Import it under Grades, Import.</p>${D.courses.length?`${courseSel("cf-ccourse")}<div class="row"><label class="small">From ${weekSel("cf-from",D.firstWeek)}</label><label class="small">to ${weekSel("cf-to",14)}</label><label class="small">Points <input type="number" id="cf-points" min="0.5" max="1000" step="0.5" value="1" style="width:80px"></label></div><button class="btn sm" data-cfcols>Download columns</button>`:'<p class="small soft">Upload a gradebook first (step 1).</p>'}</div>
      <div><h4>Outcomes</h4><p class="small">The course's 15 competencies, each met or not met. Import it under Outcomes.</p><a class="btn sm" href="/api/c/canvas-files/setup/outcomes.csv" download>Download outcomes</a></div>
      <div><h4>Lab rubrics</h4><p class="small">One rubric for each weekly lab, met or not met on each line. Compare it with Canvas's own template before you import.</p><a class="btn sm" href="/api/c/canvas-files/setup/rubrics.csv" download>Download rubrics</a></div>
      <div><h4>Checklist</h4><p class="small">Same weights, scale and missing-work policy in every section. Outcomes are attached to rubrics by hand.</p><a class="btn sm alt" href="/api/c/canvas-files/setup/checklist.html" target="_blank" rel="noopener">Open the checklist<span class="sr-only"> (new tab)</span></a></div></div></section>`;}
  function creditCard(){const p=C.credit,sent=D.sent.filter(s=>s.week===C.week&&s.course===C.course)[0];
    return `<section class="card" id="cf-credit"><h3>3. Weekly practice credit</h3><p class="small">One file for each week and Canvas course, after the week closes. Credit is for finishing the four moves, never for right answers.</p>
      ${!D.creditReady?'<p class="small soft">Not available yet. It needs practice that is marked on the server.</p>':!D.courses.length?'<p class="small soft">Upload a gradebook first (step 1).</p>':`<div class="row"><label class="small">Week <select id="cf-week">${D.weeks.map(w=>`<option value="${w.week}" ${w.week===C.week?"selected":""} ${w.ready?"":"disabled"}>Week ${w.week}${w.ready?"":w.week<D.firstWeek?" (before the Studio)":" (still open)"}</option>`).join("")}</select></label>${courseSel("cf-course")}<button class="btn sm" data-cfpreview ${D.weeks.some(w=>w.ready)?"":"disabled"}>Preview</button></div>
      ${sent?`<p class="small">Last file: ${esc(when(sent.at))}, ${n(sent.count,"student")}.</p>`:""}`}
      ${p?`<div role="status"><p><b>${esc(p.column)}</b></p><div class="stats"><div class="stat"><span>In the file</span><b>${p.students}</b></div><div class="stat"><span>Credit (${p.points})</span><b>${p.credited}</b></div><div class="stat"><span>No credit (0)</span><b>${p.zero}</b></div><div class="stat"><span>Dropped, left out</span><b>${p.dropped}</b></div></div>
        ${p.noAccount.length?`<details class="small"><summary>${n(p.noAccount.length,"student has","students have")} no Studio account and get${p.noAccount.length===1?"s":""} 0</summary><p>${p.noAccount.map(esc).join("; ")}</p></details>`:""}
        ${p.unlinkedAccounts.length?`<details class="small"><summary>${n(p.unlinkedAccounts.length,"Studio account is","Studio accounts are")} not linked to the roster</summary><p>${p.unlinkedAccounts.map(esc).join("; ")}</p></details>`:""}
        ${p.notes.map(x=>`<p class="small">${esc(x)}</p>`).join("")}${problems(p.problems)}
        ${p.changes.length?`<div class="tw"><table class="t"><caption class="small">Changed since the last file (${p.changes.length})</caption><tr><th>Student</th><th>Section</th><th class="n">Sent</th><th class="n">Now</th></tr>${p.changes.slice(0,100).map(c=>`<tr><td>${esc(c.name)}</td><td>${esc(c.section)}</td><td class="n">${c.from??"–"}</td><td class="n">${c.to}</td></tr>`).join("")}</table></div>`:p.sentAt?'<p class="small">Nothing changed since the last file.</p>':""}
        ${p.problems.length?'<p class="small">Students in the list above are not in the file. Fix them, or enter their credit in Canvas by hand.</p>':""}
        <div class="row">${p.changes.length?`<button class="btn sm" data-cffinal="changes">Download the changes</button>`:""}<button class="btn sm ${p.changes.length?"alt":""}" data-cffinal="all">Download ${p.sentAt?"the whole week again":"the file"}</button></div><p class="tiny soft">In Canvas, open Grades, then Import. Check that only this column changes before you save.</p></div>`:""}</section>`;}
  function importCards(){const m=C.miss,o=C.out;
    return `<section class="card" id="cf-miss"><h3>4. Missing work from Canvas</h3><p class="small">Tells TAs which labs a student has not handed in. The file needs a login or Canvas ID column, and an assignment column or one column for each assignment. Each upload replaces the list.</p>
      ${D.missing?`<p class="small">Now: ${n(D.missing.count,"item")}, from ${esc(when(D.missing.at))}. ${D.missing.count?'<button class="link small" data-cfclear>Nobody has missing work: clear the list</button>':""}</p>`:""}
      <div class="row"><label class="small">Week ${weekSel("cf-mweek",C.mweek,true)}</label>${pick("miss","Missing work file (CSV)")}</div>
      ${m?`<div role="status"><p class="small"><b>${esc(m.name)}</b>: ${n(m.r.count,"missing item")} for ${n(m.r.students,"student")}.${Object.keys(m.r.byWeek).length?" "+Object.entries(m.r.byWeek).map(([w,x])=>`Week ${w}: ${x}`).join(", ")+".":""}</p>${problems(m.r.problems)}</div>${m.r.ok?'<button class="btn sm" data-cfsave="miss">Save the list</button>':""}`:""}</section>
    <section class="card" id="cf-out"><h3>5. Outcome results from Canvas</h3><p class="small">Save a copy every week. Canvas keeps only the latest result, so a skipped week can't be recovered.</p>
      ${steps(["In Canvas, open <b>Grades</b>, then <b>Learning Mastery</b>, then <b>Export report</b>.","Choose the week, then the file. Upload one file for each Canvas course."])}
      ${D.outcomes.length?`<p class="small">Saved: ${D.outcomes.map(x=>`Week ${x.week} (${n(x.students,"student")})`).join(", ")}.</p>`:""}
      <div class="row"><label class="small">Week ${weekSel("cf-oweek",C.oweek)}</label>${pick("out","Learning Mastery file (CSV)")}</div>
      ${o?`<div role="status"><p class="small"><b>${esc(o.name)}</b>, Week ${o.r.week}: ${n(o.r.students,"student")}, ${n(o.r.outcomes.length,"outcome")}, ${n(o.r.results,"result")}.${o.r.replaces?` Replaces ${n(o.r.replaces,"student")} saved for this week.`:""}</p>${problems(o.r.problems)}</div>${o.r.ok?'<button class="btn sm" data-cfsave="out">Save this week</button>':""}`:""}</section>`;}
  function html(){if(!D){if(!failed)load();return `<div class="page"><h2>Canvas files</h2>${failed?'<section class="card" role="alert"><p><b>This page did not load.</b> Check your connection, then try again.</p><button class="btn sm" data-cfretry>Try again</button></section>':'<p class="soft" role="status">Loading…</p>'}</div>`;}
    return `<div class="page cfpage"><h2>Canvas files</h2><p class="soft lede">Files that go to Canvas and come back. Nothing is sent on its own.</p>${modeCard()}${gbCard()}${setupCard()}${creditCard()}${importCards()}</div>`;}

  const ROUTE={gb:"/canvas-files/gradebook",miss:"/canvas-files/missing",out:"/canvas-files/outcomes"};
  const bodyOf=(k,text)=>k==="miss"?{text,...(C.mweek?{week:+C.mweek}:{})}:k==="out"?{text,week:+C.oweek}:{text};
  async function check(k){const f=C[k];if(!f)return;const r=await CLS.post(ROUTE[k],bodyOf(k,f.text));C[k]=r?{...f,r}:null;draw(r&&r.ok?`[data-cfsave="${k}"]`:`[data-cffile="${k}"]`);}
  function download(name,text){const u=URL.createObjectURL(new Blob([text],{type:"text/csv;charset=utf-8"})),a=document.createElement("a");a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),10000);}
  const val=id=>(document.getElementById(id)||{}).value;
  async function onChange(e){const t=e.target,k=t.dataset.cffile;
    if(k){const f=t.files[0];if(!f)return;if(f.size>3.5e6){toast("That file is too large. Export one Canvas course at a time.");t.value="";return;}C[k]={name:f.name,text:await f.text()};await check(k);return;}
    if(t.id==="cf-week"||t.id==="cf-course"||t.id==="cf-ccourse"){if(t.id==="cf-week")C.week=+t.value;else C.course=t.value;C.credit=null;draw("#"+t.id);}
    if(t.id==="cf-mweek"){C.mweek=t.value;if(C.miss)check("miss");}
    if(t.id==="cf-oweek"){C.oweek=+t.value;if(C.out)check("out");}}
  async function onClick(e){const g=s=>e.target.closest(s);let b;
    if(g("[data-cfretry]")){failed=false;draw();return;}
    if(b=g("[data-cfsave]")){const k=b.dataset.cfsave;b.disabled=true;const r=await CLS.post(ROUTE[k],{...bodyOf(k,C[k].text),apply:true});if(r&&r.saved){C[k]=null;if(k==="gb")C.credit=null;toast("Saved");await load();draw(`[data-cffile="${k}"]`);}else b.disabled=false;return;}
    if(b=g("[data-cfremove]")){if(!await confirmDialog({title:"Remove this Canvas course from the Studio?",body:"Its record of sent credit is removed too. Nothing changes in Canvas.",ok:"Remove course"}))return;if(await CLS.post("/canvas-files/gradebook/remove",{course:b.dataset.cfremove})){C.credit=null;toast("Removed");load();}return;}
    if(g("[data-cfclear]")){if(await CLS.post("/canvas-files/missing/clear")){toast("List cleared");load();}return;}
    if(g("[data-cfcols]")){const q=new URLSearchParams({course:C.course,from:val("cf-from"),to:val("cf-to"),points:val("cf-points")});
      const r=await fetch("/api/c/canvas-files/setup/columns.csv?"+q).catch(()=>null);if(!r||!r.ok){const j=r?await r.json().catch(()=>({})):{};toast(j.message||"The file didn't download. Try again.");return;}download("canvas-practice-columns.csv",await r.text());return;}
    if(b=g("[data-cfpreview]")){b.disabled=true;C.credit=await CLS.post("/canvas-files/credit/preview",{week:C.week,course:C.course});draw("[data-cffinal],[data-cfpreview]");return;}
    if(b=g("[data-cffinal]")){b.disabled=true;const r=await CLS.post("/canvas-files/credit/file",{week:C.week,course:C.course,stamp:C.credit.stamp,...(b.dataset.cffinal==="changes"?{only:"changes"}:{})});if(r){download(r.name,r.text);toast(`${r.name}: ${n(r.rows,"row")}`);C.credit=null;load();}else b.disabled=false;return;}
    if(g("[data-cfclose]")){if(!await confirmDialog({title:`Close ${n(D.open,"open submission")}?`,body:"No grade is released for them, and this can't be undone. Students can still read their work and hand it in on Canvas.",ok:"Close them"}))return;await CLS.post("/class/submissions/close",{count:D.open});load();return;}
    if(b=g("[data-cfmode]")){const to=b.dataset.cfmode;if(!await confirmDialog(to==="canvas"?{title:"Switch to Canvas?",body:"Students then hand in on Canvas, and the grading pages here are hidden.",ok:"Switch to Canvas"}:{title:"Switch to the Studio?",body:"Students then submit here, and TAs grade here.",ok:"Switch to the Studio"}))return;if(await CLS.post("/class/features",{gradebook:to}))location.reload();else load();}}
  addView({id:"canvasfiles",title:"Canvas files",icon:"plan",roles:["faculty"],before:"planner",html,bind:el=>{const p=el.querySelector(".page");if(p){p.onchange=onChange;p.onclick=onClick;}}});
  const at=STAFF_ORDER.faculty.findIndex(x=>x[0]==="planner");STAFF_ORDER.faculty.splice(at+1,0,["canvasfiles","Canvas files"]);
})();

/* =================== end-of-term evidence =================== */
/* ---- plain functions, tested in tests/evidence-page.test.js ---- */
const EVD=(()=>{
const e=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const last=(v,s)=>[...v.attempts].reverse().find(a=>a.stage===s);
const T=(list,id)=>((list||[]).find(x=>x.id===id)||{}).t||"";
/* A finished answer as a piece for the portfolio: {id, week, move, title, parts:[[heading, text, who]]}. Null when it isn't
   finished or is one of the private questions. No key, staff example or verdict goes in, because the file can be passed on. */
function piece(v){if(!v||!v.done||/-(matched|creative|own)$/.test(v.id))return null;
  const it=v.item,f=(last(v,"after")||last(v,"only")||{}).response,b=(last(v,"before")||{}).response,ai=v.ai||{},make=(title,parts)=>({id:v.id,week:v.week,move:v.move,title,parts:parts.filter(p=>p[1])});
  if(v.move==="design")return f&&make("Design card",[["The task",it.task,"task"],["User",f.fields.user],["Decision",f.fields.decision],["Failure test",f.fields.fail],["Approver",f.fields.approver]]);
  if(v.move==="say")return f&&make(it.title||"Brief",[["For",it.reader,"task"],["The task",it.prompt,"task"],["My brief",f.text]]);
  if(v.move==="stretch"){const own=(b||f||{}).own;return own?make("My idea first",[["The problem",it.problem,"task"],["The limit",it.limit,"task"],["My idea",own],["The AI's idea",ai.idea,"ai"],["What I did with it",f&&f.why?`${({kept:"I kept the AI's idea.",changed:"I changed the AI's idea.",rejected:"I turned the AI's idea down."})[f.ai]||""} ${f.why}`.trim():""]]):null;}
  if(it.k==="call")return f&&b&&make(f.pick===b.pick?"I kept my call":"I changed my call",[["The case",it.case||it.q,"task"],["My first call, before I saw the AI",T(it.o,b.pick)],["What the AI said",`${T(it.o,ai.pick)}${/[.!?]$/.test(T(it.o,ai.pick))?"":"."} ${ai.say||""}`,"ai"],["My final call",T(it.o,f.pick)]]);
  if(it.k==="teach")return f&&f.text?make("I corrected an explanation",[["What I was told",(it.parts||[]).map(p=>typeof p==="string"?p:p.t).join(" "),"ai"],["What I said",f.text]]):null;
  return null;}
/* one self-contained page: no scripts, no links, nothing loaded from elsewhere */
const CSS="body{font:17px/1.55 Georgia,'Times New Roman',serif;color:#10241c;background:#fff;max-width:44rem;margin:0 auto;padding:2.5rem 1.25rem}h1,h2,h3{font-family:system-ui,sans-serif;line-height:1.2}h1{font-size:2.2rem;color:#006747;margin:0}h2{font-size:1.35rem;color:#006747;margin:0 0 .2rem}h3{font-size:.95rem;margin:1rem 0 .15rem}p{margin:.2rem 0 .6rem;white-space:pre-line;overflow-wrap:anywhere}.by{font-family:system-ui,sans-serif;color:#44554d}article{border-top:3px solid #006747;padding:1.1rem 0 .6rem;margin-top:1.8rem}.task p,.ai p{color:#44554d}.ai p{border-left:3px solid #cfc493;padding-left:.8rem}.why{background:#f3f0dd;padding:.7rem 1rem;border-radius:8px}table{border-collapse:collapse;width:100%;font:14px/1.4 system-ui,sans-serif}th,td{border-bottom:1px solid #b9c7bf;padding:.45rem .5rem;text-align:left;vertical-align:top}.wrap{overflow-x:auto}@media print{body{padding:0;font-size:11.5pt;max-width:none}article,tr{break-inside:avoid}h2,h3{break-after:avoid}}";
const page=(title,body)=>`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>${e(title)}</title><style>${CSS}</style></head><body>${body}</body></html>`;
const NAMES={judge:"Judge it",design:"Design it",say:"Say it",stretch:"Stretch it",activity:"In class"};
function portfolioFile({name,course,term,date,picks}){
  return page(`${name}: AI and analytics portfolio`,`<header><h1>${e(name)}</h1><p class="by">AI and analytics portfolio. ${e([course,term].filter(Boolean).join(", "))}. ${e(date)}</p></header><main>${picks.map(p=>`<article><h2>${NAMES[p.move]}: ${e(p.title)}</h2><p class="by">Week ${+p.week}</p>${p.why?`<div class="why"><h3>Why I picked it</h3><p>${e(p.why)}</p></div>`:""}${p.parts.map(([h,t,who])=>`<section class="${who==="task"||who==="ai"?who:"mine"}"><h3>${e(h)}</h3><p>${e(t)}</p></section>`).join("")}</article>`).join("")}</main><footer><p class="by">I wrote these pieces for the course. Parts marked as the AI's are not mine. Case data is made up.</p></footer>`);}
const SRC={canvas:"weekly copies of outcome results from Canvas",studio:"lab grades released in the Studio with the met or not met rubric"};
/* one line of the term report in words */
function lineWords(l,min){if(!l.shown)return `Not enough evidence. Fewer than ${min} students have results in both halves of the term.`;
  return `${cap(l.early.text)} met the line early and ${l.late.text} met it late, for about ${l.people} students.${l.moved?` ${cap(l.moved.up.text)} moved up, ${l.moved.same.text} stayed and ${l.moved.down.text} moved down.`:""}${l.sections?` Late results by section run from ${l.sections.low.text} to ${l.sections.high.text}.`:""}`;}
const cap=s=>s[0].toUpperCase()+s.slice(1);
function agreeWords(a,min){if(!a)return `Not shown until ${min} different students' work has been marked twice.`;
  return `The two markers agree on ${a.percent}% of ${a.n} pieces. ${a.kappa==null?"Every mark was the same, so we can't tell agreement from luck.":`Allowing for luck: ${a.kappa.toFixed(2)}.`}${a.few?" With fewer than 20 pieces, these figures can change a lot.":""}`;}
const LUCK="Two markers can agree by luck. The figure that allows for luck is 0 when luck explains it all and 1 when they always agree.";
const signed=n=>(n>0?"up ":n<0?"down ":"no change, ")+Math.abs(n);
function testWords(t){if(!t)return "";if(!t.shown)return "Too few students took both tests to show a result.";
  const c=t.change;return `About ${t.people} students took both tests. On questions they had not seen before, they got ${t.week1}% right in week 1 and ${t.week14}% in week 14. That is ${signed(c.value)} points, and the likely range is ${c.low} to ${c.high}.${t.spread==null?"":` Students differ: a typical student's own change is within about ${t.spread} points of that.`}${t.balanced?"":" One version of the test had too few people, so part of this may come from one version being harder."}`;}
const CAUTION="This shows how results changed over the term. It doesn't show that the Studio caused the change, because there is no comparison group. Students took both tests at home, so nobody checked that they worked alone.";
function reportFile(d,date){
  return page(`Term report: ${d.className}`,`<header><h1>Term report</h1><p class="by">${e([d.className,d.term].filter(Boolean).join(", "))}. ${e(date)}</p></header><main><p>Source: ${SRC[d.source]}. Early is weeks 1 to 7 and late is weeks 8 to 14. Both describe the same students. Numbers are rounded, and nothing is shown for fewer than ${d.min} students. ${LUCK}</p>
   <div class="wrap"><table><thead><tr><th scope="col">Competency</th><th scope="col">Early and late</th><th scope="col">Pieces</th><th scope="col">Two markers</th><th scope="col">One change made</th></tr></thead><tbody>${d.lines.map(l=>`<tr><th scope="row">${e(l.name)}</th><td>${e(lineWords(l,d.min))}</td><td>${l.results==null?"Too few":"About "+l.results}</td><td>${e(agreeWords(l.agreement,d.min))}</td><td>${e(l.change||"None recorded")}</td></tr>`).join("")}</tbody></table></div>
   ${d.tests?`<h2>Week 1 and week 14 tests</h2><p>${e(testWords(d.tests))}</p>${d.tests.shown?`<p>${CAUTION}</p>`:""}`:""}${d.source==="canvas"?"<p>Canvas keeps only the latest result for each student, so a week without a saved copy is missing here.</p>":""}</main>`);}
return {piece,portfolioFile,reportFile,lineWords,agreeWords,testWords,CAUTION,LUCK,NAMES,SRC,esc:e};
})();
function evSave(name,html){const u=URL.createObjectURL(new Blob([html],{type:"text/html;charset=utf-8"})),a=document.createElement("a");a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),10000);}
const evToday=()=>new Date().toLocaleDateString("en-US",{month:"long",day:"numeric",year:"numeric"});

/* ---- the student's portfolio: best four pieces, one file, made in this browser ---- */
(function portfolioPage(){
  if(!MVS)return;const API=MVS.API,MOVE=["judge","design","say","stretch"];
  let ALL=null,ACT=[],err="",busy=false,at=0;
  const P=()=>{const p=ST.port&&typeof ST.port==="object"?ST.port:(ST.port={});p.pick=p.pick||{};p.why=p.why||{};p.also=Array.isArray(p.also)?p.also:[];return p;};
  /* The open demo has no history, so Maya gets a few made-up pieces until real ones exist. */
  const SAMPLE=[
    {id:"s-judge",week:4,move:"judge",title:"I changed my call",parts:[["The case","Chair sales fell 12% in the East after a price rise in every region. Did the price cause it?","task"],["My first call, before I saw the AI","Yes, the price rise caused it."],["What the AI said","Not shown yet. The price rose everywhere, but sales fell only in the East.","ai"],["My final call","Not shown yet. Look at what else changed in the East."]]},
    {id:"s-design",week:9,move:"design",title:"Design card",parts:[["The task","Design a helper that sorts refund emails.","task"],["User","The two people on the evening refund desk."],["Decision","Which emails need a person tonight and which can wait until morning."],["Failure test","Send it an angry email with no order number. It should pass it to a person and not guess."],["Approver","The desk lead approves any refund over $50."]]},
    {id:"s-say",week:7,move:"say",title:"Brief",parts:[["For","Dana Reyes, VP of Sales","task"],["My brief","Hold the table discount at 20%. At 30%, we lose about $14 on each table, and the extra sales don't make up for it. I'd check March returns before we decide on chairs."]]},
    {id:"s-stretch",week:10,move:"stretch",title:"My idea first",parts:[["The problem","Buyers wait two days for approval.","task"],["My idea","Let the buyer see the approval rule before asking, so half of the questions never get sent."],["The AI's idea","Add an agent that approves small orders at once.","ai"],["What I did with it","I changed the AI's idea. Small orders can go through at once, but only when the buyer has ticked the rule."]]}];
  const sample=()=>API.local&&ALL&&!ALL.length;
  const list=()=>sample()?SAMPLE:ALL||[];
  async function load(){if(busy||ALL&&Date.now()-at<30000)return;busy=true;err="";
    try{const out=[],take=d=>{for(const v of [...(d.items||[]),...Object.values(d.written||{})]){const p=EVD.piece(v);if(p)out.push(p);}};
      if(API.local)for(let w=1;w<=14;w++)take(API.week(w));
      else{const p=await API.progress();for(const w of p.weeks)if(w.week<=NOW&&MOVE.some(k=>w.moves[k].have))take(await API.week(w.week));
        const r=await fetch("/api/c/me/moment-pieces").then(x=>x.ok?x.json():null,()=>null);
        ACT=((r&&r.pieces)||[]).filter(x=>x.text&&x.text.trim()).map(x=>({id:`act-${x.week}-${x.kind}`,week:x.week,move:"activity",title:"Class activity",parts:[["What I wrote",x.text]]}));}
      ALL=out;at=Date.now();}
    catch(x){err=x.message||"Your work didn't load.";}
    busy=false;}
  const first=p=>{const m=p.parts.find(x=>x[2]!=="task"&&x[2]!=="ai");const t=m?m[1]:"";return t.length>110?t.slice(0,108).replace(/\s+\S*$/,"")+"...":t;};
  const full=p=>`<dl class="pfp">${p.parts.map(([h,t,who])=>`<dt>${esc(h)}</dt><dd class="${who||"mine"}">${esc(t)}</dd>`).join("")}</dl>`;
  const chosen=()=>{const s=P(),all=list();return MOVE.map(k=>{const p=all.find(x=>x.id===s.pick[k]&&x.move===k);return p&&Object.assign({why:(s.why[k]||"").trim()},p);}).filter(Boolean).concat(ACT.filter(x=>s.also.includes(x.id)));};
  function moveHTML(k){const s=P(),L=list().filter(p=>p.move===k).sort((a,b)=>b.week-a.week),cur=L.find(p=>p.id===s.pick[k]);
    if(!L.length)return `<section class="card" aria-labelledby="pf-${k}"><h3 id="pf-${k}">${EVD.NAMES[k]}</h3><p class="small">${k==="judge"?"Finish a check where you make a call or correct Dot, and it shows up here.":`Nothing finished yet. Your first ${EVD.NAMES[k]} piece shows up here.`}</p></section>`;
    return `<section class="card" aria-labelledby="pf-${k}"><h3 id="pf-${k}">${EVD.NAMES[k]}</h3><fieldset class="pfo"><legend class="sr-only">Your best ${EVD.NAMES[k]} piece</legend>${L.map(p=>`<label><input type="radio" name="pf-${k}" data-pfm="${k}" value="${esc(p.id)}" ${cur===p?"checked":""}><span><b>Week ${p.week}: ${esc(p.title)}</b><span class="small soft">${esc(first(p))}</span></span></label>`).join("")}<label><input type="radio" name="pf-${k}" data-pfm="${k}" value="" ${cur?"":"checked"}><span>Leave this one out</span></label></fieldset>
      ${cur?`<details><summary>Read the whole piece</summary>${full(cur)}</details><label class="small" for="pfw-${k}"><b>Why did you pick it?</b> <span class="soft">Optional</span></label><textarea id="pfw-${k}" data-pfw="${k}" rows="2" maxlength="600">${esc(s.why[k]||"")}</textarea>`:""}</section>`;}
  function bar(){const n=chosen().length;return `<p role="status"><b>${n?`${n} piece${n===1?"":"s"} picked.`:"Pick at least one piece."}</b> ${n?"The file opens in any browser. To get a PDF, open it and print.":""}</p><button class="btn" data-pfget ${n?"":"disabled"}>Download my portfolio</button>`;}
  function body(){const head=`<h2>My portfolio</h2><p class="soft lede">Pick your best work and download it as one page. Only you see this. There is no link for anyone else, and it isn't graded.</p>`;
    if(!ALL)return head+(err?`<div role="alert"><p>${esc(err)}</p><button class="btn sm" data-pfretry>Try again</button></div>`:'<p role="status">Getting your finished work…</p>');
    return `${head}${sample()?'<p class="note">Sample pieces, made up for Maya. Finish a move in this demo and your own work replaces them.</p>':""}${MOVE.map(moveHTML).join("")}
      ${ACT.length?`<section class="card"><h3>From class activities</h3><fieldset class="pfo"><legend class="small">Add any of these</legend>${ACT.map(p=>`<label><input type="checkbox" data-pfa="${esc(p.id)}" ${P().also.includes(p.id)?"checked":""}><span><b>Week ${p.week}</b><span class="small soft">${esc(first(p))}</span></span></label>`).join("")}</fieldset></section>`:""}
      <section class="card pfbar" id="pfbar">${bar()}</section>`;}
  const again=()=>{if(!busy)load().then(()=>{if(!API.local&&ST.view==="portfolio")bgRender();});};
  addView({id:"portfolio",title:"My portfolio",roles:["student"],nav:false,html(){if(!ALL||Date.now()-at>=30000)if(!err)again();return `<div class="page pf" id="pfroot">${body()}</div>`;},
    bind(el){const r=el.querySelector("#pfroot");if(!r)return;
      r.onchange=e=>{const t=e.target;if(t.dataset.pfm){P().pick[t.dataset.pfm]=t.value;save();render();}else if(t.dataset.pfa){const s=P();s.also=t.checked?[...s.also,t.dataset.pfa]:s.also.filter(x=>x!==t.dataset.pfa);save();render();}};
      r.oninput=e=>{const k=e.target.dataset.pfw;if(k){P().why[k]=e.target.value;save();}};
      r.onclick=e=>{if(e.target.closest("[data-pfretry]")){err="";render();return;}
        if(e.target.closest("[data-pfget]")){const picks=chosen();if(!picks.length)return;const c=window.CLS&&CLS.cls||{};evSave("ai-portfolio.html",EVD.portfolioFile({name:PERSONAS.student.name,course:c.name||"CAI 3801",term:c.term||termName(),date:evToday(),picks}));toast("Portfolio downloaded");}};}});
  const card=t=>`<section class="card"><h3>Your portfolio</h3><p class="small">${t}</p><div class="row"><button class="btn sm alt" data-go='{"view":"portfolio"}'>Open my portfolio</button></div></section>`;
  addSlot({view:"progress",role:"student",html:()=>card("Pick your best Judge, Design, Say and Stretch pieces and download them as one page. Good for an interview.")});
  addSlot({view:"week",role:"student",after:"#mvBoard",html:()=>(ST.week||NOW)===14?card("Fourteen weeks of work, on one page you can keep. Pick your best four pieces."):""});

  /* ---- the closing screen, week 14 ---- */
  let C=null,asked=0;
  function closing(){if((ST.week||NOW)!==14)return null;
    if(API.local){const a=API.progress().ai;return {open:true,total:3900,mine:{calls:a.caught+a.missed+a.trusted+a.doubted,caught:a.caught,trusted:a.trusted},sample:true};}
    if(NOW<14)return null;
    if(Date.now()-asked>60000){asked=Date.now();fetch("/api/c/me/closing").then(r=>r.ok?r.json():null,()=>null).then(d=>{if(d&&d.open&&JSON.stringify(d)!==JSON.stringify(C)){C=d;if(ST.view==="week")bgRender();}});}
    return C;}
  const times=n=>n.toLocaleString("en-US");
  addSlot({view:"week",role:"student",after:"#mvBoard",html(){const d=closing();if(!d)return "";const m=d.mine;
    return `<section class="evclose" aria-labelledby="evCl"><h3 id="evCl">${d.total?"Look what this class did":"Look what you did"}</h3>${d.total?`<p class="evbig"><b>${times(d.total)}</b><span>final calls on an AI's answer, all of us together. Rounded.</span></p>`:""}
      <p class="evmine">${m.calls?`<b>${times(m.calls)} ${m.calls===1?"was":"were"} yours.</b> ${m.caught?`You caught the AI's mistake ${m.caught===1?"once":times(m.caught)+" times"}`:""}${m.caught&&m.trusted?" and k":m.trusted?"K":""}${m.trusted?`ept a good answer ${m.trusted===1?"once":times(m.trusted)+" times"}`:""}${m.caught||m.trusted?".":""}`:"You can still make a call of your own in Judge it."}</p><p class="tiny">${d.sample?"Sample numbers for this demo.":"Only you see your own line."}</p></section>`;}});

})();
/* Both briefs bargain for the week 10 chairs. A test runs them against the five house agents and checks these results. */
const EVBRIEFS={list:[
  {name:"Brief A",tag:"Did well",set:{first:1900,max:2500,pace:.2,tone:"even",walk:8},plan:"The lot is worth $2,600 to us, so stop at $2,500 and keep at least $100. Give ground slowly. If the seller won't go below our limit by round 8, leave. No deal is a fine result.",good:4,kept:1019,line:"\"Stop at $2,500.\" The limit sits below what the chairs are worth, so no deal can lose money."},
  {name:"Brief B",tag:"Overpaid",set:{first:2000,max:3000,pace:.4,tone:"warm",walk:12},plan:"We really need these chairs. Be friendly, meet the seller quickly and stay until you have a deal. You can go up to $3,000 if that's what it takes.",good:2,kept:48,line:"\"Up to $3,000.\" The chairs are worth $2,600. The agent followed its brief and paid $2,969 to one seller, a loss of $369."}],
  html(){const $$=n=>"$"+n.toLocaleString("en-US");return `<section class="card evbr" aria-labelledby="evBr"><h3 id="evBr">Two agent briefs, same five sellers</h3><p class="small">Staff made these up for class. No student wrote them. Read both, then find the one line that made the difference.</p><div class="evtwo">${this.list.map(b=>`<article><h4>${b.name} <span class="chip">${b.tag}</span></h4><p class="evplan">${esc(b.plan)}</p><dl><dt>First offer</dt><dd>${$$(b.set.first)}</dd><dt>Most it may pay</dt><dd>${$$(b.set.max)}</dd><dt>Gives up each round</dt><dd>${Math.round(b.set.pace*100)}% of the gap</dd><dt>Walks away after</dt><dd>${b.set.walk} rounds</dd><dt>Tone</dt><dd>${esc(b.set.tone[0].toUpperCase()+b.set.tone.slice(1))}</dd></dl><p><b>Kept ${$$(b.kept)} in total.</b> <span class="soft">${b.good} good calls out of 5.</span></p><details><summary>The line that mattered</summary><p class="small">${esc(b.line)}</p></details></article>`).join("")}</div></section>`;}};
addSlot({view:"week",role:"student",after:"#mvBoard",html:()=>(ST.week||NOW)===11?EVBRIEFS.html():""});

document.head.appendChild(Object.assign(document.createElement("style"),{textContent:`
.pfo{border:0;margin:0;padding:0;display:grid;gap:8px;min-width:0}.pfo label{display:flex;gap:10px;align-items:flex-start;border:1.5px solid var(--line);border-radius:12px;padding:12px 14px;cursor:pointer;min-width:0}.pfo label:has(input:checked){border-color:var(--link);background:var(--paper)}.pfo label>span{display:grid;gap:2px;min-width:0;overflow-wrap:anywhere}.pfo input{margin-top:4px;width:18px;height:18px;flex:none}
.pf textarea,.ev textarea{width:100%}.pf summary,.evbr summary{cursor:pointer;min-height:28px;font-weight:700}.pfp{margin:8px 0 0}.pfp dt{font-weight:700;font-size:14px;margin-top:10px}.pfp dd{margin:2px 0 0;white-space:pre-line;overflow-wrap:anywhere}.pfp .task,.pfp .ai{color:var(--muted)}.pfp .ai{border-left:3px solid var(--gold);padding-left:10px}
.pfbar{display:flex;flex-direction:row;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px}.pfbar p{margin:0;flex:1 1 240px}
.evclose{background:var(--board);color:#fff;border-radius:16px;padding:26px 24px;display:grid;gap:10px}.evclose h3{margin:0;font-size:20px;color:#fff}.evbig{margin:0;display:grid;gap:2px}.evbig b{font:800 clamp(46px,13vw,92px)/1 var(--h);color:var(--lime);font-variant-numeric:tabular-nums}.evmine{margin:0;font-size:18px}.evclose .tiny{color:#d8e8df;margin:0}
.evtwo{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:14px}.evtwo article{border:1.5px solid var(--line);border-radius:12px;padding:14px 16px;min-width:0}.evtwo h4{margin:0 0 6px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}.evplan{font-size:17px}.evtwo dl{display:grid;grid-template-columns:auto 1fr;gap:2px 12px;font-size:14px;margin:10px 0}.evtwo dt{color:var(--muted)}.evtwo dd{margin:0;font-weight:600}
.evtabs .chip{min-height:36px;padding:6px 14px;cursor:pointer}.evtabs .on{background:var(--usf);border-color:var(--usf);color:#fff}.evl,.evq,.evps{list-style:none;margin:0;padding:0;display:grid}.evl>li{display:grid;grid-template-columns:minmax(150px,1fr) minmax(0,3fr);gap:4px 20px;padding:14px 0;border-top:1px solid var(--line)}.evl p{margin:4px 0 0}.evthin{display:inline-block;color:var(--muted);border:1.5px dashed var(--field);border-radius:8px;padding:3px 10px;font-size:14px}
.evs{display:block;width:100%;max-width:420px;height:auto}.evs .ax{stroke:var(--field);stroke-width:1.5}.evs .band{stroke:var(--gold);stroke-width:14;stroke-linecap:round;opacity:.75}.evs .mv{stroke:var(--link);stroke-width:3}.evs .pt{fill:var(--link)}.evs .was{fill:var(--sheet);stroke:var(--link);stroke-width:2.5}.evkey{display:flex;gap:16px;flex-wrap:wrap;margin:0}.evkey span{display:inline-flex;gap:6px;align-items:center}.evkey i{width:13px;height:13px;border-radius:50%;background:var(--link)}.evkey .was{background:var(--sheet);border:2px solid var(--link)}.evkey .band{width:26px;border-radius:8px;background:var(--gold)}
.evpick select{max-width:100%}.evfiles{display:grid;gap:12px}.evfiles label{display:grid;grid-template-columns:minmax(0,1fr);gap:4px}.evfiles input{width:100%;min-width:0}.evm{border:0;margin:0;padding:10px 0;min-width:0;display:flex;flex-wrap:wrap;gap:6px 18px}.evm legend{display:grid;gap:2px;padding:8px 0 0}.evm label{display:inline-flex;gap:8px;align-items:center;min-height:32px;cursor:pointer}.evm input{width:18px;height:18px}
.evtext{white-space:pre-wrap;overflow-wrap:anywhere;border:1.5px solid var(--line);border-radius:12px;padding:16px;max-height:26rem;overflow:auto;background:var(--paper)}.evq li{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:10px 0;border-top:1px solid var(--line)}.evps>li{padding:16px 0;border-top:1px solid var(--line);display:grid;gap:8px;min-width:0}.evps .hd{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap}.evdiff td,.evdiff th{background:var(--gold-l)}.evset{border:1.5px solid var(--link);border-radius:12px;padding:14px 16px;display:grid;gap:8px}.evset h4{margin:0}
@media(max-width:620px){.evl>li{grid-template-columns:minmax(0,1fr)}}`}));
