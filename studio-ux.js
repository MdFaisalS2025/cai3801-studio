/* =================== Navigation, Home, week page and staff work (redesign, Dec 2026) ===================
   Design question: a student opens the course on a phone five minutes before class. Can they tell which
   week it is, what to do next, what they already submitted and where feedback is? A TA and a professor
   opening the same site should each see the work that needs them.
   Loaded after the Studio's own views and before the classroom bridge (studio-server.js), which still
   wraps these functions. Lesson ids, saved progress and role checks are unchanged. */
const UX={
  live:()=>!!window.CAI_BOOT,
  role:()=>window.CAI_BOOT?window.CAI_BOOT.user.role:ST.persona,
  instructor:()=>(window.CAI_BOOT&&window.CAI_BOOT.class&&window.CAI_BOOT.class.instructor)||(window.CAI_BOOT?"the instructor":"Dr. Uddin"),
  /* a submission the server knows about, or null (demo: nothing is on a server) */
  grade:k=>((window.CAI_BOOT&&window.CAI_BOOT.grades)||[]).find(g=>g.key===k)||null,
  focusPanel:false,restore:null};

/* ---- due dates: only the dates the instructor set (the demo instructor set them all) ---- */
function dueISO(w){if(!window.CAI_BOOT)return null;const d=(window.CAI_BOOT.class||{}).dues||{};return d[w]||d[String(w)]||"";}
function dueText(w){if(!window.CAI_BOOT)return LV(w).due;const v=((window.CAI_BOOT.class||{}).dueDates||{})[w]||dueISO(w);return v?new Date(v+"T12:00:00").toLocaleDateString("en-US",{weekday:"short",month:"short",day:"numeric"}):"";}

/* ---- what each week is for: one measurable objective, written from the week's reading and Apply task ---- */
const WEEK_GOAL={
 1:"Sort five business systems into analytics, AI, automation or agent, and give the reason for each.",
 2:"Find the claim a model made up, explain why it did, and set limits that would stop it.",
 3:"Engineer a business prompt: change one thing at a time, test it, and check it against a control total.",
 4:"Get every tool working, prove it with sample data, and keep your key safe.",
 5:"Reconcile your totals, chart one KPI, and check every number an AI writes about it.",
 6:"Show how one table gives two valid answers, and write the definition that settles it.",
 7:"Explain why a total moved by splitting it into groups, and correct an AI that got it wrong.",
 8:"Forecast your state against its target and plan for the whole range, not one number.",
 9:"Use a control group to work out what an action really added, then choose.",
 10:"Decide between a workflow and an agent, and build one that waits for a person's approval.",
 11:"Test an agent against answers you set first, and tell Finance what a usable result costs.",
 12:"Add guardrails and a human gate, then overrule the agent where the policy says it is wrong.",
 13:"Trace one number through your whole project and fix the first place it changes.",
 14:"Brief your manager on the final project: what it proves, where a person decides, what is next."};
/* the four stages of the course, checked against the lessons and the USF catalog goals
   (use analytics and AI to support decisions; judge AI output; automate responsibly) */
const PHASES=[
 {n:"Foundations",w:[1,2,3,4],d:"What AI is, how it fails, how to ask it well, and a week to set up your tools."},
 {n:"The analytics ladder",w:[5,6,7,8,9],d:"Describe, define, diagnose, predict and choose, each checked against the numbers."},
 {n:"AI that acts",w:[10,11,12],d:"Approval before action, tests and cost, then the rules that keep it safe."},
 {n:"Your project",w:[13,14],d:"Prove the pieces agree, then present the decision."}];
const PHASE_OF=w=>PHASES.find(p=>p.w.includes(w));

/* ---- one state per step, from the server where there is one ---- */
function stepState(a){const id=a[0],t=a[1],txt=String((ST.reflect||{})[id]||"").trim();
  if(t==="build"||t==="lab"){const g=UX.grade(id);
    if(g){const s=g.stage||(g.status==="released"?"released":"review");return s==="released"?["rel","Feedback ready"]:s==="received"?["sub","Submitted"]:["rev","In review"];}
    if(ST.done[id])return ["sub","Submitted"];
    if(t==="lab"){const ls=LS.labStatus&&LS.labStatus();return ls?["draft","Draft saved"]:["todo","Not started"];}
    return txt?["draft","Draft saved"]:["todo","Not started"];}
  if(ST.done[id])return ["done","Done"];
  if(t==="reflect"&&txt)return ["draft","Draft saved"];
  if(t==="practice"&&typeof LSETS!=="undefined"&&LSETS[+id.slice(1).split("-")[0]]){const p=lsProgress(+id.slice(1).split("-")[0]);if(p.done)return ["draft",p.done+" of "+p.n+" done"];}
  return ["todo","Not started"];}
const stepOpen=a=>a[1]==="read"||a[1]==="lab"?`data-open="${a[0]}"`:`data-step="${a[0]}"`;
const STEP_VERB={read:"Read",practice:"Start the check",build:"Open the assignment",lab:"Open the lab",reflect:"Write your reflection"};
function nextStep(w){const l=LV(w);return l.acts.find(a=>!ST.done[a[0]])||null;}
/* A week is done when its steps and its required moves are done. Moves that haven't loaded never count as done. */
function weekState(w){const l=LV(w),n=l.acts.filter(a=>ST.done[a[0]]).length,m=weekMoves(w);
  return {n,of:l.acts.length,moves:m,ended:!!(m&&m.ended),done:n===l.acts.length&&(!m||m.state==="ok"&&!m.left.length)};}
/* what the server decided about credit, in words. Nothing is worked out here. */
function creditLine(w){const m=weekMoves(w);if(!m||m.state!=="ok"||!m.required.length)return "";
  return m.credited===true?`Week ${w} counts.`:m.corrected?"Your instructor changed the credit for this week.":m.credited===null?"There is no due date yet, so it isn't counted yet.":"It isn't counted yet. Ask your instructor about credit.";}
/* Days with no class: before week 1 opens, or the week off. null on any other day. */
const UX_DAY=d=>new Date(d+"T12:00:00").toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric"});
function termGap(){const C=window.CAI_BOOT&&window.CAI_BOOT.class;if(!C||!C.termStart)return null;const at=d=>Date.parse(d+"T05:00:00Z"),t=Date.now();
  if(NOW===1&&t<at(C.termStart))return {early:true,opens:UX_DAY(C.termStart)};
  if(C.breakStart&&t>=at(C.breakStart)&&t<at(C.breakStart)+7*864e5)return {off:true,opens:UX_DAY(new Date(at(C.breakStart)+7*864e5).toISOString().slice(0,10))};
  return null;}
