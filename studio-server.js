/* =================== Classroom server mode =================== */
/* Runs only when the classroom server serves the page and injects window.CAI_BOOT (real accounts).
   Anywhere else (claude.ai, the local demo site) the Studio stays the simulated demo with personas. */
const SRV=window.CAI_BOOT||null;
if(SRV){/* Study Pod XP is earned on the server, so it is added to the practice XP the Studio counts */const _podXP=myXP;myXP=function(){return _podXP()+(SRV.podXp||0);};}
if(SRV)(function(){
  const U=SRV.user,ROLE=U.role,FIRST=U.name.split(/\s+/)[0];
  const H={"content-type":"application/json","x-cai-csrf":"1"};
  let warned=false;
  async function call(method,path,body){
    try{const r=await fetch("/api/c"+path,{method,headers:H,body:body?JSON.stringify(body):undefined});const j=await r.json().catch(()=>({}));
      if(!r.ok){toast(j.message||"Something went wrong. Try again.");return null;}return j;}
    catch(e){if(!ACCOUNT.stopped)toast("You seem to be offline. Try again.");return null;}}
  const post=(p,b)=>call("POST",p,b||{});

  /* ---- who you are, and a clean state for this account ---- */
  PERSONAS[ROLE].name=U.name;PERSONAS[ROLE].ini=U.name.split(/\s+/).map(w=>w[0]||"").join("").slice(0,2).toUpperCase();
  if(ROLE!=="student")PERSONAS[ROLE].nav.splice(1,0,["roster",ROLE==="ta"?"My students":"Accounts & invitations","cohort"]);
  TITLES.roster=ROLE==="ta"?"My students":"Accounts & invitations";
  /* What feature files need from the signed-in class. In the open demo window.CLS is undefined. */
  window.CLS={user:U,role:ROLE,cls:SRV.class,features:(SRV.class&&SRV.class.features)||{},boot:SRV,call,post,get:p=>call("GET",p),allowView:(id,roles)=>{if(!roles.includes(ROLE))return;VIEWS.add(id);const was=((SRV.state||{}).studio||{}).view;if(was===id)ST.view=id;}};
  const VIEWS=new Set(PERSONAS[ROLE].nav.map(n=>n[0]).concat(ROLE==="student"?["prompt","trainer","agent","role","verify","lab","week","build","myprompts","myactivity","library","review"]:[]));
  /* ---- what you type to an AI, and what it answers, stays in this browser ----
     core/ai-text.js lists where that text sits. It is taken out of every save and kept here under this account's
     own name. Signing out clears it, and so does another person signing in on this browser (shared computers).
     Answers to the weekly moves are the student's own work, not AI text, so those wait for them (studio-account.js). */
  const TEXT="cai-aitext:",myText=TEXT+U.id+":";let signedOut=false;
  try{for(const k of Object.keys(localStorage))if(k.startsWith(TEXT)&&!k.startsWith(myText)&&!k.includes(":move:")||k==="tutorLog")localStorage.removeItem(k);}catch(e){}
  function readText(app){try{return JSON.parse(localStorage.getItem(myText+app)||"null");}catch(e){return null;}}
  let textFull=false;
  function keepText(app,ai){if(signedOut)return;try{if(Object.keys(ai).length)localStorage.setItem(myText+app,JSON.stringify(ai));else localStorage.removeItem(myText+app);textFull=false;}
    catch(e){if(!textFull){textFull=true;toast("This browser can't keep your AI chats and app code. Copy anything you need before you close the page.");}}}
  function clearText(){signedOut=true;dispatchEvent(new Event("cai-signedout"));try{for(const k of Object.keys(localStorage))if(k.startsWith(myText)&&!(k.includes(":move:")&&/"send":/.test(localStorage.getItem(k))))localStorage.removeItem(k);}catch(e){}// an answer still on its way waits for them
    // a key you didn't ask this browser to remember goes too
    Object.keys(PROVIDERS).forEach(p=>{try{sessionStorage.removeItem(keySlot(p));}catch(e){}});}
  /* SAVED: what the server has, by app. Work it never took waits in this browser (studio-account.js) and is put back here. */
  const APPS=["studio","companion","lab"],SAVED=Object.fromEntries(APPS.map(a=>[a,JSON.stringify(SRV.state[a]||{})]));
  APPS.forEach(a=>{SRV.state[a]=ACCOUNT.open(a,SRV.state[a]);});
  /* AI text an older version kept on the server moves here once: it is written to this browser, read back, and only then
     does the server delete its copy. If this browser can't keep it, the server still has it and offers it next time. */
  const OLD=SRV.oldText||{},OLDNOTE='<p class="note">Your download also has your older AI chats and app code. This browser has no room for them, so they are still in your account.</p>';let oldStuck=false;
  const TEXTS={};for(const app of ["studio","companion","lab"]){const here=readText(app);TEXTS[app]=here;if(!OLD[app])continue;
    const all=TEXTS[app]=AITEXT.combine(OLD[app],here);let kept=false;try{localStorage.setItem(myText+app,JSON.stringify(all));kept=localStorage.getItem(myText+app)===JSON.stringify(all);}catch(e){}
    if(kept)fetch("/api/c/me/state/"+app+"/kept",{method:"POST",headers:H,body:"{}"}).catch(()=>{});else oldStuck=textFull=true;}
  if(oldStuck)setTimeout(()=>toast("This browser can't keep your older AI chats and app code. Your account still has them. Open Account and choose Download my data."),1200);
  SRV.state.studio=AITEXT.join("studio",SRV.state.studio||{},TEXTS.studio);
  if(SRV.state.companion||TEXTS.companion)SRV.state.companion=AITEXT.join("companion",SRV.state.companion||{},TEXTS.companion);
  if(SRV.state.lab||OLD.lab)SRV.state.lab=AITEXT.join("lab",SRV.state.lab||{},TEXTS.lab);
  const FEAT=window.CLS.features,SOURCE=aiSource();
  /* named prompts are collected only in classes from before server marking, and only with the student's yes */
  const PROMPTS_ON=!FEAT.serverMarking,PODS=FEAT.pods!==false;
  const hideNav=id=>{PERSONAS[ROLE].nav=PERSONAS[ROLE].nav.filter(n=>n[0]!==id);VIEWS.delete(id);};
  if(!PROMPTS_ON&&ROLE!=="student")hideNav("pinsights");

  ST=Object.assign({view:PERSONAS[ROLE].nav[0][0],week:NOW,done:{},quiz:{},reflect:{},events:[],queue:[],settings:{llm:"server",mcp:{}},opened:{},sel:null,seenStart:false},SRV.state.studio||{},{persona:ROLE,seeded:true,queueV2:1,queue:[]});
  lsMigrate(ST,lsOwnWeeks());// practice answers saved under the old week order, or by place instead of by item id
  if(!VIEWS.has(ST.view)&&ST.view!=="tutor")ST.view=PERSONAS[ROLE].nav[0][0];
  /* Work the server has is submitted, even if this browser's last progress save never arrived. */
  if(ROLE==="student")(SRV.grades||[]).forEach(g=>{ST.done[g.key]=true;ST.reflect=ST.reflect||{};
    if(/-(build|reflect)$/.test(g.key)&&g.text&&!String(ST.reflect[g.key]||"").trim())ST.reflect[g.key]=String(g.text).split("\n\n---\n")[0];});

  /* ---- saving: to the server, not to this browser (shared computers), except AI text (above) and work the server didn't take ----
     Each save says which revision it builds on. If another tab or device saved since, the server refuses
     and this page stops saving and asks for a reload, so it never overwrites the newer copy. */
  const REV=Object.assign({studio:0,companion:0,lab:0},SRV.revs||{});let staleShown=false;const chains={},failing={},turn={},kept={},LOST={};
  function showStale(){if(staleShown)return;staleShown=true;const b=document.createElement("div");b.className="stalebar";b.setAttribute("role","alert");
    b.innerHTML='<span><b>This course was saved in another tab or on another device.</b> Reload to get the latest. '+(ROLE==="student"&&CLS.features.serverMarking?"Your answers to the weekly moves still save. ":"")+"What else you write here waits in this browser and is added when you reload."+'</span><button class="btn sm" type="button">Reload</button>';
    b.querySelector("button").onclick=()=>location.reload();document.body.appendChild(b);document.body.classList.add("stale");
    const a=document.activeElement;if(a&&a!==document.body&&a.scrollIntoView)a.scrollIntoView({block:"nearest"});}
  /* Browsers refuse a keepalive request over 64 KB. A bigger save goes as a normal request, sent before the page leaves. */
  const fitsKeepalive=s=>new TextEncoder().encode(s).length<60000;
  /* Leaving the page sends whatever is unsaved. A reload can still load before that save lands, so the page
     leaves a note (revision numbers only, no student work) and the next load waits for the newer copy. */
  const LEFT="cai-left:"+U.id;const pending={},busy={};
  function flushAll(){UX.flush();Object.values(pending).forEach(f=>f());const apps=Object.keys(busy).filter(a=>busy[a]);if(!apps.length||staleShown)return;
    try{sessionStorage.setItem(LEFT,JSON.stringify(Object.fromEntries(apps.map(a=>[a,REV[a]]))));}catch(e){}
    return Promise.all(apps.map(a=>chains[a])).catch(()=>{});}
  (function(){let left=null;try{left=JSON.parse(sessionStorage.getItem(LEFT)||"null");sessionStorage.removeItem(LEFT);}catch(e){}
    const late=left?Object.keys(left).filter(a=>a in REV&&REV[a]<=left[a]):[];if(!late.length)return;
    let touched=false;const mark=()=>{touched=true;};["pointerdown","keydown"].forEach(t=>addEventListener(t,mark,{once:true,capture:true}));
    const check=(async()=>{for(const ms of [100,300,700,1500]){await new Promise(r=>setTimeout(r,ms));
      for(const a of late){const r=await fetch("/api/c/me/state/"+a,{headers:H}).catch(()=>null);const j=r&&r.ok?await r.json().catch(()=>null):null;
        if(j&&j.rev>REV[a]){if(touched)showStale();else{staleShown=true;location.reload();}return;}}}})();
    late.forEach(a=>{chains[a]=check;});})();// saves wait for the check, so an old copy never goes first
  function putState(app,all,keep){
    const {data,ai}=AITEXT.split(app,all||{});keepText(app,ai);const n=turn[app]=(turn[app]||0)+1,txt=JSON.stringify(data);
    // the newest copy the server hasn't taken waits in this browser
    const label=(a,b)=>{const c=app==="studio"&&$("#wc");if(c)c.textContent=c.textContent.replace(a,b);};
    const wait=()=>{failing[app]=true;label(" saved "," kept in this browser ");if(!signedOut&&n>=(kept[app]||0)){kept[app]=n;ACCOUNT.keep(app,{data:JSON.parse(txt),was:JSON.parse(SAVED[app])});}};
    if(staleShown||ACCOUNT.stopped){wait();return Promise.resolve(false);}
    if(failing[app]||navigator.onLine===false)wait();
    const run=async()=>{if(staleShown||ACCOUNT.stopped){wait();return false;}
      let r;try{r=await fetch("/api/c/me/state/"+app,{method:"PUT",headers:H,body:`{"data":${txt},"baseRev":${REV[app]}}`,keepalive:!!keep&&fitsKeepalive(txt)});}catch(e){if(!ACCOUNT.stopped)LOST[app]=txt;wait();if(ACCOUNT.stopped)return false;throw e;}
      const took=j=>{if(Number.isInteger(j.rev))REV[app]=j.rev;SAVED[app]=txt;if(n>=(kept[app]||0)){failing[app]=false;ACCOUNT.saved(app);label(" kept in this browser "," saved ");}return true;};
      const j=await r.json().catch(()=>({}));
      // a save that arrived but whose answer was lost: the server already has exactly this, or what an earlier try sent
      if(r.status===409){if(j.data&&ACCOUNT.same(j.data,JSON.parse(txt)))return took(j);if(j.data&&LOST[app]&&ACCOUNT.same(j.data,JSON.parse(LOST[app]))){REV[app]=j.rev;SAVED[app]=LOST[app];LOST[app]=null;return run();}wait();showStale();return false;}
      if(!r.ok){wait();throw 0;}return took(j);};
    // one save at a time per app, so two quick saves from this page don't look like two tabs
    const p=(chains[app]||Promise.resolve()).catch(()=>{}).then(run);chains[app]=p;busy[app]=(busy[app]||0)+1;const done=()=>{busy[app]--;};p.then(done,done);return p;}
  const SKIP=new Set(["queue","persona","sel"]);let tSave=null;
  function payload(){const o={};for(const k in ST)if(!SKIP.has(k))o[k]=ST[k];if(Array.isArray(o.events)&&o.events.length>600)o.events=o.events.slice(-600);if(Array.isArray(o.plog)&&o.plog.length>400)o.plog=o.plog.slice(-400);return o;}
  async function push(keep){clearTimeout(tSave);tSave=null;
    try{if(await putState("studio",payload(),keep))warned=false;return !failing.studio;}
    catch(e){if(!warned){warned=true;toast("Your progress didn't save. It waits in this browser and we'll retry.");}clearTimeout(tSave);tSave=setTimeout(push,15000);return false;}}
  /* back online, or signed in again in another tab: send what waited. When the page stops, keep everything first. */
  window.CLS.waits=()=>!!(failing.studio||ACCOUNT.stopped||staleShown||navigator.onLine===false);
  const sendAll=()=>{if(ACCOUNT.stopped||staleShown)return;if(failing.studio||tSave)push();if(failing.companion)sendComp();if(failing.lab)sendLab();sendEv();};
  addEventListener("online",sendAll);addEventListener("cai-back",sendAll);
  addEventListener("cai-stopped",()=>{UX.flush();push();if(tComp||failing.companion)sendComp();if(tLab||failing.lab)sendLab();keepEv();});
  setTimeout(()=>{APPS.forEach(a=>{if(ACCOUNT.waiting(a))failing[a]=true;});sendAll();ACCOUNT.showClash();},0);
  save=function(){clearTimeout(tSave);tSave=setTimeout(push,1500);};
  pending.studio=()=>{if(!tSave)return false;push(true);return true;};
  addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")flushAll();});
  // beforeunload runs before a reload asks for the new page; pagehide covers browsers that skip it
  addEventListener("beforeunload",()=>{flushAll();});
  addEventListener("pagehide",()=>{flushAll();});

  /* ---- companion progress rides along with the account ---- */
  let tComp=null;
  LS.compState=()=>SRV.state.companion;
  LS.saveComp=d=>{SRV.state.companion=d;clearTimeout(tComp);tComp=setTimeout(sendComp,1500);};
  function sendComp(){clearTimeout(tComp);tComp=null;putState("companion",SRV.state.companion,true).catch(()=>{if(!tComp)tComp=setTimeout(sendComp,15000);});}
  pending.companion=()=>{if(!tComp)return false;sendComp();return true;};

  /* ---- events, prompts and submissions go to the class record ---- */
  const evq=[],evId=()=>"b"+Date.now().toString(36)+Math.random().toString(36).slice(2,8);let tEv=null;const _logEvent=logEvent;
  let evOut=null,evBusy=false;
  /* batches that never arrived wait in this browser with their ids, so each one counts once */
  const keepEv=()=>{if(!signedOut&&evq.length)ACCOUNT.keep("events",{out:evOut,q:evq.slice(evOut?evOut.events.length:0)});};
  const evOld=ACCOUNT.takeAll("events").flatMap(r=>[r.out,...(r.q||[]).length?[{events:r.q.slice(0,50),bid:evId()}]:[]]).filter(Boolean);
  if(evOld.length){evOut=evOld.shift();evq.push(...evOut.events);}
  async function sendEv(keep){const b=evOut;if(!b||evBusy)return;evBusy=true;
    try{const r=await fetch("/api/c/me/events",{method:"POST",headers:H,body:JSON.stringify(b),keepalive:!!keep});if(r.status>=500||r.status===429)throw 0;
      evBusy=false;evq.splice(0,b.events.length);evOut=evOld.shift()||null;if(evOut){evq.unshift(...evOut.events);keepEv();sendEv();}else{ACCOUNT.saved("events");if(evq.length)setTimeout(flushEv,300);}}
    catch(e){evBusy=false;keepEv();if(!keep&&!ACCOUNT.stopped)setTimeout(()=>sendEv(),10000);}}
  const flushEv=(keep)=>{if(evOut){if(keep===true)sendEv(true);return;}if(!evq.length)return;evOut={events:evq.slice(0,50),bid:evId()};sendEv(keep===true);};
  logEvent=function(verb,object,week,result){_logEvent(verb,object,week,result);evq.push({verb,object,week,score:result&&typeof result.score==="number"?result.score:undefined});clearTimeout(tEv);tEv=setTimeout(flushEv,1500);};
  addEventListener("pagehide",()=>flushEv(true));
  const _logPrompt=logPrompt;
  logPrompt=function(tool,text,meta){const n=plog().length;_logPrompt(tool,text,meta);const L=plog();if(PROMPTS_ON&&U.promptConsent===true&&L.length>n){const p=L[L.length-1];post("/me/prompts",{prompts:[{tool:p.tool,text:p.text,week:p.week,score:p.score,dims:p.dims,ie:p.ie,intent:p.intent,words:p.words,key:p.key}]});}};
  allPrompts=function(){return ROLE==="student"?plog().map(p=>Object.assign({student:U.name},p)):classPrompts();};
  if(ROLE==="student")fillUses();

  /* ---- AI ---- */
  ST.settings.llm="server";

  /* ---- class data for TAs and faculty ---- */
  const DAY=86400000;
  /* the last day of course week w; weeks after the no-class week move back by one (calendar.js on the server) */
  function weekEnd(w){const C=SRV.class,st=Date.parse((C.termStart||"2027-01-11")+"T00:00:00Z");let b=C.breakStart===undefined?st+91*DAY:Date.parse(C.breakStart+"T00:00:00Z");if(!(b>st))b=Infinity;const mon=st+(w-1)*7*DAY;return new Date(mon+(mon>=b?13:6)*DAY);}
  function joinWeek(iso){const t=Date.parse(iso);for(let w=1;w<14;w++)if(t<+weekEnd(w)+DAY)return w;return 14;}
  function padWeeks(w){const a=(w||[]).slice(0,NOW);while(a.length<NOW)a.push(0);return a;}
  function compsFrom(weeks,quizOk){const out={};COMPS.forEach(([k])=>{const ls=LESSONS.filter(l=>l.comps.includes(k)&&l.w<NOW);
    out[k]=ls.length?Math.round(ls.reduce((s,l)=>s+0.6*(quizOk(l.w)||0)+0.4*((weeks[l.w-1]||0)/4),0)/ls.length*100):0;});return out;}
  function subToQ(s){const R=s.rubric||(s.rubricRef&&SRV.snapshot&&SRV.snapshot.rubrics&&SRV.snapshot.rubrics[s.rubricRef])||RUBRIC_W11,ai=s.ai;
    return {id:s.id,student:s.userId,name:s.name,section:s.section||null,text:s.text,submittedAt:new Date(s.submittedAt).toLocaleDateString(undefined,{month:"short",day:"numeric"}),submittedIso:s.submittedAt,
      flags:(ai&&ai.flags)||[],crit:R.map(c=>{const x=ai&&ai.crit.find(y=>y.id===c.id);return x?{id:c.id,ai:x.ai,conf:x.conf,evidence:x.evidence}:{id:c.id,ai:null,conf:1,evidence:""};}),
      noAI:!ai,ta:s.ta,comment:s.comment||"",status:s.status==="submitted"?"ai_suggested":s.status,key:s.key,week:s.week,title:s.title,rubric:R,aiuse:s.aiuse,appeal:s.appeal||null,why:s.why,reviewedBy:s.reviewedBy,blind:s.blind||null,
      rev:s.rev||0,version:s.version||1,checks:s.checks||null,history:s.history||null,kase:s.case||null};}
  /* What the server recomputed from the submitted lab case, beside the memo. */
  function labEvidence(q){const c=q.checks;if(!c||!/-lab$/.test(q.key))return "";if(c.error)return `<div class="labev"><p class="small bad"><b>Lab case not readable:</b> ${esc(c.error)}</p></div>`;
    if(!c.items)return `<div class="labev"><p class="small"><b>Automatic checks: ${c.objective.pts} of ${c.objective.max}</b> <span class="soft">· loading details…</span></p></div>`;
    const auto=c.items.filter(i=>i.auto),man=c.items.filter(i=>!i.auto);
    return `<div class="labev"><h4>Discount Desk case · version ${q.version} · ${esc(c.state||"")}</h4>
     <p class="small"><b>Automatic checks: ${c.objective.pts} of ${c.objective.max} points</b> <span class="soft">· recomputed on the server from the submitted case (scoring ${esc(c.core||"")}); scores sent by the browser are ignored</span></p>
     ${c.flags&&c.flags.length?`<p class="small warn"><b>Check:</b> ${c.flags.map(esc).join("; ")}</p>`:""}
     <div class="tw"><table class="t"><tr><th>Step</th><th>Check</th><th class="n">Points</th><th>Note</th></tr>${auto.map(i=>`<tr><td class="small">${esc(i.step)}</td><td class="small">${esc(i.label)}</td><td class="n ${i.pts===i.max?"ok":i.pts?"warn":"bad"}">${i.pts}/${i.max}</td><td class="small soft">${esc(i.note)}</td></tr>`).join("")}</table></div>
     ${c.agent&&c.agent.length?`<details><summary class="small"><b>Agent decisions</b> (${c.agent.filter(a=>a.you===a.policy).length} of ${c.agent.length} match the policy)</summary><div class="tw"><table class="t"><tr><th>Request</th><th>Agent</th><th>Student</th><th>Policy</th></tr>${c.agent.map(a=>`<tr><td class="small">${esc(a.sub)} ${Math.round(a.req*100)}%${a.trap?` <span class="tiny soft">· ${esc(a.trap)}</span>`:""}</td><td class="small">${esc(a.agent||"–")}</td><td class="small ${a.you===a.policy?"ok":"bad"}">${esc(a.you||"undecided")}</td><td class="small">${esc(a.policy)}</td></tr>`).join("")}</table></div></details>`:""}
     <p class="small soft">Judgment items for you: ${man.map(i=>esc(i.label)+" ("+i.max+")").join(", ")}. Score them with the rubric below.</p>
     ${q.history&&q.history.length>1?`<details><summary class="tiny soft">History</summary><ul class="tiny">${q.history.map(h=>`<li>${esc(new Date(h.at).toLocaleString())}: ${esc(h.action)}${h.name?" · "+esc(h.name):""}</li>`).join("")}</ul></details>`:""}</div>`;}
  let snapAt=Date.now(),staleAt=0;
  /* The grading queue, one page at a time from the server, with server counts for the filters. */
  const QS={key:null,fk:null,cursor:0,data:null,loading:false,limit:50};
  function qFilters(){const f=(ST.qf=ST.qf||{sec:"all",ta:"all",sort:"conf",q:"",todo:false});if(!f.status)f.status=f.todo?"todo":"all";if(!f.week)f.week="all";return f;}
  function qKey(){const f=qFilters();const fk=JSON.stringify([f.sec,f.ta,f.sort,String(f.q||"").trim().toLowerCase(),f.week,f.status]);if(fk!==QS.fk){QS.fk=fk;QS.cursor=0;}return fk+"|"+QS.cursor;}
  async function loadQueue(key){const f=qFilters();QS.loading=true;
    const qs=new URLSearchParams({limit:String(QS.limit),cursor:String(QS.cursor),sort:f.sort,status:f.status});
    if(f.sec!=="all")qs.set("section",f.sec);if(f.ta!=="all")qs.set("ta",f.ta);if(f.week!=="all")qs.set("week",f.week);if(String(f.q||"").trim())qs.set("q",String(f.q).trim());
    const r=await call("GET","/class/queue?"+qs);QS.loading=false;QS.failed=!r;if(!r){QS.key=key;if(ST.view==="queue")render();return;}
    if(SRV.snapshot&&r.rubrics)SRV.snapshot.rubrics=r.rubrics;
    // a submission already open with its full record keeps it, unless it changed on the server
    const open=ST.queue.find(q=>q.id===ST.sel&&q._full);
    ST.queue=r.items.map(x=>open&&x.id===open.id&&x.rev===open.rev&&(x.blind||null)===open.blind?open:subToQ(x));QS.data=r;QS.key=key;if(ST.view==="queue")render();}
  /* Home and calibration pages count the queue; they get the server's counts and short lists instead of every row. */
  function statQueue(){const S=SRV.snapshot||{};const st=S.subStats;if(!st)return ST.queue;const a=(S.waiting||[]).map(subToQ);for(let i=0;i<st.todo;i++)a.push({status:"ai_suggested",crit:[],flags:[]});for(let i=0;i<st.released;i++)a.push({status:"released",crit:[],flags:[]});return a;}
  const withStatQueue=fn=>function(){const keep=ST.queue;ST.queue=statQueue();try{return fn.apply(this,arguments);}finally{ST.queue=keep;}};
  function bumpStats(from,to,row){const S=SRV.snapshot;if(!S||!S.subStats)return;const st=S.subStats,k=x=>x==="ai_suggested"||x==="submitted"?"todo":x;if(st[k(from)]>0)st[k(from)]--;if(st[k(to)]!=null)st[k(to)]++;
    S.waiting=(S.waiting||[]).filter(w=>w.id!==row.id);if(to==="faculty")S.waiting.push(row);}
  /* A submission this page can't open or grade any more (moved to another section, or changed): reload the class data and the queue page, at most every 10 seconds. */
  function staleQueue(){if(Date.now()-staleAt<10000)return;staleAt=Date.now();QS.key=null;refreshSnap(true);}
  /* days without activity that count: none before week 1 starts, none in the week off */
  function quietDays(d){const C=SRV.class,at=x=>Date.parse(x+"T05:00:00Z"),now=Date.now();if(!Number.isFinite(d))return d;const from=Math.max(now-d*DAY,at(C.termStart)||0);let ms=now-from;
    if(C.breakStart){const a=at(C.breakStart);ms-=Math.max(0,Math.min(now,a+7*DAY)-Math.max(from,a));}return Math.max(0,Math.round(ms/DAY));}
  function applySnapshot(S){SRV.snapshot=S;snapAt=Date.now();SRV.class=S.class;
    const real=S.students.filter(s=>!s.disabled).map(s=>{const weeks=padWeeks(s.weeks);return {id:s.id,name:s.name,email:s.email,weeks,lastActive:s.lastActive,tutorQ:0,
      quiet:quietDays(s.lastActive),missed:weeks.slice(Math.max(0,joinWeek(s.createdAt)-1,(CLS.features.firstWeek||1)-1),NOW-1).filter(x=>x<2).length,drop:0,lastSeen:s.lastSeen,createdAt:s.createdAt,comps:compsFrom(weeks,w=>s.quiz["w"+w+"-practice"])};});
    COHORT.length=0;COHORT.push(...real);
    // The lite snapshot has no submission list: the queue loads a page at a time from /class/queue.
    if(S.subs){const sel=ST.sel;ST.queue=S.subs.map(subToQ);ST.sel=ST.queue.some(q=>q.id===sel)?sel:null;}else QS.key=null;
    PCLASS=S.prompts.map(p=>{const sc=pscore(p.text,null);return Object.assign({},sc,{id:p.id,tool:p.tool,text:p.text,week:p.week||NOW,student:p.name,ie:!!p.ie,dims:p.dims||sc.dims,score:p.score??sc.score,intent:p.intent||sc.intent});});}
  async function refreshSnap(quiet){const S=await call("GET","/class/snapshot?view=lite");if(S){applySnapshot(S);if(quiet)bgRender();else{toast("Class data updated");render();}}}
  /* for a feature page that changed what the queue may show */
  window.CLS.refresh=()=>{QS.key=null;return refreshSnap(true);};
  if(ROLE!=="student"&&SRV.snapshot)applySnapshot(SRV.snapshot);
  if(ROLE==="student"){COHORT.length=0;PCLASS=[];
    myComps=function(){return compsFrom(LESSONS.map(l=>Math.round(weekProgress(l.w)*4)),w=>ST.quiz["w"+w]?(ST.quiz["w"+w].ok?1:0.3):0);};
    COHORT.push({comps:myComps()});}
  /* No AI pass yet means nothing to route on; the server decides routing anyway. */
  routeToFaculty=function(s){if(s.flags&&s.flags.length)return "flagged";if(s.noAI)return null;if(s.crit.some(c=>c.conf<0.6))return "low AI confidence";
    const v=c=>{const t=(QDRAFT[s.id]||{})[c.id];return t?parseInt(t,10):c.ai;};const met=(s.rubric||[]).length&&s.rubric.every(c=>c.scale==="met"),off=s.crit.map(c=>Math.abs(v(c)-c.ai));if(met)return off.filter(Boolean).length>=2?"TA and AI differ on 2 or more rows":null;if(off.some(d=>d>=2))return "TA and AI differ by 2+";return null;};
  qHigh=function(s){return !s.noAI&&!s.flags.length&&qMinConf(s)>=Q_CHECK;};
  qSection=()=>"001";qTA=()=>U.name;

  /* grading against the server */
  qApprove=async function(advance,useAI){const sel=ST.queue.find(s=>s.id===ST.sel);const fb=$("#fb").value.trim();
    if(fb.length<10){toast("Add feedback first. Tap a chip to start.");$("#fb").focus();return;}
    const scores=useAI?Object.fromEntries(sel.crit.map(c=>[c.id,c.ai])):readScores();if(!scores)return;
    const r=await post(`/subs/${encodeURIComponent(sel.id)}/review`,{scores,comment:fb,acceptedAI:!!useAI,rev:sel.rev});if(!r){sel._full=false;render();staleQueue();return;}
    const was=sel.status;delete QDRAFT[sel.id];Object.assign(sel,subToQ(r.sub));bumpStats(was,sel.status,sel);QS.key=null;toast(sel.status==="faculty"?"Sent to faculty: "+sel.why:"Approved and released to the student");
    if(advance){const l=qList();const i=l.findIndex(s=>s.id===sel.id);const next=l.slice(i+1).concat(l.slice(0,i)).find(s=>s.status==="ai_suggested");if(next)ST.sel=next.id;}
    save();render();};
  async function aiPass(btn){const sel=ST.queue.find(s=>s.id===ST.sel);btn.disabled=true;const m=$("#aiMsg");
    /* the course's own model only: student work never goes through a TA's personal key */
    if(m)m.textContent="Asking the course AI for a first pass…";
    const r=await post(`/subs/${encodeURIComponent(sel.id)}/ai`);btn.disabled=false;if(!r){if(m)m.textContent="The AI didn't answer. You can grade without it.";return;}
    Object.assign(sel,subToQ(r.sub));sel.comment=$("#fb")?$("#fb").value:sel.comment;render();toast("AI first pass ready. Check every score.");}

  /* appeals = requests for a human review */
  openAppeals=function(){return (SRV.snapshot?SRV.snapshot.appeals||SRV.snapshot.subs||[]:[]).filter(s=>s.appeal&&!s.appeal.done).map(s=>[s.week,{at:s.appeal.at.slice(0,10),note:s.appeal.note,name:s.name,id:s.id}]);};
  appealsCard=function(){const a=openAppeals();if(!a.length)return "";return `<section class="card"><h3>Students asking for a full review (${a.length})</h3><div class="tw"><table class="t"><tr><th>Student</th><th>Work</th><th>Asked</th><th><span class="sr-only">Actions</span></th></tr>${a.map(([w,x])=>`<tr><td>${esc(x.name)}</td><td>Week ${w}${x.note?`<div class="tiny soft">“${esc(x.note)}”</div>`:""}</td><td class="small">${esc(x.at)}</td><td class="n"><button class="btn sm" data-appdone2="${esc(x.id)}">Mark reviewed</button></td></tr>`).join("")}</table></div><p class="tiny soft">No penalty for asking. You regrade the whole piece in the queue.</p></section>`;};

  /* student grades come from the server */
  vGrades=function(){const G=(SRV.grades||[]).slice().sort((a,b)=>(b.status==="released")-(a.status==="released")||String(b.releasedAt||b.submittedAt||"").localeCompare(String(a.releasedAt||a.submittedAt||""))||b.week-a.week);const relN=G.filter(g=>g.status==="released").length;const pct=g=>{const max=g.rubric.reduce((a,c)=>a+c.max,0)+(g.auto?g.auto.max:0),got=g.rubric.reduce((a,c)=>a+(g.scores[c.id]||0),0)+(g.auto?g.auto.pts:0);return Math.round(got/max*100);};
    return `<div class="page"><h2>Grades &amp; feedback</h2>${G.length?`<p class="lede"><b>${relN} released</b>, ${G.length-relN} waiting for review. Newest feedback first.</p>`:""}<div class="note">${CLS.features.aiGrading?"AI may score first. ":""}Your TA checks every score and writes the feedback. Want a full review by ${esc(SRV.class.instructor||"your instructor")}? Ask on any grade, no penalty.</div>
    ${G.length?G.map(g=>{const rel=g.status==="released";const work=/-lab$/.test(g.key)?"Discount Desk lab memo":g.title||(LV(g.week)||{acts:[[],[],[0,0,"Submission"]]}).acts[2][2];
      return `<section class="card"><div class="hd"><h3 style="margin:0">Week ${g.week}: ${esc(work)}</h3>${rel?`<span class="ux-state rel">Feedback ready</span>`:g.stage==="received"?`<span class="ux-state sub">Submitted</span>`:`<span class="ux-state rev">In review</span>`}</div>
      <p class="tiny soft" style="margin:2px 0 6px">Submitted ${esc(when(g.submittedAt))}${rel&&g.releasedAt?` · released ${esc(when(g.releasedAt))}`:""}</p>${rel?`<p><b style="font-size:22px">${g.rubric.every(c=>c.scale==="met")?`${g.rubric.filter(c=>g.scores[c.id]).length} of ${g.rubric.length} met`:pct(g)+"/100"}</b></p>`:""}
      ${rel?`<div class="small" style="display:flex;flex-wrap:wrap;gap:6px 14px;margin:8px 0">${g.rubric.map(c=>`<span>${esc(c.name)} <b>${c.scale==="met"?(g.scores[c.id]?"Met":"Not met"):`${g.scores[c.id]||0}/${c.max}`}</b></span>`).join("")}</div>${g.auto?`<details class="small"><summary>Automatic checks: <b>${g.auto.pts}/${g.auto.max}</b> (counted in the grade)</summary><ul style="margin:6px 0;padding-left:18px">${g.auto.items.map(i=>`<li>${esc(i.label)}: <b>${i.pts}/${i.max}</b>${i.note?` <span class="soft">· ${esc(i.note)}</span>`:""}</li>`).join("")}</ul></details>`:""}
        <p class="small" style="margin:6px 0">${esc(g.comment)}</p><p class="tiny soft" style="margin:4px 0">Reviewed by ${esc(g.reviewedBy||"your TA")}</p>
        <div>${g.appeal?`<span class="chip">${g.appeal.done?"Full review done":"Full review requested"}</span>`:`<button class="link small" data-appeal2="${esc(g.key)}">Ask for a human review</button>`}</div>`
      :`<p class="small soft">Your TA has it. You can still edit and resubmit until it's graded.</p>`}</section>`;}).join("")+draftsHTML(G)
      :`<section class="card"><p class="soft">Nothing graded yet. Your weekly submissions show up here once you submit them.</p></section>`}
    <section class="card"><h3>Your data</h3><p class="small">Download everything the Studio stores about you: progress, submissions, class activities and grades${PROMPTS_ON?", and any saved prompts":""}.</p>${oldStuck?OLDNOTE:""}<a class="btn sm alt" href="/api/c/me/export" download>Download my data</a></section></div>`;};
  // work written but never submitted, so students don't think a saved draft reached the TA
  function draftsHTML(G){const sent=new Set(G.map(g=>g.key));const d=LESSONS.flatMap(l=>l.acts.filter(a=>(a[1]==="build"||a[1]==="reflect")&&String(ST.reflect[a[0]]||"").trim()&&(!sent.has(a[0])&&!ST.done[a[0]]||(ST.rev||{})[a[0]]&&!isReleased(a[0]))).map(a=>[l.w,a]));
    return d.length?`<section class="card"><h3>Drafts</h3><p class="small soft">Saved in your account but not submitted. Your TA can't see these yet. They are part of the class records your instructor can download.</p><ul class="small">${d.map(([w,a])=>`<li><span class="gstate draft">${(ST.rev||{})[a[0]]?"Unsent changes":"Draft"}</span> Week ${w}: ${esc(a[2])} <button class="link small" data-go='{"view":"week","week":${w}}'>Open</button></li>`).join("")}</ul></section>`:"";}
  let gradesAt=Date.now();

  /* ---- names in a few fixed strings ---- */
  const firstVisit=!ST.homeSeen;if(firstVisit){ST.homeSeen=true;setTimeout(()=>save(),0);}
  UX.first=firstVisit;
  const _vTaHome=vTaHome;vTaHome=()=>{const h=swap(_vTaHome(),"Hi Alex","Hi "+esc(FIRST));return CLS.features.gradebook==="canvas"?h:swap(h,"Week 10 work. AI scored first; you decide.",SRV.aiGrade?"Weekly submissions. Run the AI first pass if you like; you decide.":"Weekly submissions. You score them.");};
  const _vP=vPInsights;vPInsights=()=>swap(_vP(),/Simulated class data, plus Maya's real prompts from this browser\./,"Real prompts from your class.").replace(/; Maya fact-checked [^<`]*/,"").replace(/Maya: \d+ disclosures?[^<]*/,"See each student's drill-down");
  function qBar(){const f=qFilters(),C=(QS.data&&QS.data.counts)||{status:{},section:{},week:{}};const mine=ROLE==="ta"&&(U.sections||[]).length?U.sections:null;
    const opt=(v,cur,lab,n)=>`<option value="${esc(String(v))}" ${String(v)===String(cur)?"selected":""}>${esc(lab)}${n!=null?" ("+n+")":""}</option>`;
    const secs=Q_SECTIONS.filter(x=>!mine||mine.includes(x)),sum=o=>Object.values(o||{}).reduce((a,b)=>a+b,0);
    const weeks=Array.from({length:14},(_,i)=>i+1).filter(w=>w<=NOW||C.week[w]);
    const names={sec:f.sec!=="all"&&"Section "+f.sec,ta:f.ta!=="all"&&"TA: "+f.ta,week:f.week!=="all"&&"Week "+f.week,status:f.status!=="all"&&({todo:"To review",faculty:"With faculty",released:"Released",appeal:"Review requested"})[f.status]};
    const on=Object.entries(names).filter(x=>x[1]);
    return `<div class="qbar">
   <label class="small grow">Find a student<input type="search" id="qsearch" placeholder="Student name" value="${esc(f.q||"")}" autocomplete="off"></label>
   <button class="btn sm alt" data-qfilters aria-expanded="${!!QS.open}" aria-controls="qfilters">Filters${on.length?` (${on.length})`:""}</button>
   ${on.length?`<span class="qon">${on.map(([k,l])=>`<button class="chip" data-qclear="${k}" aria-label="Remove filter: ${esc(l)}">${esc(l)} <span aria-hidden="true">×</span></button>`).join("")}</span>`:""}
   <fieldset id="qfilters" class="qfilters" ${QS.open?"":"hidden"}><legend class="sr-only">Filters</legend>
   <label class="small">Status<select data-qf="status">${[["all","All work"],["todo","To review"],["faculty","With faculty"],["released","Released"],["appeal","Review requested"]].map(([v,l])=>opt(v,f.status,l,C.status[v]||0)).join("")}</select></label>
   <label class="small">Week<select data-qf="week">${opt("all",f.week,"All weeks",sum(C.week))}${weeks.map(w=>opt(w,f.week,"Week "+w,C.week[w]||0)).join("")}</select></label>
   <label class="small">Section<select data-qf="sec">${opt("all",f.sec,mine?"My sections":"All sections",sum(C.section))}${secs.map(s=>opt(s,f.sec,"Section "+s,C.section[s]||0)).join("")}</select></label>
   <label class="small">TA<select data-qf="ta">${opt("all",f.ta,"All TAs")}${Object.keys(Q_TAS).map(t=>opt(t,f.ta,t)).join("")}</select></label>
   <label class="small">Sort<select data-qf="sort">${opt("conf",f.sort,"Lowest AI confidence first")}${opt("date",f.sort,"Submitted, oldest first")}${opt("name",f.sort,"Student name")}</select></label></fieldset></div>`;}
  function qHead(){const D=QS.data,c=D.counts.scope,n=Math.max(0,c.total-c.reviewed);
    return `<p class="qhead" role="status"><b>${n} to review</b> <span class="small soft">${QS.loading?"Loading…":`${c.reviewed} of ${c.total} reviewed${D.total!==n?` · ${D.total} match your filters`:""}`}</span></p>`;}
  const qFailed=()=>`<section class="card" role="alert"><p><b>The queue didn't load.</b> Nothing you graded was lost. Check your connection, then try again.</p><button class="btn sm" data-qretry>Try again</button></section>`;
  function qPager(){const D=QS.data;if(!D||(D.nextCursor==null&&D.prevCursor==null))return "";
    return `<div class="row qpager" style="margin-top:8px"><button class="btn sm alt" data-qpage="prev" ${D.prevCursor==null?"disabled":""}>Previous</button><span class="small">${+D.cursor+1}–${+D.cursor+D.items.length} of ${D.total}</span><button class="btn sm alt" data-qpage="next" ${D.nextCursor==null?"disabled":""}>Next</button></div>`;}
  const _vQ=vQueue;vQueue=function(){const key=qKey();if(QS.key!==key&&!QS.loading)loadQueue(key);
    if(QS.failed&&!QS.loading)return `<div class="page"><h2>Grading queue</h2>${qFailed()}</div>`;
    if(!QS.data)return `<div class="page"><h2>Grading queue</h2><section class="card"><p class="soft" role="status">Loading the queue…</p></section></div>`;
    if(!QS.data.counts.scope.total)return `<div class="page"><h2>Grading queue</h2><section class="card"><p>No submissions yet. When students submit their weekly work, it shows up here.</p><button class="btn sm alt" data-srefresh>Check again</button></section></div>`;
    if(!ST.queue.length)return `<div class="page"><h2>Grading queue</h2>${qHead()}${qBar()}<section class="card"><p class="small soft">No submissions match these filters.</p>${qPager()}</section></div>`;
    let h=swap(swap(_vQ(),/<p class="soft" style="margin-top:-12px">[\s\S]*?<\/p>/,()=>qHead()),/<div class="qbar">[\s\S]*?<\/div>/,()=>qBar()).replace(/ <span class="tiny soft">\(\)<\/span>/g,"").replace(">Simulated AI scores. ",(ST.queue.find(s=>s.id===ST.sel)||{}).noAI?">No AI first pass yet; score it yourself. ":">AI first pass scores. ")
      .replace('<p class="small soft" id="qnone" hidden>No names match.</p></div>',m=>m.replace("</div>",qPager()+"</div>"));
    /* Graded work arrives without its text (keeps the class data small); fetch it when opened. */
    const sel=ST.queue.find(s=>s.id===ST.sel);
    if(sel&&sel.text==null)h=h.replace('<div class="work"></div>',sel._failed?'<div class="work soft">This submission didn\'t load. <button class="btn sm alt" data-qretry>Try again</button></div>':'<div class="work soft">Loading the submission…</div>');
    // Opening a submission fetches its full record: text, lab case and checks, history and revision.
    if(sel&&!sel._full&&!sel._loading&&!sel._failed){sel._loading=true;call("GET",`/subs/${encodeURIComponent(sel.id)}`).then(r=>{sel._loading=false;if(!r){sel._failed=true;staleQueue();return;}if(r){const keep=sel.comment?{comment:sel.comment}:{};Object.assign(sel,subToQ(r.sub),sel.status==="released"?{}:keep,{_full:true});if(ST.view==="queue")render();}});}
    if(sel)h=h.replace(/<div class="work( soft)?">/,m=>labEvidence(sel)+m);
    return h;};
  const _vSkills=vSkills;vSkills=()=>_vSkills().replace("Solid: you. Dashed: class average.","Built from your practice sets and weekly work.");

  /* ---- sidebar: sign out instead of switching personas, no demo tour ---- */
  const _side=sideNav;sideNav=function(){return swap(swap(_side(),/<button class="nv" data-act="tour">[\s\S]*?<\/button>/,""),/<button class="nv" data-act="switch">([\s\S]*?)<span>Switch persona<\/span><\/button>/,'<button class="nv" data-act="signout">$1<span>Sign out</span></button>');};

  /* ---- Accounts & invitations (faculty), My students (TAs) ---- */
  const isFac=ROLE==="faculty";
  let rosterQuery="",rosterPage=0;
  function vRoster(){const S=SRV.snapshot||{students:[],staff:[],class:SRV.class,resets:[],reports:[]};const C=S.class;const joinURL=location.origin+"/join/"+C.joinCode;
    const secs=C.sections||["001"];const rf=ST.rf||"all";const mine=ROLE==="ta"&&(U.sections||[]).length?U.sections:null;
    const ago=d=>d==null?"never":d<=0?"today":d===1?"yesterday":d+" days ago";
    const invite=`Join ${C.name} in the Studio: ${joinURL}\nClass code: ${C.joinCode}\nUse your own email and a password you choose. Please don't share your account.`;
    const sectionStudents=S.students.filter(s=>rf==="all"||(rf==="mine"?mine&&mine.includes(s.section):s.section===rf));
    const CV=(C.features||{}).gradebook==="canvas";
    const needle=rosterQuery.toLowerCase();
    const matches=sectionStudents.filter(s=>!needle||[s.name,s.email].some(v=>String(v||"").toLowerCase().includes(needle)));
    const pageSize=25,pages=Math.max(1,Math.ceil(matches.length/pageSize));
    rosterPage=Math.min(rosterPage,pages-1);
    const list=matches.slice(rosterPage*pageSize,(rosterPage+1)*pageSize);
    const resets=S.resets||[],reports=S.reports||[];
    const grouped=!isFac&&!!(C.features&&C.features.groups);// with TA groups on, faculty change sections and send reset links
    const nHelp=resets.length+reports.length;
    const TABS=[["students","Students",0],...(isFac?[["invites","Invitations",0]]:[]),["support","Support requests",nHelp],["data",isFac?"Exports and settings":"Exports",0]];
    const tab=TABS.some(x=>x[0]===ST.rtab)?ST.rtab:"students",on=k=>tab===k?"":"hidden";
    return `<div class="page"><h2>${esc(TITLES.roster)}</h2><p class="soft lede">${esc(C.name)} · ${esc(C.term)} · week ${C.now} of 14 · ${S.students.filter(s=>!s.disabled).length} students in ${secs.length} section${secs.length>1?"s":""}</p>
    ${isFac&&SRV.snapshot&&SRV.snapshot.oldOrder?`<section class="card" style="border-color:var(--gold)"><h3>This class has work from the Fall 2026 week order</h3><p class="small">The weeks now follow the Spring 2027 order, so a week number can mean a different assignment than it did. Work already handed in keeps its old title and grading lines. Start the new term as a new course, so the two don't mix.</p></section>`:""}
    <div class="rtabs" role="group" aria-label="${esc(TITLES.roster)} sections">${TABS.map(([k,l,n])=>`<button class="btn sm ${tab===k?"":"alt"}" data-rtab="${k}" aria-pressed="${tab===k}">${l}${n?` (${n})`:""}</button>`).join("")}</div>
    <div class="rpane" ${on("support")}>${nHelp?"":`<section class="card"><p>No open requests. Password resets and problem reports${isFac?"":" from your students"} show up here.</p></section>`}
    ${resets.length?`<section class="card" style="border-color:var(--gold)"><h3>Password reset requests (${resets.length})</h3><div class="tw"><table class="t"><tr><th>Name</th><th>Email</th><th>Section</th><th>Asked</th><th><span class="sr-only">Actions</span></th></tr>${resets.map(r=>`<tr><td>${esc(r.name)}</td><td class="small">${esc(r.email)}</td><td>${esc(r.section||"–")}</td><td class="small">${esc(new Date(r.at).toLocaleString([],{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}))}</td><td class="n"><button class="btn sm" data-rreset="${esc(r.userId)}">Create reset link</button></td></tr>`).join("")}</table></div><p class="tiny soft">Send the link privately (USF email or a Canvas message). It works once and lasts 48 hours.</p><div id="rout2"></div></section>`:""}
    ${reports.length?`<section class="card"><h3>Problem reports (${reports.length})</h3><ul class="small" style="padding-left:18px">${reports.map(r=>`<li style="margin-bottom:8px"><b>${esc(r.name)}</b> <span class="soft">(${esc(r.role)}, ${esc(r.view||"")}, ${esc(String(r.at).slice(0,10))})</span><br>${esc(r.text)} <button class="link small" data-repdone="${esc(r.id)}">Mark fixed</button></li>`).join("")}</ul></section>`:""}</div>
    ${isFac?`<div class="rpane" ${on("invites")}><section class="card"><h3>Class code</h3><p style="font:700 32px/1 var(--mono,monospace);letter-spacing:.08em;margin:6px 0">${esc(C.joinCode)}</p>
      <p class="small">${C.rosterOnly?"<b>Off:</b> only students on the Canvas roster can sign up, with their personal link.":C.joinOpen?"Open: students can join with this code.":"<b>Closed:</b> nobody can join right now."}</p>
      <div class="row"><button class="btn sm" data-rcopy>Copy invite message</button>${isFac?`<button class="btn sm alt" data-rset='{"joinOpen":${!C.joinOpen}}'>${C.joinOpen?"Close joining":"Open joining"}</button><button class="btn sm alt" data-rset='{"newCode":true}'>New code</button>`:""}</div>
      <textarea id="rinvite" aria-label="Student invitation message" class="small" rows="3" readonly style="width:100%;margin-top:10px">${esc(invite)}</textarea>
      <p class="tiny soft">Post this in Canvas or email it. Each student makes their own account. Close joining after week 2.</p></section>
    ${isFac?`<section class="card"><h3>Teaching team</h3><div class="tw"><table class="t"><tr><th>Name</th><th>Role</th><th>Email</th><th>Sections</th><th><span class="sr-only">Actions</span></th></tr>${S.staff.map(s=>`<tr><td>${esc(s.name)}${s.disabled?" (off)":""}</td><td>${s.role==="faculty"?"Faculty":"TA"}</td><td class="small">${esc(s.email)}</td><td>${s.role==="ta"?`<fieldset class="tascope"><legend class="sr-only">Sections for ${esc(s.name)}</legend><label class="small" style="margin-right:8px"><input type="checkbox" data-taall="${esc(s.id)}" ${s.allSections?"checked":""}> All sections</label>${secs.map(x=>`<label class="small" style="margin-right:8px"><input type="checkbox" data-tasec="${esc(s.id)}" value="${esc(x)}" ${s.allSections?"disabled":""} ${!s.allSections&&(s.sections||[]).includes(x)?"checked":""}> ${esc(x)}</label>`).join("")}${!s.allSections&&!(s.sections||[]).length?'<span class="tiny" style="color:var(--bad,#b3342a)">No sections: this TA sees no students.</span>':""}</fieldset>`:'<span class="soft small">All</span>'}</td><td class="n">${s.role==="ta"?`<button class="link small" data-ractive='${JSON.stringify({id:s.id,active:!!s.disabled})}' aria-label="${s.disabled?"Turn on":"Turn off"} ${esc(s.name)}'s account">${s.disabled?"Turn on":"Turn off"}</button>`:""}</td></tr>`).join("")}</table></div>
      <fieldset class="tascope" style="margin-top:12px"><legend class="small"><b>New TA invite: which students can they see?</b></legend><label class="small" style="margin-right:8px"><input type="checkbox" id="rtaall"> All sections</label>${secs.map(x=>`<label class="small" style="margin-right:8px"><input type="checkbox" data-rtasec value="${esc(x)}"> ${esc(x)}</label>`).join("")}</fieldset>
      <div class="row"><button class="btn sm" data-rta>Create TA invite link</button><span class="tiny soft">Send it privately. It works once and expires in 7 days.</span></div><div id="rtaout"></div><div id="rtapending" aria-live="polite"></div></section>`:""}</div>`:""}
    <div class="rpane" ${on("data")}><section class="card"><h3>Grades and data</h3><p class="small">${CV?"This class grades in Canvas. The export has participation totals and any scores released here before.":"Export released scores as a CSV, then import it into the Canvas gradebook."}</p><div class="row"><a class="btn sm" href="/api/c/class/export.csv" download>Export grades (CSV)</a>${isFac&&CV?`<button class="btn sm alt" data-v="canvasfiles">Canvas files</button>`:""}${isFac&&!CV&&!SRV.snapshot.secondMarks?`<a class="btn sm alt" href="/api/c/class/export-canvas.csv" download title="Matches students on SIS Login ID (the part of their email before the @). Check Canvas's preview before importing.">Canvas import file</a>`:""}${isFac?`<a class="btn sm alt" href="/api/c/class/export.json" download>Export class records (JSON)</a>`:""}<button class="btn sm alt" data-srefresh>Refresh</button></div>${SRV.snapshot.secondMarks?`<p class="note"><b>You still have ${SRV.snapshot.secondMarks===1?"a second mark":SRV.snapshot.secondMarks+" second marks"} to give.</b> Until then your downloads leave out the first mark on that work${isFac&&!CV?", and the Canvas import file is off so no grade goes missing":""}. <button class="link small" data-evmark>Go to my second marks</button></p>`:""}${isFac?`<p class="small muted">The class records file includes what each student sent in class activities, under their account. Store it like any other student record.</p>`:""}
      <p class="tiny soft">Class data updated ${new Date(snapAt).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"})}. Press Refresh for the latest.</p>
      ${isFac?`<h3 style="margin-top:14px">Sections and dates</h3>${SRV.ai?`<label class="small">Course AI requests per student per day <input type="number" id="rlimit" min="0" max="1000" value="${C.aiDailyLimit}" style="width:90px"></label><br>`:`<p class="tiny soft">Where AI comes from, and what else this class uses, is in <button class="link small" data-v="classset">Class settings</button>. A daily limit shows here when the class uses the course's own AI.</p>`}
        <label class="small">Sections (comma separated) <input type="text" id="rsecs" value="${esc(secs.join(", "))}" style="width:180px"></label><br><label class="small">Week 1 starts <input type="date" id="rstart" value="${esc(C.termStart)}"></label><br><label class="small">Week with no classes starts (optional) <input type="date" id="rbreak" value="${esc(C.breakStart||"")}"></label>${(C.warnings||[]).map(x=>`<p class="small warn" role="note">${esc(x)}</p>`).join("")} <div class="row"><button class="btn sm alt" data-rsave>Save sections and dates</button></div>`:""}</section></div>
    <div class="rpane" ${on("students")}><section class="card"><div class="hd"><h3>Students (${matches.length})</h3><label class="small">Show <select id="rfilter"><option value="all" ${rf==="all"?"selected":""}>All sections</option>${mine?`<option value="mine" ${rf==="mine"?"selected":""}>My sections</option>`:""}${secs.map(x=>`<option value="${esc(x)}" ${rf===x?"selected":""}>Section ${esc(x)}</option>`).join("")}</select></label></div>
      <form id="rostersearch" class="row" style="margin:12px 0"><label class="small" for="rosterterm">Find a student</label><input type="search" id="rosterterm" value="${esc(rosterQuery)}" placeholder="Name or email"><button class="btn sm">Search</button>${rosterQuery?'<button type="button" class="btn sm alt" data-rclear>Clear search</button>':""}</form>
      ${list.length?`<div class="tw"><table class="t"><tr><th>Name</th><th>Email</th><th>Section</th><th>Joined</th><th>Last active</th><th class="n">Weeks with work</th><th class="n" title="Participation points so far, and active reading minutes this week">Participation</th><th><span class="sr-only">Actions</span></th></tr>${list.map(s=>`<tr class="${s.disabled?"soft":""}"><td><b>${esc(s.name)}</b>${s.disabled?' <span class="chip">Off</span>':""}</td><td class="small">${esc(s.email)}</td>
        <td><select data-rsec="${esc(s.id)}" ${grouped?"disabled":""} aria-label="Section for ${esc(s.name)}">${(mine ? secs.filter(x=>mine.includes(x)) : secs).map(x=>`<option ${x===s.section?"selected":""}>${esc(x)}</option>`).join("")}${s.section&&!secs.includes(s.section)?`<option selected>${esc(s.section)}</option>`:""}</select></td>
        <td class="small">${esc(String(s.createdAt).slice(0,10))}</td><td class="small">${ago(s.lastActive)}</td><td class="n">${s.weeks.filter(x=>x>0).length}</td><td class="n small">${s.part?`<b>${s.part.total}</b>/${s.part.max}<div class="tiny soft">${s.part.readMin[C.now-1]||0} min read this wk</div>`:"–"}</td>
        <td class="n">${grouped?"":`<button class="link small" data-rreset="${esc(s.id)}">Reset link</button>`}${isFac?` · <button class="link small" data-ractive='${JSON.stringify({id:s.id,active:!!s.disabled})}'>${s.disabled?"Turn on":"Turn off"}</button> · <button class="link small" data-rdel="${esc(s.id)}">Delete</button>`:""}</td></tr>`).join("")}</table></div>`:`<p class="soft">${rosterQuery?"No matching students. Try another name, email or section.":S.students.length?"No students in this section.":isFac?"No students here yet. Share the class code.":"No students have joined yet."}</p>`}
      ${pages>1?`<div class="row"><button class="btn sm alt" data-rpage="-1" ${rosterPage===0?"disabled":""}>Previous</button><span class="small">Page ${rosterPage+1} of ${pages}</span><button class="btn sm alt" data-rpage="1" ${rosterPage===pages-1?"disabled":""}>Next</button></div>`:""}
      <div id="rout"></div></section></div>
</div>`;}
  async function loadTaInvites(){const box=$("#rtapending");if(!box)return;const r=await call("GET","/class/ta-invites");if(!r||!box.isConnected)return;
    box.innerHTML=r.invites.length?`<p class="small" style="margin-top:10px"><b>Pending invites</b></p><ul class="small">${r.invites.map(i=>`<li>${i.all?"All sections":"Sections "+esc(i.sections.join(", "))}, expires ${esc(new Date(i.expires).toLocaleDateString())} <button class="link small" data-rtarevoke="${esc(i.id)}">Cancel invite</button></li>`).join("")}</ul>`:"";}
  const _render=render;render=function(){
    if(ST.persona&&ST.view==="roster"&&ROLE!=="student"){$("#side").innerHTML=sideNav();$("#bar").innerHTML=topBar(TITLES.roster);showPane("view");$("#view").innerHTML=vRoster();bindView();drawSlots("roster");if(ROLE==="faculty")loadTaInvites();return;}
    if(ST.persona&&ST.view==="help"){$("#side").innerHTML=sideNav();$("#bar").innerHTML=topBar("Help");showPane("view");$("#view").innerHTML=vHelp();bindView();return;}
    if(ROLE!=="student"&&ST.view==="queue"){syncQueueFilters();
      // keep keyboard focus on the filter, search box or page button while the page of results reloads
      const a=document.activeElement,fid=QS.pendingFocus?`[data-qpage="${QS.pendingFocus}"]`:a&&(a.id==="qsearch"?"#qsearch":a.dataset&&a.dataset.qfilters!=null?"[data-qfilters]":a.dataset&&a.dataset.qf?`[data-qf="${a.dataset.qf}"]`:null);
      if(fid){const pos=a&&a.id==="qsearch"?a.selectionStart:null;_render();let b=document.querySelector(fid);if(b&&b.disabled)b=document.querySelector("[data-qpage]:not([disabled])");if(b){b.focus();if(pos!=null)try{b.setSelectionRange(pos,pos);}catch(_){}}if(!QS.loading)QS.pendingFocus=null;return;}}
    if(ST.persona&&ST.view==="aikey"){$("#side").innerHTML=sideNav();$("#bar").innerHTML=topBar(TITLES.aikey);showPane("view");$("#view").innerHTML=vAIKey();bindView();drawSlots("aikey");return;}
    _render();
    if(ROLE!=="student"&&Date.now()-snapAt>90000&&["queue","roster","tahome","fhome","pinsights","risk","activity","cohort","calib"].includes(ST.view)){snapAt=Date.now();refreshSnap(true);}
    if(ROLE==="student"&&ST.view==="grades"&&Date.now()-gradesAt>30000){gradesAt=Date.now();call("GET","/me/grades").then(r=>{if(r){SRV.grades=r.subs;bgRender();}});}};
  const _bind=bindView;bindView=function(){_bind();
    const ag=$("#aiAgain");if(ag){if(ST.queue.find(s=>s.id===ST.sel)?.noAI)ag.textContent="Get AI first pass";ag.onclick=()=>aiPass(ag);}};
  let tQs=null;document.addEventListener("input",e=>{if(e.target.id!=="qsearch"||ROLE==="student")return;const v=e.target.value;clearTimeout(tQs);tQs=setTimeout(()=>{qFilters().q=v;save();if(ST.view==="queue")render();},350);});
  document.addEventListener("submit",e=>{
    if(e.target.id!=="rostersearch")return;
    e.preventDefault();rosterQuery=$("#rosterterm").value.trim();rosterPage=0;render();$("#rosterterm").focus();
  });
  function showLink(el,link,what){el.innerHTML=`<div class="panel" style="margin-top:10px"><p class="small"><b>${esc(what)}</b></p><input type="text" readonly value="${esc(link)}" style="width:100%" aria-label="Link"><div class="row"><button class="btn sm" data-copyval>Copy</button><span class="tiny soft">Send it privately. It works once.</span></div></div>`;}

  /* a released grade closes the assignment: show the grade, not a Submit button the server would refuse */
  const isReleased=k=>(SRV.grades||[]).some(g=>g.key===k&&g.status==="released");
  const _panelRel=actPanel;actPanel=function(l,a){const h=_panelRel(l,a);if(a[1]!=="build"||!isReleased(a[0]))return h;
    return h.replace("Your TA still has the version you submitted. Select Submit to send these.","This work is graded, so they can't be sent.").replace(/<button class="btn" data-savetxt="[^"]*">Submit<\/button>/,()=>`<span class="small"><b>Graded.</b> This work is closed to changes.</span><button class="btn sm" data-v="grades">See feedback</button>`);};
  /* ---- clicks that need the server; run before the demo handlers ---- */
  document.addEventListener("click",async e=>{
    const t=e.target;const stop=()=>{e.preventDefault();e.stopImmediatePropagation();};
    if(t.closest('[data-act="signout"]')){stop();if(aiTextHere()&&!(await askSignOut()))return;const gone=async()=>{clearText();if(typeof nLeave==="function")await nLeave();location.href="/login";};/* the sign-in is already over: only work the server hasn't taken stays */if(ACCOUNT.stopped)return gone();
      await flushAll();const all=await push();if(!(await post("/logout")))return ACCOUNT.stopped?gone():undefined;/* offline: still signed in, so nothing is cleared */ACCOUNT.leave(all&&!staleShown&&!failing.companion&&!failing.lab);clearText();if(typeof nLeave==="function")await nLeave();location.href="/login";return;}
    if(t.closest('[data-act="switch"],[data-tour],[data-persona]')){stop();return;}
    const sv=t.closest("[data-savetxt]");
    if(sv&&ROLE==="student"&&sv.dataset.savetxt.endsWith("-build")){
      stop();
      const id=sv.dataset.savetxt,draft=readActivityDraft(id);
      if(!draft)return;
      keepDraft(id,{txt:draft.txt,gev:draft.evidence,aiuse:draft.aiuse});$("#subErr")?.remove();
      sv.disabled=true;sv.textContent="Submitting…";
      const receipt=await post("/me/submissions",{key:id,text:composeSubmission(id),aiuse:draft.aiuse});
      if(receipt){const same=(document.querySelector("[data-savetxt]")||{dataset:{}}).dataset.savetxt===id,now=same?$("#txt"):null,typed=now&&now.value.trim()!==draft.txt?now.value:null;gradesAt=0;const op=Object.assign({},ST.opened);finishActivity(draft);if(!same&&JSON.stringify(ST.opened)!==JSON.stringify(op)){ST.opened=op;save();render();}/* another box was open by then */if(typed!=null)keepDraft(id,{txt:typed});/* written while it was sending */toast("Submitted. Your TA will review it.");}
      else if((SRV.grades=(await call("GET","/me/grades"))?.subs||SRV.grades)&&isReleased(id)){render();}
      else{sv.disabled=false;sv.textContent="Retry submission";(sv.closest(".row")||sv).insertAdjacentHTML("afterend",'<p class="small bad" id="subErr" role="alert"><b>Not submitted.</b> Your draft is saved on this device. '+(ACCOUNT.stopped?"Sign in again, then retry.":"Check your connection and retry.")+'</p>');}
      return;
    }
    const page=t.closest("[data-rpage]");
    if(page){stop();rosterPage+=Number(page.dataset.rpage);render();$("#rosterterm").focus();return;}
    if(t.closest("[data-rclear]")){stop();rosterQuery="";rosterPage=0;render();$("#rosterterm").focus();return;}
    const rtb=t.closest("[data-rtab]");if(rtb){stop();ST.rtab=rtb.dataset.rtab;render();const b=document.querySelector(`[data-rtab="${ST.rtab}"]`);if(b)b.focus();return;}
    if(t.closest("[data-qretry]")){stop();QS.key=null;QS.failed=false;ST.queue.forEach(q=>{q._failed=false;});render();return;}
    if(t.closest("[data-srefresh]")){stop();refreshSnap();return;}
    const so=t.closest("[data-signoff]");if(so){stop();const id=so.dataset.signoff,q0=ST.queue.find(x=>x.id===id)||((SRV.snapshot&&SRV.snapshot.waiting)||[]).find(x=>x.id===id);const r=await post(`/subs/${encodeURIComponent(id)}/signoff`,{rev:q0?q0.rev:undefined});if(!r){refreshSnap(true);return;}
      const q=ST.queue.find(x=>x.id===id);if(q)q.status="released";bumpStats("faculty","released",{id});QS.key=null;toast("Signed off and released");render();return;}
    const ad=t.closest("[data-appdone2]");if(ad){stop();const id=ad.dataset.appdone2;const r=await post(`/subs/${encodeURIComponent(id)}/appeal-done`);if(r){const S=SRV.snapshot;const s=(S.appeals||S.subs||[]).find(x=>x.id===id);if(s&&s.appeal)s.appeal.done=true;if(S.appeals){S.appeals=S.appeals.filter(x=>x.id!==id);if(S.subStats&&S.subStats.appeals)S.subStats.appeals--;}QS.key=null;toast("Marked reviewed");render();}return;}
    if(t.closest("[data-qfilters]")){stop();QS.open=!QS.open;render();const b=document.querySelector("[data-qfilters]");if(b)b.focus();return;}
    const qc=t.closest("[data-qclear]");if(qc){stop();const f=qFilters(),k=qc.dataset.qclear;f[k]="all";if(k==="status")f.todo=false;save();render();const b=document.querySelector("[data-qfilters]");if(b)b.focus();return;}
    const qp=t.closest("[data-qpage]");if(qp){stop();const D=QS.data;if(!D)return;const dir=qp.dataset.qpage,c=dir==="next"?D.nextCursor:D.prevCursor;if(c==null)return;QS.cursor=+c;QS.pendingFocus=dir;render();return;}
    const ap=t.closest("[data-appeal2]");if(ap){stop();const g0=(SRV.grades||[]).find(x=>x.key===ap.dataset.appeal2);const note=await askDialog({title:"Ask for a full review",body:`${esc(g0?"Week "+g0.week+": "+(/-lab$/.test(g0.key)?"Discount Desk lab memo":g0.title||(LV(g0.week)||{acts:[[],[],[0,0,"your submission"]]}).acts[2][2]):"This assignment")} goes back to your instructor for a second look. There's no penalty for asking.`,label:"What should your instructor look at?",optional:true,ok:"Send review request"});if(note==null)return;const r=await post(`/me/submissions/${encodeURIComponent(ap.dataset.appeal2)}/appeal`,{note});if(r){const g=(SRV.grades||[]).find(x=>x.key===ap.dataset.appeal2);if(g)g.appeal={at:new Date().toISOString(),done:false};toast("Sent for a full review. No penalty.");render();}return;}
    if(t.closest("[data-rcopy]")){stop();const v=$("#rinvite").value;try{await navigator.clipboard.writeText(v);toast("Invite message copied");}catch(_){$("#rinvite").select();toast("Press Ctrl+C to copy");}return;}
    const cv=t.closest("[data-copyval]");if(cv){stop();const inp=cv.closest(".panel").querySelector("input");try{await navigator.clipboard.writeText(inp.value);toast("Copied");}catch(_){inp.select();}return;}
    const rs=t.closest("[data-rset]");if(rs){stop();const set=JSON.parse(rs.dataset.rset);if(set.newCode&&!await confirmDialog({title:"Make a new class code?",body:"The old code stops working. Post the new invite where you posted the old one.",ok:"Make a new code"}))return;const r=await post("/class/settings",set);if(r){SRV.snapshot.class=r.class;SRV.class=r.class;render();toast("Saved");}return;}
    if(t.closest("[data-rsave]")){stop();const le=$("#rlimit");const lim=le?parseInt(le.value,10):NaN;const sc=$("#rsecs");const r=await post("/class/settings",{aiDailyLimit:Number.isFinite(lim)?lim:undefined,termStart:$("#rstart").value,breakStart:$("#rbreak")?$("#rbreak").value:undefined,sections:sc?sc.value:undefined});if(r){SRV.snapshot.class=r.class;SRV.class=r.class;toast("Saved. New dates take effect on reload.");render();}return;}
    const rr=t.closest("[data-rreset]");if(rr){stop();const s=SRV.snapshot.students.find(x=>x.id===rr.dataset.rreset);const target=(rr.closest("section")&&rr.closest("section").querySelector("#rout2,#rout"))||$("#rout");const r=await post(`/students/${encodeURIComponent(rr.dataset.rreset)}/reset-link`);if(!r)return;
      if(SRV.snapshot.resets)SRV.snapshot.resets=SRV.snapshot.resets.filter(x=>x.userId!==rr.dataset.rreset);
      if(target.id==="rout2"){const cell=rr.parentNode;rr.remove();cell.insertAdjacentHTML("beforeend",'<span class="small soft">Link created</span>');}
      showLink(target,r.link,`Password reset link for ${s?s.name:"this student"} (48 hours)`);return;}
    const ra=t.closest("[data-ractive]");if(ra){stop();const x=JSON.parse(ra.dataset.ractive);const s=SRV.snapshot.students.concat(SRV.snapshot.staff||[]).find(y=>y.id===x.id);if(!x.active&&!await confirmDialog({title:`Turn off ${s?s.name:"this account"}?`,body:"They won't be able to sign in. Their work is kept.",ok:"Turn off"}))return;const r=await post(`/students/${encodeURIComponent(x.id)}/active`,{active:x.active});if(r){refreshSnap(true);}return;}
    if(t.closest("[data-rta]")){stop();const all=!!($("#rtaall")||{}).checked,sections=[...document.querySelectorAll("[data-rtasec]")].filter(x=>x.checked).map(x=>x.value);
      if(!all&&!sections.length){toast("Choose the TA's sections, or All sections.");return;}
      const r=await post("/class/ta-invite",{all,sections});if(r){showLink($("#rtaout"),r.link,"TA invite link (7 days)");loadTaInvites();}return;}
    if(t.closest("[data-rtarevoke]")){stop();const r=await post("/class/ta-invites/revoke",{id:t.closest("[data-rtarevoke]").dataset.rtarevoke});if(r){toast("Invite canceled");loadTaInvites();}return;}
  },true);

  /* ---- AI key: everyone brings their own key, from the provider they choose ---- */
  PERSONAS[ROLE].nav.push(["aikey","Account","settings"]);VIEWS.add("aikey");TITLES.aikey="Account";
  let keyProv=null, checkingAI=false;
  try{keyProv=sessionStorage.getItem("cai-ai-form")||null;sessionStorage.removeItem("cai-ai-form");}catch(e){}
  /* The server reads this cookie to let the page call a custom AI address. It holds the address only, never the key. */
  const HOST_COOKIE="cai_ai_host",customHost=b=>{try{return b?new URL(b).origin:"";}catch(e){return "";}};
  const HOST_AT_LOAD=decodeURIComponent((document.cookie.split(/;\s*/).find(c=>c.startsWith(HOST_COOKIE+"="))||"").slice(HOST_COOKIE.length+1));
  function syncHost(){const h=SOURCE==="student"?customHost(getEndpoint()):"";document.cookie=HOST_COOKIE+"="+encodeURIComponent(h)+"; path=/; samesite=strict; max-age="+(h?31536000:0)+(location.protocol==="https:"?"; secure":"");return h;}
  /* an address saved before this page rule, or on another account, needs one reload */
  if(syncHost()!==HOST_AT_LOAD&&SOURCE==="student"&&getProvider()==="custom"&&getEndpoint())try{if(!sessionStorage.getItem("cai-host-reload")){sessionStorage.setItem("cai-host-reload","1");location.reload();}}catch(e){}
  const inputCss="width:100%;font:inherit;padding:9px 11px;border:1px solid var(--field);border-radius:8px;background:var(--sheet);color:inherit";
  /* where this class's AI comes from, when personal keys aren't used */
  const vNoKey=()=>`<div class="page"><h2>Account</h2><section class="card"><h3>AI in this class</h3><p class="small">${SOURCE==="usf"?(AI.provider?"The tutor and AI tools use the course's own AI. You don't need a key.":"The course AI isn't available right now. The readings, search and practice sets work without it."):"This class doesn't use an AI model. The tutor finds the reading that covers your question and gives a hint."}</p>${SOURCE==="usf"?'<p class="small soft">Use it for course questions only. Leave out names, grades and private details.</p>':""}</section></div>`;
  const vNotice=()=>`<div class="note" id="keynotice"><p><b>Before you use a key</b></p><ul class="small"><li>The AI company sees what you type. Your messages go from this browser straight to them, not through the course.</li><li>Don't type names, grades or private information.</li><li>Some free plans may use what you type to improve their products, and some need you to be 18 or older. Check the plan's terms.</li><li>You never need a key to finish this course.</li></ul><label class="small" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="gaccept" ${keyNoticeOK()?"checked":""}> I read this and want to use my own key</label></div>`;
  function vAIKey(){if(SOURCE!=="student")return vNoKey();const p=keyProv||getProvider(),P=PROVIDERS[p],has=!!getKey(p),configured=has||p==="custom"&&!!getEndpoint();
    return `<div class="page"><h2>Account</h2><p class="soft lede">${ROLE==="student"?"Connecting an AI is optional. No credit depends on it.":"Connecting an AI is optional. It runs the tutor and practice tools for you. It is never used on student work."}</p>
    <section class="card"><div class="hd"><h3>AI model: ${AI.provider==="byok"?"connected to "+esc(PROVIDERS[AI.vendor].short):AI.provider==="server"?"using Course AI":"not connected"}</h3>${AI.provider==="byok"?`<span class="pill g">${esc(AI.model)}</span>`:""}</div>
      ${vNotice()}
      <label for="gprov"><b>Provider</b></label>
      <select id="gprov" style="${inputCss}">${Object.entries(PROVIDERS).map(([k,v])=>`<option value="${k}" ${k===p?"selected":""}>${esc(v.name)}</option>`).join("")}</select>
      ${p==="custom"?`<label for="gbase"><b>API base URL</b></label>
        <input type="url" id="gbase" style="${inputCss}" value="${esc(getEndpoint())}" placeholder="http://localhost:11434/v1" aria-describedby="gbasehelp">
        <p id="gbasehelp" class="small">Use a trusted endpoint that supports Chat Completions and permits requests from this site. Your key and AI requests go directly to this address.</p>`:
        `<p class="small">Create a key at <a href="${P.keyUrl}" target="_blank" rel="noopener">${esc(P.site)}</a>. Check your provider's pricing and usage limits.</p>`}
      <label for="gkey"><b>API key${p==="custom"?" (if required)":""}</b></label>
      <input type="password" id="gkey" autocomplete="off" spellcheck="false" placeholder="${has?"Key saved. Paste a new key to replace it.":"Paste your key"}" style="${inputCss}">
      <label class="small" style="display:flex;gap:8px;align-items:center;margin:8px 0"><input type="checkbox" id="gremember" ${keyRemembered(p)?"checked":""}> Remember this key on this device (only on your own computer, never a lab PC)</label>
      <label for="gmodel"><b>Model ID</b></label>
      <input id="gmodel" list="gmodels" style="${inputCss}" value="${esc(getModelPref(p))}" autocomplete="off" spellcheck="false" placeholder="Paste an exact model ID" aria-describedby="gmodelhelp">
      <datalist id="gmodels"></datalist>
      <p class="small" id="gmodelhelp">Enter a model ID or load the available ones. Blank uses a suggested model.</p>
      <div class="row"><button class="btn sm" data-kset>Save and test</button><button class="btn sm alt" data-klist>Load models</button>${configured?`<button class="btn sm alt" data-kdel>Remove connection</button>`:""}</div>
      <p class="small" id="kmsg" role="status"></p></section>
    <details class="card"><summary><b>About AI models, keys and cost</b></summary><p class="small">The test sends a short sample prompt. It may count toward your provider usage. Studio activities use text replies, and some need valid JSON. Check the output before relying on it, and keep private information and API keys out of prompts.</p><ul class="small">
      <li><b>Free options.</b> Google Gemini and Groq have free tiers with no credit card. OpenRouter has free models too. OpenAI, Claude and Grok usually need credit on the account.</li>
      <li><b>A chat subscription is not an API key.</b> ChatGPT Plus, Claude Pro and SuperGrok are for their own apps. API keys are made and billed separately on the provider's developer site.</li>
      <li><b>Limits.</b> Each provider caps how many requests a key can make. If you hit the cap, AI features pause; everything else keeps working.</li>
      <li><b>Privacy.</b> Free tiers may use what you send to improve the provider's products. Don't paste personal or sensitive information into AI tools.</li>
      <li><b>Keep it secret.</b> Anyone with your key can use your quota or credit. Never post or submit the whole key. <button class="link small" onclick="openReading('r-3a')">Read 4.1 on API keys</button></li></ul></details></div>`;}
  function readConnection(){
    const provider=$("#gprov").value;
    if(!$("#gaccept").checked)throw {message:"Read the note above and tick the box first."};
    setKeyNotice(true);
    const base=provider==="custom"?cleanEndpoint($("#gbase").value):providerBase(provider);
    // A saved key belongs to its original endpoint.
    const saved=provider==="custom"&&base!==getEndpoint()?"":getKey(provider);
    const key=$("#gkey").value.trim()||saved;
    if(!key&&provider!=="custom")throw {message:"Paste an API key for this provider."};
    if(/\s/.test(key))throw {message:"Paste the key without spaces or line breaks."};
    return {provider,base,key,model:cleanModel(provider,$("#gmodel").value),remember:$("#gremember").checked};
  }
  async function configureAI(discover){
    if(checkingAI)return;
    const msg=$("#kmsg"),controls=[...document.querySelectorAll("#gprov,#gbase,#gkey,#gremember,#gmodel,[data-kset],[data-klist],[data-kdel]")];
    checkingAI=true;
    controls.forEach(control=>control.disabled=true);
    try{
      const connection=readConnection(),p=connection.provider;
      /* This page may only call addresses the server listed when it loaded, so a new custom one needs a reload. */
      if(p==="custom"&&customHost(connection.base)!==HOST_AT_LOAD){
        if(/^http:\/\/\[/.test(connection.base))throw {message:"Use http://localhost or http://127.0.0.1 for an AI on this computer."};
        setEndpoint(connection.base);setKey(connection.key,connection.remember,p);setModelPref(connection.model,p);
        msg.textContent="Reloading so this page may call "+customHost(connection.base)+". Then press Save and test again.";
        sessionStorage.setItem("cai-ai-form","custom");syncHost();await push();location.reload();return;
      }
      if(discover||!connection.model){
        msg.textContent="Loading models…";
        const names=await listModels(p,connection.key,connection.base);
        if(!names.length)throw {message:"The provider returned no suggestions. Enter your model ID directly."};
        if(!msg.isConnected)return;
        $("#gmodels").replaceChildren(...names.map(model=>new Option(model,model)));
        connection.model=connection.model||pickModel(p,names);
        $("#gmodel").value=connection.model;
        if(discover){msg.textContent=names.length+" models loaded. Choose one or enter an exact model ID.";return;}
      }
      msg.textContent="Testing "+connection.model+"…";
      await byokChat("Reply with exactly: ready",{},connection);
      if(!msg.isConnected)return;
      if(p==="custom")setEndpoint(connection.base);
      setKey(connection.key,connection.remember,p);
      setModelPref(connection.model,p);
      setProvider(p);
      await reconnectAI();
      const status=$("#kmsg");if(status)status.textContent="Connected to "+connection.model+".";
    }catch(err){msg.textContent=err?.message||"The connection test failed.";}
    finally{checkingAI=false;controls.forEach(control=>control.disabled=false);}
  }
  /* AI setup is offered inside the tools that use it, not in the page header */
  const NO_AI={student:'Works without AI. <button class="link small" data-v="aikey">Connect a model</button> for live answers.',usf:"The course AI isn't available right now. This page works without it.",off:"This page works without AI."};
  const aiLine=h=>h.replace(/(<h2[^>]*>[\s\S]*?<\/h2>)/,(m,a)=>a+(AI.provider?"":`<p class="small ux-ailine">${NO_AI[SOURCE]}</p>`)+(ROLE==="student"?'<p class="tiny soft" data-aikeep>The course does not save what you type to the AI here or what it answers. This browser keeps them until you sign out, so copy anything you want to keep.</p>':""));
  {const a=vPrompt,b=vBuild,c=vRole;vPrompt=function(){return aiLine(a());};vBuild=function(){return aiLine(b());};vRole=function(){return aiLine(c());};}
  LS.openAI=()=>go("aikey");
  /* pages drawn by this file return before the shared title code, so it runs once more here */
  {const _rT=render;render=function(){_rT();if(ST.persona&&typeof uxTitles==="function")uxTitles();};}
  document.addEventListener("click",async e=>{const t=e.target;
    const action=t.closest("[data-kset],[data-klist],[data-kdel]");
    if(!action)return;
    e.preventDefault();e.stopImmediatePropagation();
    if(!action.hasAttribute("data-kdel")){await configureAI(action.hasAttribute("data-klist"));return;}
    const p=keyProv||getProvider();
    setKey("",false,p);setModelPref("",p);
    if(p==="custom"){setEndpoint("");syncHost();}
    if(p===getProvider()){
      const other=Object.keys(PROVIDERS).find(k=>k!==p&&(getKey(k)||k==="custom"&&getEndpoint())&&getModelPref(k));
      if(other){setProvider(other);keyProv=other;}
    }
    await reconnectAI();
    toast("Connection removed");
  },true);
  /* A key from another provider switches the form to that provider. A custom endpoint can use any key style. */
  document.addEventListener("input",e=>{if(e.target.id!=="gkey")return;const v=e.target.value,g=guessProvider(v),p=$("#gprov").value;
    if(!g||g===p||p==="custom")return;const rem=$("#gremember").checked;keyProv=g;render();$("#gkey").value=v;$("#gremember").checked=rem;$("#gkey").focus();
    toast("That's a "+PROVIDERS[g].short+" key, so I switched the provider.");});
  document.addEventListener("change",e=>{if(e.target.id==="gprov"){keyProv=e.target.value;render();$("#gprov")?.focus();}});

  /* ---- sections in the grading queue: each TA starts on their own sections ---- */
  function syncQueueFilters(){const C=SRV.class||{};const secs=C.sections||["001"];Q_SECTIONS.length=0;Q_SECTIONS.push(...secs);
    const tas=((SRV.snapshot&&SRV.snapshot.staff)||[]).filter(s=>s.role==="ta"&&!s.disabled);
    for(const k of Object.keys(Q_TAS))delete Q_TAS[k];tas.forEach(t=>{Q_TAS[t.name]=t.name;});
    if(!ST.qf){ST.qf={sec:"all",ta:"all",sort:"conf",q:"",todo:true,status:"todo",week:"all"};}}
  qSection=s=>s.section||"–";
  qTA=s=>{const t=((SRV.snapshot&&SRV.snapshot.staff)||[]).filter(x=>x.role==="ta"&&(x.groupIds?x.groupIds.includes(s.groupId):x.allSections||(x.sections||[]).includes(s.section))).map(x=>x.name);return t.join(", ")||"Unassigned";};
  // With the paged queue the server has already filtered and sorted this page.
  qList=function(){if(QS.data)return ST.queue.slice();const f=(ST.qf=ST.qf||{sec:"all",ta:"all",sort:"conf",q:"",todo:false});const staffAll=(SRV.snapshot&&SRV.snapshot.staff)||[];
    const taRow=staffAll.find(x=>x.name===f.ta);const taSecs=f.ta==="all"||(taRow&&taRow.allSections)?null:((taRow||{}).sections||[]);
    let l=ST.queue.filter(s=>(f.sec==="all"||s.section===f.sec)&&(!taSecs||taSecs.includes(s.section))&&(!f.todo||s.status==="ai_suggested"));
    const by={conf:(a,b)=>qMinConf(a)-qMinConf(b),name:(a,b)=>a.name.localeCompare(b.name),date:(a,b)=>String(a.submittedIso).localeCompare(String(b.submittedIso))}[f.sort]||(()=>0);return l.slice().sort(by);};

  /* ---- account page: AI key + password + your data ---- */
  PERSONAS[ROLE].nav=PERSONAS[ROLE].nav.map(n=>n[0]==="aikey"?["aikey","Account","settings"]:n);TITLES.aikey="Account";
  if(ROLE==="faculty")PERSONAS.faculty.nav=PERSONAS.faculty.nav.filter(n=>n[0]!=="settings");
  PERSONAS[ROLE].nav.push(["help","Help","info"]);VIEWS.add("help");TITLES.help="Help";
  /* ---- study pods (4-person micro-teams: WIP screenshot sanity check + Ping Pod troubleshooting) ---- */
  if(PODS){PERSONAS[ROLE].nav.splice(Math.min(3,PERSONAS[ROLE].nav.length),0,["discuss","Study Pod","discuss"]);VIEWS.add("discuss");}
  else if(typeof NOTE_KINDS!=="undefined"){const i=NOTE_KINDS.findIndex(k=>k[0]==="replies");if(i>=0)NOTE_KINDS.splice(i,1);}
  TITLES.discuss="Study Pod";
  const DS={w:NOW,data:null,loading:false,open:null,at:0,mode:"checkin",ss:null,pingDraft:"",pingTool:"Lab / Build",pingSs:null};
  function loadDiscuss(){if(DS.loading)return;const first=!DS.data;DS.loading=true;DS.failed=false;call("GET",(ROLE==="student"?"/me/discuss/":"/class/discuss/")+DS.w).then(r=>{DS.loading=false;DS.failed=!r;DS.data=r;DS.at=Date.now();if(r&&typeof r.podXp==="number")SRV.podXp=r.podXp;if(ST.view==="discuss")(first?render:bgRender)();});}
  const wc=t=>(String(t).trim().match(/\S+/g)||[]).length;
  const when=ts=>new Date(ts).toLocaleString([], {month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
  function compressScreenshot(file){return new Promise((res,rej)=>{if(!file)return res(null);if(!file.type.startsWith("image/"))return rej("Choose a PNG, JPEG, or WebP screenshot.");const img=new Image(),url=URL.createObjectURL(file);img.onload=()=>{URL.revokeObjectURL(url);const maxW=900,scale=Math.min(1,maxW/img.width),c=document.createElement("canvas");c.width=Math.round(img.width*scale);c.height=Math.round(img.height*scale);c.getContext("2d").drawImage(img,0,0,c.width,c.height);let data=c.toDataURL("image/jpeg",0.76);if(data.length>235000)data=c.toDataURL("image/jpeg",0.55);if(data.length>235000)return rej("Screenshot is still too large after compression. Crop it smaller.");res(data);};img.onerror=()=>{URL.revokeObjectURL(url);rej("Could not read that image.");};img.src=url;});}
  const VERIFY_TAGS=["Looks solid","Check labels/fields","Same issue here"];
  function postHTML(p,replies,canReply,staffView){
    const isPing=p.kind==="ping";
    const ageHrs=(Date.now()-Date.parse(p.ts))/3600000;
    const badge=isPing?`<span class="pill ${p.status==="solved"?"g":p.status==="escalated"?"r":""}">${esc(p.tool||"Help")} · ${esc(p.status||"open")}</span>`:`<span class="pill">Draft</span>`;
    const tagRow=!isPing&&!staffView&&!p.mine?`<div class="row" style="margin-top:8px;flex-wrap:wrap;gap:6px">${VERIFY_TAGS.map(tg=>{const active=(p.tags||[]).some(x=>x.tag===tg&&x.userId===U.id);const cnt=(p.tags||[]).filter(x=>x.tag===tg).length;return `<button class="btn sm ${active?"":"alt"}" data-dtag="${p.id}|${esc(tg)}">${esc(tg)}${cnt?` (${cnt})`:""}</button>`;}).join("")}</div>`:"";
    const tagSummary=(!isPing&&((p.tags||[]).length||p.hiddenTags)&&(p.mine||staffView))?`<div class="tiny soft" style="margin-top:6px">Pod feedback: ${(p.tags||[]).map(x=>`${esc(x.name)}: ${esc(x.tag)}`).join(" · ")}${p.hiddenTags?` · ${p.hiddenTags} from other groups`:""}</div>`:"";
    const pingControls=isPing&&p.mine&&!staffView&&p.status!=="solved"?`<div class="row" style="margin-top:8px;flex-wrap:wrap;gap:6px"><button class="btn sm alt" data-dstatus="${p.id}|solve|">Mark solved</button>${p.status!=="open"?'<span class="tiny soft">Sent to your TA</span>':ageHrs>=24?`<button class="btn sm alt" data-dstatus="${p.id}|escalate|">Send to TA</button>`:`<span class="tiny soft">You can send this to your TA after 24 hours</span>`}</div>`:"";
    return `<article class="dpost"><div class="dwho"><span class="av">${esc(p.name.split(/\s+/).map(x=>x[0]).join("").slice(0,2))}</span><b>${esc(p.mine?"You":p.name)}</b>${badge}<span class="tiny soft">${when(p.ts)}</span>${staffView?`<button class="link tiny" data-dremove="${p.id}">Remove</button>`:""}</div>
      <p>${esc(p.text)}</p>
      ${(()=>{const src=p.screenshot||(DS.shots&&DS.shots[p.id]);return src?`<div style="margin:8px 0"><img src="${esc(src)}" alt="Work-in-progress screenshot from ${esc(p.name)}" style="max-width:100%;max-height:320px;border-radius:8px;border:1px solid var(--line)"></div>`:p.hasScreenshot?`<button class="btn sm alt" data-dshot="${esc(p.id)}">Show screenshot</button>`:"";})()}
      ${tagRow}${tagSummary}${pingControls}
      ${replies.map(r=>`<div class="dreply"><div class="dwho"><b>${esc(r.mine?"You":r.name)}</b><span class="tiny soft">${when(r.ts)}</span>${isPing&&p.mine&&!staffView&&p.status!=="solved"&&!r.mine?`<button class="btn sm" data-dstatus="${p.id}|solve|${esc(r.id)}" aria-label="${esc(r.name)}'s reply solved it (+10 XP for them)">This solved it</button>`:""}${staffView?`<button class="link tiny" data-dremove="${r.id}">Remove</button>`:""}</div><p>${esc(r.text)}</p></div>`).join("")}
      ${canReply?(DS.open===p.id?`<div class="dreply"><textarea id="dr-${p.id}" aria-label="Your reply to ${esc(p.name)}" placeholder="${isPing?"Share the fix, formula, or setting to check (5+ words).":"Build on their idea or check their screenshot (15+ words)."}"></textarea><div class="row"><button class="btn sm" data-dsend="${p.id}">Post reply${isPing?" (+15 Helper XP)":""}</button><button class="link small" data-dreply="">Cancel</button></div></div>`:`<button class="btn sm alt" data-dreply="${p.id}">${isPing?"Help podmate (+15 XP)":"Reply"}</button>`):""}</article>`;}
  function vDiscuss(){const d=DS.data&&DS.data.week===DS.w?DS.data:null;if(!d&&DS.failed)return `<div class="page"><h2>Study Pod</h2><section class="card" role="alert"><p><b>Your pod didn't load.</b> Check your connection, then try again.</p><button class="btn sm" data-dretry>Try again</button></section></div>`;if(!d||Date.now()-DS.at>60000)loadDiscuss();
    if(!d)return `<div class="page"><h2>Study Pod</h2><p class="soft" role="status">Loading week ${DS.w}…</p></div>`;
    const pick=`<label class="small">Week <select id="dweek">${LESSONS.map(l=>`<option value="${l.w}" ${l.w===DS.w?"selected":""}>${l.w}: ${esc(l.t)}${l.w===NOW?" (Current)":""}</option>`).join("")}</select></label>`;
    let h=`<div class="page"><h2>Study Pod</h2><p class="soft lede">${ROLE==="student"?"Share a draft with your podmates before you submit, or ask them when you're stuck.":"Groups of four in each section share drafts before submitting and help each other when stuck."}</p>${pick}`;
    const rosterLine=ROLE==="student"&&d.podMembers?` · Members: ${d.podMembers.map(m=>esc(m.name)).join(", ")}`:"";
    h+=`<p class="dmeta"><b>Week ${DS.w}</b>${ROLE==="student"?` · Pod: <b>${esc(d.group)}</b> (${d.checkinCount||0}/4 checked in · ${d.xpUnlocked?"<b>+25 Pod XP unlocked!</b>":"3/4 needed for +25 Pod XP"})${rosterLine}`:""}</p><blockquote class="dprompt">${dotSVG("happy")}<span>${esc(d.prompt)}</span></blockquote>`;
    if(ROLE==="student"){
      const steps=[["Share a draft",d.posted],["Reply to a podmate",d.replies>=1],["3 podmates have shared (+25 Pod XP)",d.xpUnlocked]];
      h+=`<ol class="dsteps">${steps.map(([t,ok])=>`<li class="${ok?"ok":""}">${ok?"✓ ":""}${t}</li>`).join("")}</ol>`;
      h+=`<div class="row" style="margin:10px 0;gap:8px"><button class="btn sm ${DS.mode==="checkin"?"":"alt"}" data-dmode="checkin">Share a draft</button><button class="btn sm ${DS.mode==="ping"?"":"alt"}" data-dmode="ping">Ask your pod</button></div>`;
      if(DS.mode==="ping"){
        h+=`<section class="card"><h3>Ask your pod</h3><p class="small soft">Stuck on an error, a formula or a setup step? Describe it here. You can send it to your TA after 24 hours.</p>
          <div style="display:grid;gap:8px"><label class="small">Topic <select id="dpingtool"><option value="Lab / Build">Lab / Build</option><option value="Formula / Logic">Formula / Logic</option><option value="Setup / Data">Setup / Data</option><option value="Other">Other</option></select></label>
          <textarea id="dpingtext" rows="4" placeholder="Paste the error message or describe what isn't working (8+ words).">${esc(DS.pingDraft||"")}</textarea>
          <label class="small">Optional screenshot <input type="file" id="dpingfile" accept="image/png,image/jpeg,image/webp"></label>
          ${DS.pingSs?`<img src="${esc(DS.pingSs)}" alt="Your screenshot preview" style="max-width:260px;border-radius:8px;border:1px solid var(--line)">`:""}
          <div class="row"><button class="btn" data-dpingsend>Send to pod</button></div></div></section>`;
      } else if(!d.posted){
        h+=`<section class="card"><h3>Share a draft</h3><p class="small soft">Your podmates' drafts open once you share yours.</p>
          <label class="small" style="display:block;margin-bottom:8px"><b>1. One screenshot of your work so far</b> <span class="soft">(PNG, JPEG or WebP)</span><br><input type="file" id="dssfile" accept="image/png,image/jpeg,image/webp" style="margin-top:4px"></label>
          ${DS.ss?`<div style="margin:8px 0"><img src="${esc(DS.ss)}" alt="Your compressed screenshot preview" style="max-width:300px;border-radius:8px;border:1px solid var(--line)"></div>`:""}
          <label class="small" style="display:block"><b>2. Your answer to the question above</b> <span class="soft">(40 words or more, in your own words, no AI)</span></label>
          <textarea id="dtext" rows="5" aria-label="Your answer">${esc(DS.draft||"")}</textarea>
          <div class="row"><button class="btn" data-dpost>Share with pod</button><span class="small soft" id="dwc">${wc(DS.draft||"")} words</span></div></section>`;
      }
      const tops=d.posts.filter(p=>!p.replyTo),rep=id=>d.posts.filter(p=>p.replyTo===id);
      if(d.posted||tops.some(p=>p.kind==="ping")){
        h+=`<section class="card"><h3>Pod posts (${d.checkinCount||0}/4 checked in)</h3>${tops.length?"":emptyHTML("No posts yet.")}<div class="dlist">${tops.map(p=>postHTML(p,rep(p.id),!p.mine,false)).join("")}</div></section>`;
      }
      return h+"</div>";
    }
    if(ROLE==="faculty")h+=`<details class="small"><summary><b>Change this week's question</b></summary><textarea id="dpr" rows="3" maxlength="600" style="margin-top:8px">${esc(d.prompt)}</textarea><div class="row"><button class="btn sm" data-dprompt>Save question</button><span class="tiny soft">Empty and save to go back to the default question.</span></div></details>`;
    if((d.escalated||[]).length){
      h+=`<section class="card"><h3>Pod questions still open (${d.escalated.length})</h3><p class="small soft">Unresolved after 24 hours in a Study Pod.</p><div class="dlist">${d.escalated.map(p=>postHTML(p,[],false,true)).join("")}</div></section>`;
    }
    const ppl=d.people.slice().sort((a,b)=>a.group.localeCompare(b.group)||a.name.localeCompare(b.name));const done=ppl.filter(p=>p.ssPosted&&p.replies>=1).length;
    h+=`<section class="card"><h3>Who took part</h3>${ppl.length?`<p class="small"><b>${done}</b> of ${ppl.length} shared a draft with a screenshot and replied.</p><div class="tw"><table class="t"><tr><th>Student</th><th>Pod</th><th>Screenshot</th><th>Replies</th></tr>${ppl.map(p=>`<tr><td>${esc(p.name)}</td><td>${esc(p.group)}</td><td>${p.ssPosted?"✓":"–"}</td><td>${p.replies}</td></tr>`).join("")}</table></div>`:emptyHTML("No pod activity this week yet.")}</section>`;
    const G=Object.entries(d.groups).sort((a,b)=>a[0].localeCompare(b[0]));
    h+=G.length?`<section class="card"><h3>Pods</h3>${G.map(([g,ps])=>{const tops=ps.filter(p=>!p.replyTo);return `<details><summary><b>Pod ${esc(g)}</b> <span class="small soft">${tops.length} posts, ${ps.length-tops.length} replies</span></summary><div class="dlist">${tops.map(p=>postHTML(p,ps.filter(r=>r.replyTo===p.id),false,true)).join("")}</div></details>`;}).join("")}</section>`:"";
    return h+"</div>";}
  const _rDisc=render;render=function(){if(ST.persona&&ST.view==="discuss"){$("#side").innerHTML=sideNav();$("#bar").innerHTML=topBar("Study Pod");showPane("view");$("#view").innerHTML=vDiscuss();bindView();uxTitles();return;}_rDisc();};
  document.addEventListener("input",e=>{
    if(e.target.id==="dtext"){DS.draft=e.target.value;const c=$("#dwc");if(c)c.textContent=wc(DS.draft)+" words";}
    if(e.target.id==="dpingtext"){DS.pingDraft=e.target.value;}
  });
  document.addEventListener("change",async e=>{
    if(e.target.id==="dweek"){DS.w=+e.target.value;DS.data=null;DS.failed=false;DS.open=null;render();return;}
    if(e.target.id==="dpingtool"){DS.pingTool=e.target.value;return;}
    if(e.target.id==="dssfile"){try{DS.ss=await compressScreenshot(e.target.files[0]);render();}catch(err){toast(String(err));}return;}
    if(e.target.id==="dpingfile"){try{DS.pingSs=await compressScreenshot(e.target.files[0]);render();}catch(err){toast(String(err));}return;}
  });
  document.addEventListener("click",async e=>{
    if(e.target.closest("[data-dretry]")){DS.failed=false;render();return;}
    const md=e.target.closest("[data-dmode]");if(md){DS.mode=md.dataset.dmode;render();return;}
    const sh=e.target.closest("[data-dshot]");if(sh){const id=sh.dataset.dshot;sh.disabled=true;sh.textContent="Loading…";const r=await call("GET","/class/discuss/shot/"+encodeURIComponent(id));if(r){(DS.shots=DS.shots||{})[id]=r.screenshot;/* in place, so the open pod stays open */const w=document.createElement("div");w.style.margin="8px 0";const img=document.createElement("img");img.src=r.screenshot;img.alt="Work-in-progress screenshot from "+((sh.closest(".dpost")||{}).querySelector?.(".dwho b")?.textContent||"a student");img.style.cssText="max-width:100%;max-height:320px;border-radius:8px;border:1px solid var(--line)";img.tabIndex=-1;w.appendChild(img);sh.replaceWith(w);img.focus();}else{sh.disabled=false;sh.textContent="Show screenshot";}return;}
    const rp=e.target.closest("[data-dreply]");if(rp){DS.open=rp.dataset.dreply||null;render();const t=DS.open&&$("#dr-"+DS.open);if(t)t.focus();return;}
    if(e.target.closest("[data-dpost]")){const t=($("#dtext")||{}).value||"";if(!DS.ss){toast("Attach a screenshot first.");return;}if(wc(t)<40){toast("Write at least 40 words first.");return;}const r=await post("/me/discuss/"+DS.w,{text:t,screenshot:DS.ss});if(r){DS.draft="";DS.ss=null;DS.data=null;toast("Draft shared. You can see your podmates' drafts now.");loadDiscuss();}return;}
    if(e.target.closest("[data-dpingsend]")){const t=($("#dpingtext")||{}).value||"";if(wc(t)<8){toast("Describe your issue in at least 8 words.");return;}const r=await post("/me/discuss/"+DS.w,{kind:"ping",tool:DS.pingTool,text:t,screenshot:DS.pingSs});if(r){DS.pingDraft="";DS.pingSs=null;DS.mode="checkin";DS.data=null;toast("Sent to your pod.");loadDiscuss();}return;}
    const tg=e.target.closest("[data-dtag]");if(tg){const [postId,tag]=tg.dataset.dtag.split("|");const r=await post("/me/discuss/"+DS.w+"/tag",{postId,tag});if(r){DS.data=null;toast("Tag saved");loadDiscuss();}return;}
    const st=e.target.closest("[data-dstatus]");if(st){const [postId,action,replyId]=st.dataset.dstatus.split("|");const r=await post("/me/discuss/"+DS.w+"/status",{postId,action,replyId});if(r){DS.data=null;toast(action==="solve"?"Marked solved!":"Sent to your TA.");loadDiscuss();}return;}
    const sd=e.target.closest("[data-dsend]");if(sd){const id=sd.dataset.dsend,t=($("#dr-"+id)||{}).value||"";if(wc(t)<5){toast("Write a longer reply first.");return;}const r=await post("/me/discuss/"+DS.w,{text:t,replyTo:id});if(r){DS.open=null;DS.data=null;toast("Reply posted.");loadDiscuss();}return;}
    const rm=e.target.closest("[data-dremove]");if(rm){if(!await confirmDialog({title:"Remove this post for everyone?",ok:"Remove post"}))return;const r=await post("/class/discuss/remove",{id:rm.dataset.dremove});if(r){DS.data=null;toast("Removed");loadDiscuss();}return;}
    if(e.target.closest("[data-dprompt]")){const r=await post("/class/discuss",{week:DS.w,prompt:($("#dpr")||{}).value||""});if(r){DS.data=null;toast("Question saved");loadDiscuss();}return;}
  });

  const _vk=vAIKey;vAIKey=()=>swap(_vk(),/<\/div>$/,`
    <section class="card"><h3>Profile, password and data</h3><p class="small">${esc(U.name)} · ${esc(U.email)}${U.section?" · Section "+esc(U.section):""}</p>
      <details><summary class="small"><b>Change password</b></summary><div style="display:grid;gap:8px;max-width:360px;margin-top:8px">
        <label class="small">Current password<input type="password" id="pwcur" autocomplete="current-password" style="width:100%"></label>
        <label class="small">New password (10+ characters)<input type="password" id="pwnew" autocomplete="new-password" style="width:100%"></label>
        <button class="btn sm" data-pwsave>Save new password</button><span class="small" id="pwmsg" role="status"></span></div></details>
      ${oldStuck?OLDNOTE:""}<div class="row" style="margin-top:10px"><a class="btn sm alt" href="/api/c/me/export" download>Download my data</a><a class="link small" href="/privacy" target="_blank">What is kept, and who sees it</a></div></section></div>`);

  /* ---- help for each role ---- */
  const HELP={student:[["Find this week","Home shows this week, its four steps (Read, Check, Apply, Reflect) and your next step. In the menu, This week also has the Schedule (all 14 weeks), and My progress has Grades & feedback."],["Study with AI, your way","Free study tools that guide instead of answering: ChatGPT's Study mode, Gemini's Guided Learning and Claude's learning mode. NotebookLM can turn a reading you upload into flashcards, a quiz or a podcast-style audio overview. Use them to learn, not to do graded work: each activity shows its AI rule, and \"AI OK, disclose it\" means you say how you used it. Never upload classmates' work or your API key."],["What works without AI","Everything that counts: readings, practice sets, reflections, submissions, grades and the Discount Desk lab. "+({student:"If you like, connect your own AI key on your Account page for the tutor's full answers. It's optional, and no credit depends on it.",usf:"The tutor's full answers use the course's own AI. You don't need a key.",off:"This class doesn't use an AI model. The tutor finds the reading that covers your question and gives a hint."})[SOURCE]],["Submitting","Your weekly assignment goes to your TA when you submit it. In the Discount Desk lab, press Submit to TA on the last step; it says Submitted to TA once your TA has it. You can send updates until a TA grades it."],["Grades","Grades & feedback shows scores once your TA releases them. Ask for a full review on any grade; no penalty."],["AI rules","The tutor gives hints, not answers. The course doesn't save what you type to an AI or what it answers. Your browser keeps them until you sign out. "+(PROMPTS_ON?"Whether your teaching team also gets a copy of your prompts is your choice, on your Account page. ":"Your instructor and TAs can't see them. ")+"The prompt checklist never counts toward your grade."],["Problems","Use Report a problem in the menu. Forgot your password? Use the link on the sign-in page."]],
    ta:[["Your queue","Grading queue opens on your sections, with the work still to review. Use Filters to sort it. "+(SRV.aiGrade?"Get an AI first pass if you like, check":"Check")+" every score, add feedback with the chips, then Approve & next. Your own AI key is never used on student work."],["Contact list","A new list every Monday when TA groups are on, with plain reasons. Copy a message, send it yourself in Canvas or by email, then record it. Keep notes short and factual."],["Routing","Low AI confidence, flags or a 2+ point gap send the work to the instructor. That's expected, not an error."],["Students",FEAT.groups?"My students lists your group. Problem reports from your students are under Support requests. Mark a report fixed when it is. Your instructor sends password reset links.":"My students lists your sections. Password resets and your students' problem reports are under Support requests: create a reset link and send it privately, and mark a report fixed when it is."],["Coaching",(PROMPTS_ON?"Prompt insights and Students to check on show":"Students to check on shows")+" who needs help. A flag is a reason to talk, never an automatic action."]],
    faculty:[["Set up","In Accounts & invitations, set your sections under Exports and settings. Under Invitations, add the Canvas roster and send each student their personal link (or open joining and copy the class code invite), then invite TAs and choose their sections. Close joining after week 2."],["Grading","Sign off on work routed to you in Grading calibration. Export grades (CSV), or the Canvas import file, from Accounts & invitations. Set AI rules, points, tries and tutor prompt limits for each activity in Course plan."],["TA contacts","Shows each group's weekly contact list in counts. Use it to balance the work, not to compare TAs."],["Data","Export class records (JSON) downloads class settings, account details, TA contact records, activity"+(PODS?", submissions and discussion posts":" and submissions")+". To restore the classroom after data loss, use a database backup. At the end of term, follow the End of term steps in the faculty guide."],["AI","Choose where the class's AI comes from in Class settings: each student's own key, the course's own AI, or none. No credit depends on it."],["Class settings","Class settings holds where work is graded, the AI choice, TA groups, goals and activities. Turn on TA groups only after the roster and the groups are set up."],["Testing","Problem reports from anyone land under Support requests in Accounts & invitations. Mark them fixed as you go."]]};
  function vHelp(){const h=HELP[ROLE]||HELP.student;return `<div class="page"><h2>Help</h2><p class="soft lede">The short version for ${ROLE==="faculty"?"faculty":ROLE==="ta"?"TAs":"students"}.</p>${h.map(([t,d])=>`<section class="card"><h3>${esc(t)}</h3><p class="small">${esc(d)}</p></section>`).join("")}<section class="card"><h3>Still stuck?</h3><button class="btn sm" data-report>Report a problem</button></section></div>`;}


  /* ---- participation points, and reading time ---- */
  const PR=()=>SRV.class.participation||{readMin:5,read:4,check:3,reflect:3};
  const perWeek=()=>{const P=PR();return P.read+P.check+P.reflect;};
  if(ROLE==="student"){
    SRV.part=null;
    async function loadPart(){SRV.partAt=Date.now();const r=await fetch("/api/c/me/participation",{headers:H}).then(x=>x.ok?x.json():null).catch(()=>null);if(r){SRV.part=r;if(ST.view==="home")bgRender();}}
    loadPart();setInterval(()=>{if(document.visibilityState==="visible")loadPart();},120000);
    /* reading time from the reader, at most every 15 seconds per reading */
    const rtq={};let tRt=null;
    LS.readTime=(rid,secs)=>{readProgress(rid,secs);const l=LESSONS.find(x=>x.acts[0][4].read===rid||(x.acts[0][4].more||[]).includes(rid));if(!l)return;rtq[rid]={verb:"read",object:"r-"+rid,week:l.w,score:Math.round(secs)};
      clearTimeout(tRt);tRt=setTimeout(()=>{const ev=Object.values(rtq);for(const k in rtq)delete rtq[k];if(ev.length)post("/me/events",{events:ev});},3000);};
    LS.promptsSaved=()=>PROMPTS_ON?U.promptConsent===true:"never";
    function partCard(){const p=SRV.part;if(!p)return "";const P=p.rules,wk=p.weeks[Math.min(NOW,p.weeks.length)-1]||{pts:0,readMin:0};
      const tick=(ok,t)=>`<li class="${ok?"ok":""}">${ok?"✓":"○"} ${t}</li>`;
      return `<section class="card"><div class="hd"><h3>Participation this week</h3><span class="pill g">${wk.pts} of ${p.perWeek}</span></div>
        <ul class="small plist" style="list-style:none;padding:0;margin:6px 0">${tick(wk.readMin>=P.readMin,`Reading: ${wk.readMin} of ${P.readMin} active minutes on this week's readings (up to ${P.read} points)`)}${tick(wk.checked,`Practice set finished (${P.check} points, right or wrong)`)}${tick(wk.reflected,`Reflection saved (${P.reflect} points)`)}</ul>
        <p class="small">Term so far: <b>${p.total}</b> of ${p.max} points.</p>
        <button class="link small" data-v="help">How points work</button></section>`;}
    const _vHomeP=vHome;vHome=()=>{if(Date.now()-(SRV.partAt||0)>30000)loadPart();return _vHomeP();};
    addSlot({view:"home",role:"student",after:".ux-two",html:partCard});
  }
  const POINTS_HELP=()=>{const P=PR();return [["How participation points work",`Each week is worth ${perWeek()} participation points. Reading: up to ${P.read} points for ${P.readMin} active minutes on that week's readings, counted pro rata. Practice set: ${P.check} points for finishing it, right or wrong. Reflection: ${P.reflect} points for saving it. The timer on each reading counts only while the page is open and you scrolled, moved or typed in the last minute, and it pauses otherwise.`],
    ["Points and XP","XP and levels are for fun and never count toward your grade. Participation points are what your instructor may use. Your points are yours: they are never ranked against anyone else's."],
    ["AI rules for each activity","Every activity shows what AI use is allowed: AI OK, AI tutor OK, AI OK but disclose it, or No AI. Some assignments limit how many tutor prompts you can use; the reader shows how many you have left."]];};
  const _vHelpP=vHelp;vHelp=()=>{const extra=POINTS_HELP().map(([t,d])=>`<section class="card"><h3>${esc(t)}</h3><p class="small">${esc(d)}</p></section>`).join("");return swap(_vHelpP(),/(<section class="card"><h3>Still stuck\?)/,extra+"$1");};
  CLS.wrapHelp=fn=>{const h=vHelp;vHelp=()=>fn(h());};

  /* ---- consent for saving AI prompts (students) ---- */
  if(ROLE==="student"){
    const _vkC=vAIKey;vAIKey=()=>swap(_vkC(),/<\/div>$/,!PROMPTS_ON?`<section class="card" id="privacy"><h3>Privacy: your AI prompts</h3><p class="small">The course doesn't save what you type to an AI or what it answers, and your instructor and TAs can't see them. This browser keeps them until you sign out. Prompts you save to your Prompt library are kept with your work.</p>${AI.provider?`<p class="small">${esc(aiGoes())}</p>`:""}</section></div>`:`<section class="card" id="privacy"><h3>Privacy: your AI prompts</h3>
      <fieldset class="pcset"><legend class="small"><b>Can your instructor and TAs see the prompts you write in the Studio?</b></legend>
      <label><input type="radio" name="pc" value="yes" data-pc="yes" ${U.promptConsent===true?"checked":""}> <b>Yes, save them for my teaching team</b><br><span class="small soft">They use them to coach the class and to grade assignments about prompting.</span></label>
      <label><input type="radio" name="pc" value="no" data-pc="no" ${U.promptConsent===true?"":"checked"}> <b>No, don't save them</b><br><span class="small soft">Prompts you saved before are deleted when you choose this.</span></label></fieldset>
      <p class="small">Now: <b>${U.promptConsent===true?"saved for your teaching team":"not saved"}</b>. The AI's answers are never saved for them. ${esc(aiGoes())} Use the tutor for course questions only.</p></section></div>`);
    document.addEventListener("click",async e=>{const b=e.target.closest("[data-pc]");if(!b)return;e.stopImmediatePropagation();const want=b.dataset.pc==="yes";if(want===(U.promptConsent===true))return;const r=await post("/me/consent",{prompts:want});if(r){U.promptConsent=r.user.promptConsent;toast(U.promptConsent?"Your prompts will be saved for your teaching team":"Your prompts won't be saved from now on");render();}else render();},true);
  }

  /* ---- lesson planner: what each activity allows (faculty) ---- */
  if(ROLE==="faculty"){
    const RULES=[["","Default"],["ok","AI OK"],["tutor","AI tutor OK"],["disclose","AI OK, disclose it"],["no","No AI"]];
    const num=(id,f,v,min,max,ph)=>`<input type="number" aria-label="${({points:"Points",attempts:"Tries",maxPrompts:"Tutor prompts"})[f]||f} for ${id}" data-pl="${id}|${f}" value="${v??""}" min="${min}" max="${max}" placeholder="${ph}" style="width:70px">`;
    const inCanvas=()=>((SRV.class||{}).features||{}).gradebook==="canvas";
    const _vPl=vPlanner;vPlanner=function(){const C=SRV.class,A=C.acts||{},P=PR();
      return `<div class="page"><h2>Course plan</h2><p class="soft lede">Each section saves on its own. Leave a box empty to keep the default.</p>
      <section class="card" data-plsec="part"><h3>Participation points</h3><div class="ppform small"><label>Reading points (most per week)<input type="number" id="pp-read" value="${P.read}" min="0" max="50"></label><label>Active reading minutes for full points<input type="number" id="pp-min" value="${P.readMin}" min="1" max="60"></label><label>Practice set points<input type="number" id="pp-check" value="${P.check}" min="0" max="50"></label><label>Reflection points<input type="number" id="pp-ref" value="${P.reflect}" min="0" max="50"></label><button class="btn sm" data-ppsave>Save participation rules</button><span class="small plstat" role="status"></span></div><p class="tiny soft">Students see these exact rules under Help. Totals are in the grades export${inCanvas()?"":" and the Canvas import file"}.</p></section>
      <section class="card" data-plsec="dues" aria-labelledby="dueH"><h3 id="dueH">Due dates</h3><p class="small soft">A week with no date here is due on its last day, and students see that date. Credit a student has already earned stays when a date moves.</p><div class="duegrid">${LESSONS.map(l=>`<label class="small">Week ${l.w}<input type="date" data-due="${l.w}" value="${esc(dueISO(l.w)||"")}" aria-label="Due date for week ${l.w}, ${esc(l.t)}"></label>`).join("")}</div><div class="row"><button class="btn sm" data-dsave>Save due dates</button><button class="btn sm alt" data-dfill>Fill empty weeks from the term start</button><span class="small plstat" role="status"></span></div></section>
      <h3>Weekly activities</h3>
      <div class="plweeks">${LESSONS.map(l=>`<details class="plweek" data-plsec="w${l.w}"${l.w===NOW?" open":""}><summary><b>Week ${l.w}: ${esc(l.t)}</b> <span class="small soft" data-pldue="${l.w}">· ${dueText(l.w)?"due "+esc(dueText(l.w)):"no due date, because week 1 has no start date"}</span> <span class="small pldirty"></span></summary><div class="tw"><table class="t"><tr><th>Activity</th><th>AI use</th><th>Points</th><th>Tries</th><th>Tutor prompts</th><th>Note to students</th></tr>
        ${l.acts.map(a=>{const id=a[0],t=a[1],S=A[id]||{};return `<tr><td class="small"><b>${esc(a[2])}</b><div class="tiny soft">${esc(id)}</div></td>
          <td><select data-pl="${id}|ai" aria-label="AI use for ${esc(a[2])}">${RULES.map(([v,n])=>`<option value="${v}" ${(S.ai||"")===v?"selected":""}>${n}${v===""?" ("+AI_LABEL[actRule("x",t)]+")":""}</option>`).join("")}</select></td>
          <td>${num(id,"points",S.points,0,500,a[3])}</td><td>${t==="practice"?num(id,"attempts",S.attempts,1,5,2):t==="build"||t==="lab"?num(id,"attempts",S.attempts,1,5,3):""}</td>
          <td>${t==="build"||t==="lab"?num(id,"maxPrompts",S.maxPrompts,0,50,"none"):""}</td><td><input type="text" data-pl="${id}|note" value="${esc(S.note||"")}" maxlength="400" style="width:100%" placeholder="Optional"></td></tr>
          <tr><td colspan="6"><details class="small"><summary>Edit the wording students see</summary><div style="display:grid;gap:8px;margin:8px 0"><label>Title<input type="text" data-pl="${id}|title" value="${esc(S.title||"")}" maxlength="120" style="width:100%" placeholder="${esc(a[2])}"></label>
            ${t==="build"||t==="reflect"?`<label>${t==="reflect"?"Extra guidance under the question":"Task instructions"}<textarea data-pl="${id}|task" rows="3" maxlength="1500" style="width:100%" placeholder="Empty keeps the default">${esc(S.task||"")}</textarea></label>`:""}
            ${t==="practice"?`<label>Your own question (optional; it becomes the first item of the practice set)<input type="text" data-pl="${id}|qq" value="${esc(S.quiz&&S.quiz.q||"")}" maxlength="300" style="width:100%" placeholder="${esc((PRACTICE[a[4].practice]||{}).q||"")}"></label><label>Options, one per line (2 to 5)<textarea data-pl="${id}|qo" rows="4" style="width:100%">${esc(S.quiz?S.quiz.o.join("\n"):"")}</textarea></label><label>Number of the right option <input type="number" data-pl="${id}|qa" min="1" max="5" value="${S.quiz?S.quiz.a+1:""}" style="width:70px"></label><label>Why it is right (shown after answering)<input type="text" data-pl="${id}|qw" value="${esc(S.quiz&&S.quiz.w||"")}" maxlength="400" style="width:100%"></label><span class="tiny soft">Leave the question empty to keep the reading's own question.</span>`:""}</div></details></td></tr>
          ${t==="build"||t==="lab"?(inCanvas()?`<tr><td colspan="6"><label class="small">Canvas link: the address of this assignment in Canvas (optional)<input type="url" data-pl="${id}|canvasUrl" value="${esc(S.canvasUrl||"")}" maxlength="500" style="width:100%" placeholder="https://"></label></td></tr>`:`<input type="hidden" data-pl="${id}|canvasUrl" value="${esc(S.canvasUrl||"")}">`):""}
          ${t==="build"?`<tr><td colspan="6"><div class="small" style="display:grid;gap:6px;grid-template-columns:1fr 1fr"><label>Steps in the outside tool (one per line)<textarea data-pl="${id}|steps" rows="3" style="width:100%">${esc((S.steps||ACT_DEFAULT[id]&&ACT_DEFAULT[id].steps||[]).join("\n"))}</textarea></label>
            <div><label>Answer check question<input type="text" data-pl="${id}|cq" value="${esc(S.check&&S.check.q||"")}" maxlength="300" style="width:100%" placeholder="e.g. Which state has the highest profit?"></label>
            <label>Expected answer <input type="text" data-pl="${id}|ca" value="${esc(S.check&&S.check.a||"")}" maxlength="120" style="width:140px"></label> <label>± <input type="number" data-pl="${id}|ct" value="${S.check&&S.check.tol||""}" min="0" style="width:80px"></label>
            <label style="display:block"><input type="checkbox" data-pl="${id}|evidence" ${(S.evidence??(ACT_DEFAULT[id]&&ACT_DEFAULT[id].evidence))?"checked":""}> Ask for a link to the work</label></div></div></td></tr>`:""}`;}).join("")}</table></div><div class="row"><button class="btn sm" data-plwk="${l.w}">Save week ${l.w}</button><span class="small plstat" role="status"></span></div></details>`).join("")}</div>
      ${swap(_vPl(),/^<div class="page"><h2>Course plan<\/h2>/,"<div><h3>Skills by week</h3>")}</div>`;};
    /* unsaved sections, by data-plsec; shown beside each Save button and on closed weeks */
    const dirty=new Map(),secOf=el=>el.closest("[data-plsec]"),keepClass=r=>{SRV.class=r.class;if(SRV.snapshot)SRV.snapshot.class=r.class;};
    const mark=(sec,on)=>{if(!sec)return;const k=sec.dataset.plsec;if(on)dirty.set(k,k==="part"?"participation points":k==="dues"?"due dates":"week "+k.slice(1));else dirty.delete(k);
      const s=sec.querySelector(".plstat"),d=sec.querySelector(".pldirty");if(s)s.textContent=on?"Unsaved changes":"Saved "+new Date().toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"});if(d)d.textContent=on?"· unsaved changes":"";};
    document.addEventListener("input",e=>{if(ST.view==="planner"&&e.target.closest)mark(secOf(e.target),true);});
    window.addEventListener("beforeunload",e=>{if(ST.view==="planner"&&dirty.size){e.preventDefault();e.returnValue="";}});
    {const _go=go;go=function(v,x){if(ST.view==="planner"&&dirty.size){confirmDialog({title:"Leave without saving?",body:"Not saved yet: "+esc([...dirty.values()].join(", "))+".",ok:"Leave without saving",no:"Stay here"}).then(y=>{if(y){dirty.clear();_go(v,x);}
      else if(location.hash!=="#planner")history.pushState({v:"planner"},"","#planner");/* Back had already changed the address */});return;}dirty.clear();return _go(v,x);};}
    function readPlanner(root){const out={};root.querySelectorAll("[data-pl]").forEach(el=>{const [id,f]=el.dataset.pl.split("|");const o=out[id]=out[id]||{};
        if(f==="evidence"){o.evidence=el.checked;return;}const v=el.value.trim();if(v==="")return;
        if(f==="qq")(o.quiz=o.quiz||{}).q=v;else if(f==="qo")(o.quiz=o.quiz||{}).o=v;else if(f==="qa")(o.quiz=o.quiz||{}).a=+v-1;else if(f==="qw")(o.quiz=o.quiz||{}).w=v;else if(f==="cq")(o.check=o.check||{}).q=v;else if(f==="ca")(o.check=o.check||{}).a=v;else if(f==="ct")(o.check=o.check||{}).tol=+v;else if(f==="steps")o.steps=v;else o[f]=v;});
      return out;}
    document.addEventListener("click",async e=>{const t=e.target;
      const pw=t.closest("[data-plwk]");if(pw){e.preventDefault();e.stopImmediatePropagation();const sec=secOf(pw),mine=readPlanner(sec),ids=[...sec.querySelectorAll("[data-pl]")].map(x=>x.dataset.pl.split("|")[0]);
        /* only this week is sent, so another week saved in another tab stays */
        const r=await post("/class/activities",{acts:mine,only:[...new Set(ids)]});if(r){keepClass(r);mark(sec,false);toast("Week "+pw.dataset.plwk+" saved. Students see it on their next page load.");}return;}
      if(t.closest("[data-dsave]")){e.preventDefault();e.stopImmediatePropagation();const d={},had=SRV.class.dues||{},weeks=[];document.querySelectorAll("[data-due]").forEach(i=>{const w=i.dataset.due;if(i.value===(had[w]||""))return;weeks.push(+w);if(i.value)d[w]=i.value;});const r=await post("/class/settings",{dues:d,dueWeeks:weeks});if(r){keepClass(r);mark(secOf(t),false);document.querySelectorAll("[data-pldue]").forEach(x=>{const d=dueText(+x.dataset.pldue);x.textContent="· "+(d?"due "+d:"no due date, because week 1 has no start date");});const more=(r.credited||[]).map(x=>`week ${x.week}: ${x.n}`).join(", ");toast("Due dates saved. Students see them on their next page load."+(more?` Late work that is now in time got credit (${more}).`:""));}return;}
      if(t.closest("[data-dfill]")){e.preventDefault();e.stopImmediatePropagation();const st=Date.parse((SRV.class.termStart||"")+"T00:00:00Z");if(!isFinite(st))return;document.querySelectorAll("[data-due]").forEach(i=>{if(!i.value)i.value=weekEnd(+i.dataset.due).toISOString().slice(0,10);});mark(secOf(t),true);toast("Empty weeks filled with the Sunday of each week. Check them, then save.");return;}
      if(t.closest("[data-ppsave]")){e.preventDefault();e.stopImmediatePropagation();const v=k=>+(($("#"+k)||{}).value);const r=await post("/class/settings",{participation:{read:v("pp-read"),readMin:v("pp-min"),check:v("pp-check"),reflect:v("pp-ref")}});if(r){keepClass(r);mark(secOf(t),false);toast("Participation rules saved");}return;}},true);
  }

  /* ---- a question with buttons, in a native dialog; resolves with the button's name, or null on Escape.
     o.stay(name,dialog) may handle a button and return true to keep the question open. ---- */
  function choose(o){return new Promise(res=>{const opener=document.activeElement,d=document.createElement("dialog");d.setAttribute("aria-labelledby","chooseH");d.setAttribute("aria-describedby","chooseB");d.style.cssText="max-width:480px;width:calc(100% - 32px);border:1px solid var(--line);border-radius:12px;padding:20px;background:var(--sheet);color:inherit";document.body.appendChild(d);
    d.innerHTML=`<h3 id="chooseH" style="margin:0 0 10px">${esc(o.title)}</h3><div class="small" id="chooseB">${o.body}</div><p class="small ok" role="status" data-choosemsg></p><div class="row">${o.buttons.map(([k,l],i)=>`<button type="button" class="btn sm ${i?"alt":""}" data-choose="${k}">${esc(l)}</button>`).join("")}</div>`;
    let done=false;const fin=v=>{if(done)return;done=true;if(d.open)d.close();d.remove();if(opener&&opener.isConnected&&opener.focus)opener.focus();res(v);};
    d.querySelectorAll("[data-choose]").forEach(b=>b.onclick=async e=>{e.stopPropagation();if(o.stay&&await o.stay(b.dataset.choose,d))return;fin(b.dataset.choose);});
    d.addEventListener("cancel",e=>{e.preventDefault();fin(null);});d.addEventListener("close",()=>fin(null));d.showModal();d.querySelector("[data-choose]").focus();});}
  Object.assign(window.CLS,{choose,reload:async()=>{await push();location.reload();}});
  /* ---- signing out clears AI text from this browser, so a student who has some is asked first ---- */
  function aiTextHere(){if(ROLE!=="student")return false;if(Object.keys(AITEXT.count("studio",payload())).length)return true;try{return Object.keys(localStorage).some(k=>k.startsWith(myText)&&!k.startsWith(myText+"move:"));}catch(e){return false;}}
  async function askSignOut(){return await choose({title:"Sign out?",body:"<p>Signing out clears what you typed to an AI, its answers and your App Builder code from this browser. The course has no copy of them.</p><p>The date, tool, week and score of each use stay with your progress, so you can still make an AI-use log later, without the words.</p>",
    buttons:[["log","Download my AI-use log"],["go","Sign out without it"],["no","Cancel"]],
    stay:async(k,d)=>{if(k!=="log")return false;const m=d.querySelector("[data-choosemsg]"),b=d.querySelector('[data-choose="go"]');
      try{await saveAiUseLog();m.textContent="Download started. Check that the file is there, then sign out.";b.textContent="Sign out";b.focus();}catch(e){m.textContent="The log didn't download. Try again.";}return true;}})==="go";}
  /* ---- report a problem (everyone) ---- */
  function openReport(){let d=$("#repDlg");if(!d){d=document.createElement("dialog");d.id="repDlg";d.style.cssText="max-width:460px;width:calc(100% - 32px);border:1px solid var(--line);border-radius:12px;padding:20px;background:var(--sheet);color:inherit";document.body.appendChild(d);}
    d.setAttribute("aria-labelledby","repH");d.innerHTML=`<h3 id="repH" style="margin-top:0">Report a problem</h3><p class="small soft">Sent to the course team with the page name: <b>${esc(ST.view==="week"?"Week "+(ST.week||NOW):TITLES[ST.view]||ST.view)}</b>.</p><label for="repText" class="small"><b>What happened, and what did you expect?</b></label><textarea id="repText" rows="5" style="width:100%">${esc(window._repDraft||"")}</textarea><p id="repErr" class="small bad" role="alert"></p><div class="row" style="margin-top:10px"><button class="btn sm" data-repsend>Send</button><button class="btn sm alt" data-repclose>Close, keep my draft</button>${window._repDraft?'<button class="link small" data-repdiscard>Discard draft</button>':""}</div>`;
    // the draft is kept as it is typed, so however the box closes (Escape, Close), it is there next time
    d.showModal();const ta=$("#repText");ta.addEventListener("input",()=>{window._repDraft=ta.value;});ta.focus();}
  const _side2=sideNav;sideNav=function(){return swap(_side2(),/<button class="nv" data-act="about">[\s\S]*?<\/button>/,`<button class="nv" data-report>${ICON.info}<span>Report a problem</span></button>`);};

  /* ---- real data on faculty pages ---- */
  // Rubrics reuse criterion ids (c1 means "Problem framing" in one and "Uses the week's idea" in another),
  // so scores are grouped by rubric first, then by criterion. Each row says how many submissions it rests on.
  calibData=function(){const S=SRV.snapshot||{};
    if(S.calib){/* the server sends counts of (AI score, TA score) pairs per criterion; rebuild the score lists from them */
      const G=S.calib.length?S.calib:[{rubricRef:"skills",weeks:[],pairs:{}}];const multi=G.length>1;const out=[];
      G.forEach(g=>{const R=(S.rubrics&&S.rubrics[g.rubricRef])||RUBRIC_W11;const label=multi?"Week"+(g.weeks.length>1?"s ":" ")+g.weeks.join(", ")+" · ":"";
        R.forEach(c=>{const ai=[],ta=[];((g.pairs||{})[c.id]||[]).forEach(([a,t,k])=>{for(let i=0;i<k;i++){ai.push(a);ta.push(t);}});const n=ai.length;
          out.push({c:{id:c.id,name:`${label}${c.name} (n=${n})`,comp:""},ai,ta,n,k:n>=KMIN?qwk(ai,ta,c.min??1,c.max):NaN,exact:n?ai.filter((x,j)=>x===ta[j]).length/n:0,adj:n?ai.filter((x,j)=>Math.abs(x-ta[j])<=1).length/n:0,lenient:n?ai.filter((x,j)=>x>ta[j]).length/n:0});});});
      return out;}
    const subs=(S.subs||[]).filter(s=>s.ai&&s.ta);const groups=new Map();
    subs.forEach(s=>{const R=s.rubric||RUBRIC_W11;const sig=R.map(c=>c.id+":"+c.name).join("|");if(!groups.has(sig))groups.set(sig,{R,subs:[],weeks:new Set()});const g=groups.get(sig);g.subs.push(s);g.weeks.add(s.week);});
    if(!groups.size)groups.set("none",{R:RUBRIC_W11,subs:[],weeks:new Set()});
    const multi=groups.size>1;const out=[];
    groups.forEach(g=>{const label=multi?"Week"+(g.weeks.size>1?"s ":" ")+[...g.weeks].sort((a,b)=>a-b).join(", ")+" · ":"";
      g.R.forEach(c=>{const ai=[],ta=[];g.subs.forEach(s=>{const x=(s.ai.crit||[]).find(y=>y.id===c.id);if(x&&s.ta[c.id]!=null){ai.push(x.ai);ta.push(s.ta[c.id]);}});const n=ai.length;
        out.push({c:{id:c.id,name:`${label}${c.name} (n=${n})`,comp:""},ai,ta,n,k:n>=KMIN?qwk(ai,ta,c.min??1,c.max):NaN,exact:n?ai.filter((x,j)=>x===ta[j]).length/n:0,adj:n?ai.filter((x,j)=>Math.abs(x-ta[j])<=1).length/n:0,lenient:n?ai.filter((x,j)=>x>ta[j]).length/n:0});});});
    return out;};
  const _vCal=vCalib;vCalib=function(){const cal=calibData();const n=Math.min(...cal.map(x=>x.n));
    let h=_vCal().replace(/<b>NaN<\/b>/g,"<b>–</b>").replace("Simulated history of 60 double-graded items per criterion.","Each row is one criterion of one rubric. n is how many submissions both the AI first pass and a TA scored. Below 20, treat the numbers as early signals.")
      .replace(/<tr><td>[^<]*\(n=(\d+)\)[\s\S]*?<\/tr>/g,(row,k)=>+k<KMIN?row.replace('<span class="bad">Below 0.70: human-only until fixed</span>','<span class="soft">Not enough graded work yet</span>'):row);
    return h.replace(/ <span class="tiny soft">\(\)<\/span>/g,"");};
  const KMIN=5;const _vFac=vFacHome;vFacHome=()=>{const n=Math.min(...calibData().map(x=>x.n));return swap(_vFac(),/(AI–TA agreement \(κ\)<\/span><b>)([^<]*)/,(m,a,b)=>n<KMIN||/NaN|Infinity/.test(b)?a+"–":m);};
  const _vCoh=vCohort;vCohort=function(){if(!COHORT.length)return `<div class="page"><h2>Cohort insights</h2><section class="card"><p class="soft">No students yet. This fills in as your class joins and works.</p></section></div>`;
    const th=tutorThemes(allPrompts()).out.slice(0,3).map(x=>x.n.toLowerCase()).join(", ");
    // no count: a number that moves when one student asks gives that student away
    return swap(_vCoh(),/<h3>Tutor use<\/h3>[\s\S]*?<\/section>/,`<h3>Tutor use</h3><p class="small">${!PROMPTS_ON?"What students ask isn't collected. The Weekly summary shows which readings they asked about, in rounded numbers.":th?"Most asked: "+esc(th)+".":"No tutor questions yet."}</p></section>`);};
  /* no named prompts in this class: the cards that would list them are left out */
  if(!PROMPTS_ON){const cut=(f,h)=>()=>swap(f(),new RegExp('<section class="card"><div class="hd"><h3>'+h+'</h3>[\\s\\S]*?</section>'),"");
    vCohort=cut(vCohort,"How the class prompts AI");vFacHome=cut(vFacHome,"How the class prompts AI");vTaHome=cut(vTaHome,"What students asked the tutor");}
  const _vAct=vActivity;vActivity=()=>COHORT.length?_vAct():`<div class="page"><h2>Student activity</h2><section class="card"><p class="soft">No students yet.</p></section></div>`;

  /* ---- due dates follow the class's start date ---- */
  LESSONS.forEach(l=>{const own=(SRV.class.dueDates||{})[l.w],d=own?new Date(own+"T00:00:00Z"):weekEnd(l.w);if(isFinite(d))l.due=d.toLocaleDateString("en-US",{month:"short",day:"numeric",timeZone:"UTC"});});

  /* ---- Discount Desk lab: progress saved to the account; the memo goes to the TA ---- */
  let tLab=null;
  function sendLab(){clearTimeout(tLab);tLab=null;putState("lab",SRV.state.lab,true).catch(()=>{if(!tLab)tLab=setTimeout(sendLab,15000);});}
  pending.lab=()=>{if(!tLab)return false;sendLab();return true;};
  window.CAI_LAB={load:()=>SRV.state.lab||null,
    save:S=>{SRV.state.lab=JSON.parse(JSON.stringify(S));clearTimeout(tLab);tLab=setTimeout(sendLab,1500);},
    // The lab's "Submit to TA" button: saves progress now, sends the memo, and reports success only when the server has it.
    submit:async (S,kase)=>{if(ROLE!=="student")return null;const memo=String((S.memo&&S.memo.text)||"").trim();const rf=String(S.reflect||"").trim();const text=[memo,rf?"Reflection: "+rf:""].filter(Boolean).join("\n\n");
      clearTimeout(tLab);tLab=null;SRV.state.lab=JSON.parse(JSON.stringify(S));await putState("lab",SRV.state.lab).catch(()=>{if(!tLab)tLab=setTimeout(sendLab,15000);});
      const r=await post("/me/submissions",{key:"w12-lab",text,aiuse:"See lab",case:kase||null});if(!r)return null;
      if(!ST.done["w12-lab"]){ST.done["w12-lab"]=true;logEvent("completed","w12-lab",12);}save();gradesAt=0;toast(`Submitted to your TA. +${actXP("w12-lab")} XP`);return {at:r.submittedAt||new Date().toISOString()};}};

  /* ---- clicks ---- */
  document.addEventListener("click",async e=>{const t=e.target;const stop=()=>{e.preventDefault();e.stopImmediatePropagation();};
    if(t.closest("[data-report]")){stop();openReport();return;}
    if(t.closest("[data-repclose]")){stop();window._repDraft=$("#repText").value;$("#repDlg").close();return;}
    if(t.closest("[data-repdiscard]")){stop();window._repDraft="";$("#repText").value="";t.closest("[data-repdiscard]").remove();$("#repText").focus();return;}
    if(t.closest("[data-repsend]")){stop();const txt=($("#repText").value||"").trim();if(txt.length<5){$("#repErr").textContent="Write at least a few words first.";return;}const r=await post("/report",{text:txt,view:ST.view});if(r){window._repDraft="";$("#repDlg").close();toast("Thanks. Sent to the course team.");}else{window._repDraft=txt;$("#repErr").textContent="Couldn't send. Your text is kept. Try again.";}return;}
    const rd=t.closest("[data-repdone]");if(rd){stop();const r=await post(`/reports/${encodeURIComponent(rd.dataset.repdone)}/done`);if(r){SRV.snapshot.reports=(SRV.snapshot.reports||[]).filter(x=>x.id!==rd.dataset.repdone);render();}return;}
    const del=t.closest("[data-rdel]");if(del){stop();const s=SRV.snapshot.students.find(x=>x.id===del.dataset.rdel);if(!s)return;const typed=await askDialog({title:`Delete ${s.name} and all their work?`,body:"This can't be undone.",label:"Type their email to confirm: "+s.email,must:s.email,ok:"Delete"});if(typed==null)return;const r=await post(`/students/${encodeURIComponent(s.id)}/delete`,{confirm:typed.trim()});if(r){toast("Deleted");refreshSnap(true);}return;}
    if(t.closest("[data-pwsave]")){stop();const m=$("#pwmsg");const r=await post("/me/password",{current:$("#pwcur").value,password:$("#pwnew").value});if(r){m.textContent="Password changed.";$("#pwcur").value="";$("#pwnew").value="";}return;}
  },true);
  document.addEventListener("change",async e=>{const t=e.target;
    if(t.id==="rfilter"){ST.rf=t.value;rosterPage=0;save();render();return;}
    if(t.dataset&&t.dataset.rsec){
      const student=SRV.snapshot.students.find(x=>x.id===t.dataset.rsec);
      t.disabled=true;
      const r=await post(`/students/${encodeURIComponent(t.dataset.rsec)}/section`,{section:t.value});
      if(r){if(student)student.section=t.value;QS.key=null;toast("Section updated");const id=t.dataset.rsec;refreshSnap(true).then(()=>{const el=document.querySelector(`[data-rsec="${CSS.escape(id)}"]`);if(el)el.focus();});}
      else if(student){t.value=student.section;}
      t.disabled=false;return;
    }
    if(t.dataset&&(t.dataset.tasec||t.dataset.taall)){const id=t.dataset.tasec||t.dataset.taall;const all=!!(document.querySelector(`[data-taall="${CSS.escape(id)}"]`)||{}).checked;const secs=all?[]:[...document.querySelectorAll(`[data-tasec="${CSS.escape(id)}"]`)].filter(x=>x.checked).map(x=>x.value);const r=await post(`/students/${encodeURIComponent(id)}/section`,{sections:secs,all});if(r){const s=SRV.snapshot.staff.find(x=>x.id===id);if(s){s.sections=secs;s.allSections=all;}toast(all?"TA covers all sections":secs.length?"TA sections saved":"TA has no sections now");render();}return;}
  });
  vTaHome=withStatQueue(vTaHome);vFacHome=withStatQueue(vFacHome);vCalib=withStatQueue(vCalib);
})();
