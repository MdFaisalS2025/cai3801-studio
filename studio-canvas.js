/* =================== Canvas mode ===================
   A class with gradebook "canvas" hands work in on Canvas and is graded there. The Studio keeps the drafts, makes a
   file for Canvas and shows no grading pages. Runs after the classroom bridge (studio-server.js), before the feature
   files. In the open demo and in a class with gradebook "studio" this file only defines the three functions below. */

/* What goes to Canvas: only this student's own work. o: {week, title, name, section, date, aiuse, text, lab} */
function cvParts(o){const [body,...rest]=String(o.text||"").split("\n\n---\n"),facts=rest.join("\n\n---\n").trim();
  const lab=String(o.lab||"").trim();
  return {head:`Week ${o.week}: ${o.title}`,meta:[["Name",o.name],["Section",o.section],["Date",o.date]].filter(x=>x[1]),
    parts:[["My work",body.trim()],["Checks",facts],/* a lab record the student already put in the text is not repeated */["Lab record",lab&&body.includes(lab)?"":lab],["How I used AI",({None:"None.",Ideas:"For ideas.",Drafting:"For drafting.",Checking:"For checking."})[o.aiuse]||"Not stated."]].filter(x=>x[1])};}
function cvText(o){const d=cvParts(o);return [d.head,d.meta.map(([k,v])=>k+": "+v).join("\n"),...d.parts.map(([k,v])=>k.toUpperCase()+"\n"+v)].join("\n\n")+"\n";}
function cvHTML(o){const d=cvParts(o),e=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(d.head)}</title><style>body{font:16px/1.6 system-ui,sans-serif;max-width:44rem;margin:2rem auto;padding:0 1rem;color:#10241c;background:#fff}h1{font-size:1.5rem;color:#006747;line-height:1.25}h2{font-size:1.05rem;margin:1.6rem 0 .3rem}.t{white-space:pre-wrap;overflow-wrap:anywhere;margin:0}</style></head><body>
<h1>${e(d.head)}</h1><p>${d.meta.map(([k,v])=>`${e(k)}: ${e(v)}`).join("<br>")}</p>
${d.parts.map(([k,v])=>`<h2>${e(k)}</h2><p class="t">${e(v)}</p>`).join("\n")}
</body></html>
`;}

if(window.CLS&&CLS.features.gradebook==="canvas")(function(){
  const student=CLS.role==="student",me=CLS.user,today=()=>new Date().toLocaleDateString("en-US",{month:"long",day:"numeric",year:"numeric"});
  const weekOfId=id=>+id.slice(1).split("-")[0],isWork=id=>/^w\d+-(build|lab)$/.test(id);
  const released=()=>(SRV.grades||[]).filter(g=>g.status==="released"),isRel=id=>released().some(g=>g.key===id);
  const HANDED="Marked handed in";
  ST.handed=ST.handed||{};
  /* work the Studio had when the class moved to Canvas, but never graded, is still to be handed in there */
  if(student)(SRV.grades||[]).forEach(g=>{if(g.status!=="released"&&!ST.handed[g.key])delete ST.done[g.key];});
  /* changes written but never submitted before the move are the draft to hand in */
  if(student)for(const [id,d] of Object.entries(ST.rev||{}))if(isWork(id)&&!isRel(id)){ST.reflect[id]=d.txt;(ST.gev=ST.gev||{})[id]=d.gev;(ST.aiuse=ST.aiuse||{})[id]=d.aiuse;delete ST.rev[id];}

  /* ---- menus and pages that belong to grading here ---- */
  const oldGrades=student&&released().length>0;
  PERSONAS[CLS.role].nav=PERSONAS[CLS.role].nav.filter(n=>!["queue","calib"].includes(n[0])&&(n[0]!=="grades"||oldGrades)).map(n=>n[0]==="grades"?["grades","Earlier grades",n[2]]:n);
  for(const r of Object.keys(STAFF_ORDER))STAFF_ORDER[r]=STAFF_ORDER[r].filter(([v])=>!["queue","signoff","calib"].includes(v));
  TITLES.grades="Earlier grades";
  const _side=sideNav;sideNav=function(){return _side().replace(/<button class="nv[^"]*" data-v="grades"[\s\S]*?<\/button>/,m=>oldGrades?m.replace(/Grades &(amp;)? feedback/,"Earlier grades"):"");};
  const elsewhere=(h,p)=>()=>`<div class="page"><h2>${h}</h2><section class="card"><p>${p}</p>${CLS.role==="faculty"?'<button class="btn sm" data-v="canvasfiles">Canvas files</button>':""}</section></div>`;
  if(!student){vQueue=elsewhere("Grading is in Canvas","This class hands in and grades work in Canvas. Open SpeedGrader there to grade.");vCalib=elsewhere("Grading is in Canvas","This class grades in Canvas. Compare how you mark there, with the same two sample labs.");}
  const _grades=vGrades;vGrades=function(){const all=SRV.grades||[],rel=released(),left=all.filter(g=>g.status!=="released");
    const note=`<div class="note">Your grades are in Canvas now.${rel.length?" These are from before the class moved. For a second look, ask your instructor in Canvas.":""}</div>`;
    if(!rel.length)return `<div class="page"><h2>Grades are in Canvas</h2>${note}</div>`;
    SRV.grades=rel;let h;try{h=_grades();}finally{SRV.grades=all;}
    return h.replace(/<h2>[^<]*<\/h2>/,"<h2>Earlier grades</h2>").replace(/<p class="lede">[\s\S]*?<\/p>/,"").replace(/<div class="note">[\s\S]*?<\/div>/,()=>note+(left.length?`<p class="small">Not graded here, so hand it in on Canvas: ${left.map(g=>"Week "+g.week).join(", ")}.</p>`:""))
      .replace(/<button class="link small" data-appeal2="[^"]*">[\s\S]*?<\/button>/g,"").replace(/<section class="card"><h3>Drafts<\/h3>[\s\S]*?<\/section>/,"");};
  const kinds=NOTE_KINDS.filter(k=>k[0]!=="grades"&&k[0]!=="staff");NOTE_KINDS.length=0;NOTE_KINDS.push(...kinds);
  const _cheer=NUDGES.cheer.act;NUDGES.cheer.act=c=>c.w<14?_cheer(c):{v:"skills",label:"See my skills"};

  /* ---- words that name the Studio's own grading ---- */
  const card=(h,t,text)=>h.replace(new RegExp(`(<section class="card"><h3>)${t}(</h3><p class="small">)[\\s\\S]*?(</p></section>)`),(m,a,b,c)=>text?a+t+b+text+c:"");
  CLS.wrapHelp(h=>{
    if(student){h=card(h,"Submitting","Write your weekly work here, then choose Copy for Canvas or Download for Canvas and hand it in on Canvas. In the Discount Desk lab, check your case, download the case file and upload it to Canvas. The Studio can't see what you hand in.");h=card(h,"Grades","Your grades and feedback are in Canvas.");return h.replace("reflections, submissions, grades and the Discount Desk lab","reflections and the Discount Desk lab").replace("Schedule (all 14 weeks) and Grades &amp; feedback","and Schedule (all 14 weeks)").replace(". The Menu has This week, and Schedule",". The Menu has This week and Schedule");}
    if(CLS.role==="ta"){h=card(h,"Your queue","");h=card(h,"Routing","");return h.replace(/(<section class="card"><h3>Students<\/h3>)/,'<section class="card"><h3>Grading</h3><p class="small">Grade in Canvas with SpeedGrader and the lab rubric. For the Week 12 lab, the case checker reads the files students upload.</p></section>$1');}
    return card(h,"Grading","Work is handed in and graded in Canvas. Canvas files has the setup files, the weekly practice credit and the imports. Set AI rules, points, tries, tutor prompt limits and the Canvas link for each activity in Course plan.");});
  const _home=vHome;vHome=function(){const late=LESSONS.filter(l=>l.w<=NOW&&l.w>=(CLS.features.firstWeek||1)).map(l=>l.acts[2]).filter(a=>!ST.done[a[0]]).slice(-4);
    return _home().replace(/<section class="card" aria-labelledby="uxFb">[\s\S]*?<\/section>/,()=>`<section class="card" aria-labelledby="uxFb"><h3 id="uxFb">Hand in on Canvas</h3><p>Your work is handed in and graded in Canvas.</p>${late.length?`<p class="small">Not marked as handed in: ${late.map(a=>`<button class="link" data-go='{"view":"week","week":${weekOfId(a[0])}}'>Week ${weekOfId(a[0])}</button>`).join(", ")}</p>`:'<p class="small">You marked everything up to this week as handed in.</p>'}${oldGrades?'<button class="btn sm alt" data-v="grades">Earlier grades</button>':""}</section>`)
      .replace("<b>grades</b> come from your TA","<b>grades</b> are in Canvas");};
  const _act=vMyActivity;vMyActivity=function(){return _act().replace(/Official grades and TA feedback are in <button class="link" data-v="grades">[\s\S]*?<\/button>\./,"Your grades and feedback are in Canvas.").replace(/Draft saved, not submitted/g,"Draft saved");};
  const _row=actRow;actRow=function(l,a,i,next){return _row(l,a,i,next).replace(/Submit your work/g,"Hand in on Canvas");};
  const _state=stepState;stepState=function(a){const id=a[0];if(!isWork(id)||isRel(id))return _state(a);if(ST.done[id])return ["sub",HANDED];
    if(a[1]==="lab"){const s=LS.labStatus();return s?["draft","Draft saved"]:["todo","Not started"];}return String((ST.reflect||{})[id]||"").trim()?["draft","Draft saved"]:["todo","Not started"];};
  const _lab=LS.labStatus;LS.labStatus=function(){if(ST.done["w12-lab"])return {txt:isRel("w12-lab")?"Graded":HANDED,ok:true};const s=_lab(),L=SRV.state.lab,n=L&&L.done?Object.keys(L.done).length:0;return s?{txt:n+" of 7 steps, draft saved",ok:false}:null;};
  /* staff home pages: no queue to open */
  if(CLS.role==="ta")taBoard=()=>`<header class="board"><div><h2>Hi Alex</h2><p style="margin-top:8px">Week ${NOW} of 14. You grade in Canvas; the Studio shows who may need help.</p><div class="row"><button class="btn" data-v="risk">Students to check on</button></div></div></header><!--/board-->`;
  const _ta=vTaHome;vTaHome=function(){return _ta().replace(/<div class="stat"><span>Sent to faculty<\/span>[\s\S]*?<\/div>/,"");};
  const _fac=vFacHome;vFacHome=function(){return _fac().replace(/<li><button class="btn[^"]*" data-qfocus="[^"]*">[\s\S]*?<\/button><\/li>\s*/g,"").replace("Needs you","Go to").replace('<li><button class="btn alt" data-v="roster">','<li><button class="btn alt" data-v="canvasfiles">Canvas files</button></li><li><button class="btn alt" data-v="roster">')
    .replace(/<div class="stat"><span>Lowest AI–TA agreement[\s\S]*?<\/div>/,"").replace(/<div class="stat"><span>Waiting for you<\/span>[\s\S]*?<\/div>/,"").replace(/<button class="btn sm alt" data-v="calib">[\s\S]*?<\/button>/,"");};

  if(!student)return;
  /* ---- the student's hand-in panel ---- */
  const linkFor=id=>{const u=actSet(id).canvasUrl;return /^https:\/\//.test(u||"")?u:"";};
  const openBtn=id=>linkFor(id)?`<a class="btn alt" href="${esc(linkFor(id))}" target="_blank" rel="noopener noreferrer">Open in Canvas<span class="sr-only"> (new tab)</span></a>`:"";
  function handBox(id){return `<div class="cvbox"><label><input type="checkbox" data-cvhand="${id}" ${ST.done[id]?"checked":""}> <b>I handed this in on Canvas</b></label><p class="tiny soft">This tick is for your own to-do list. The Studio can't see Canvas, and Canvas is the record of what you handed in and when.</p></div>`;}
  const _lines=skillLinesHTML;skillLinesHTML=w=>_lines(w,false); // the four rows of the rubric faculty import into Canvas
  const _panel=actPanel;actPanel=function(l,a){const id=a[0],h=_panel(l,a);if(a[1]!=="build"||isRel(id))return h;
    return h.replace(/<button class="btn" data-savetxt="[^"]*">Submit<\/button>/,()=>`<button class="btn" data-cvcopy="${id}">Copy for Canvas</button><button class="btn alt" data-cvdown="${id}">Download for Canvas</button>${openBtn(id)}<button class="btn alt" data-cvsave="${id}">Save draft</button>`)
      .replace(/<p class="small" id="wfb"/,m=>`<p class="small" id="cvmsg" role="status"></p><textarea id="cvcopy" class="small" rows="6" readonly hidden aria-label="Text to copy into Canvas"></textarea>${handBox(id)}${m}`)
      .replace("· graded on these three, 5 points each","· each one is marked met or not met in Canvas").replace("Your TA will see your answer; explain","Your answer goes in your file; explain");};
  function keep(id){const t=$("#txt"),ev=$("#gev"),ai=document.querySelector('input[name="aiuse"]:checked');if(t)ST.reflect[id]=t.value;if(ev)(ST.gev=ST.gev||{})[id]=ev.value.trim();if(ai)(ST.aiuse=ST.aiuse||{})[id]=ai.value;save();}
  function workFor(id){const d=readActivityDraft(id);if(!d)return null;keep(id);const w=weekOfId(id),a=LV(w).acts[2];
    return {week:w,title:actSet(id).title||a[2],name:me.name,section:me.section||"",date:today(),aiuse:d.aiuse,text:composeSubmission(id),lab:labRecord(w)};}
  function setHanded(id,on){const had=!!ST.done[id];if(on){ST.handed[id]=new Date().toISOString();ST.done[id]=true;if(!had){logEvent("completed",id,weekOfId(id));toast(`Marked as handed in. +${actXP(id)} XP`);}}else{delete ST.handed[id];delete ST.done[id];toast("Marked as not handed in");}save();}
  const fileName=w=>`CAI3801_Week${String(w).padStart(2,"0")}_${me.name.trim().replace(/[^\p{L}\p{N}]+/gu,"_").replace(/^_|_$/g,"")}.html`;
  document.addEventListener("input",e=>{const b=document.querySelector("[data-cvsave]");if(!b||!e.target.closest(".panel")||!e.target.matches('#txt,#gev,input[name="aiuse"]'))return;/* UX.flush saves it at once when the page closes or redraws */UX.keep=()=>{if(b.isConnected)keep(b.dataset.cvsave);};clearTimeout(UX.dt);UX.dt=setTimeout(()=>{UX.dt=null;UX.keep&&UX.keep();},700);});
  document.addEventListener("click",async e=>{const say=t=>{const m=$("#cvmsg");if(m)m.textContent=t;};
    const s=e.target.closest("[data-cvsave]");if(s){keep(s.dataset.cvsave);say("Draft saved.");return;}
    const c=e.target.closest("[data-cvcopy]");if(c){const o=workFor(c.dataset.cvcopy);if(!o)return;const t=cvText(o),box=$("#cvcopy");
      try{await navigator.clipboard.writeText(t);box.hidden=true;say("Copied. Paste it into the assignment in Canvas, then submit it there.");}catch(_){box.hidden=false;box.value=t;box.focus();box.select();say("Press Ctrl+C (or Cmd+C) to copy, then paste it into the assignment in Canvas.");}return;}
    const d=e.target.closest("[data-cvdown]");if(d){const o=workFor(d.dataset.cvdown);if(!o)return;const n=fileName(o.week),u=URL.createObjectURL(new Blob([cvHTML(o)],{type:"text/html;charset=utf-8"})),x=document.createElement("a");x.href=u;x.download=n;document.body.appendChild(x);x.click();x.remove();setTimeout(()=>URL.revokeObjectURL(u),10000);say(`Saved ${n}. Upload it to the assignment in Canvas.`);}});
  document.addEventListener("change",e=>{const id=e.target.dataset&&e.target.dataset.cvhand;if(!id)return;keep(id);setHanded(id,e.target.checked);render();const b=document.querySelector(`[data-cvhand="${id}"]`);if(b)b.focus();});

  /* ---- the Discount Desk lab: check, download, upload to Canvas ---- */
  delete CAI_LAB.submit;
  CAI_LAB.canvas={url:()=>linkFor("w12-lab"),check:async x=>CLS.post("/me/case-check",{case:x}),handed:()=>!!ST.done["w12-lab"],hand:on=>setHanded("w12-lab",on)};
})();
