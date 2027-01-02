/* =================== Notifications: the bell, Dot's reminders, and push on this device ===================
   Inlined into studio.src.html at build time (build-studio.js). Research and rules are in COURSE-DESIGN.md.

   The bell holds two things:
     events     from the classroom server: feedback released, a reply in your discussion group, an announcement
     reminders  from Dot, worked out here from the student's own progress (nothing leaves the browser for these)

   Rules, from the research: one specific next step beats general encouragement; each reminder type is only
   used when it fits (no streak message without a streak); wording rotates so it never feels canned; at most
   one reminder a day and four a week; nothing guilt-tripping; the student can mute any kind, pick the tone,
   and keep quiet hours. */

const NOTE_KINDS=[["grades","Grades & feedback"],["replies","Replies in your Study Pod"],["announce","Announcements from your instructor"],["reminders","Reminders from Dot"],["staff","Review requests and your contact list"]];
const N_DAYS=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const nToday=()=>{const d=new Date();return d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate();};
const nDayNum=t=>Math.floor((t-new Date().getTimezoneOffset()*60000)/86400000);
function nPrefs(){const s=window.CAI_BOOT&&window.CAI_BOOT.user&&window.CAI_BOOT.user.notify;return Object.assign({tone:"playful",mute:[],quiet:true,push:false},ST.nprefs||{},s||{},ST.nprefsLocal||{});}
function nDue(w){const l=LV(w);if(!l)return null;const ts=(window.CAI_BOOT&&window.CAI_BOOT.class&&window.CAI_BOOT.class.termStart)||"2027-01-11";const y0=+ts.slice(0,4);const start=Date.parse(ts+"T00:00:00");
  for(const y of [y0,y0+1]){const t=Date.parse(l.due+" "+y);if(isFinite(t)&&t>=start-86400000)return t;}return null;}
function nFirst(){const n=(window.CAI_BOOT&&window.CAI_BOOT.user&&window.CAI_BOOT.user.name)||(PERSONAS.student&&PERSONAS.student.name)||"";return n.split(/\s+/)[0]||"there";}
/* What Dot knows about this student right now */
function nCtx(){const w=NOW,l=LV(w),ws=weekState(w),m=ws.moves,known=!m||m.state==="ok";const nx=nextStep(w),steps=ws.of-ws.n,mv=known&&m?m.left:[],plural=(n,x)=>n+" "+x+(n===1?"":"s");
  /* what is left, in words: steps, then the moves that count */
  const todo=[steps?plural(steps,"step"):"",mv.length?plural(mv.length,"move"):"",!known&&steps?"any moves you haven't done":""].filter(Boolean).join(" and ");const stepName=nx?(actSet(nx[0]).title||nx[2]).replace(/^Reading [0-9.]+: /,""):"";
  const due=nDue(w);const daysLeft=due==null?null:nDayNum(due)-nDayNum(Date.now());const d=new Date();
  return {w,l,early:!!(termGap()||{}).early,first:nFirst(),steps,left:steps+mv.length,todo,ended:ws.ended,stepName,stepId:nx?nx[0]:null,next:(termGap()||{}).early?"":mv.length?MVS.NAME[mv[0]]:stepName,act:(termGap()||{}).early?{go:{view:"week",week:1}}:mv.length?{move:[w,mv[0]]}:nx?{open:nx[0]}:{go:{view:"week",week:w}},daysLeft,
    when:daysLeft===0?"today":daysLeft===1?"tomorrow":daysLeft==null?"soon":daysLeft>6?(l?l.due:"soon"):N_DAYS[(d.getDay()+daysLeft)%7],day:N_DAYS[d.getDay()],dow:d.getDay(),
    streak:typeof weekStreak==="function"?weekStreak():0,review:typeof lsReviewKeys==="function"?lsReviewKeys(null).length:0,
    idle:ST.nlastSeen?nDayNum(Date.now())-ST.nlastSeen:0,plan:(ST.plan||{})[w],done:ws.done,
    dana:typeof MISSIONS!=="undefined"&&MISSIONS[w]?MISSIONS[w].msg:""};}