/* the next required move as a button, or "" */
function movesNext(w,cls){if((termGap()||{}).early)return "";const m=weekMoves(w),k=m&&m.state==="ok"&&!m.ended&&m.left[0];if(!k)return "";
  return `<button class="btn ${cls||""}" data-pgopen="${w}|${k}">${m.moves[k].have?"Go on with":"Start"} ${MVS.NAME[k]}</button>`;}
const retryMoves='<button class="link" data-pgretry="1">Try again</button>';
/* the four moves with their state, or why they aren't here yet */
function movesLine(w){const m=weekMoves(w);if(!m)return "";
  if(m.state==="wait")return '<p class="small soft" role="status">Checking your moves…</p>';
  if(m.state!=="ok")return `<p class="small" role="alert">Your moves didn't load, so this page can't say if the week is done. ${retryMoves}</p>`;
  return `<p>${m.required.length?`<b>${m.required.length-m.left.length} of ${m.required.length} moves done.</b> `:""}${Object.keys(MVS.NAME).map(k=>`${MVS.NAME[k].replace(" it","")} ${m.moves[k].done?"✓":"○"}`).join(" · ")}</p>`;}
function movesRow(w){const m=weekMoves(w);if(!m)return "";if(m.state!=="ok")return movesLine(w);
  return `<p class="ux-mvh" id="uxMv">${m.required.length?"This week's moves decide the week's credit":"This week's moves are practice"}</p><ol class="ux-steps" aria-labelledby="uxMv">${Object.keys(MVS.NAME).map(k=>{const x=m.moves[k];
    return `<li><button data-pgopen="${w}|${k}"><span class="ux-sn">${MVS.NAME[k].replace(" it","")}</span>${stateChip(x.done?["done","Done"]:x.have?["draft",x.have+" of "+x.need]:m.required.includes(k)?["todo","Not started"]:["later","Optional"])}</button></li>`;}).join("")}</ol>`;}
function stateChip([c,t]){return `<span class="ux-state ${c}">${esc(t)}</span>`;}

/* ---- student menu: seven places. Each opens its first page, and the page shows links to the others in its group. ----
   A page with no group here (addView without `menu`) gets its own line, so nothing a feature adds is lost. */
const SMENU=[["home","Home","home",["home"]],["week","This week","week",["week","lessons","moves"]],["practice","Practice","practice",["practice","review","library","build","prompt","trainer","agent","role","verify"]],
  ["labs","Labs","lab",["labs","lab"]],["class","Class activities","discuss",["moments","discuss"]],["tutor","Readings &amp; tutor","tutor",["tutor"]],["progress","My progress","skills",["progress","skills","grades","portfolio","myactivity","myprompts"]]];
const STAB={week:"This week",lessons:"Schedule",labs:"Labs",moments:"Class activities",discuss:"Study Pod",practice:"Practice",review:"Review what you missed",library:"Prompt library",build:"App Builder",progress:"My progress",skills:"My skills",portfolio:"My portfolio",grades:"Grades &amp; feedback",myactivity:"My activity",myprompts:"My prompting"};
const SALWAYS=["week","review"];// pages every student has that are not in the persona's list
const sNav=()=>PERSONAS.student.nav,sHas=id=>id==="review"?!(window.CLS&&CLS.features.serverMarking):sNav().some(n=>n[0]===id)||SALWAYS.includes(id)||!!(EXTRA_VIEWS[id]&&EXTRA_VIEWS[id].roles.includes("student"));
const sGroup=v=>SMENU.find(g=>g[3].includes(v)||(EXTRA_VIEWS[v]&&EXTRA_VIEWS[v].menu===g[0]));
/* the pages of a group that get a link: on in this class, in menu order */
function sTabs(g){const own=sNav().filter(n=>EXTRA_VIEWS[n[0]]&&EXTRA_VIEWS[n[0]].menu===g[0]&&!g[3].includes(n[0])).map(n=>n[0]);
  return g[3].filter(id=>STAB[id]&&sHas(id)&&!(id==="skills"&&sHas("progress"))).concat(own);}
const sTabName=id=>id==="grades"||!STAB[id]?esc((sNav().find(n=>n[0]===id)||[])[1]||TITLES[id]):STAB[id];
const sFirst=g=>g[0]==="home"||g[0]==="tutor"?g[0]:sTabs(g)[0];
/* An old link always lands somewhere: a page this class doesn't have opens the first page of its group, or Home. */
const SPAGES=["home","week","lessons","grades","practice","prompt","trainer","agent","role","verify","library","build","labs","lab","myactivity","myprompts","tutor"];
function sPage(v){if(v==="skills")return sHas("progress")?"progress":"skills";const e=EXTRA_VIEWS[v];
  if(SPAGES.includes(v)||sHas(v)||(e&&e.roles.includes("student")))return v;const g=sGroup(v);return (g&&sFirst(g))||"home";}
function studentSide(p){
  const has=id=>p.nav.some(n=>n[0]===id),nowW=ST.view!=="week"||(ST.week||NOW)===NOW;
  /* "page" marks the page itself, "true" the group it belongs to */
  const item=(v,label,ic,cur)=>`<button class="nv ${cur?"on":""}" ${v==="week"?`data-go='{"view":"week","week":${NOW}}'`:`data-v="${v}"`} ${cur?`aria-current="${cur}"`:""}>${ICON[ic]||ICON.info}<span>${label}</span></button>`;
  const at=sGroup(ST.view),main=SMENU.map(g=>{const v=sFirst(g);if(!v)return "";const label=g[0]==="week"?`This week <small class="nvw">Week ${NOW}</small>`:v==="discuss"?"Study Pod":g[1];
    return item(v,label,g[2],g!==at?"":ST.view===v&&nowW?"page":"true");}).join("");
  const rest=p.nav.filter(n=>!sGroup(n[0])&&!["aikey","help"].includes(n[0])).map(([v,l,ic])=>item(v,esc(l),ic,ST.view===v?"page":"")).join("");
  const low=(v,l,ic)=>has(v)?item(v,l,ic,ST.view===v?"page":""):"";
  return `<div class="brand"><i>${dotSVG("happy")}</i><span><b>CAI 3801 Studio</b><small>AI &amp; Analytics · ${esc(termName())}</small></span></div>
   <button class="nv ux-close" data-act="nav" aria-label="Close menu">${ICON.out}<span>Close menu</span></button>
   ${main}${rest}
   <span class="grow"></span>
   <button class="nv" data-act="tour">${ICON.info}<span>Reviewer tour</span></button>
   <button class="nv" data-act="about">${ICON.info}<span>About this prototype</span></button>
   <div class="who"><span class="av">${p.ini}</span><span><b>${esc(p.name)}</b><small>${p.role}</small></span></div>${low("aikey",(p.nav.find(n=>n[0]==="aikey")||[])[1],"settings")}${low("help","Help","info")}
   <button class="nv" data-act="switch">${ICON.out}<span>Switch persona</span></button>`;};
