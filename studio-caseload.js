/* Staff: roster import, TA groups, contact list, access log, cross-group view, class settings.
   Runs after the rest of the Studio. Uses addView and addSlot (studio.src.html) and CLS (studio-server.js). */
(function(){
})();

/* Faculty: "Canvas roster and TA groups". A real class only; the open demo has no roster. */
(function(){
  if(!window.CLS||CLS.role!=="faculty")return;
  const R={tab:"roster",roster:null,groups:null,file:null,draw:null,log:null,open:null,find:"",staff:"",refused:false};
  const day=d=>d?new Date(d+"T12:00:00").toLocaleDateString([],{month:"short",day:"numeric",year:"numeric"}):"";
  const when=t=>new Date(t).toLocaleString([],{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
  const many=(n,one,more)=>`${n} ${n===1?one:more||one+"s"}`;
  const box=(label,inner)=>`<div class="tw" tabindex="0" role="region" aria-label="${esc(label)}">${inner}</div>`;
  const PAGE=()=>document.getElementById("rg");
  const LINK={live:"Link open",none:"No link yet",locked:"Locked",expired:"Expired"};
  const WHY={role:"faculty only",training:"no training date",scope:"not their student",missing:"no such record",rule:"faculty do this"};

  /* Reads the export here and keeps only the name, the IDs and the section, so no score leaves this computer. */
  function csvRows(s){s=s.replace(/^\uFEFF/,"");const semi=!s.split(/\r?\n/,1)[0].replace(/"[^"]*"/g,"").includes(",");const sep=semi&&s.split(/\r?\n/,1)[0].includes(";")?";":",";
    const rows=[];let row=[],c="",q=false;const end=()=>{row.push(c);c="";if(row.some(x=>x.trim()))rows.push(row);row=[];};
    for(let i=0;i<s.length;i++){const h=s[i];if(q){if(h!=='"')c+=h;else if(s[i+1]==='"'){c+='"';i++;}else q=false;}else if(h==='"'&&!c.trim()){c="";q=true;}else if(h===sep){row.push(c);c="";}else if(h==="\n"||h==="\r"){if(h==="\r"&&s[i+1]==="\n")i++;end();}else c+=h;}
    if(c||row.length)end();return rows;}
  function keepColumns(text,want){const rows=csvRows(text),low=x=>String(x||"").trim().toLowerCase();const at=rows.findIndex(r=>r.some(x=>want(low(x))));if(at<0)return "";
    const cols=rows[at].map((x,i)=>want(low(x))?i:-1).filter(i=>i>=0);const cell=v=>/[",\r\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;
    return rows.slice(at).map(r=>cols.map(i=>cell(String(r[i]??"").trim())).join(",")).join("\n");}
  const rosterCols=h=>["student","id","sis user id","sis login id","section"].includes(h);
  const comfortCols=h=>["sis login id","login id","sis_login_id","login","netid","username","sis user id","sis_id","sis id","id","canvas id"].includes(h)||h.includes("comfort");

  /* ---- loading ---- */
  async function load(force){
    if(force){R.roster=R.groups=null;}
    if(R.tab==="roster"&&!R.roster)R.roster=await CLS.get("/class/roster")||{failed:true};
    if(R.tab!=="roster"&&!R.groups)R.groups=await CLS.get("/class/groups")||{failed:true};
    if(R.tab==="log"&&!R.log)await loadLog();
    paint();}
  async function loadLog(more){const q=new URLSearchParams({limit:"50"});if(R.staff)q.set("staff",R.staff);if(R.refused)q.set("refused","1");if(more)q.set("cursor",R.log.next);
    const r=await CLS.get("/class/accesslog?"+q);if(!r){if(!more)R.log={failed:true};return;}R.log=more?{rows:R.log.rows.concat(r.rows),next:r.next}:r;}
  /* Redraws this page only, and puts the keyboard focus back where it was. */
  function paint(focus){const el=PAGE();if(!el)return;const a=document.activeElement,key=focus||(a&&el.contains(a)&&a.dataset.k?a.dataset.k:null);const open=[...el.querySelectorAll("details[open][data-d]")].map(d=>d.dataset.d);
    el.innerHTML=body();el.querySelectorAll("details[data-d]").forEach(d=>{if(open.includes(d.dataset.d))d.open=true;});if(key){const b=el.querySelector(`[data-k="${CSS.escape(key)}"]`);if(b){b.focus();if(b.type==="search")b.setSelectionRange(b.value.length,b.value.length);}}}
  const TABS=[["roster","Roster"],["groups","TA groups"],["team","TA training"],["log","Access log"]];
  function body(){const D=R.tab==="roster"?R.roster:R.tab==="log"?R.log:R.groups;
    return `<div class="rtabs" role="group" aria-label="Canvas roster and TA groups sections">${TABS.map(([k,l])=>`<button class="btn sm ${R.tab===k?"":"alt"}" data-tab="${k}" data-k="tab-${k}" aria-pressed="${R.tab===k}">${l}</button>`).join("")}</div>
    <div class="rpane">${!D?'<p class="soft" role="status">Loading…</p>':D.failed?'<section class="card"><p>This did not load.</p><div class="row"><button class="btn sm" data-retry>Try again</button></div></section>':{roster:vRosterTab,groups:vGroupsTab,team:vTeam,log:vLog}[R.tab](D)}</div>`;}

  /* ---- roster ---- */
  const lines=(list,f)=>`<ul class="small" style="padding-left:18px;margin:8px 0;max-height:260px;overflow:auto" tabindex="0">${list.slice(0,300).map(x=>`<li>${f(x)}</li>`).join("")}${list.length>300?`<li>and ${list.length-300} more</li>`:""}</ul>`;
  const fold=(id,title,list,f,note)=>list.length?`<details data-d="${id}"><summary>${esc(title)} (${list.length})</summary>${note?`<p class="tiny soft" style="margin:6px 0 0">${note}</p>`:""}${lines(list,f)}</details>`:"";
  const person=x=>`${esc(x.name)} <span class="soft">${esc(x.login)} · ${esc(x.section)}</span>`;
  const named=list=>list.map(c=>`${c.names.map(esc).join(", ")} (${many(c.students,"student")})`).join("; ");
  function vPreview(){const P=R.file&&R.file.preview;if(!P)return "";const sk=P.skipped;
    return `<div class="panel" id="rgpre"><h3 tabindex="-1" data-k="pre">Check before you import</h3>
      <p><b>${many(P.total,"student")}</b> in ${esc(R.file.name)}: ${P.added.length} new, ${P.changed.length} changed, ${P.dropped.length} no longer listed, ${P.same} the same.</p>
      ${P.courses.updates.length||P.courses.untouched.length?`<p class="small">${P.courses.updates.length?`This file updates the Canvas course with ${named(P.courses.updates)}.`:"This is a new Canvas course."}${P.courses.untouched.length?` Students from ${named(P.courses.untouched)} are not changed.`:""}</p>`:""}
      ${P.ask.length?`<fieldset class="panel" style="min-width:0"><legend><b>Not in this file. Did they leave?</b></legend><p class="small">These students stay unless you select them. Dropping ends their TA's access, stops a sign-up link they have not used, and takes them out of the practice credit file.</p>${P.ask.map((g,i)=>`<label class="small" style="display:flex;gap:8px;align-items:flex-start;margin:8px 0"><input type="checkbox" data-drop="${i}" data-k="drop-${i}" ${g.drop?"checked":""} style="margin-top:4px"> <span><b>Drop ${g.n===g.of?(g.n===1?"the only student":`all ${g.n} students`):`${g.n} of ${many(g.of,"student")}`} in ${esc(g.name)}.</b> ${g.why==="old"?"They were imported before the Studio kept each student's Canvas course. If they are in another Canvas course, leave this empty and import that course's file too.":"That is more than half of this section, so check that the file is the full export."}</span></label>${fold("ask"+i,"Who they are",g.students,person)}`).join("")}</fieldset>`:""}
      ${P.dropped.length>P.total/5?`<p class="warn small"><b>Many students are missing from this file.</b> Check that it is the full, current export.</p>`:""}
      ${box("Canvas sections",`<table class="t"><tr><th>Section in Canvas</th><th class="n">Students</th><th>Section here</th></tr>${P.sections.map((s,i)=>`<tr><td class="small">${esc(s.name)}</td><td class="n">${s.n}</td><td><input type="text" maxlength="12" data-secmap="${i}" data-k="sec-${i}" value="${esc(s.section)}" aria-label="Section here for ${esc(s.name)}" style="width:110px"></td></tr>`).join("")}</table>`)}
      <p class="tiny soft">Clear a box to leave that section out. Students already here from it stay as they are. <button class="link small" data-remap>Update the preview</button></p>
      ${fold("add","New",P.added,x=>person(x)+(x.back?" · back on the roster":""))}
      ${fold("chg","Changed",P.changed,x=>`${esc(x.name)}: ${x.what.map(w=>`${w.field} ${esc(w.from)} to ${esc(w.to)}`).join(", ")}`)}
      ${fold("drop","No longer listed",P.dropped,person,"Their TA stops seeing them. Their account and work stay. To stop them signing in, turn the account off on Accounts &amp; invitations.")}
      ${fold("two","In two sections",P.twoSections,x=>`${esc(x.name)}: ${x.sections.map(esc).join(" and ")}, saved as ${esc(x.section)}`,"To use the other one, clear the first section above.")}
      ${fold("lnk","Possible matches, not verified",P.possible,x=>`${esc(x.name)} <span class="soft">${esc(x.email)}</span>`,"These people signed up with this name and email, but nobody checked them. The import does not link them. Confirm each one after you import.")}
      ${fold("skip","Left out",[...sk.noLogin.map(n=>[n,"no SIS Login ID"]),...P.noSection.map(n=>[n,"no section"]),...sk.twice.map(n=>[n,"listed twice, counted once"])],x=>`${esc(x[0])}: ${x[1]}`)}
      <div class="row"><button class="btn" data-import ${P.total?"":"disabled"}>Import ${many(P.total,"student")}</button><button class="btn alt" data-noimport>Cancel</button></div></div>`;}
  function vRosterTab(D){const L=D.links,wait=D.waiting.length,need=wait-L.live,q=R.find.trim().toLowerCase(),list=D.waiting.filter(w=>!q||w.name.toLowerCase().includes(q)||w.login.includes(q)),has=D.active+D.dropped.length>0;
    return `<section class="card"><h3>${has?"Update the roster":"Import the roster from Canvas"}</h3>
      <p>In Canvas, open Grades and choose Export, then Export Entire Gradebook. Pick that file here.</p><p class="small soft">Scores are removed on this computer. Only names, IDs and sections are sent.${D.importedAt?` Last import: ${esc(when(D.importedAt))}.`:""}</p>
      <label class="small"><b>Gradebook file (CSV)</b><br><input type="file" accept=".csv,text/csv" data-file="roster" data-k="file" style="max-width:100%;margin-top:6px"></label>${vPreview()}</section>
    ${has?`<section class="card"><h3>Student accounts</h3><p><b>${D.claimed} of ${D.active}</b> students have an account.${wait?` ${many(L.live,"link")} open${L.none?`, ${L.none} not made yet`:""}${L.locked?`, ${L.locked} locked`:""}${L.expired?`, ${L.expired} expired`:""}.`:""}</p>
      ${wait?`<p class="small">Each student gets a personal link that works once, for 7 days. Download the file, send it as a mail merge from your USF email, then delete it. The links can't be shown again.</p>
      <div class="row">${need?`<button class="btn sm" data-links="new" data-k="lnew">Make links for ${many(need,"student")}</button>`:""}${L.live?`<button class="btn sm alt" data-links="all" data-k="lall">Replace all links</button><button class="btn sm alt" data-revoke>Cancel all links</button>`:""}</div>
      <details data-d="wait"><summary>Students without an account (${wait})</summary><label class="small" style="display:block;margin:10px 0">Find a student &nbsp;<input type="search" data-find data-k="find" value="${esc(R.find)}" placeholder="Name or NetID" style="max-width:100%"></label>
        ${list.length?box("Students without an account",`<table class="t"><tr><th>Name</th><th>NetID</th><th>Section</th><th>Link</th><th><span class="sr-only">Actions</span></th></tr>${list.slice(0,50).map(w=>`<tr><td>${esc(w.name)}</td><td class="small">${esc(w.login)}</td><td>${esc(w.section)}</td><td class="small">${LINK[w.link]}</td><td class="n"><button class="link small" data-links="${esc(w.login)}" aria-label="New link for ${esc(w.name)}">New link</button></td></tr>`).join("")}</table>`)+(list.length>50?`<p class="tiny soft">Showing 50 of ${list.length}. Search to find someone.</p>`:""):'<p class="soft small">No matching students.</p>'}</details>`:""}
      <label class="small" style="display:flex;gap:8px;align-items:flex-start"><input type="checkbox" data-require data-k="req" ${D.rosterOnly?"checked":""} style="margin-top:4px"> <span>Only students on this roster can sign up. The class code stops working.</span></label></section>`:""}
    ${D.courses.length||D.noSource?`<section class="card"><h3>Canvas courses</h3><p class="small">Import one file for each Canvas course. A file changes only the students of its own course.</p>${D.courses.length?box("Canvas courses",`<table class="t"><tr><th>Canvas sections</th><th class="n">Students</th><th>Last file</th><th><span class="sr-only">Actions</span></th></tr>${D.courses.map(c=>`<tr><td>${c.names.map(esc).join(", ")}</td><td class="n">${c.students}</td><td class="small">${esc(when(c.importedAt))}</td><td class="n"><button class="link small" data-empty="${esc(c.id)}" aria-label="Drop everyone from ${esc(c.names.join(", "))}">Drop everyone</button></td></tr>`).join("")}</table>`):""}${D.noSource?`<p class="small warn">${many(D.noSource,"student")} came from an older import, so the Studio doesn't know their Canvas course. Import each course's current file once to fix this.</p>`:""}</section>`:""}
    ${D.unmatched.length?`<section class="card"><h3>Accounts not on the roster (${D.unmatched.length})</h3><p class="small">These people signed up with the class code and typed their own name and email. <b>Nobody has verified them.</b> Match an account only when you know whose it is. If someone used an email that isn't theirs, free it: the real student can then use their personal link.</p>${box("Accounts not on the roster",`<table class="t"><tr><th>Account</th><th>Student on the roster</th><th><span class="sr-only">Actions</span></th></tr>${D.unmatched.slice(0,50).map(u=>`<tr><td>${esc(u.name)}<div class="tiny soft">${u.freed?"Email freed, account off. Its work is kept.":esc(u.email)}</div>${u.maybe?`<div class="tiny warn">Possible match, not verified: ${esc(u.maybe.name)} (${esc(u.maybe.login)})</div>`:""}</td><td><select data-matchto="${esc(u.id)}" aria-label="Roster student for ${esc(u.name)}" style="max-width:240px"><option value="">Choose…</option>${D.waiting.map(w=>`<option value="${esc(w.login)}">${esc(w.name)} (${esc(w.login)})</option>`).join("")}</select></td><td class="n"><button class="btn sm alt" data-match="${esc(u.id)}" aria-label="Match ${esc(u.name)}">Match</button>${u.freed?"":`<br><button class="link small" data-free="${esc(u.id)}" aria-label="Free the email of ${esc(u.name)}">Free this email</button>`}</td></tr>`).join("")}</table>`)}</section>`:""}
    ${D.dropped.length?`<section class="card"><details data-d="gone"><summary>No longer on the roster (${D.dropped.length})</summary><ul class="small" style="padding-left:18px">${D.dropped.map(x=>`<li>${person(x)} ${x.account?"· account kept":`<button class="link small" data-remove="${esc(x.login)}" aria-label="Remove ${esc(x.name)}">Remove</button>`}</li>`).join("")}</ul></details></section>`:""}`;}

  /* ---- groups ---- */
  const levels=c=>`${c[1]} / ${c[2]} / ${c[3]}${c.none?` · ${c.none} not set`:""}`;
  const secs=D=>Object.keys(D.sizes).sort();
  const rowSum=s=>Object.values(R.draw.quotas[s]||{}).reduce((a,b)=>a+(+b||0),0);
  function vDraw(D){const W=R.draw,tas=D.tas.filter(t=>!t.disabled);
    if(!tas.length)return '<p>Invite your TAs on Accounts &amp; invitations first.</p>';
    if(!W)return `<p>Choose how many students from each section each TA gets. The Studio then mixes the comfort levels evenly, at random.</p><div class="row"><button class="btn ${D.groups.length?"sm alt":""}" data-draw data-k="draw">${D.groups.length?"Draw the groups again":"Start"}</button></div>`;
    const S=secs(D),P=W.preview;
    return `${box("Students for each TA",`<table class="t"><tr><th>Section</th>${tas.map(t=>`<th>${esc(t.name)}</th>`).join("")}<th class="n">Placed</th></tr>${S.map(s=>`<tr><th scope="row">${esc(s)}</th>${tas.map(t=>`<td><input type="number" min="0" max="${D.sizes[s]}" data-q="${esc(s)}|${esc(t.id)}" data-k="q-${esc(s)}-${esc(t.id)}" value="${esc((W.quotas[s]||{})[t.id]??0)}" aria-label="Section ${esc(s)}, ${esc(t.name)}" style="width:76px"></td>`).join("")}<td class="n" data-sum="${esc(s)}">${sumText(D,s)}</td></tr>`).join("")}</table>`)}
      <div class="row"><button class="btn sm" data-preview data-k="pv">Preview groups</button><button class="btn sm alt" data-even>Even split</button><button class="btn sm alt" data-nodraw>Cancel</button></div>
      ${P?`<div class="panel"><h3 tabindex="-1" data-k="gpre">Preview</h3>${box("Group preview",`<table class="t"><tr><th>TA</th><th class="n">Students</th>${S.map(s=>`<th class="n">${esc(s)}</th>`).join("")}<th>Comfort 1 / 2 / 3</th></tr>${P.groups.map(g=>`<tr><td>${esc(g.name)}</td><td class="n"><b>${g.n}</b></td>${S.map(s=>`<td class="n">${g.bySection[s]||0}</td>`).join("")}<td class="small">${levels(g.byComfort)}</td></tr>`).join("")}</table>`)}
      <p class="tiny soft">Draw ${esc(P.seed)}. The Studio keeps this code, so the draw can be repeated.</p><div class="row"><button class="btn" data-savegroups>Save these groups</button><button class="btn alt" data-again>Shuffle again</button></div></div>`:""}`;}
  const sumText=(D,s)=>{const n=rowSum(s),w=D.sizes[s];return n===w?`<span class="ok">${n} of ${w}</span>`:`<span class="bad"><b>${n} of ${w}</b></span>`;};
  function vGroup(D,g){const tas=D.tas.filter(t=>!t.disabled),cov=g.cover&&D.tas.find(t=>t.id===g.cover.taId),ended=g.cover&&g.cover.until<D.today,M=R.open&&R.open.id===g.id?R.open:null;
    return `<section class="panel"><div class="hd"><h3>${esc(g.name)}</h3><span class="chip">${many(g.n,"student")}</span></div>
      <p class="small">${secsText(g)} · comfort ${levels(g.byComfort)} · ${g.joined} with an account</p>
      <label class="small">TA <select data-owner="${esc(g.id)}" data-k="own-${esc(g.id)}" style="max-width:100%">${g.ownerTaId?"":'<option value="">No TA</option>'}${tas.map(t=>`<option value="${esc(t.id)}" ${t.id===g.ownerTaId?"selected":""}>${esc(t.name)}</option>`).join("")}${g.ownerTaId&&!tas.some(t=>t.id===g.ownerTaId)?`<option value="" selected>${esc((D.tas.find(t=>t.id===g.ownerTaId)||{}).name||"")} (off)</option>`:""}</select></label>
      ${cov&&!ended?`<p class="small"><b>${esc(cov.name)}</b> ${g.coverNow?"covers":"will cover"} this group, ${esc(day(g.cover.from))} to ${esc(day(g.cover.until))}. <button class="link small" data-endcover="${esc(g.id)}">End cover</button></p>`:""}
      <details data-d="cov-${esc(g.id)}"><summary>${cov&&!ended?"Change cover":"Set cover for an absence"}</summary><div class="row" style="margin-top:8px"><label class="small">TA <select data-covta style="max-width:100%"><option value="">Choose…</option>${tas.filter(t=>t.id!==g.ownerTaId).map(t=>`<option value="${esc(t.id)}">${esc(t.name)}</option>`).join("")}</select></label><label class="small">First day <input type="date" data-covfrom value="${esc(D.today)}"></label><label class="small">Last day <input type="date" data-covuntil min="${esc(D.today)}"></label><button class="btn sm" data-cover="${esc(g.id)}">Save cover</button></div><p class="tiny soft">Access ends by itself after the last day.</p></details>
      <div class="row"><button class="btn sm alt" data-members="${esc(g.id)}" data-k="mem-${esc(g.id)}" aria-expanded="${!!M}">${M?"Hide students":"Show students"}</button></div>
      ${M?box("Students in "+g.name,`<table class="t"><tr><th>Name</th><th>NetID</th><th>Section</th><th>Comfort</th><th>Move to</th></tr>${M.members.map(m=>`<tr class="${m.active?"":"soft"}"><td>${esc(m.name)}${m.active?"":' <span class="chip">Dropped</span>'}</td><td class="small">${esc(m.login)}</td><td>${esc(m.section)}</td><td>${m.comfort||"–"}</td><td>${m.active?`<select data-move="${esc(m.login)}" aria-label="Move ${esc(m.name)}"><option value="">Stay</option>${D.groups.filter(x=>x.id!==g.id).map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join("")}</select>`:""}</td></tr>`).join("")}</table>`):""}</section>`;}
  const secsText=g=>Object.entries(g.bySection).sort().map(([s,n])=>`${esc(s)}: ${n}`).join(", ")||"No students";
  function vGroupsTab(D){const total=Object.values(D.sizes).reduce((a,b)=>a+b,0),noTrain=D.tas.filter(t=>!t.disabled&&!t.trained);
    if(!total)return `<section class="card"><h3>Start with the roster</h3><p>Groups are made from the Canvas roster.</p><div class="row"><button class="btn" data-tab="roster">Import the roster</button></div></section>`;
    return `<section class="card"><h3>What TAs see</h3><p>${D.on?"<b>Each TA sees only their group.</b> Cover ends by itself on its last day.":"<b>TAs see their sections.</b> To change that, fix the groups below, then turn on TA groups in Class settings."}</p>
      ${noTrain.length?`<p class="small warn">${noTrain.map(t=>esc(t.name)).join(", ")} ${noTrain.length===1?"has":"have"} no FERPA training date${D.on?" and can't see any students":", so they would see no students"}. <button class="link small" data-tab="team">Add dates</button></p>`:""}
      <div class="row"><button class="btn sm alt" data-settings data-k="sw">Open Class settings</button></div></section>
    <section class="card"><h3>Comfort levels</h3><p>${D.comfort.none===total?"None yet. The draw still works, but it can't balance them.":`Level 1: ${D.comfort[1]}, level 2: ${D.comfort[2]}, level 3: ${D.comfort[3]}, not set: ${D.comfort.none}.`}</p>
      <label class="small"><b>File with a NetID column and a "comfort" column (1 to 3)</b><br><input type="file" accept=".csv,text/csv" data-file="comfort" data-k="cfile" style="max-width:100%;margin-top:6px"></label></section>
    <section class="card"><div class="hd"><h3>Groups</h3>${D.state==="none"?"":`<span class="chip">${D.state==="fixed"?"Fixed":"Draft"}</span>`}</div>
      ${D.unplaced?`<p class="small warn">${many(D.unplaced,"student")} without a group. Import the roster again to place them.</p>`:""}
      ${D.state==="fixed"?`<p class="small">Late students join the smallest matching group, and dropped students become inactive. <button class="link small" data-fix="0">Unlock to draw again</button></p>`:vDraw(D)}
      ${D.state==="draft"&&!R.draw?`<div class="row"><button class="btn sm alt" data-fix="1">Fix these groups</button><span class="tiny soft">Groups must be fixed before you turn them on. You can unlock them again.</span></div>`:""}
      ${R.draw?"":D.groups.map(g=>vGroup(D,g)).join("")}</section>`;}
  function vTeam(D){return `<section class="card"><h3>FERPA training</h3><p>With TA groups on, a TA sees no students until you record the day they finished USF's FERPA training. It is checked every time they open something.</p>
    ${D.tas.length?box("FERPA training dates",`<table class="t"><tr><th>TA</th><th>Training date</th><th>Status</th><th><span class="sr-only">Actions</span></th></tr>${D.tas.map(t=>`<tr><td>${esc(t.name)}${t.disabled?" (off)":""}</td><td><input type="date" data-train="${esc(t.id)}" max="${esc(D.today)}" value="${esc(t.trainedAt||"")}" aria-label="Training date for ${esc(t.name)}"></td><td class="small">${t.trained?'<span class="ok">Recorded</span>':'<span class="warn">Missing</span>'}</td><td class="n"><button class="btn sm alt" data-trainsave="${esc(t.id)}" data-k="tr-${esc(t.id)}">Save</button></td></tr>`).join("")}</table>`):"<p>No TAs yet. Invite them on Accounts &amp; invitations.</p>"}</section>`;}

  /* ---- access log ---- */
  const seen=r=>r.kind==="student"?esc(r.student||(r.noAccount?"A student with no account yet":"A record that is not there")):r.kind==="class"?"Class settings":`${r.basis==="groups"?r.groups.map(g=>esc(g.name)+(g.via==="cover"?" (cover)":"")).join(", ")||"No group":r.basis==="sections"?"Section "+r.sections.map(esc).join(", "):"Whole class"}${r.count==null||r.basis==="class"?"":` · ${many(r.count,"student")}`}`;
  function vLog(D){const tas=(R.groups&&R.groups.tas)||[];
    return `<section class="card"><h3>Who opened student records</h3><p class="small soft">Every look, change and refused try by the teaching team, newest first. A list that is opened again within 10 minutes is counted on one line.</p>
      <div class="row"><label class="small">Show <select data-logstaff data-k="ls"><option value="">Everyone</option><option value="${esc(CLS.user.id)}" ${R.staff===CLS.user.id?"selected":""}>Me</option>${tas.map(t=>`<option value="${esc(t.id)}" ${R.staff===t.id?"selected":""}>${esc(t.name)}</option>`).join("")}</select></label><label class="small"><input type="checkbox" data-logref data-k="lr" ${R.refused?"checked":""}> Refused only</label><button class="btn sm alt" data-logload data-k="ll">Refresh</button></div>
      ${D.rows.length?box("Access log",`<table class="t"><tr><th>Time</th><th>Who</th><th>What</th><th>Whose records</th><th>Result</th></tr>${D.rows.map(r=>`<tr><td class="small">${esc(when(r.at))}${r.times>1?`<div class="tiny soft">${r.times} times, last ${esc(when(r.lastAt))}</div>`:""}</td><td>${esc(r.staff)}</td><td>${esc(r.action[0].toUpperCase()+r.action.slice(1))}</td><td class="small">${seen(r)}</td><td class="small">${r.allowed?"Allowed":`<b class="bad">Refused</b><div class="tiny soft">${esc(WHY[r.why]||"")}</div>`}</td></tr>`).join("")}</table>`):'<p class="soft">Nothing here yet.</p>'}
      ${D.next?'<div class="row"><button class="btn sm alt" data-logmore data-k="lm">Show older</button></div>':""}</section>`;}

  /* ---- actions ---- */
  const keep=c=>{SRV.class=c;CLS.cls=c;CLS.features=c.features;if(SRV.snapshot)SRV.snapshot.class=c;};
  async function preview(map,focus,drop){const r=await CLS.post("/class/roster/preview",{text:R.file.text,map,drop});if(r){R.file.preview=r;R.file.map=Object.fromEntries(r.sections.map(s=>[s.name,s.section]));R.file.drop=r.ask.filter(g=>g.drop).map(g=>g.key);}else if(!R.file.preview)R.file=null;paint(focus||"pre");}
  async function drawPreview(seed){const r=await CLS.post("/class/groups/preview",{quotas:R.draw.quotas,seed});if(!r)return;R.draw.preview=null;
    if(r.problems.length){const p=r.problems[0];toast(p.have==null?`Section ${p.section}: use whole numbers.`:`Section ${p.section} places ${p.have} of ${p.want} students.`);paint();return;}
    R.draw.preview=r;paint("gpre");}
  async function even(){const r=await CLS.post("/class/groups/preview",{});if(r){R.draw={quotas:r.quotas,preview:null};paint("pv");}}
  /* The file holds the only copy of the links, so it is made here from the answer and never kept. */
  async function getLinks(who){let r;try{r=await fetch("/api/c/class/roster/links",{method:"POST",headers:{"content-type":"application/json","x-cai-csrf":"1"},body:JSON.stringify({who})});}catch(e){toast("You seem to be offline. Try again.");return;}
    const text=await r.text();if(!r.ok){let m="";try{m=JSON.parse(text).message;}catch(e){}toast(m||"Something went wrong. Try again.");return;}
    const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\uFEFF"+text],{type:"text/csv"}));a.download=(/filename="([^"]+)"/.exec(r.headers.get("content-disposition")||"")||[])[1]||"account-links.csv";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
    toast("Links downloaded. Delete the file after you send them.");R.roster=null;load();}
  async function onClick(e){const b=e.target.closest("button");if(!b)return;const d=b.dataset,has=k=>k in d;const act=async(p,ok)=>{b.disabled=true;const r=await p;b.disabled=false;if(r){if(ok)toast(ok);R.roster=R.groups=null;R.open=null;await load();}return r;};
    if(has("tab")){R.tab=d.tab;R.open=null;if(d.tab==="log")R.log=null;paint("tab-"+d.tab);await load();return;}
    if(has("retry")){R.roster=R.groups=R.log=null;paint();load();return;}
    if(has("remap")){const m={};PAGE().querySelectorAll("[data-secmap]").forEach(i=>{m[R.file.preview.sections[+i.dataset.secmap].name]=i.value.trim();});preview(m);return;}
    if(has("noimport")){R.file=null;paint("file");return;}
    if(has("import")){const typed=[...PAGE().querySelectorAll("[data-secmap]")].some(i=>i.value.trim()!==R.file.preview.sections[+i.dataset.secmap].section);if(typed){toast("Update the preview first. You changed a section.");return;}
      b.disabled=true;b.textContent="Importing…";const r=await CLS.post("/class/roster/import",{text:R.file.text,map:R.file.map,drop:R.file.drop,stamp:R.file.preview.stamp});if(!r){await preview(R.file.map);return;}
      keep(r.class);R.file=null;const g=r.groups;toast(`Roster saved: ${many(r.total,"student")}.${r.dropped?` ${r.dropped} dropped.`:""}${g.placed?` ${g.placed} placed in a group.`:""}`);await load(true);paint("file");return;}
    if(has("links")){if(d.links==="all"&&!confirm("Replace every open link? Links you already sent stop working."))return;b.disabled=true;await getLinks(d.links);b.disabled=false;return;}
    if(has("revoke")){if(confirm("Cancel every open link? Students who have not signed up will need a new one."))act(CLS.post("/class/roster/links/revoke"),"Links canceled");return;}
    if(has("match")){const s=PAGE().querySelector(`[data-matchto="${CSS.escape(d.match)}"]`).value;if(!s){toast("Choose the student first.");return;}const who=R.roster.waiting.find(w=>w.login===s),acc=R.roster.unmatched.find(u=>u.id===d.match);if(!confirm(`Match the account ${acc.freed?acc.name:acc.email} to ${who.name} (${s})? The account takes that student's name and section. Do this only if you are sure it is theirs.`))return;act(CLS.post("/class/roster/match",{userId:d.match,login:s}),"Account matched");return;}
    if(has("free")){const u=R.roster.unmatched.find(x=>x.id===d.free);if(confirm(`Free ${u.email}? This account is turned off and signed out, and the student who owns the email can use their personal link. The account's work is kept. If this was a mistake, match the account to undo it.`))act(CLS.post("/class/roster/free-email",{userId:u.id,confirm:u.email}),"Email freed");return;}
    if(has("empty")){const c=R.roster.courses.find(x=>x.id===d.empty);if(confirm(`Drop all ${many(c.students,"student")} in ${c.names.join(", ")}? Do this only when nobody is left in that Canvas course. Sign-up links they have not used stop working. Their accounts and work stay. Anyone who is also in another Canvas course here stays on the roster.`))act(CLS.post("/class/roster/empty",{course:c.id,count:c.students}),"Students dropped");return;}
    if(has("remove")){if(confirm("Remove this student from the Studio's roster? They have no account or work here."))act(CLS.post("/class/roster/remove",{login:d.remove}),"Removed");return;}
    if(has("draw")||has("even")){if(!R.draw)R.draw=null;await even();return;}
    if(has("nodraw")){R.draw=null;paint("draw");return;}
    if(has("preview")){drawPreview();return;}if(has("again")){drawPreview();return;}
    if(has("savegroups")){const P=R.draw.preview,r=await act(CLS.post("/class/groups/save",{quotas:P.quotas,seed:P.seed,stamp:P.stamp}),"Groups saved as a draft");if(r){R.draw=null;paint("draw");}return;}
    if(has("fix")){act(CLS.post("/class/groups/fix",{fixed:d.fix==="1"}),d.fix==="1"?"Groups fixed":"Groups unlocked");return;}
    if(has("settings")){go("classset");return;}
    if(has("endcover")){act(CLS.post(`/class/groups/${d.endcover}/cover`,{end:true}),"Cover ended");return;}
    if(has("cover")){const f=b.closest("details"),v=k=>f.querySelector(`[data-cov${k}]`).value;act(CLS.post(`/class/groups/${d.cover}/cover`,{taId:v("ta"),from:v("from"),until:v("until")}),"Cover saved");return;}
    if(has("members")){if(R.open&&R.open.id===d.members)R.open=null;else R.open=await CLS.get("/class/groups/"+d.members);paint("mem-"+d.members);return;}
    if(has("trainsave")){const date=PAGE().querySelector(`[data-train="${CSS.escape(d.trainsave)}"]`).value;act(CLS.post(`/class/staff/${d.trainsave}/training`,{date:date||null}),date?"Training date saved":"Training date removed");return;}
    if(has("logload")){await loadLog();paint("ll");return;}
    if(has("logmore")){await loadLog(true);paint("lm");}}
  async function onChange(e){const t=e.target,d=t.dataset;
    if("file" in d){const f=t.files[0];if(!f)return;const text=await f.text();
      if(d.file==="roster"){const slim=keepColumns(text,rosterCols);if(!slim||!/section/i.test(slim.split("\n",1)[0])){toast("This does not look like a Canvas gradebook export.");t.value="";return;}R.file={name:f.name,text:slim};preview();}
      else{const slim=keepColumns(text,comfortCols);if(!/comfort/i.test(slim.split("\n",1)[0])){toast('No column has "comfort" in its heading.');t.value="";return;}const r=await CLS.post("/class/roster/comfort",{text:slim});if(r){toast(`${many(r.set,"comfort level")} saved.${r.unknown?` ${r.unknown} not on the roster.`:""}${r.missing?` ${r.missing} still missing.`:""}`);R.groups=null;if(R.draw)R.draw.preview=null;load();}}
      return;}
    if("drop" in d){const g=R.file.preview.ask[+d.drop],set=new Set(R.file.drop);if(t.checked)set.add(g.key);else set.delete(g.key);await preview(R.file.map,t.dataset.k,[...set]);return;}
    if("require" in d){
const r=await CLS.post("/class/roster/require",{on:t.checked});if(r){keep(r.class);R.roster.rosterOnly=t.checked;toast(t.checked?"Only students on the roster can sign up":"The class code works again");}else t.checked=!t.checked;return;}
    if("owner" in d){const g=R.groups.groups.find(x=>x.id===d.owner),name=t.selectedOptions[0].textContent;if(t.value&&confirm(`Give ${g.name} to ${name}? ${many(g.n,"student")} move in one step.`)){const r=await CLS.post(`/class/groups/${d.owner}/owner`,{taId:t.value});if(r)toast(`${name} has ${g.name} now`);}R.groups=null;load();return;}
    if("move" in d){if(!t.value)return;const r=await CLS.post("/class/groups/move",{login:d.move,groupId:t.value});if(r){toast("Student moved");const id=R.open.id;R.groups=await CLS.get("/class/groups")||{failed:true};R.open=await CLS.get("/class/groups/"+id);paint("mem-"+id);}return;}
    if("logstaff" in d){R.staff=t.value;await loadLog();paint("ls");return;}
    if("logref" in d){R.refused=t.checked;await loadLog();paint("lr");}}
  function onInput(e){const t=e.target;
    if("find" in t.dataset){R.find=t.value;paint("find");return;}
    if("q" in t.dataset){const [s,ta]=t.dataset.q.split("|");(R.draw.quotas[s]=R.draw.quotas[s]||{})[ta]=t.value===""?0:Number(t.value);R.draw.preview=null;const el=PAGE().querySelector(`[data-sum="${CSS.escape(s)}"]`);if(el)el.innerHTML=sumText(R.groups,s);const p=PAGE().querySelector("[data-savegroups]");if(p)p.closest(".panel").remove();}}
  addView({id:"groups",title:"Canvas roster and TA groups",icon:"cohort",roles:["faculty"],before:"cohort",
    html:()=>`<div class="page"><h2>Canvas roster and TA groups</h2><p class="soft lede">Who is in the class, who their TA is, and who opened what.</p><div id="rg" style="display:flex;flex-direction:column;gap:18px;min-width:0">${body()}</div></div>`,
    bind:()=>{const el=PAGE();el.addEventListener("click",onClick);el.addEventListener("change",onChange);el.addEventListener("input",onInput);load();}});
})();

/* TA: which group is theirs, on the pages they already use. */
(function(){
  if(!window.CLS||CLS.role!=="ta")return;
  const html=()=>{const S=SRV.snapshot||{};if(!CLS.features.groups)return "";const G=S.groups||[];
    return `<section class="card" aria-label="Your group"><h3>Your group</h3>${G.length?G.map(g=>`<p><b>${esc(g.name)}</b>: ${g.n} student${g.n===1?"":"s"}${g.joined<g.n?`, ${g.n-g.joined} without an account yet`:""}.${g.via==="cover"?` You cover this group until ${esc(new Date(g.until+"T12:00:00").toLocaleDateString([],{month:"short",day:"numeric"}))}.`:""}</p>`).join(""):"<p>You see no students yet. Your instructor assigns a group and records your FERPA training date.</p>"}</section>`;};
  for(const view of ["roster","tahome"])addSlot({view,role:"ta",where:"top",html});
})();

/* TAs: "Contact list". Faculty: "TA contacts", the same lists beside a table of counts. A real class only. The Studio
   sends nothing: a TA writes the message in Canvas or email and records it here. */
(function(){
  if(!window.CLS||CLS.role==="student")return;
  const FAC=CLS.role==="faculty",C={data:null,over:null,group:"",draft:{}};
  const many=(n,one)=>`${n} ${one}${n===1?"":"s"}`,day=t=>new Date(/^\d{4}-\d{2}-\d{2}$/.test(t)?t+"T12:00:00":t).toLocaleDateString([],{weekday:"short",month:"short",day:"numeric"});
  const EL=()=>document.getElementById("ct");
  /* Starting points. Only the first name is filled in, and nothing says why the student is on a list. */
  const TEMPLATES={
    noaccount:n=>`Hi ${n}, I'm your TA for CAI 3801. The weekly practice is in the CAI 3801 Studio, and you set up your account with the personal link your instructor sent you. If you can't find the link, tell me and we'll get you a new one.`,
    asked:n=>`Hi ${n}, I'm your TA for CAI 3801. You asked in the Studio for me to get in touch. What would help most right now? You can reply here or come to my office hours.`,
    any:n=>`Hi ${n}, I'm your TA for CAI 3801. I wanted to check in and see how the course is going for you. Is anything getting in your way, or is there something I can help with? You can reply here or come to my office hours.`};
  const textFor=r=>(TEMPLATES[r.code]||TEMPLATES.any)(String(r.name).trim().split(/\s+/)[0]||"there");
  const SENT="In Account, students read that their TA may contact them and why. The Studio doesn't show them this list or your notes.";

  async function load(){const q=C.group?"?group="+encodeURIComponent(C.group):"";
    let why="";const list=fetch("/api/c/class/contacts"+q).then(async r=>{const j=await r.json().catch(()=>null);if(r.ok)return j;if(r.status===403&&j)why=j.message;return null;}).catch(()=>null);
    const [d,o]=await Promise.all([list,FAC?CLS.get("/class/contacts/overview"):null]);
    C.data=d||{failed:true,why};C.over=o;if(d&&d.group)C.group=d.group;paint();}
  function paint(focus){const el=EL();if(!el)return;const a=document.activeElement,key=focus||(a&&el.contains(a)&&a.dataset.k)||null,open=[...el.querySelectorAll("details[open][data-d]")].map(d=>d.dataset.d);
    el.innerHTML=body();el.querySelectorAll("details[data-d]").forEach(d=>{if(open.includes(d.dataset.d))d.open=true;});if(key){const b=el.querySelector(`[data-k="${CSS.escape(key)}"]`);if(b)b.focus();}}
  const opts=(list,cur,first)=>`${first?`<option value="">${first}</option>`:""}${list.map(x=>`<option ${x===cur?"selected":""}>${esc(x)}</option>`).join("")}`;

  /* Changes somebody else made to a contact, or anyone made to a row. */
  const said=(f,v)=>f==="repliedAt"?(v?"replied":"no reply"):f==="removed"?(v?`removed (${v.reason})`:"on the list"):f==="snoozeUntil"?(v?`snoozed until ${day(v)}`:"not snoozed"):v||"empty";
  const FIELD={repliedAt:"Reply",outcome:"Outcome",note:"Note",how:"How",removed:"Place on the list",snoozeUntil:"Snooze"};
  const edits=x=>!x.edits.length?"":`<details data-d="ed-${esc(x.id||x.login)}"><summary class="small">Changed by ${esc([...new Set(x.edits.map(e=>e.by))].join(", "))}</summary><ul class="tiny" style="padding-left:18px;overflow-wrap:anywhere">${x.edits.map(e=>`<li>${FIELD[e.field]||"Record"}, by ${esc(e.by)}, ${esc(day(e.at))}. Before: ${esc(said(e.field,e.from))}</li>`).join("")}${x.originalNote!=null?`<li>Original note by ${esc(x.by)}: ${esc(x.originalNote||"empty")}</li>`:""}</ul></details>`;
  function past(c){return `<li>${esc(day(c.at))}: ${esc(c.how)}, by ${esc(c.by)}.${c.repliedAt?` Replied ${esc(day(c.repliedAt))}.`:""}${c.outcome?` ${esc(c.outcome)}.`:""}${c.note?` <span class="soft">${esc(c.note)}</span>`:""}${c.withdrawn?` Withdrawn by ${esc(c.withdrawn.by)}, ${esc(day(c.withdrawn.at))}.`:""}${edits(c)}</li>`;}
  const logger=(r,D,k,label)=>`<label class="small"><span class="sr-only">How you contacted ${esc(r.name)}</span><select data-how="${k}">${opts(D.how)}</select></label><button class="btn sm${label?" alt":""}" data-log="${k}" data-k="lg-${k}" aria-label="${label||"I contacted"} ${esc(r.name)}">${label?"Record it":"I contacted them"}</button>`;
  function vRow(r,D){const now=r.contacts.filter(c=>c.week===D.week),c=now.find(x=>x.mine)||now[0],old=r.contacts.filter(x=>x!==c),off=r.removed||r.snoozeUntil,k=esc(r.login);
    return `<li class="ctrow" style="border-top:1px solid var(--line);padding:16px 0;display:flex;flex-direction:column;gap:8px;min-width:0"><div class="hd" style="flex-wrap:wrap;gap:6px"><h4 style="margin:0;font-size:17px">${esc(r.name)}</h4>${c?`<span class="pill g">${c.repliedAt?"Replied":"Contacted"}</span>`:""}</div>
      <p class="tiny soft" style="margin:0;overflow-wrap:anywhere">${esc(r.email)} · section ${esc(r.section||"–")}</p>
      ${r.reasons.length?`<ul class="small" style="margin:0;padding-left:18px">${r.reasons.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`:`<p class="small" style="margin:0">Added by ${esc(r.added||"staff")}.</p>`}
      ${off?`<p class="small" style="margin:0">${r.removed?`Removed: ${esc(r.removed.reason)}.`:`Snoozed until ${esc(day(r.snoozeUntil))}.`} <button class="link small" data-row="restore" data-l="${k}" data-k="res-${k}" aria-label="Put ${esc(r.name)} back">Put back</button></p>`:
      c?`<p class="small" style="margin:0">${esc(c.how)}, ${esc(day(c.at))}, by ${esc(c.by)}. ${c.mine||FAC?`<button class="link small" data-undo="${esc(c.id)}" aria-label="Undo this contact with ${esc(r.name)}">Undo</button>`:""}</p>
        <div class="row" style="align-items:flex-end"><label class="small" style="min-height:40px;display:inline-flex;align-items:center;gap:8px"><input type="checkbox" data-replied="${esc(c.id)}" data-k="rep-${k}" ${c.repliedAt?"checked":""}> They replied</label>
        <label class="small">Outcome <select data-outcome="${esc(c.id)}" data-k="out-${k}" style="max-width:100%">${opts(D.outcomes,c.outcome,"Not set")}</select></label></div>
        ${c.mine||FAC?`<details data-d="note-${k}" ${c.note?"open":""}><summary class="small">Note</summary><label class="tiny soft" for="nt-${k}" style="display:block;margin:6px 0">What was agreed, in one line. Leave out health, family and grade details.</label><textarea id="nt-${k}" data-note="${esc(c.id)}" maxlength="280" rows="2" style="width:100%">${esc(C.draft[c.id]??c.note)}</textarea><div class="row" style="margin-top:6px"><button class="btn sm alt" data-savenote="${esc(c.id)}" data-k="sn-${k}">Save note</button></div></details>`:c.note?`<p class="small" style="margin:0;overflow-wrap:anywhere">Note by ${esc(c.by)}: ${esc(c.note)}</p>`:""}${edits(c)}
        <details data-d="more-${k}"><summary class="small">Record another contact</summary><div class="row" style="margin-top:8px">${logger(r,D,k,"Record another contact with")}</div></details>`:
      `<div class="row"><button class="btn sm alt" data-copy="${k}" data-k="cp-${k}" aria-label="Copy a message for ${esc(r.name)}">Copy a message</button>${logger(r,D,k,"")}</div>
        <details data-d="msg-${k}"><summary class="small">See the message</summary><textarea readonly rows="5" data-msg="${k}" class="small" aria-label="Message for ${esc(r.name)}" style="width:100%;margin-top:8px">${esc(textFor(r))}</textarea></details>
        <details data-d="off-${k}"><summary class="small">Not this week</summary><div class="row" style="margin-top:8px"><label class="small">Snooze for <select data-weeks="${k}"><option value="1">1 week</option><option value="2">2 weeks</option><option value="3">3 weeks</option><option value="4">4 weeks</option></select></label><button class="btn sm alt" data-row="snooze" data-l="${k}">Snooze</button></div><div class="row" style="margin-top:8px"><label class="small">Remove because <select data-reason="${k}" style="max-width:100%">${opts(D.removeReasons)}</select></label><button class="btn sm alt" data-row="remove" data-l="${k}">Remove</button></div></details>`}
      ${edits(r)}${r.withdrawn.length?`<details data-d="wd-${k}"><summary class="small">Withdrawn (${r.withdrawn.length})</summary><p class="tiny soft" style="margin:6px 0">Kept as a record and not counted. Only the author and the instructor see it.</p><ul class="small" style="padding-left:18px;overflow-wrap:anywhere">${r.withdrawn.map(past).join("")}</ul></details>`:""}${old.length?`<details data-d="old-${k}"><summary class="small">Earlier contacts (${old.length}${r.contacts.length===5?" most recent":""})</summary><ul class="small" style="padding-left:18px">${old.map(past).join("")}</ul></details>`:""}</li>`;}

  function vList(D){const on=D.list.filter(r=>!r.removed&&!r.snoozeUntil),off=D.list.filter(r=>r.removed||r.snoozeUntil),g=D.groups.find(x=>x.id===D.group);
    if(!D.group)return '<section class="card"><p>You have no group yet. Your instructor assigns one.</p></section>';
    return `${D.groups.length>1?`<label class="small">Group <select data-group data-k="group" style="max-width:100%">${D.groups.map(x=>`<option value="${esc(x.id)}" ${x.id===D.group?"selected":""}>${esc(x.name)}${x.ta&&(FAC||D.groups.length>1)?` (${esc(x.ta)})`:""}</option>`).join("")}</select></label>`:""}
    <section class="card"><h3>${esc(g.name)}, week ${D.week}</h3><p>${on.length?`<b>${D.counts.contacted} of ${on.length}</b> contacted${D.counts.replied?`, ${D.counts.replied} replied`:""}.`:"Nobody needs a check-in this week."}</p>
      ${on.length?`<ul style="list-style:none;margin:0;padding:0">${on.map(r=>vRow(r,D)).join("")}</ul>`:""}
      ${off.length?`<details data-d="off"><summary>Snoozed or removed (${off.length})</summary><ul style="list-style:none;margin:8px 0 0;padding:0">${off.map(r=>vRow(r,D)).join("")}</ul></details>`:""}
      ${D.others.length?`<div class="row" style="margin-top:8px"><label class="small">Add someone from this group <select data-add data-k="add" style="max-width:100%"><option value="">Choose…</option>${D.others.map(o=>`<option value="${esc(o.login)}">${esc(o.name)}</option>`).join("")}</select></label><button class="btn sm alt" data-addgo>Add</button></div>`:""}</section>
    <section class="card"><details data-d="how"><summary>How this list is made</summary><ul class="small" style="padding-left:18px"><li>Fixed rules, in this order: asked for help, no account yet, weekly steps not finished two weeks in a row, no activity for 10 days, far fewer steps than before, work missing in Canvas, few first tries right over two weeks, last week started in the final hours. No AI is used.</li><li>The list is set once a week, up to ${D.size} students. Anyone contacted in the last two weeks goes to the end. Anyone left off three weeks in a row goes first.</li><li>A reason says what did or did not happen. It doesn't say why, so ask.</li><li>${SENT}</li></ul></details></section>`;}

  /* The Studio can't see marks in Canvas, so a TA checks a week when the group's work is marked. */
  function markHTML(D){const L=D.marking;if(!L||!L.length)return "";const left=L.filter(x=>!x.at).length;
    return `<section class="card"><details data-d="mark" ${left?"open":""}><summary>Weekly marking: ${left?many(left,"week")+" to finish":"all done"}</summary><p class="small soft">Check a week when this group's work is marked in Canvas. ${FAC?"TAs do this.":"Your instructor sees these dates and the usual time it takes."}</p>
      <div class="row" role="group" aria-label="Weeks marked in Canvas">${L.map(x=>`<label class="small" style="min-height:40px;display:inline-flex;align-items:center;gap:8px"><input type="checkbox" data-marked="${x.week}" data-k="mk-${x.week}" ${x.at?"checked":""}> Week ${x.week}${x.at?` <span class="soft">(${esc(day(x.at))})</span>`:""}</label>`).join("")}</div></details></section>`;}

  /* Counts only, in group order. */
  const days=v=>v===null||v===undefined?"–":v<1?"Under 1 day":many(v,"day");
  const cell=v=>v===null||v===undefined?"–":v;
  function vOver(O){if(!O||!O.groups)return "";const L=O.lastWeek;
    return `<section class="card"><h3>All groups, week ${O.week}</h3><p class="small soft">How much each TA has on their plate. It's not a measure of how well they teach: groups differ, and contacts are what TAs chose to record.</p>
      <div class="tw" tabindex="0" role="region" aria-label="Contacts by group"><table class="t"><tr><th>Group</th><th>TA</th><th class="n">Students</th><th class="n">On the list</th><th class="n">Contacted</th><th class="n">Replied</th><th class="n">Answers a request in</th><th class="n">Marks work in</th><th class="n">${L?`Credited week ${L}`:"Credited last week"}</th><th><span class="sr-only">Actions</span></th></tr>${O.groups.map(g=>`<tr><td>${esc(g.name)}</td><td>${esc(g.ta||"No TA")}</td><td class="n">${g.students}</td><td class="n">${g.listed}</td><td class="n">${g.contacted}</td><td class="n">${g.replied}</td><td class="n">${days(g.replyDays)}${g.waiting?`<br><span class="small soft">${g.waiting} waiting</span>`:""}</td><td class="n">${days(g.markDays)}${g.toMark?`<br><span class="small soft">${g.marked} of ${g.toMark} weeks</span>`:""}</td><td class="n">${cell(g.credited)}${g.creditedPct===null?"":` (${g.creditedPct}%)`}</td><td class="n"><button class="link small" data-open="${esc(g.id)}" aria-label="Open the list for ${esc(g.name)}">Open list</button></td></tr>`).join("")}</table></div>
      <p class="tiny soft">Groups of fewer than ${O.minCell} students show no percentage.${L?"":" Weekly credit shows after the first full week in the Studio."}</p>
      <p class="tiny soft">Times are the middle value over the term, and need three or more. Answers a request: from a student asking for contact to the TA recording it. Marks work: ${O.gradebook==="canvas"?"from the due date to the TA checking off the week as marked":"from hand-in to review"}.</p>
      <div class="row"><button class="btn sm alt" data-summary data-k="sum">Copy weekly summary</button></div>
      <p class="small soft">Contact records and notes are staff records. They are in the class export (JSON), not in a student's own download. A student can still ask the university to see them.</p></section>`;}
  const summary=O=>[`CAI 3801 TA contacts, week ${O.week}`,...O.groups.map(g=>`${g.name} (${g.ta||"no TA"}): ${many(g.students,"student")}, ${g.listed} on the list, ${g.contacted} contacted, ${g.replied} replied${g.credited===null?"":`, ${g.credited} credited for week ${O.lastWeek}${g.creditedPct===null?"":` (${g.creditedPct}%)`}`}`),"Contacts are what TAs recorded. Counts only, not a comparison of TAs."].join("\n");

  function body(){const D=C.data;if(!D)return '<p class="soft" role="status">Loading…</p>';
    if(D.why)return `<section class="card"><p>${esc(D.why)}</p></section>`;
    if(D.failed)return '<section class="card"><p>This did not load.</p><div class="row"><button class="btn sm" data-retry>Try again</button></div></section>';
    if(!D.on)return `<section class="card"><h3>TA groups are off</h3><p>Contact lists are made for TA groups. ${FAC?"Set the groups up, then turn them on in Class settings.":"Your instructor turns them on."}</p>${FAC?'<div class="row"><button class="btn sm" data-v="groups">Canvas roster and TA groups</button></div>':""}</section>`;
    if(!D.open)return `<section class="card"><p>Contact lists start in week ${D.firstWeek}, the first week in the Studio.</p></section>`;
    return (FAC?vOver(C.over):"")+vList(D)+markHTML(D);}

  async function copy(text,ok,box){try{await navigator.clipboard.writeText(text);toast(ok);}catch(e){if(box){const d=box.closest("details");if(d)d.open=true;box.focus();box.select();}toast("Couldn't copy. Select the text and copy it.");}}
  async function act(b,p,ok,focus){b.disabled=true;const r=await p;b.disabled=false;if(!r)return;if(ok)toast(ok);await load();if(focus)paint(focus);}
  const q=(k,v)=>EL().querySelector(`[data-${k}="${CSS.escape(v)}"]`);
  function onClick(e){const b=e.target.closest("button");if(!b)return;const d=b.dataset,has=k=>k in d;
    if(has("retry")){C.data=null;paint();load();return;}
    if(has("copy")){const r=C.data.list.find(x=>x.login===d.copy);copy(textFor(r),"Copied. Read it and sign it before you send it.",q("msg",d.copy));return;}
    if(has("log")){act(b,CLS.post("/class/contacts/log",{login:d.log,how:q("how",d.log).value}),"Recorded","rep-"+d.log);return;}
    if(has("undo")){act(b,CLS.post(`/class/contacts/${d.undo}/undo`),"Undone");return;}
    if(has("savenote")){const v=q("note",d.savenote).value;act(b,CLS.post(`/class/contacts/${d.savenote}/update`,{note:v}).then(r=>{if(r)delete C.draft[d.savenote];return r;}),"Note saved");return;}
    if(has("row")){const x={login:d.l,do:d.row};if(d.row==="snooze")x.weeks=+q("weeks",d.l).value;if(d.row==="remove")x.reason=q("reason",d.l).value;act(b,CLS.post("/class/contacts/row",x),{snooze:"Snoozed",remove:"Removed from this week's list",restore:"Back on the list"}[d.row],d.row==="restore"?"lg-"+d.l:null);return;}
    if(has("addgo")){const v=EL().querySelector("[data-add]").value;if(!v){toast("Choose a student first.");return;}act(b,CLS.post("/class/contacts/row",{login:v,do:"add"}),"Added","lg-"+v);return;}
    if(has("open")){C.group=d.open;load().then(()=>{const h=EL().querySelector("[data-group]")||EL().querySelector("h3");if(h){h.scrollIntoView({block:"center"});h.focus();}});return;}
    if(has("summary"))copy(summary(C.over),"Summary copied");}
  function onChange(e){const t=e.target,d=t.dataset;
    if("group" in d){C.group=t.value;load();return;}
    if("marked" in d){act(t,CLS.post("/class/contacts/marked",{group:C.data.group,week:+d.marked,on:t.checked}),t.checked?`Week ${d.marked} is marked`:"Check mark removed",d.k);return;}
    if("replied" in d){act(t,CLS.post(`/class/contacts/${d.replied}/update`,{replied:t.checked}),"Saved",d.k);return;}
    if("outcome" in d)act(t,CLS.post(`/class/contacts/${d.outcome}/update`,{outcome:t.value}),"Saved",d.k);}
  /* A note being typed is kept while the rest of the page redraws. */
  function onInput(e){if("note" in e.target.dataset)C.draft[e.target.dataset.note]=e.target.value;}
  const title=FAC?"TA contacts":"Contact list";
  addView({id:"contacts",title,icon:"tutor",roles:[CLS.role],before:FAC?"cohort":"risk",
    html:()=>`<div class="page"><h2>${title}</h2><p class="soft lede">${FAC?"Which students TAs are checking in with this week.":"Students to check in with this week. The Studio sends nothing: write to them yourself, then record it here."}</p><div id="ct" style="display:flex;flex-direction:column;gap:18px;min-width:0">${body()}</div></div>`,
    bind:()=>{const el=EL();el.addEventListener("click",onClick);el.addEventListener("change",onChange);el.addEventListener("input",onInput);load();}});
})();

/* Student: one plain sentence in Account. */
(function(){
  if(!window.CLS||CLS.role!=="student")return;
  addSlot({view:"aikey",role:"student",html:()=>CLS.features.groups?'<section class="card"><h3>Your TA may contact you</h3><p class="small">Each week your TA gets a short list of students who may want a hand, based on things like unfinished weekly steps, missing work, few first tries right, starting in the last hours or a request for help, and being on it never affects your grade. Your TA may keep a short note about each contact. These are staff records, so they are not in your download, but you can ask the university to see them.</p></section>':""});
})();