/* Each reminder: when it fits (ok), how urgent (p, lower first), the words in two tones, and what its button does. */
const NUDGES={
 planday:{p:0,ok:c=>c.plan===c.day&&!ST.done[`w${c.w}-practice`],act:c=>({open:`w${c.w}-practice`,label:"Start the practice set"}),
  playful:["It's {day}, {first}. You said this was practice-set day. Ten minutes and you're done.","Past you booked today for the Week {w} practice set. Present you, it's showtime.","Practice-set day, as planned. Dot has snacks ready (metaphorically)."],
  plain:["You planned the Week {w} practice set for today.","Today is your planned practice-set day for Week {w}."]},
 due:{p:1,ok:c=>c.left>0&&c.daysLeft!=null&&c.daysLeft>=0&&c.daysLeft<=2,act:c=>({...c.act,label:"Next: "+c.next}),
  playful:["Week {w} wraps up {when}, {first}. {todo} to go, starting with {next}.","Dana wants the Week {w} case file by {when}. {todo} left; next up: {next}.","Countdown: Week {w} closes {when}. Still to do: {todo}."],
  plain:["Week {w} is due {when}. {todo} left. Next: {next}."]},
 comeback:{p:1,ok:c=>c.idle>=5&&c.left>0,act:c=>({...c.act,label:"Pick up: "+c.next}),
  playful:["Welcome back, {first}. No catching up on everything: just {next}, and you're moving again.","Hey {first}. One small step gets Week {w} rolling: {next}.","Missed you. The quickest way back in is {next}."],
  plain:["Welcome back. Your next step is {next}."]},
 welcome:{p:-1,ok:c=>!ST.nwelcomed,once:"nwelcomed",act:c=>({...c.act,label:c.next?"Start: "+c.next:"Open Week "+c.w}),
  playful:["Hi {first}, I'm Dot. I'll keep it short: one reminder a day at most, only when it's useful. {status}"],
  plain:["Welcome. You'll get at most one reminder a day. {status}"]},
 newweek:{p:2,ok:c=>c.w>1&&ST.nseenWeek!==c.w,once:"nseenWeek",act:c=>({go:{view:"week",week:c.w},label:"Open Week {w}"}),
  playful:["Case file {w} just landed: {topic}. Dana says: “{danaShort}”","New week, new case: {topic}. Dana's already asking for you."],
  plain:["Week {w} has started: {topic}."]},
 cheer:{p:2,ok:c=>c.done&&ST.ncheer!==c.w,once:"ncheer",act:c=>(c.w<14?{go:{view:"week",week:c.w+1},label:"Peek at Week {w1}"}:{v:"grades",label:"See your grades"}),
  playful:["Week {w}: all four steps done. Dot is doing a small, dignified dance.","That's Week {w} closed, {first}. Dana would frame it.","Four for four in Week {w}. Take the win."],
  plain:["Week {w} is complete."]},
 plan:{p:3,ok:c=>!c.plan&&!ST.done[`w${c.w}-practice`]&&c.dow>=1&&c.dow<=3&&(c.daysLeft==null||c.daysLeft>=3),plan:true,
  playful:["Quick one, {first}: which day will you do the Week {w} practice set? Pick one and I'll remind you that day.","Students who pick a day tend to follow through. Which day suits you for Week {w}'s practice set?"],
  plain:["Pick a day for the Week {w} practice set and you'll get a reminder that day."]},
 streak:{p:3,ok:c=>c.streak>=2&&c.steps===4&&c.dow>=4,act:c=>({open:c.stepId,label:"Next: "+c.stepName}),
  playful:["{streak} weeks in a row, {first}. One step this week keeps the streak alive.","Your {streak}-week streak is looking at you hopefully. Start with {stepName}."],
  plain:["You've kept a {streak}-week streak. One step this week keeps it going."]},
 review:{p:4,ok:c=>c.review>=3,act:()=>({v:"review",label:"Review them"}),
  playful:["{review} questions you missed are back for a rematch. Two minutes?","Rematch time: {review} earlier questions are waiting. Getting them right now is how they stick."],
  plain:["{review} missed questions are ready to review."]}};
function nFill(t,c){/* what is true of this week right now, and nothing when there is nothing to say */
  const status=c.done?`Week ${c.w} is done.`:[c.daysLeft==null?"":c.daysLeft<0?`Week ${c.w} was due ${c.l?c.l.due:""}.`:`Week ${c.w} is due ${c.when}.`,c.next?`Next: ${c.next}.`:""].filter(Boolean).join(" ");
  const m={status,todo:c.todo,stepName:c.stepName,first:c.first,w:c.w,w1:c.w+1,when:c.when,next:c.next,day:c.day,streak:c.streak,review:c.review,
  topic:c.l?c.l.t:"",danaShort:(c.dana.split(/(?<=[.!?])\s/)[0]||"").slice(0,140)};/* a title that ends in "?" before the template's own period reads "Agent?.": keep just the "?" */
  return t.replace(/\{(\w+)\}/g,(x,k)=>m[k]!=null?String(m[k]):x).replace(/([?!])\./g,"$1").trim();}