/* the links to the other pages of the group, above the page */
function studentTabs(){document.querySelectorAll("#view>.subnav").forEach(n=>n.remove());if(ST.persona!=="student"||ST.view==="tutor"||ST.view==="lab")return;
  const g=sGroup(ST.view);if(!g)return;const ids=sTabs(g);if(ids.length<2)return;const tool=!ids.includes(ST.view)&&g[0]==="practice";
  const n=document.createElement("nav");n.className="subnav";n.setAttribute("aria-label",g[1].replace("&amp;","and")+" pages");
  n.innerHTML=ids.map(id=>{const on=id===ST.view&&(id!=="week"||(ST.week||NOW)===NOW)?"page":tool&&id==="practice"?"true":"";return `<button data-v="${id}" ${on?`aria-current="${on}"`:""}>${sTabName(id)}</button>`;}).join("");
  $("#view").prepend(n);}
/* phones: the main few at the bottom of the screen, and More opens the whole menu */
function phoneBar(){const b=$("#phonebar");if(!b)return;const on=ST.persona==="student";b.hidden=!on;if(!on){b.innerHTML="";return;}
  const at=sGroup(ST.view),main=[["home","Home"],["week","This week"],["practice","Practice"],["tutor","Readings"]],open=document.body.classList.contains("navopen");
  const cur=v=>at&&at[0]===v?`aria-current="${ST.view===v&&(v!=="week"||(ST.week||NOW)===NOW)?"page":"true"}"`:"";
  const more=!main.some(m=>at&&at[0]===m[0]);
  b.innerHTML=main.map(([v,l])=>`<button data-v="${v}" ${cur(v)}>${ICON[v==="tutor"?"tutor":v]}<span>${l}</span></button>`).join("")+`<button data-act="nav" class="phmore ${more?"on":""}" aria-controls="side" aria-expanded="${open}"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg><span>More</span></button>`;}

/* ---- staff menus: the work first, then what supports it ---- */
const STAFF_ORDER={
  ta:[["queue","Grading queue"],["roster","My students"],["contacts","Contact list"],["risk","Students to check on"],["activity","Student activity"],["moments","Class activities"],["packs","Weekly summary"],["labs","Labs"],["pinsights","Prompt insights"],["discuss","Study Pod"],["tahome","Overview"],["tutor","Preview student content"]],
  faculty:[["fhome","Course overview"],["signoff","Awaiting sign-off"],["queue","Grading queue"],["roster","Accounts &amp; invitations"],["groups","Canvas roster and TA groups"],["contacts","TA contacts"],["planner","Course plan"],["classset","Class settings"],["moments","Class activities"],["labs","Labs"],["packs","Weekly summary"],["calib","Grading calibration"],["cohort","Cohort insights"],["pinsights","Prompt insights"],["discuss","Study Pod"],["settings","AI &amp; integrations"]]};
/* The menu shows the pages under short headings. A page a feature adds without a group here goes under Course. */
const STAFF_GROUPS=[["today","Today",["fhome","tahome","contacts","risk","moments","packs"]],["grading","Grading",["signoff","queue","calib","canvasfiles","termevidence"]],["students","Students",["roster","groups","activity","cohort","pinsights","discuss"]],["course","Course",["planner","labs","classset","settings","tutor"]],["you","You",["aikey","help"]]];
function sideNav(){const p=PERSONAS[ST.persona];if(!p)return "";if(ST.persona==="student")return studentSide(p);
  const order=STAFF_ORDER[ST.persona]||[];const has=id=>id==="signoff"||p.nav.some(n=>n[0]===id);const icon=id=>(p.nav.find(n=>n[0]===id)||[])[2]||(id==="signoff"?"calib":"info");
  const signOn=ST.view==="queue"&&ST.qf&&ST.qf.status==="faculty";
  const line=([v,l])=>{const on=v==="signoff"?signOn:(ST.view===v&&!(v==="queue"&&signOn));
    return `<button class="nv ${on?"on":""}" ${v==="signoff"?'data-signoffview="1"':`data-v="${v}"`} ${on?'aria-current="page"':""}>${ICON[icon(v)]||ICON.info}<span>${l}</span></button>`;};
  const pages=order.filter(([v])=>has(v)).concat(p.nav.filter(n=>!order.some(o=>o[0]===n[0])&&n[0]!=="features").map(([v,l])=>[v,esc(l)]));
  const home=v=>(STAFF_GROUPS.find(g=>g[2].includes(v))||STAFF_GROUPS[3])[0];
  const group=([id,name,ids],extra)=>{const mine=pages.filter(([v])=>home(v)===id).sort((a,b)=>(ids.indexOf(a[0])+1||99)-(ids.indexOf(b[0])+1||99)).map(line).join("")+(extra||"");return mine?`<div class="navg" role="group" aria-labelledby="ng-${id}"><p class="navh" id="ng-${id}">${name}</p>${mine}</div>`:"";};
  const main=STAFF_GROUPS.slice(0,4).map(g=>group(g)).join("");
  return `<div class="brand"><i>${dotSVG("happy")}</i><span><b>CAI 3801 Studio</b><small>AI &amp; Analytics · ${esc(termName())}</small></span></div>
   <button class="nv ux-close" data-act="nav" aria-label="Close menu">${ICON.out}<span>Close menu</span></button>
   ${main}
   <span class="grow"></span>${UX.live()?group(STAFF_GROUPS[4]):""}
   ${UX.live()?"":`<button class="nv" data-v="features">${ICON.skills}<span>Features</span></button>`}
   <button class="nv" data-act="tour">${ICON.info}<span>Reviewer tour</span></button>
   <button class="nv" data-act="about">${ICON.info}<span>About this prototype</span></button>
   <div class="who"><span class="av">${p.ini}</span><span><b>${esc(p.name)}</b><small>${p.role}</small></span></div>
   <button class="nv" data-act="switch">${ICON.out}<span>Switch persona</span></button>`;};

