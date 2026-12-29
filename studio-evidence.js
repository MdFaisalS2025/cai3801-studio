/* Portfolio, study packs, Canvas files, term report.
   Runs after the rest of the Studio. Uses addView and addSlot (studio.src.html) and CLS (studio-server.js). */
/* ---- Canvas files (faculty): setup files, weekly practice credit and imports. The rules are on the server (canvas-files.js). ---- */
(function canvasFilesPage(){
  if(!window.CLS||CLS.role!=="faculty")return;
  let D=null,failed=false,busy=false;
  /* what each card is showing: the chosen file's text and the server's answer about it */
  const C={gb:null,miss:null,out:null,credit:null,course:"",week:0,mweek:"",oweek:0};
  /* correcting one student's credit: what is typed, the student and the week's record */
  const F={who:"",week:0,id:"",r:null,reason:"",err:""};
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
  const MOVE={judge:"Judge it",design:"Design it",say:"Say it",stretch:"Stretch it"},label=s=>`${s.name} (${s.email||s.section})`,students=()=>((SRV.snapshot||{}).students||[]).filter(s=>!s.disabled);
  function fixCard(){if(!CLS.features.serverMarking)return "";const r=F.r,by=id=>id===CLS.user.id?"you":(((SRV.snapshot||{}).staff||[]).find(x=>x.id===id)||{}).name||"faculty";
    const done=r?r.required.filter(k=>r.moves[k].done):[],open=r?r.required.filter(k=>!r.moves[k].done):[];
    return `<section class="card" id="cf-fix"><h3>Correct one student's credit</h3><p class="small">For a student who was ill, or for answers that were not a real try. Students see that you corrected the week, not your reason.</p>
      <div class="row"><label class="small">Student <input type="text" id="cf-fwho" list="cf-flist" autocomplete="off" value="${esc(F.who)}" placeholder="Type a name"></label><datalist id="cf-flist">${students().map(s=>`<option value="${esc(label(s))}"></option>`).join("")}</datalist><label class="small">Week <select id="cf-fweek">${Array.from({length:15-D.firstWeek},(_,i)=>i+D.firstWeek).map(w=>`<option value="${w}" ${w===(F.week||C.week)?"selected":""}>Week ${w}</option>`).join("")}</select></label><button class="btn sm alt" data-cffind>Show credit</button></div>
      ${F.err?`<p class="note bad" role="alert" id="cf-ferr" tabindex="-1">${esc(F.err)}</p>`:""}
      ${r?`<div id="cf-fres" tabindex="-1" role="group" aria-label="Credit record"><p><b>${esc((students().find(s=>s.id===F.id)||{}).name||"")}, week ${r.week}: ${r.credited?"credit":"no credit"}</b>${r.corrected?" (corrected by hand)":""}</p>
        <p class="small">${!r.required.length?"No moves count this week.":`${done.length} of ${r.required.length} moves done${done.length?": "+done.map(k=>MOVE[k]).join(", "):""}.${open.length?` Not done: ${open.map(k=>MOVE[k]).join(", ")}.`:""}${r.late?" Finished after the due date.":""}`}</p>
        ${r.changes.length?`<ul class="small">${r.changes.map(c=>`<li>${esc(when(c.at))}, ${esc(by(c.by))}: ${c.credited===null?"back to the rule":c.credited?"credit given":"credit taken away"}. ${esc(c.reason)}</li>`).join("")}</ul>`:""}
        <label class="small" for="cf-freason">Reason (staff only)</label><textarea id="cf-freason" rows="2" maxlength="500" style="width:100%">${esc(F.reason)}</textarea>
        <div class="row">${r.credited?`<button class="btn sm" data-cffix="off">Take credit away</button>`:`<button class="btn sm" data-cffix="on">Give credit</button>`}${r.corrected?`<button class="btn sm alt" data-cffix="rule">Undo the correction</button>`:""}</div>
        <p class="tiny soft">If this week's file already went to Canvas, preview it again above and download the changes.</p></div>`:""}</section>`;}
  async function findCredit(){const s=students().find(x=>label(x)===F.who)||(l=>l.length===1?l[0]:null)(students().filter(x=>F.who.trim()&&label(x).toLowerCase().includes(F.who.trim().toLowerCase())));
    F.r=null;F.err="";F.reason="";F.week=+val("cf-fweek")||F.week;if(!s){F.err=F.who.trim()?"Choose one student from the list.":"Type a student's name first.";draw("#cf-fwho");return;}
    F.id=s.id;F.who=label(s);F.r=await CLS.get(`/students/${encodeURIComponent(s.id)}/credit?week=${F.week}`);if(!F.r)F.err="This did not load. Try again.";draw(F.r?"#cf-fres":"#cf-ferr");}
  async function fixCredit(b){F.reason=val("cf-freason")||"";F.err="";if(F.reason.trim().length<5){F.err="Write a short reason first.";draw("#cf-freason");return;}
    b.disabled=true;const r=await CLS.post(`/students/${encodeURIComponent(F.id)}/credit`,{week:F.week,credited:{on:true,off:false,rule:null}[b.dataset.cffix],reason:F.reason.trim()});if(!r){b.disabled=false;return;}
    F.r=r;F.reason="";C.credit=null;toast("Saved");draw("#cf-fres");}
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
    return `<div class="page cfpage"><h2>Canvas files</h2><p class="soft lede">Files that go to Canvas and come back. Nothing is sent on its own.</p>${modeCard()}${gbCard()}${setupCard()}${creditCard()}${fixCard()}${importCards()}</div>`;}

  const ROUTE={gb:"/canvas-files/gradebook",miss:"/canvas-files/missing",out:"/canvas-files/outcomes"};
  const bodyOf=(k,text)=>k==="miss"?{text,...(C.mweek?{week:+C.mweek}:{})}:k==="out"?{text,week:+C.oweek}:{text};
  async function check(k){const f=C[k];if(!f)return;const r=await CLS.post(ROUTE[k],bodyOf(k,f.text));C[k]=r?{...f,r}:null;draw(r&&r.ok?`[data-cfsave="${k}"]`:`[data-cffile="${k}"]`);}
  function download(name,text){const u=URL.createObjectURL(new Blob([text],{type:"text/csv;charset=utf-8"})),a=document.createElement("a");a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),10000);}
  const val=id=>(document.getElementById(id)||{}).value;
  async function onChange(e){const t=e.target,k=t.dataset.cffile;
    if(k){const f=t.files[0];if(!f)return;if(f.size>3.5e6){toast("That file is too large. Export one Canvas course at a time.");t.value="";return;}C[k]={name:f.name,text:await f.text()};await check(k);return;}
    if(t.id==="cf-week"||t.id==="cf-course"||t.id==="cf-ccourse"){if(t.id==="cf-week")C.week=+t.value;else C.course=t.value;C.credit=null;draw("#"+t.id);}
    if(t.id==="cf-fwho"||t.id==="cf-fweek"){if(t.id==="cf-fwho")F.who=t.value;else F.week=+t.value;if(F.r||F.err){F.r=null;F.err="";draw("#"+t.id);}return;}
    if(t.id==="cf-freason"){F.reason=t.value;return;}
    if(t.id==="cf-mweek"){C.mweek=t.value;if(C.miss)check("miss");}
    if(t.id==="cf-oweek"){C.oweek=+t.value;if(C.out)check("out");}}
  async function onClick(e){const g=s=>e.target.closest(s);let b;
    if(g("[data-cfretry]")){failed=false;draw();return;}
    if(b=g("[data-cfsave]")){const k=b.dataset.cfsave;b.disabled=true;const r=await CLS.post(ROUTE[k],{...bodyOf(k,C[k].text),apply:true});if(r&&r.saved){C[k]=null;if(k==="gb")C.credit=null;toast("Saved");await load();draw(`[data-cffile="${k}"]`);}else b.disabled=false;return;}
    if(b=g("[data-cfremove]")){if(!confirm("Remove this Canvas course from the Studio? Its record of sent credit is removed too. Nothing changes in Canvas."))return;if(await CLS.post("/canvas-files/gradebook/remove",{course:b.dataset.cfremove})){C.credit=null;toast("Removed");load();}return;}
    if(g("[data-cffind]")){F.who=val("cf-fwho")||"";await findCredit();return;}
    if(b=g("[data-cffix]")){await fixCredit(b);return;}
    if(g("[data-cfclear]")){if(await CLS.post("/canvas-files/missing/clear")){toast("List cleared");load();}return;}
    if(g("[data-cfcols]")){const q=new URLSearchParams({course:C.course,from:val("cf-from"),to:val("cf-to"),points:val("cf-points")});
      const r=await fetch("/api/c/canvas-files/setup/columns.csv?"+q).catch(()=>null);if(!r||!r.ok){const j=r?await r.json().catch(()=>({})):{};toast(j.message||"The file didn't download. Try again.");return;}download("canvas-practice-columns.csv",await r.text());return;}
    if(b=g("[data-cfpreview]")){b.disabled=true;C.credit=await CLS.post("/canvas-files/credit/preview",{week:C.week,course:C.course});draw("[data-cffinal],[data-cfpreview]");return;}
    if(b=g("[data-cffinal]")){b.disabled=true;const r=await CLS.post("/canvas-files/credit/file",{week:C.week,course:C.course,stamp:C.credit.stamp,...(b.dataset.cffinal==="changes"?{only:"changes"}:{})});if(r){download(r.name,r.text);toast(`${r.name}: ${n(r.rows,"row")}`);C.credit=null;load();}else b.disabled=false;return;}
    if(g("[data-cfclose]")){if(!confirm(`Close ${n(D.open,"open submission")}? No grade is released for them, and this can't be undone. Students can still read their work and hand it in on Canvas.`))return;await CLS.post("/class/submissions/close",{count:D.open});load();return;}
    if(b=g("[data-cfmode]")){const to=b.dataset.cfmode;if(!confirm(to==="canvas"?"Switch to Canvas? Students then hand in on Canvas, and the grading pages here are hidden.":"Switch to the Studio? Students then submit here, and TAs grade here."))return;if(await CLS.post("/class/features",{gradebook:to}))location.reload();else load();}}
  addView({id:"canvasfiles",title:"Canvas files",icon:"plan",roles:["faculty"],before:"planner",html,bind:el=>{const p=el.querySelector(".page");if(p){p.onchange=onChange;p.onclick=onClick;}}});
  const at=STAFF_ORDER.faculty.findIndex(x=>x[0]==="planner");STAFF_ORDER.faculty.splice(at+1,0,["canvasfiles","Canvas files"]);
})();