/* At most one reminder a day and four a week; wording not repeated within the last three of a kind. */
function nMaybeNudge(){if(ST.persona!=="student")return null;const P=nPrefs();if((P.mute||[]).includes("reminders"))return null;
  const today=nToday();if(ST.nday===today)return null;const log=ST.nlog||(ST.nlog=[]);const weekAgo=Date.now()-7*86400000;
  const c=nCtx();if(c.ended)return null;const urgent=["planday","due"];const recent=log.filter(x=>Date.parse(x.at)>weekAgo).length;
  const cands=Object.entries(NUDGES).filter(([k,N])=>{try{return N.ok(c);}catch(e){return false;}}).sort((a,b)=>a[1].p-b[1].p);
  for(const [k,N] of cands){if(recent>=4&&!urgent.includes(k))continue;
    const list=N[P.tone==="plain"?"plain":"playful"];const used=log.filter(x=>x.sub===k).slice(0,3).map(x=>x.v);const pool=list.map((t,i)=>i).filter(i=>!used.includes(i));const v=(pool.length?pool:[0])[Math.floor(Math.random()*(pool.length||1))];
    const body=nFill(list[v],c);const a=N.act?N.act(c):null;
    const item={id:"n"+Date.now().toString(36),kind:"reminders",sub:k,v,title:k==="due"?`Week ${c.w} due ${c.when}`:k==="cheer"?`Week ${c.w} done`:k==="plan"?"Pick your practice day":k==="planday"?"Today's the day":k==="newweek"?`Week ${c.w}: ${c.l.t}`:k==="welcome"?"Meet Dot":k==="review"?"Rematch":k==="streak"?"Streak check":"Welcome back",
      body,at:new Date().toISOString(),read:false,act:a?{...a,label:nFill(a.label,c)}:null,plan:N.plan?c.w:null};
    log.unshift(item);if(log.length>30)log.length=30;ST.nday=today;if(N.once)ST[N.once]=N.once==="nwelcomed"?true:c.w;save();return item;}
  return null;}

/* ---------- server notes (classroom) and demo notes ---------- */
let N_SERVER=[];let N_POLL=null;
function nServerOn(){return !!(window.CAI_BOOT&&window.CAI_BOOT.user);}
async function nFetch(){if(!nServerOn())return;try{const r=await fetch("/api/c/me/notes");if(!r.ok)return;const j=await r.json();const before=new Set(N_SERVER.map(n=>n.id));N_SERVER=j.notes||[];
  if(j.prefs&&window.CAI_BOOT.user)window.CAI_BOOT.user.notify=j.prefs;nRefreshBell();const fresh=N_SERVER.filter(n=>!n.read&&!before.has(n.id));if(before.size&&fresh.length)toast(fresh[0].title);}catch(e){}}
function nDemoNotes(){if(nServerOn()||ST.persona!=="student")return [];if(!ST.ndemo){const h=3600000,now=Date.now();
  ST.ndemo=[{id:"d1",kind:"grades",title:"Week 10 feedback just landed",body:`${nFirst()}, your TA read your approval workflow and left notes. Dot is dying to know what they said.`,view:{view:"grades"},at:new Date(now-2*h).toISOString(),read:false},
    {id:"d2",kind:"replies",title:"Jordan answered you",body:"Someone in your Week 10 group read your post and had thoughts. Your move.",view:{view:"discuss"},at:new Date(now-26*h).toISOString(),read:false},
    {id:"d3",kind:"announce",title:"From Dr. Nasir Uddin",body:"Help session moves to Thursday 4 pm this week. Bring your Make scenario.",view:{view:"home"},at:new Date(now-50*h).toISOString(),read:true}];}
  return ST.ndemo.filter(n=>!(nPrefs().mute||[]).includes(n.kind));}