/* A box that scrolls sideways can be reached with Tab and says what it is. One that fits stays out of the way. */
function uxScrollers(){document.querySelectorAll("#view .tw").forEach(b=>{const wide=b.scrollWidth>b.clientWidth+1;if(wide&&!b.hasAttribute("tabindex")){b.tabIndex=0;b.dataset.box="1";if(!b.getAttribute("role")){b.setAttribute("role","region");const c=b.querySelector("caption"),s=b.closest(".card,section,details,.page"),h=c||s&&s.querySelector("h3,h2,summary");b.setAttribute("aria-label",(h&&h.textContent.trim()||"Table").slice(0,90));}}
  else if(!wide&&b.dataset.box&&document.activeElement!==b){for(const a of ["tabindex","role","aria-label","data-box"])b.removeAttribute(a);}});}
addEventListener("resize",()=>{clearTimeout(uxScrollers.t);uxScrollers.t=setTimeout(uxScrollers,150);});

/* ---- top bar: a labeled Menu button; the page's own heading carries the title ---- */
function topBar(title){const p=ST.persona,student=p==="student",xp=myXP();
  return `<button class="menu ux-menu" data-act="nav" aria-controls="side" aria-expanded="false"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg><span>Menu</span></button><h1 class="ux-bartitle">${esc(title)}</h1><span class="end">${student?`<span class="pill keep ux-xp" title="Practice XP is for fun and never counts toward your grade">${xp} practice XP</span>`:""}<button class="pill g ux-weekpill" data-go='{"view":"week","week":${NOW}}'${student?"":" disabled"}>Week ${NOW} of 14</button></span>`;};
/* the sidebar is always there on wide screens, except beside the reader and the lab, which need the width */
function syncSidebar(){const student=ST.persona==="student",wide=!compactNavigation.matches;
  const collapsed=wide&&["tutor","lab"].includes(ST.view)&&!document.body.classList.contains("navopen");
  document.body.classList.toggle("student-navigation",student);document.body.classList.toggle("sidebar-collapsed",collapsed);
  document.body.classList.toggle("ux-collapsible",!wide||collapsed||["tutor","lab"].includes(ST.view));
  const open=document.body.classList.contains("navopen");const side=$("#side");
  if(side){if(!wide||["tutor","lab"].includes(ST.view)){side.inert=!open;side.setAttribute("aria-hidden",String(!open));}else{side.inert=false;side.removeAttribute("aria-hidden");}}
  const m=$(".ux-menu");if(m){m.setAttribute("aria-expanded",String(open));m.querySelector("span").textContent=open?"Close":"Menu";}
  const pm=$(".phmore");if(pm)pm.setAttribute("aria-expanded",String(open));
  const main=$(".main");if(main)main.inert=open&&!wide;};
function uxOpenMenu(){document.body.classList.add("navopen");syncSidebar();const f=$("#side [aria-current]")||$("#side .nv:not(.ux-close)");if(f)f.focus();}
function uxCloseMenu(back){document.body.classList.remove("navopen");syncSidebar();if(back){const m=(UX.moreMenu&&$(".phmore"))||$(".ux-menu");if(m)m.focus();}}
/* our own handler runs first; it replaces the old minimize/restore toggles */
document.addEventListener("click",e=>{const t=e.target.closest('[data-act="nav"]');if(!t)return;e.stopImmediatePropagation();
  if(document.body.classList.contains("navopen"))uxCloseMenu(true);else{UX.moreMenu=!!t.closest(".phmore");uxOpenMenu();}},true);
document.addEventListener("keydown",e=>{if(!document.body.classList.contains("navopen"))return;
  if(e.key==="Escape"){e.preventDefault();e.stopImmediatePropagation();uxCloseMenu(true);return;}
  if(e.key==="Tab"){const f=[...document.querySelectorAll("#side button:not([disabled]),#side a[href]")].filter(x=>x.offsetParent!==null);if(!f.length)return;
    const first=f[0],last=f[f.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}},true);
compactNavigation.addEventListener("change",()=>uxCloseMenu(false));

/* =================== student Home: this week, the next step, work and feedback =================== */
function vHome(){const l=LV(NOW),nx=nextStep(NOW),ws=weekState(NOW),due=dueText(NOW),m=ws.moves,ok=!m||m.state==="ok";
  const G=((window.CAI_BOOT&&window.CAI_BOOT.grades)||[]);const rel=G.filter(g=>g.status==="released").sort((a,b)=>String(b.releasedAt||"").localeCompare(String(a.releasedAt||"")));
  const waiting=G.filter(g=>g.status!=="released").length;
  const behind=ws.ended?[]:LESSONS.filter(x=>x.w<NOW&&x.w>=((window.CLS&&CLS.features.firstWeek)||1)&&(ok?!weekState(x.w).done:nextStep(x.w))),missed=behind.slice(-3),gap=ws.ended?null:termGap(),past=due&&nDue(NOW)!=null&&nDayNum(nDue(NOW))<nDayNum(Date.now());
  const mvk=movesNext(NOW),nextHTML=ws.ended?`<div class="ux-next"><span class="ux-k">The class has ended</span><b>Your work stays here to read.</b></div>`
    :gap&&gap.early?`<div class="ux-next"><span class="ux-k">Starts soon</span><b>Week 1 opens ${esc(gap.opens)}.</b></div>`
    :mvk?`<div class="ux-next"><span class="ux-k">Next move</span><b>${MVS.WHAT[m.left[0]]}</b>${mvk}</div>`
    :nx?`<div class="ux-next"><span class="ux-k">Next step · ${STEP_NAME[nx[1]]}</span><b>${esc(actSet(nx[0]).title||nx[2])}</b>
      <button class="btn" ${stepOpen(nx)}>${STEP_VERB[nx[1]]}</button></div>`
    :!ws.done?`<div class="ux-next"><span class="ux-k">This week</span><b>All four steps are done.</b></div>`
    :`<div class="ux-next"><span class="ux-k">This week</span><b>${m?"This week is done. "+esc(creditLine(NOW)):"All four steps are done."}</b>${NOW<14?`<button class="btn alt" data-go='{"view":"week","week":${NOW+1}}'>Preview week ${NOW+1}</button>`:""}</div>`;
  const fb=UX.live()
    ?(rel.length?`<p><b>Week ${rel[0].week} feedback is ready.</b> ${rel.length} released${waiting?`, ${waiting} waiting for review`:""}.</p>`
      :`<p>${waiting?`${waiting} submission${waiting>1?"s":""} waiting for review. Feedback shows up here when it's released.`:"No feedback yet. It shows up here when your TA releases it."}</p>`)
    :`<p>Scores and TA comments for weeks you submitted.</p>`;
  return `<div class="page ux-home">
   <h2 class="sr-only">Home</h2>${firstCall()}
   <section class="ux-today" aria-labelledby="uxToday">
    <p class="ux-k">${UX.first?"Welcome":"Welcome back"}, ${esc(PERSONAS[ST.persona].name.split(/\s+/)[0])} · CAI 3801 · ${esc(termName())}</p>
    <h3 id="uxToday">Week ${NOW} of 14: ${esc(l.t)}</h3>
    <p class="ux-meta">${ws.n} of ${ws.of} steps done${m&&ok&&m.required.length?` · ${m.required.length-m.left.length} of ${m.required.length} moves done`:""}${due?` · ${past?"was due":"due"} ${esc(due)}`:""}</p>${gap&&gap.off?`<p class="small">No classes this week. Week ${NOW+1} opens ${esc(gap.opens)}.</p>`:""}
    <ol class="ux-steps" aria-label="This week's steps">${l.acts.map(a=>`<li><button ${stepOpen(a)}><span class="ux-sn">${STEP_NAME[a[1]]}</span>${stateChip(stepState(a))}</button></li>`).join("")}</ol>
    ${movesRow(NOW)}
    ${nextHTML}
    <button class="link ux-open-week" data-go='{"view":"week","week":${NOW}}'>View Week ${NOW}</button>
   </section>
   ${weekLine()}
   <div class="ux-two">
    <section class="card" aria-labelledby="uxFb"><h3 id="uxFb">Grades &amp; feedback</h3>${fb}<button class="btn sm ${rel.length||!UX.live()?"":"alt"}" data-v="grades">${rel.length?"Read your feedback":"Open grades & feedback"}</button></section>
    ${missed.length?`<section class="card" aria-labelledby="uxMiss"><h3 id="uxMiss">Catch up</h3><p class="small soft">Earlier weeks with ${m?"steps or moves":"steps"} left. Each opens where you stopped.</p>
      <ul class="ux-catch">${missed.map(x=>{const a=nextStep(x.w);return `<li><span>Week ${x.w}: ${esc(x.t)} <span class="soft small">· ${esc(wkStatus(x.w)[1])}</span></span>${movesNext(x.w,"sm alt")||`<button class="btn sm alt" ${a?stepOpen(a):`data-go='{"view":"week","week":${x.w}}'`}>Resume</button>`}</li>`;}).join("")}</ul>${behind.length>3?`<p class="small">And ${behind.length-3} earlier week${behind.length>4?"s":""}. <button class="link" data-v="lessons">Open the schedule</button></p>`:""}</section>`
     :!ok?`<section class="card"><h3>Earlier weeks</h3><p class="small">${m.state==="wait"?"Checking your earlier weeks…":"Your moves didn't load, so earlier weeks can't be checked. "+retryMoves}</p><button class="btn sm alt" data-v="lessons">Schedule</button></section>`
     :ws.ended?`<section class="card"><h3>Earlier weeks</h3><p class="small">The class has ended. Past weeks and feedback stay open in the schedule.</p><button class="btn sm alt" data-v="lessons">Schedule</button></section>`
     :`<section class="card"><h3>Caught up</h3><p class="small">Every earlier week is done. Past weeks and feedback stay open in the schedule.</p><button class="btn sm alt" data-v="lessons">Schedule</button></section>`}
   </div>
   ${courseMap()}
   <details class="course-progress"><summary>Practice XP, badges and skills <span class="soft small">(not part of your grade)</span></summary>${uxProgress()}</details></div>`;};
function uxProgress(){const xp=myXP(),lv=level(xp),earned=BADGES.filter(b=>b.test());
  return `<div class="grid2"><section class="card"><div class="hd"><h3>Next practice</h3></div><div class="recs">${myRecs().map((r,i)=>`<div class="rec"><span class="n">${i+1}</span><span><b>${esc(r.title)}</b><small>${esc(r.why)}</small></span><button class="btn sm alt act" data-go='${esc(JSON.stringify(r.go))}'>Go</button></div>`).join("")||emptyHTML("No extra practice to suggest right now.")}</div></section>
   <section class="card"><div class="hd"><h3>Practice XP: level ${lv.n}</h3><span class="small soft">${lv.into} / 500</span></div><div class="xpbar"><i style="width:${lv.into/5}%"></i></div>
    <div class="stats" style="grid-template-columns:repeat(3,1fr)"><div class="stat"><span>Practice XP</span><b>${xp}</b></div><div class="stat"><span>Week streak</span><b>${weekStreak()}</b></div><div class="stat"><span>Badges</span><b>${earned.length}/${BADGES.length}</b></div></div>
    <p class="tiny soft">Three different things: <b>grades</b> come from your TA, <b>participation points</b> from reading and checks, and <b>practice XP</b> is only for practice. Only you see your XP.</p></section></div>`;}
/* the first visit: one real decision before anything else. Shown once, can be skipped, and never counted: no XP, no event, no answer on record. */
/* It is the first request from the sign-in page's quick desk, so no practice answer is given away and it works when the server marks. */
/* In a class it is only for a student with no work on record, whatever this browser remembers. The open demo shows it to each new visitor. */
function anyWork(){const has=o=>Object.values(o||{}).some(Boolean),B=window.CAI_BOOT||{},m=weekMoves(NOW);if(m&&m.state!=="ok")return true;// not known yet, so don't claim it's a first visit
  let c={};try{c=(LS.compState&&LS.compState())||{};}catch(e){}
  return has(ST.done)||has(ST.quiz)||has(ST.reflect)||has(c.time)||(B.grades||[]).length>0||!!m&&LESSONS.some(x=>{const y=weekMoves(x.w);return y.state==="ok"&&Object.values(y.moves).some(k=>k.have);});}
function firstCall(){if(UX.firstPick==null&&(ST.seenStart||(UX.live()?!UX.first||anyWork():QD.first!=null)))return "";
  const c=QD_CASES[0],p=UX.firstPick,ai=c.agent[0];
  return `<section class="card ux-first" aria-labelledby="uxFc"><h3 id="uxFc">Make one call</h3>${p==null
    ?`<p>A sales rep wants <b>${c.req}% off</b> a ${qdMoney(c.list)} ${esc(c.sub)} order. The policy allows up to <b>${c.cap}%</b>. The rep's note says: “${esc(c.note)}”</p><p><b>What do you do?</b></p><div class="opts">${Object.entries(QD_LABEL).map(([k,t])=>`<button data-firstpick="${k}">${esc(t)}</button>`).join("")}</div><p class="small soft">Just to see what this course is about. Nothing here is recorded.</p><div class="row"><button class="btn alt" data-act="hidestart">Skip</button></div>`
    :`<p id="uxFcr" tabindex="-1">You chose <b>${esc(QD_LABEL[p])}</b>. An AI chose <b>${esc(QD_LABEL[ai])}</b> and said: “${esc(c.agent[1])}”</p><p><b>${p===c.right?"Good call.":"The better call: "+esc(QD_LABEL[c.right])+"."}</b> ${esc(c.why)}</p><p>That's the course: AI gives an answer, and you decide if it holds up.</p><div class="row"><button class="btn" data-act="hidestart">Go to this week</button></div>`}</section>`;}
document.addEventListener("click",e=>{const b=e.target.closest("[data-firstpick]");if(!b)return;UX.firstPick=b.dataset.firstpick;ST.seenStart=true;save();render();const r=document.getElementById("uxFcr");if(r)r.focus();});
/* the whole course on one line: a step for each week, with its state in words for screen readers */
function weekLine(){return `<section class="ux-line" aria-labelledby="uxLine"><h3 id="uxLine">Your 14 weeks</h3><ol>${LESSONS.map(x=>{const now=x.w===NOW,[k,l]=wkStatus(x.w),c={done:"done",inprog:"part",todo:"todo"}[k]||"later",t=k==="done"?"done":l.toLowerCase();
  return `<li><button class="${c}${now?" now":""}" data-go='{"view":"week","week":${x.w}}' aria-label="Week ${x.w}: ${esc(x.t)}, ${t}" title="Week ${x.w}: ${esc(x.t)}, ${t}" ${now?'aria-current="date"':""}><i aria-hidden="true">${k==="done"?"✓":""}</i>${x.w}</button></li>`;}).join("")}</ol></section>`;}
/* the course map: four stages, each week's state, the lab and the final demo marked */
function courseMap(){return `<details class="ux-map fold"><summary><h3 id="uxMap">How the course builds</h3></summary>
  <p class="small soft">Each stage uses the one before it. Week 12's Discount Desk lab and the Week 14 final demo put it all together.</p>
  <ol class="ux-phases">${PHASES.map(ph=>`<li class="ux-phase"><h4>${esc(ph.n)} <span class="soft small">· weeks ${ph.w[0]}–${ph.w[ph.w.length-1]}</span></h4><p class="small soft">${esc(ph.d)}</p>
   <ul>${ph.w.map(w=>{const x=LV(w),tag=w===12?"Lab":w===14?"Final":"",[k,l]=wkStatus(w),st=[k==="inprog"?"draft":k,l];
     return `<li><button class="ux-wk ${w===NOW?"now":""}" data-go='{"view":"week","week":${w}}' ${w===NOW?'aria-current="date"':""}><span class="ux-wn">Week ${w}${tag?` <b class="ux-tag">${tag}</b>`:""}</span><span class="ux-wt">${esc(x.t)}</span>${stateChip(st)}</button></li>`;}).join("")}</ul></li>`).join("")}</ol></details>`;}

/* =================== the week page: objective, work, rule, deliverable and state at a glance =================== */
function vWeek(){const w=ST.week||NOW,l=LV(w),nx=nextStep(w),ws=weekState(w),due=dueText(w),apply=l.acts[2],ar=actRule(apply[0],apply[1]);
  const ph=PHASE_OF(w);
  return `<div class="page ux-week">
   <nav class="ux-crumb" aria-label="Breadcrumb"><button class="link" data-v="lessons">Schedule</button> <span aria-hidden="true">›</span> <span>${esc(ph?ph.n:"")}</span></nav>
   <h2>Week ${w}: ${esc(l.t)}</h2>
   <p class="ux-goalline"><span class="sr-only">Goal: </span>${esc(WEEK_GOAL[w]||"")}</p>
   <dl class="ux-factrow">
    <div><dt>Progress</dt><dd>${ws.n} of ${ws.of} steps${ws.done?" · complete":""}</dd></div>
    ${due?`<div><dt>Due</dt><dd>${esc(due)}</dd></div>`:""}
    <div><dt>AI on the assignment</dt><dd><span class="airule ${AI_CLS[ar]}">${esc(AI_LABEL[ar])}</span></dd></div>
   </dl>
   ${weekDone(w)}
   <section aria-labelledby="uxReq"><h3 id="uxReq">This week's steps</h3>
    ${nx&&!ws.done?`<p class="ux-nextline"><span>Next: <b>${STEP_NAME[nx[1]]}</b>, ${esc(actSet(nx[0]).title||nx[2])}</span> <button class="btn sm" ${stepOpen(nx)}>${STEP_VERB[nx[1]]}</button></p>`:""}
    <div class="acts">${l.acts.map((a,i)=>actRow(l,a,i,i===l.acts.indexOf(nx))).join("")}</div></section>
   <details class="week-extra sklbox"><summary>What your lab must show</summary>${skillLinesHTML(w)}${window.CLS&&(CLS.features.gradebook==="canvas"||CLS.features.metRubric)?"":`<p class="tiny soft">Your assignment grade uses the first three. You practice creativity in the week's work.</p>`}</details>
   ${weekPractice(w)?`<section aria-labelledby="uxOpt"><h3 id="uxOpt">Optional practice</h3>${weekPractice(w)}</section>`:""}
   <details class="week-extra"><summary>Skills this week builds</summary><div class="chips">${compChips(l.comps)}${l.ag.map(a=>`<span class="chip">${esc(AGN[a])}</span>`).join("")}</div></details>
   <div class="ux-pager">${w>1?`<button class="btn alt" data-go='{"view":"week","week":${w-1}}'>← Week ${w-1}</button>`:""}${w<14?`<button class="btn alt" data-go='{"view":"week","week":${w+1}}'>Week ${w+1} →</button>`:""}</div></div>`;};
/* each step row shows its real state (draft, submitted, in review, feedback ready) */
const _uxActRow=actRow;
actRow=function(l,a,i,next){const h=_uxActRow(l,a,i,next);const st=stepState(a);
  return swap(h,/<span class="xp">\+\d+ XP<\/span>/,()=>stateChip(st)+(st[0]==="rel"?`<button class="link small" data-v="grades">See feedback</button>`:""))
    .replace(' · done</small>',"</small>").replace(/<span class="t">/,`<span class="t" id="act-${a[0]}">`);};
/* a check that exposes a gap points to a practice task for it */
const _uxPanel=actPanel;
actPanel=function(l,a){const h=_uxPanel(l,a);if(a[1]!=="practice")return h;const q=ST.quiz["w"+l.w];
  return q&&!q.ok&&(q.tries||1)>=(actSet(`w${l.w}-practice`).attempts||2)?h.replace('<div class="row">',`<div class="row"><button class="btn sm" data-v="review">Practice this idea again</button>`):h;};
/* after a step is saved or submitted, the next one is one click away */
const _uxFinish=finishActivity;
finishActivity=function(d){const w=+d.id.split("-")[0].slice(1);clearTimeout(UX.dt);UX.dt=null;_uxFinish(d);const nx=nextStep(w);
  setTimeout(()=>{const b=nx?document.querySelector(`.ux-nextline .btn`):document.querySelector(".wdone .btn")||document.querySelector("#mvBoard .btn");if(b)b.focus();},40);};

/* schedule: due dates only when set; every past week stays one click away */
const _uxLessons=vLessons;
vLessons=function(){return _uxLessons().replace(/<span class="sdue">Due ([^<]*)<\/span>/g,(m,d)=>{if(!UX.live())return m;return "";})
  .replace(/(<button class="srow[^>]*data-go='\{"view":"week","week":(\d+)\}'[^>]*>[\s\S]*?)(<span class="ws)/g,(m,pre,w,ws)=>{const t=dueText(+w);return UX.live()&&t?pre+`<span class="sdue">Due ${esc(t)}</span>`+ws:pre+ws;});};

/* returning from a reading lands on the same step of the week */
document.addEventListener("click",e=>{const o=e.target.closest("[data-open]");if(o&&ST.view==="week"){UX.restore=o.dataset.open;}
  if(e.target.closest("[data-back]")&&UX.restore){const id=UX.restore;UX.restore=null;
    setTimeout(()=>{const t=document.getElementById("act-"+id);const b=t&&t.closest(".act")&&t.closest(".act").querySelector("button[data-open]");if(t)t.scrollIntoView({block:"center"});if(b)b.focus({preventScroll:true});},60);}},true);

/* =================== staff: sign-off in the review panel, focus that follows the work =================== */
const _uxQueue=vQueue;
vQueue=function(){let h=_uxQueue();const sel=ST.queue&&ST.queue.find(s=>s.id===ST.sel);
  h=h.replace(/class="qi sel"/,'class="qi sel" aria-current="true"').replace(/<div class="hd"><h3>/,'<div class="hd"><h3 id="qpanel" tabindex="-1">');
  const fac=UX.role()==="faculty";
  if(fac&&ST.qf&&ST.qf.status==="faculty")h=h.replace("<h2>Grading queue</h2>",`<h2>Awaiting sign-off</h2><p class="small ux-rule">${SIGNOFF_RULE}</p>`);
  h=h.replace(/Sent to Dr\. Uddin: ([^<]*)/,(m,why)=>fac&&sel?`Sent to you: ${why}. Check the scores and feedback, then release it.</span><button class="btn" data-signoff="${esc(sel.id)}" aria-label="Sign off and release ${esc(sel.name)}'s grade">Sign off and release</button><span>`:`Waiting for ${esc(UX.instructor())}: ${why}`);
  if(sel&&sel.week)h=h.replace(/(<h3 id="qpanel"[^>]*>[^<]*<\/h3>)/,`$1<span class="small ux-qwork">Week ${sel.week}: ${esc((/-lab$/.test(sel.key||"")?"Discount Desk lab memo":sel.title||(actSet((LV(sel.week)||{acts:[[],[],["",""]]}).acts[2][0]).title||(LV(sel.week)||{acts:[[],[],[0,0,""]]}).acts[2][2])))}</span>`);
  return h;};
const _uxCalib=vCalib;
vCalib=function(){return _uxCalib().replace(/<button class="btn sm" data-signoff="([^"]+)">Sign off<\/button>/g,(m,id)=>`<button class="btn sm" data-qopen="${id}">Review and sign off</button>`);};
function uxOpenInQueue(id,status){ST.qf=Object.assign(ST.qf||{sec:"all",ta:"all",sort:"conf",q:"",todo:false},{status:status||"faculty",q:"",week:"all",sec:"all"});if(id)ST.sel=id;UX.focusPanel=true;go("queue");}
document.addEventListener("click",e=>{
  const q=e.target.closest("[data-qopen]");if(q){e.stopImmediatePropagation();uxOpenInQueue(q.dataset.qopen,"faculty");return;}
  const sv=e.target.closest("[data-signoffview]");if(sv){e.stopImmediatePropagation();uxOpenInQueue(null,"faculty");return;}
  const qa=e.target.closest("[data-qfocus]");if(qa){e.stopImmediatePropagation();uxOpenInQueue(null,qa.dataset.qfocus);return;}
  if(e.target.closest("[data-sel],#confirm,#confirmStay,#acceptAI,[data-signoff]")&&ST.view==="queue")UX.focusPanel=true;
  if(e.target.closest("[data-sel],#confirm,#confirmStay,#acceptAI,[data-signoff],[data-qopen],[data-signoffview],[data-qfocus]"))UX.focusUntil=Date.now()+4000;
  if(e.target.closest('[data-v="queue"]')&&ST.qf&&ST.qf.status==="faculty"&&UX.role()==="ta")ST.qf.status="todo";},true);
/* faculty overview: what needs the professor, as links */
const _uxFac=vFacHome;
vFacHome=function(){const S=(window.CAI_BOOT&&window.CAI_BOOT.snapshot&&window.CAI_BOOT.snapshot.subStats)||null;
  const signN=S?S.faculty:ST.queue.filter(s=>s.status==="faculty").length,appN=S?S.appeals:(typeof openAppeals==="function"?openAppeals().length:0),todoN=S?S.todo:ST.queue.filter(s=>s.status==="ai_suggested").length;
  const box=`<section class="card ux-needs" aria-labelledby="uxNeeds"><h3 id="uxNeeds">Needs you</h3><ul>
   <li><button class="btn ${signN?"":"alt"}" data-qfocus="faculty">${signN} awaiting sign-off</button></li>
   <li><button class="btn alt" data-qfocus="appeal">${appN} review request${appN===1?"":"s"}</button></li>
   <li><button class="btn alt" data-qfocus="todo">${todoN} not yet reviewed</button></li>
   <li><button class="btn alt" data-v="${UX.live()?"roster":"planner"}">${UX.live()?"Accounts &amp; invitations":"Course plan"}</button></li></ul></section>`;
  return swap(_uxFac(),'<div class="stats">',()=>box+'<div class="stats">');};
const _uxTa=vTaHome;
vTaHome=function(){return swap(_uxTa(),/<button class="btn(?: alt)?" data-v="risk">Students to check on<\/button>/,m=>m+(UX.live()?'<button class="btn alt" data-v="roster">My students</button>':""));};

/* =================== every page: a title, a main landmark, a single visible heading, focus =================== */
const UX_TITLES={signoff:"Awaiting sign-off",roster:"Accounts & invitations",discuss:"Study Pod",help:"Help",aikey:"Account"};
function uxTitle(){if(ST.view==="week")return `Week ${ST.week||NOW}`;if(ST.view==="queue"&&ST.qf&&ST.qf.status==="faculty"&&UX.role()==="faculty")return "Awaiting sign-off";return TITLES[ST.view]||UX_TITLES[ST.view]||"Home";}
const _uxRender=render;
render=function(){const hadPanel=document.activeElement&&document.activeElement.id==="qpanel";if(ST.persona&&!UX.hashDone){const v0=ST.view,w0=ST.week;uxHashStart();uxHashFirst();if(ST.view!==v0||ST.week!==w0){setTimeout(()=>render(),0);}}_uxRender();if(!ST.persona){document.title="Sign in · CAI 3801 Studio";return;}
  uxTitles();
  if(ST.view==="queue"&&(hadPanel||UX.focusPanel||Date.now()<(UX.focusUntil||0))){const p=$("#qpanel");const typing=document.activeElement&&/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
    if(p&&!typing){const first=UX.focusPanel;UX.focusPanel=false;if(first||!hadPanel)p.scrollIntoView({block:compactNavigation.matches?"start":"nearest"});p.focus({preventScroll:true});}}};
/* one visible title per page: the bar's title is for screen readers wherever the page shows its own */
/* wide tables scroll sideways on small screens; make those reachable by keyboard */
function uxTitles(){studentTabs();phoneBar();uxScrollers();const t=uxTitle();document.title=`${t} · CAI 3801 Studio`;
  const h2=$("#view:not(.hidden) .page>h2"),bt=$(".ux-bartitle");if(bt)bt.classList.toggle("sr-only",!!h2||ST.view==="tutor"||ST.view==="lab");}
/* the address follows the page, so Back works and a page can be bookmarked */
const UX_ROUTE_OK=v=>!!(TITLES[v]||UX_TITLES[v]);
const _uxGo=go;
go=function(v,extra){if(ST.persona==="student")v=sPage(v);_uxGo(v,extra);const hash="#"+(v==="week"?"week-"+(ST.week||NOW):v);if(location.hash!==hash&&!UX.popping)try{history.pushState({v,week:ST.week},"",hash);}catch(e){}};
window.addEventListener("popstate",()=>{const m=/^#([a-z]+)(?:-(\d+))?$/.exec(location.hash);if(!m||!ST.persona)return;const v=m[1]==="week"?"week":m[1];if(!UX_ROUTE_OK(v))return;
  UX.popping=true;try{go(v,v==="week"?{week:+m[2]||NOW}:{});}finally{UX.popping=false;}});
/* opening a bookmarked address: applied once, at the first render, after the account is known */
function uxHashStart(){if(UX.hashDone)return;UX.hashDone=true;const m=/^#([a-z]+)(?:-(\d+))?$/.exec(location.hash);if(!m||!ST.persona)return;const v=m[1];
  if(v==="week"&&+m[2]>=1&&+m[2]<=14&&ST.persona==="student"){ST.view="week";ST.week=+m[2];}
  else if(UX_ROUTE_OK(v)){if(ST.persona==="student")ST.view=sPage(v);else if(PERSONAS[ST.persona].nav.some(n=>n[0]===v))ST.view=v;}}
/* the first page gets an address too, so Back can return to it */
function uxHashFirst(){if(!location.hash)try{history.replaceState({v:ST.view,week:ST.week},"","#"+(ST.view==="week"?"week-"+(ST.week||NOW):ST.view));}catch(e){}}
/* written work is kept as a draft while the student types, so a refresh or a dropped connection loses nothing */
const _uxBind=bindView;
bindView=function(){_uxBind();const w=$(".work");if(w&&!w.hasAttribute("tabindex")){w.tabIndex=0;w.setAttribute("role","region");w.setAttribute("aria-label","Student submission");}
  const tx=$("#txt"),sv=$("[data-savetxt]");UX.keep=null;if(!tx||!sv)return;const id=sv.dataset.savetxt,ev=$("#gev"),prev=tx.oninput;
  const keep=UX.keep=()=>{const use=[...document.querySelectorAll('input[name="aiuse"]')].find(x=>x.checked);keepDraft(id,Object.assign({txt:tx.value},ev?{gev:ev.value.trim()}:{},use?{aiuse:use.value}:{}));
    const u=$("#unsent"),wc=$("#wc"),un=!!(ST.rev||{})[id];if(u)u.hidden=!un;
    if(wc&&tx.value.trim())wc.textContent=words(tx.value)+" words · "+(un?"changes":"draft")+(window.CLS&&CLS.waits&&CLS.waits()?" kept in this browser ":" saved ")+new Date().toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"});};
  const soon=()=>{clearTimeout(UX.dt);UX.dt=setTimeout(()=>{UX.dt=null;keep();},700);};
  tx.oninput=e=>{if(prev)prev(e);soon();};if(ev)ev.oninput=soon;document.querySelectorAll('input[name="aiuse"]').forEach(x=>{x.onchange=keep;});};
/* what was just typed is kept before a redraw, and before the page is left */
UX.flush=()=>{if(!UX.dt)return;clearTimeout(UX.dt);UX.dt=null;if(UX.keep)UX.keep();};
for(const t of ["pagehide","beforeunload","visibilitychange"])addEventListener(t,()=>UX.flush());
/* status messages: one live region that is always in the page, so screen readers announce every toast */
const _uxToast=toast;
toast=function(t){_uxToast(t);const el=document.querySelector(".toast");if(el)el.removeAttribute("role");const live=document.getElementById("uxLive");
  if(live){live.textContent="";setTimeout(()=>{live.textContent=String(t);},60);}};
/* the reader has its own address too, so Back returns to the page it was opened from */
const _uxRead=openReading;
openReading=function(h){_uxRead(h);if(!UX.popping&&location.hash!=="#tutor")try{history.pushState({v:"tutor"},"","#tutor");}catch(e){}};