function nAll(){const own=(ST.nlog||[]).filter(n=>!(nPrefs().mute||[]).includes("reminders")||n.read);return [...N_SERVER,...nDemoNotes(),...own].sort((a,b)=>String(b.at).localeCompare(String(a.at))).slice(0,25);}
function nUnread(){return nAll().filter(n=>!n.read).length;}
function nAgo(iso){const s=(Date.now()-Date.parse(iso))/1000;if(s<90)return "just now";if(s<3600)return Math.round(s/60)+" min ago";if(s<86400)return Math.round(s/3600)+" h ago";const d=Math.round(s/86400);return d===1?"yesterday":d+" days ago";}
const N_ICON={grades:"✓",replies:"↩",announce:"✉",reminders:"●",staff:"!"};

/* ---------- the bell and its panel ---------- */
function bellHTML(){if(!nServerOn()&&ST.persona!=="student")return "";const n=nUnread();
  return `<button class="bell" data-bell aria-haspopup="dialog" aria-expanded="${!!ST.nopen}" aria-label="Notifications${n?`, ${n} unread`:""}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>${n?`<span class="bdot">${n>9?"9+":n}</span>`:""}</button>`;}
/* an older reminder may have been saved with a button that leads nowhere */
const nAct=n=>n.act?(n.act.open||n.act.go||n.act.v||n.act.move?n.act:null):n.view?{go:n.view,label:"Open"}:null;
function nItemHTML(n){const a=nAct(n);
  const btn=a?`<button class="link small" data-nact="${esc(n.id)}">${esc(a.label||"Open")}</button>`:"";
  const plan=n.plan&&!(ST.plan||{})[n.plan]?`<div class="nplan" role="group" aria-label="Pick a day">${N_DAYS.slice(1).concat("Sun").map(d=>`<button class="chip" data-nplan="${n.plan}|${d}">${d}</button>`).join("")}</div>`:n.plan?`<p class="tiny soft">Reminder set for ${esc((ST.plan||{})[n.plan])}.</p>`:"";
  return `<li class="nitem ${n.read?"":"unread"} k-${esc(n.kind)}"><span class="nic" aria-hidden="true">${N_ICON[n.kind]||"●"}</span><div><b>${esc(n.title)}</b><p>${esc(n.body)}</p>${plan}<span class="tiny soft">${esc(nAgo(n.at))}${n.kind==="reminders"?" · from Dot":""}</span> ${btn}</div></li>`;}
function nPanelHTML(){const P=nPrefs(),list=nAll(),staffRole=window.CAI_BOOT&&window.CAI_BOOT.user&&window.CAI_BOOT.user.role!=="student";
  const push=nServerOn()?`<div class="npush"><b>On this device</b><p class="tiny soft">${N_HERE?"Notifications come to this device even when the Studio is closed. No grades are in them. Signing out turns them off here.":"Get feedback, replies and reminders even when the Studio is closed. Nothing personal goes in them."}</p>
    <div class="row">${N_HERE?`<button class="btn sm alt" data-npush="test">Send a test</button><button class="link small" data-npush="off">Turn off on this device</button>`:`<button class="btn sm" data-npush="on">Turn on</button>`}</div><p class="tiny soft" id="npushmsg" aria-live="polite"></p></div>`:"";
  const settings=ST.nset?`<div class="nset"><fieldset><legend class="small"><b>Dot's tone</b></legend><label><input type="radio" name="ntone" value="playful" ${P.tone!=="plain"?"checked":""}> Playful</label> <label><input type="radio" name="ntone" value="plain" ${P.tone==="plain"?"checked":""}> Just the facts</label></fieldset>
    <fieldset><legend class="small"><b>What to tell you about</b></legend>${NOTE_KINDS.filter(k=>staffRole||k[0]!=="staff").map(([k,n])=>`<label class="nk"><input type="checkbox" data-nmute="${k}" ${(P.mute||[]).includes(k)?"":"checked"}> ${esc(n)}</label>`).join("")}</fieldset>
    <label class="nk"><input type="checkbox" id="nquiet" ${P.quiet!==false?"checked":""}> Quiet hours: nothing on my devices 10 pm to 8 am</label>${push}</div>`:"";
  const ann=staffRole?`<details class="nann"><summary class="small"><b>Send an announcement</b></summary><label class="tiny soft" for="nanntext">Lands in each student's bell (280 characters).</label><textarea id="nanntext" maxlength="280" rows="2"></textarea>${(window.CAI_BOOT.class.sections||[]).length>1?`<select id="nannsec" aria-label="Section"><option value="">All sections</option>${window.CAI_BOOT.class.sections.map(s=>`<option>${esc(s)}</option>`).join("")}</select>`:""}<button class="btn sm" data-nann>Send</button></details>`:"";
  return `<div class="npanel" role="dialog" aria-label="Notifications" id="npanel"><div class="nhead"><b>Notifications</b><span><button class="link small" data-nread>Mark all read</button> <button class="link small" data-nsettings aria-expanded="${!!ST.nset}">${ST.nset?"Done":"Settings"}</button></span></div>
   ${settings}${ann}${list.length?`<ul class="nlist">${list.map(nItemHTML).join("")}</ul>`:`<p class="small soft nempty">Nothing yet. Dot will speak up when something's worth your time.</p>`}</div>`;}
/* an announcement being typed stays through a redraw */
function nRefreshBell(){const b=document.querySelector("[data-bell]");if(b)b.outerHTML=bellHTML();const p=document.getElementById("npanel");if(!p||!ST.nopen)return;const g=i=>document.getElementById(i),t=g("nanntext"),d=t&&t.closest("details").open,v=t&&t.value,sec=g("nannsec")&&g("nannsec").value,on=document.activeElement&&p.contains(document.activeElement)?document.activeElement.id:"",pos=on==="nanntext"?t.selectionStart:0;p.outerHTML=nPanelHTML();const n=g("nanntext");if(t&&n){n.value=v;n.closest("details").open=d;if(sec)g("nannsec").value=sec;}const f=on&&g(on);if(f){f.focus();if(on==="nanntext")f.setSelectionRange(pos,pos);}}
/* focus goes back to the bell only when the bell or Escape closed the list */
function nOpen(open,back){ST.nopen=open;let p=document.getElementById("npanel");if(p)p.remove();if(open){const pop=document.getElementById("npop");if(pop)pop.remove();}if(open){document.body.insertAdjacentHTML("beforeend",nPanelHTML());const f=document.querySelector("#npanel button");if(f)f.focus();}const b=document.querySelector("[data-bell]");if(b)b.setAttribute("aria-expanded",String(open));if(!open&&back&&b)b.focus();}
/* Dot's card: the day's reminder, once, in the corner */
/* only on the start page, so it never covers a reading or an answer; the same note stays under the bell */
const N_HOME=v=>v==="home"||v==="tahome"||v==="fhome";
function nPop(n){if(!n||!N_HOME(ST.view)||document.getElementById("npop"))return;const a=nAct(n);
  document.body.insertAdjacentHTML("beforeend",`<div class="npop" id="npop" role="status" aria-live="polite"><span class="npav" aria-hidden="true">${typeof dotSVG==="function"?dotSVG("happy"):""}</span><div><b>${esc(n.title)}</b><p>${esc(n.body)}</p>
   ${n.plan?`<div class="nplan" role="group" aria-label="Pick a day">${N_DAYS.slice(1).concat("Sun").map(d=>`<button class="chip" data-nplan="${n.plan}|${d}">${d}</button>`).join("")}</div>`:""}
   <div class="row">${a?`<button class="btn sm" data-nact="${esc(n.id)}">${esc(a.label)}</button>`:""}<button class="link small" data-npopx>Later</button></div></div></div>`);}
function nRun(item){const a=item&&(item.act||(item.view?{go:item.view}:null));if(!a)return;if(a.move&&MVS){item.read=true;save();MVS.openMove(a.move[0],a.move[1]);return;}if(item.read===false){item.read=true;nMarkServer([item.id]);}
  if(a.open){const b=document.createElement("button");b.dataset.open=a.open;b.hidden=true;document.body.appendChild(b);b.click();b.remove();}else if(a.go){go(a.go.view,a.go);}else if(a.v){go(a.v);}save();}
async function nMarkServer(ids){if(!nServerOn())return;try{await fetch("/api/c/me/notes/read",{method:"POST",headers:{"content-type":"application/json","x-cai-csrf":"1"},body:JSON.stringify(ids?{ids}:{})});}catch(e){}}
/* This browser's time zone by name, so quiet hours stay right when the clocks change. */
function nZone(){try{return Intl.DateTimeFormat().resolvedOptions().timeZone||undefined;}catch(e){return undefined;}}
/* The same message sent again after a lost answer keeps its id, so the class hears it once. */
let N_SEND=null;
function nSendId(text,section){const k=section+"|"+text;if(!N_SEND||N_SEND.k!==k)N_SEND={k,id:Date.now().toString(36)+Math.random().toString(36).slice(2,10)};return N_SEND.id;}
async function nSavePrefs(patch){ST.nprefsLocal=Object.assign({},ST.nprefsLocal||{},patch);save();
  if(nServerOn()){try{const r=await fetch("/api/c/me/notify-prefs",{method:"POST",headers:{"content-type":"application/json","x-cai-csrf":"1"},body:JSON.stringify({...patch,zone:nZone(),tz:new Date().getTimezoneOffset()})});const j=await r.json();if(j.prefs){window.CAI_BOOT.user.notify=j.prefs;ST.nprefsLocal={};save();}}catch(e){toast("Couldn't save. Try again.");}}
  nRefreshBell();}
/* Whether this browser itself is signed up. The account setting alone can't say: it may be on for another device. */
let N_HERE=false;
async function nHere(){let on=false;try{const g=await navigator.serviceWorker.getRegistration("/");on=!!(g&&nPrefs().push&&await g.pushManager.getSubscription());}catch(e){}if(on!==N_HERE){N_HERE=on;nRefreshBell();}}
if(nServerOn())nHere();
/* Signing out ends this browser's own sign-up, so the next person here never sees someone else's reminders. */
async function nLeave(){try{const g=await navigator.serviceWorker.getRegistration("/"),s=g&&await g.pushManager.getSubscription();if(s)await s.unsubscribe();}catch(e){}}
/* push on this device: service worker, permission (from a click, as iPhones require), subscribe */
function nKey(b64){const p="=".repeat((4-b64.length%4)%4);const raw=atob((b64+p).replace(/-/g,"+").replace(/_/g,"/"));return Uint8Array.from(raw,c=>c.charCodeAt(0));}
async function nPush(cmd){const msg=t=>{const m=document.getElementById("npushmsg");if(m)m.textContent=t;};const H={"content-type":"application/json","x-cai-csrf":"1"};
  if(cmd==="test"){const r=await fetch("/api/c/me/push/test",{method:"POST",headers:H,body:"{}"}).then(r=>r.json()).catch(()=>({}));msg(r.sent?"Sent. It should appear in a few seconds.":"Couldn't reach this device. Try turning it off and on.");return;}
  if(cmd==="off"){let endpoint;try{const reg=await navigator.serviceWorker.getRegistration("/");const s=reg&&await reg.pushManager.getSubscription();if(s){endpoint=s.endpoint;await s.unsubscribe();}}catch(e){}
    const j=await fetch("/api/c/me/push/off",{method:"POST",headers:H,body:JSON.stringify({endpoint})}).then(r=>r.json()).catch(()=>({}));if(j.prefs)window.CAI_BOOT.user.notify=j.prefs;N_HERE=false;nRefreshBell();return;}
  if(!("serviceWorker" in navigator)||!("PushManager" in window)||!("Notification" in window)){msg(/iPhone|iPad/.test(navigator.userAgent)?"On iPhone or iPad: tap Share, then Add to Home Screen, open the Studio from there and turn this on.":"This browser can't receive notifications. Try Chrome, Edge, Firefox or Safari.");return;}
  try{const reg=await navigator.serviceWorker.register("/sw.js");const perm=await Notification.requestPermission();if(perm!=="granted"){msg("Notifications are blocked for this site. You can allow them in the browser's site settings.");return;}
    const {publicKey}=await fetch("/api/c/push/key").then(r=>r.json());const sub=(await reg.pushManager.getSubscription())||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:nKey(publicKey)});
    const j=await fetch("/api/c/me/push",{method:"POST",headers:H,body:JSON.stringify({subscription:sub.toJSON(),zone:nZone(),tz:new Date().getTimezoneOffset()})}).then(r=>r.json());if(j.prefs){window.CAI_BOOT.user.notify=j.prefs;N_HERE=true;nRefreshBell();msg("On. Send a test to check.");}}
  catch(e){msg("Couldn't turn it on: "+(e&&e.message?e.message:"try again"));}}

/* ---------- wiring ---------- */
{const _tb=topBar;topBar=function(t){return swap(_tb(t),'<span class="end">',()=>'<span class="end">'+bellHTML());};}
document.addEventListener("click",async e=>{
  if(e.target.closest("[data-bell]")){nOpen(!ST.nopen,true);return;}
  if(ST.nopen&&!e.target.closest("#npanel")&&!e.target.closest("[data-bell]")&&!e.target.closest("#npop")&&!e.target.closest("dialog")){nOpen(false);}
  const a=e.target.closest("[data-nact]");if(a){const n=nAll().find(x=>x.id===a.dataset.nact)||(ST.nlog||[]).find(x=>x.id===a.dataset.nact);const pop=document.getElementById("npop");if(pop)pop.remove();nOpen(false);nRun(n);return;}
  const pl=e.target.closest("[data-nplan]");if(pl){const [w,d]=pl.dataset.nplan.split("|");(ST.plan=ST.plan||{})[w]=d;save();toast(`Done. Dot will remind you on ${d}.`);const pop=document.getElementById("npop");if(pop)pop.remove();nRefreshBell();return;}
  if(e.target.closest("[data-npopx]")){const pop=document.getElementById("npop");if(pop)pop.remove();return;}
  if(e.target.closest("[data-nread]")){(ST.nlog||[]).forEach(n=>n.read=true);(ST.ndemo||[]).forEach(n=>n.read=true);N_SERVER.forEach(n=>n.read=true);nMarkServer(null);save();nRefreshBell();return;}
  if(e.target.closest("[data-nsettings]")){ST.nset=!ST.nset;nRefreshBell();return;}
  const pu=e.target.closest("[data-npush]");if(pu){nPush(pu.dataset.npush);return;}
  if(e.target.closest("[data-nann]")){const t=(document.getElementById("nanntext").value||"").trim();const sec=document.getElementById("nannsec");if(!t){toast("Write the announcement first.");return;}
    if(!await confirmDialog({title:"Send this announcement?",body:`It goes to ${sec&&sec.value?"section "+esc(sec.value):"every student in the class"} and can't be taken back.`,ok:"Send"}))return;
    fetch("/api/c/class/announce",{method:"POST",headers:{"content-type":"application/json","x-cai-csrf":"1"},body:JSON.stringify({text:t,section:sec&&sec.value||null,sendId:nSendId(t,sec&&sec.value||"")})}).then(r=>r.json()).then(j=>{toast(j.sent!=null?`Sent to ${j.sent} student${j.sent===1?"":"s"}.`:(j.message||"Couldn't send."));if(j.sent!=null){N_SEND=null;const box=document.getElementById("nanntext");if(box)box.value="";}}).catch(()=>toast("Couldn't send."));return;}
});
document.addEventListener("change",e=>{
  const m=e.target.closest("[data-nmute]");if(m){const P=nPrefs();const s=new Set(P.mute||[]);m.checked?s.delete(m.dataset.nmute):s.add(m.dataset.nmute);nSavePrefs({mute:[...s]});return;}
  if(e.target.name==="ntone"){nSavePrefs({tone:e.target.value});return;}
  if(e.target.id==="nquiet"){nSavePrefs({quiet:e.target.checked});}
});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&ST.nopen)nOpen(false,true);});
/* a tapped notification, when the Studio is already open, goes to the page it is about */
if("serviceWorker" in navigator)navigator.serviceWorker.addEventListener("message",e=>{const v=e.data&&e.data.hash;if(typeof v==="string"&&/^#[a-z]+(-\d+)?$/.test(v)&&ST&&ST.persona&&location.hash!==v)location.hash=v;});
/* On load: count today's visit, maybe one reminder, and keep server notes fresh while the tab is visible. */
function nBoot(){if(!ST||!ST.persona)return;const first=ST.nlastSeen;const today=nDayNum(Date.now());
  /* Dot speaks after the week's moves are here, so it never says a week is done when it isn't */
  const speak=()=>{const item=nMaybeNudge();ST.nlastSeen=today;save();if(item)setTimeout(()=>nPop(item),900);nRefreshBell();},wait=weekMovesReady();
  if(wait)wait.then(speak);else speak();
  if(nServerOn()){nFetch();clearInterval(N_POLL);N_POLL=setInterval(()=>{if(document.visibilityState==="visible")nFetch();},120000);}
  void first;}

/* start once the Studio has drawn a signed-in view */
{let booted=false;const _rn=render;render=function(){_rn.apply(this,arguments);if(!N_HOME(ST.view)){const pop=document.getElementById("npop");if(pop)pop.remove();}if(!booted&&ST.persona){booted=true;setTimeout(nBoot,400);}};}
