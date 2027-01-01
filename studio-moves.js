/* Weekly moves (Judge, Design, Say, Stretch), server-marked practice and hints.
   Runs after the rest of the Studio. Uses addView and addSlot (studio.src.html) and CLS (studio-server.js).

   MV       plain functions with no page in them: the open demo's own Answers API, the client meeting, word counts.
   DRAFT    what a student has typed and not saved yet. It stays on this device, under their name, until it is saved.
   answersApi()  one set of calls for both worlds: the class server, or MV.localApi in the open demo.
                 null in a class without server marking, which keeps the practice screens from studio-lessons.js.
   Shapes: "Answers API" in docs/FEATURE-CONTRACT.md. The screens read questions only from what these calls return. */
const MV=(()=>{
const TRIES=3,WRITTEN=["design","say","stretch"],ALL=["judge",...WRITTEN],STAGED=["call","pack","eval"];
const MIN={prompt:12,design:15,say:20,idea:3,better:8,ground:3,why:5,teach:8};
const nn=w=>String(w).padStart(2,"0");
const clone=x=>x==null?x:JSON.parse(JSON.stringify(x));
/* different words that contain a letter: typing one word many times doesn't add up */
const wordsIn=t=>new Set((String(t||"").toLowerCase().match(/[\p{L}\p{N}'’-]+/gu)||[]).filter(x=>/\p{L}/u.test(x))).size;
class ApiError extends Error{constructor(message,o){super(message);Object.assign(this,o||{});}}
const refuse=(message,o)=>{throw new ApiError(message,Object.assign({status:400},o));};
const FIELDS=[["user","User"],["decision","Decision"],["fail","Failure test"],["approver","Approver"]];

/* ---------- what is too short to save (the server checks the same) ---------- */
function shortfall(move,r){r=r||{};
  if(move==="design"){const f=r.fields||{},empty=FIELDS.filter(([k])=>!String(f[k]||"").trim());if(empty.length)return {at:empty[0][0],text:"Still empty: "+empty.map(x=>x[1]).join(", ")+"."};
    const n=wordsIn(FIELDS.map(([k])=>f[k]).join(" "));return n<MIN.design?{at:"user",text:`Say a little more. ${more(MIN.design-n)} across the card. A repeated word counts once.`}:null;}
  if(move==="idea"){const l=[0,1,2].map(i=>String((r.ideas||[])[i]||"")),i=l.findIndex(x=>wordsIn(x)<MIN.idea),flat=l.map(x=>x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim()),twin=[1,2].find(n=>flat.indexOf(flat[n])<n);
    return i>=0?{at:"own"+i,text:`Idea ${i+1} needs at least ${MIN.idea} different words. Rough is fine.`}:twin?{at:"own"+twin,text:`Idea ${twin+1} is the same as another one. Write a different one.`}:null;}
  const [t,min]=[move==="why"?r.why:r.text,MIN[move]||1];
  const n=wordsIn(t);return n<min?{text:`${n?"A little longer":"Nothing here yet"}. ${more(min-n)}. A repeated word counts once.`}:null;}
const more=n=>`${n} more word${n===1?"":"s"} to go`;

/* ---------- views, the same shape the server sends ---------- */
const RULE={design:"Counts once all four parts are filled in.",say:"Counts once your brief is saved.",stretch:"Counts once your three ideas are locked, one is pushed further, and you have chosen which to send."};
function writtenItem(m,move){if(!m)return null;
  if(move==="design")return {k:"design",task:m.design.task,fields:clone(m.design.fields),checks:[...m.design.checks]};
  if(move==="say"){const b=m.boss||m.say;return {k:"say",reader:m.say.reader,prompt:b.prompt,checks:[...b.checks]};}
  return {k:"stretch",problem:m.stretch.problem,limit:m.stretch.limit};}
/* Builds one view from an item with its key and the saved attempts. Nothing about the key gets out before the item is done. */
function buildView(MARK,it,atts,seed){const staged=STAGED.includes(it.k),before=atts.find(a=>a.stage==="before");
  const done=staged?atts.some(a=>a.stage==="after"):it.k==="prompt"?atts.length>0:atts.some(a=>a.correct===true)||atts.length>=TRIES;
  const item=MARK.redactItem(it,seed);delete item.hint;
  const ai=!before?null:it.k==="call"?MARK.aiFor(it):it.k==="pack"?MARK.packReply(it,before.response.sel):it.k==="eval"?{cases:MARK.evalResults(it)}:null;
  return {id:it.id,v:it.v,week:it.week,comp:it.comp,move:it.move||"judge",item,
    attempts:atts.map(a=>Object.assign(clone(a),{correct:!done&&a.stage==="before"?null:a.correct,detail:done?clone(a.detail)||{}:{}})),
    left:done?0:staged?1:TRIES-atts.length,done,locked:!!before,hint:!done&&!staged&&atts.some(a=>a.correct===false)&&it.hint?it.hint:null,ai,reveal:done?MARK.revealItem(it):null};}
function writtenView(m,move,w,atts){const item=writtenItem(m,move),before=atts.find(a=>a.stage==="before"),done=move==="stretch"?atts.some(a=>a.stage==="after"):atts.length>0;
  const example=move==="design"?m.design.example:move==="say"?(m.boss||m.say).example:null;
  return {id:`w${nn(w)}-${move}`,v:1,week:w,move,item,attempts:clone(atts),done,locked:!!before,hint:null,rule:RULE[move],ai:move==="stretch"&&before?{idea:m.stretch.sample,technique:clone(m.stretch.technique)||null}:null,reveal:done&&example?{example:clone(example)}:null};}

/* ---------- the open demo answers the same calls in the page ----------
   db() returns the saved answers {itemId:[attempt]}; commit() saves them. week, items and moves come from the week files. */
function localApi({MARK,sets,moves,required,now,thisWeek,dueAt,db,commit,sample}){
  const items=w=>{const q=moves[w]&&moves[w].matched;return [...(sets[w]||[]),...(q?[Object.assign({id:`w${nn(w)}-matched`,v:1,week:+w,move:"judge",measured:true,k:"mcq"},q)]:[])];};
  const atts=id=>(db()[id]||[]);
  const viewOf=(w,id)=>{const m=/^w\d\d-(design|say|stretch)$/.exec(id);if(m)return moves[w]?writtenView(moves[w],m[1],w,atts(id)):null;const it=items(w).find(x=>x.id===id);return it?buildView(MARK,it,atts(id),"demo"):null;};
  function movesOf(w){const its=items(w),have=its.filter(it=>atts(it.id).some(a=>a.stage!=="before")).length;
    const o={judge:{need:its.length,have,done:its.length>0&&have>=its.length}};for(const k of WRITTEN){const v=viewOf(w,`w${nn(w)}-${k}`),d=!!v&&v.done;o[k]={need:1,have:d?1:0,done:d};}return o;}
  const credited=(w,m)=>(required[w]||[]).length>0&&required[w].every(k=>m[k].done);
  function week(w){w=+w;const m=movesOf(w);return {week:w,now:now(),dueAt:dueAt(w),open:true,late:false,ended:false,required:[...(required[w]||[])],items:items(w).map(it=>viewOf(w,it.id)),
    written:moves[w]?Object.fromEntries(WRITTEN.map(k=>[k,viewOf(w,`w${nn(w)}-${k}`)])):null,notOpened:[],moves:m,credited:credited(w,m)};}
  function answer({itemId,stage,response,sendId}){const w=+String(itemId).slice(1,3),v=viewOf(w,itemId);if(!v)refuse("That question isn't in this course.",{status:404});
    const list=db()[itemId]||[],out=a=>{const now=viewOf(w,itemId),m=movesOf(w);return {answer:clone(now.attempts.find(x=>x.sendId===a.sendId)),view:now,moves:m,credited:credited(w,m)};};
    const same=list.find(a=>a.sendId===sendId);if(same)return out(same);
    const add=(r,correct,detail)=>{const a={stage,attempt:list.filter(x=>x.stage===stage).length+1,response:clone(r),correct,detail:detail||{},at:new Date(now()).toISOString(),sendId,week:thisWeek()};db()[itemId]=[...list,a];commit();return out(a);};
    const mv=v.item.k;
    if(mv==="design"||mv==="say"){if(stage!=="only")refuse("Wrong step.");const s=shortfall(mv,response);if(s)refuse(s.text);return add(response,null);}
    if(mv==="stretch"){if(v.done)refuse("You already finished this one.",{status:409,view:v});
      if(stage==="before"){if(v.locked)refuse("Your ideas are already locked.",{status:409,view:v});const s=shortfall("idea",response);if(s)refuse(s.text);return add({ideas:response.ideas,own:response.ideas.join("\n")},null);}
      if(!v.locked)refuse("Your own ideas come first.");const s=shortfall("better",{text:response.better})||shortfall("ground",{text:response.ground});if(s)refuse(s.text);
      if(!["kept","changed","rejected"].includes(response.ai))refuse("Choose which idea you would send.");const z=shortfall("why",response);if(z)refuse(z.text);return add({better:response.better,ground:response.ground,ai:response.ai,why:response.why},null);}
    const it=items(w).find(x=>x.id===itemId),staged=STAGED.includes(it.k);
    if(it.k==="prompt"){const s=shortfall("prompt",response);if(s)refuse(s.text);return add(response,null,{textOk:true});}
    if(v.done)refuse("You already finished this one.",{status:409,view:v});
    if(staged?stage==="only":stage!=="only")refuse("Wrong step.");
    if(stage==="before"&&v.locked)refuse("Your first answer is already locked.",{status:409,view:v});
    if(stage==="after"&&!v.locked)refuse("Your own answer comes first.");
    if(it.k==="teach"){const s=shortfall("teach",response);if(s)refuse(s.text);}
    if(stage==="before"&&it.k==="pack"){if(!MARK.packReply(it,response.sel))refuse("Choose at least one source.");return add({sel:response.sel},null);}
    if(stage==="before"&&it.k==="eval"){const want=MARK.evalResults(it),s=response.sort||{};if(!want.every(c=>s[c.id]===0||s[c.id]===1))refuse("Decide every order first.");return add({sort:response.sort},want.every(c=>s[c.id]===c.who));}
    const lock=stage==="after"&&it.k!=="call"?list.find(a=>a.stage==="before").response:null;const r=lock?Object.assign({},response,lock):response;
    const m=MARK.markItem(it,stage,r);if(m.correct===null)refuse("That answer can't be read. Choose again.");return add(r,m.correct,m.detail);}
  /* the same numbers the server works out: first tries on marked items, newer weeks weigh more */
  function progress(lines,lineOf){const S=sample?sample():{first:{},ai:{},weeks:{}},cur=thisWeek(),firsts=[],ai={caught:0,missed:0,trusted:0,doubted:0};
    for(const w of Object.keys(sets).map(Number))for(const it of items(w)){const a=atts(it.id);let ok=null;
      if(it.measured&&a.length&&(!STAGED.includes(it.k)||a.some(x=>x.stage==="after")))ok=it.k==="pack"?a[a.length-1].correct:a[0].correct;else if(it.id in S.first)ok=S.first[it.id];
      if(ok!==null)firsts.push({week:w,line:lineOf(it.comp),ok});
      if(it.k!=="call")continue;const fin=a.find(x=>x.stage==="after"),kind=fin?callKind(it.ai.pick===it.a,fin.correct,fin.response.pick===MARK.aiFor(it).pick):S.ai[it.id];if(kind)ai[kind]++;}
    const share=(rows,at)=>{let n=0,d=0;for(const r of rows){const k=Math.pow(.85,Math.max(0,at-r.week));d+=k;if(r.ok)n+=k;}return d?n/d:null;};
    return {lines:lines.map(l=>{const rows=firsts.filter(r=>r.line===l.id),shown=rows.length>=10,old=rows.filter(r=>r.week<cur);return {id:l.id,name:l.name,answered:rows.length,right:shown?share(rows,cur):null,lastWeek:shown&&old.length>=10?share(old,cur-1):null,shown};}),
      weeks:Object.keys(sets).map(w=>{const m=movesOf(w),s=S.weeks[w]||[];for(const k of s)if(!m[k].done)m[k]=Object.assign({},m[k],{done:true});return {week:+w,required:[...(required[w]||[])],moves:m,credited:credited(w,m),late:false};}),ai};}
  return {local:true,week,answer,progress,reset:w=>{const o=db();for(const id of Object.keys(o))if(+id.slice(1,3)===+w)delete o[id];commit();}};}
/* what a final call says about the AI. A call that is wrong in its own way counts as none of the four. */
function callKind(aiRight,right,sameAsAi){return aiRight?(right?"trusted":"doubted"):right?"caught":sameAsAi?"missed":null;}

/* practice answers saved in the demo before the moves existed (positions, in lwork) become attempts */
function fromOld(MARK,it,st){if(!st)return [];const r=s=>MARK.responseOf(it,st,s),mk=(stage,attempt,response,correct)=>({stage,attempt,response,correct,detail:{},at:null,sendId:`old-${it.id}-${stage}-${attempt}`,week:it.week});
  const mark=(stage,resp)=>MARK.markItem(it,stage,resp);
  if(it.k==="call"){if(st.first==null)return [];const a=[mk("before",1,r("before"),mark("before",r("before")).correct)];if(st.fin!=null)a.push(mk("after",1,r("after"),mark("after",r("after")).correct));return a;}
  if(it.k==="pack"||it.k==="eval"){if(!st.done)return [];const f=r("after"),m=mark("after",f);if(m.correct===null)return [];return [mk("before",1,it.k==="pack"?{sel:f.sel}:{sort:f.sort},it.k==="eval"?m.detail.sortOk:null),mk("after",1,f,m.correct)];}
  if(it.k==="prompt")return st.tries&&wordsIn(st.text)>=MIN.prompt?[mk("only",1,r("only"),null)]:[];
  if(it.k==="teach"&&!st.taught||it.k==="ledger"&&!st.done||!st.tries)return [];
  const last=r("only"),m=mark("only",last);if(m.correct===null)return [];
  const n=Math.min(st.tries,TRIES);return [...Array.from({length:n-1},(_,i)=>mk("only",i+1,null,false)),mk("only",n,last,m.correct)];}

/* ---------- the client meeting: no AI, whole words only ---------- */
const tokens=t=>String(t||"").toLowerCase().replace(/(\d),(?=\d{3}\b)/g,"$1").replace(/[’']/g,"").split(/[^a-z0-9]+/).filter(Boolean);
const sameWord=(a,b)=>a===b||a+"s"===b||a===b+"s";
function hits(said,phrase){const p=tokens(phrase);if(!p.length)return 0;for(let i=0;i+p.length<=said.length;i++)if(p.every((x,j)=>sameWord(x,said[i+j])))return p.length;return 0;}
/* The fact a question reaches, or null. Longer matches win, then facts not told yet, then the order in the file. */
function clientFact(client,question,told){const said=tokens(question);let best=null;
  client.facts.forEach((f,i)=>{const score=f.ask.reduce((s,p)=>s+hits(said,p),0);if(!score)return;const c={f,score,fresh:!(told||[]).includes(f.id),i};
    if(!best||c.score>best.score||(c.score===best.score&&c.fresh&&!best.fresh))best=c;});
  return best?best.f:null;}

/* how alike two texts are, by their longer words only. It says nothing about the ideas. */
const COMMON=new Set("about after also because been before being each from have into just like make more most need only other over should some than that their them then there they this those very want were what when which will with would your could every".split(" "));
function overlap(mine,theirs){const pick=t=>new Set(tokens(t).filter(x=>x.length>3&&!COMMON.has(x)).map(x=>x.replace(/s$/,"")));const a=pick(mine),b=pick(theirs);if(!a.size)return null;const n=[...a].filter(x=>b.has(x)).length/a.size;return n>=.5?"many":n>=.25?"some":"few";}

/* ---------- drafts ---------- */
/* box: {get(key), set(key, value or null), keys()}. One record per item: {d: the working answer, send: an answer on its way}. */
function drafts(box){const mem={};let shut=false;
  const get=id=>{if(!(id in mem))mem[id]=box.get(id)||{};return mem[id];};
  const put=id=>{if(shut)return;const x=mem[id];box.set(id,x&&Object.keys(x).length?x:null);};
  return {get,put,drop(id){mem[id]={};put(id);},ids:()=>[...new Set([...box.keys(),...Object.keys(mem)])],shut(on){shut=on;},isShut:()=>shut};}
return {TRIES,MIN,ALL,WRITTEN,STAGED,FIELDS,ApiError,wordsIn,shortfall,buildView,writtenView,localApi,callKind,fromOld,clientFact,hits,tokens,overlap,drafts,nn};
})();

/* ---------- the two worlds ---------- */
const DRAFT=(()=>{
  if(!window.CLS)return MV.drafts({get:k=>(ST.mvdraft||{})[k],set(k,v){const o=ST.mvdraft||(ST.mvdraft={});if(v)o[k]=v;else delete o[k];save();},keys:()=>Object.keys(ST.mvdraft||{})});
  /* Same prefix as the AI text, so signing out clears it. When the sign-in ends without that, it waits for its owner (studio-account.js). */
  const pre="cai-aitext:"+CLS.user.id+":move:";let full=false;
  return MV.drafts({get(k){try{return JSON.parse(localStorage.getItem(pre+k)||"null");}catch(e){return null;}},
    set(k,v){try{if(v)localStorage.setItem(pre+k,JSON.stringify(v));else localStorage.removeItem(pre+k);}catch(e){if(!full){full=true;toast("This browser can't keep drafts. Save your work before you leave the page.");}}},
    keys(){try{return Object.keys(localStorage).filter(k=>k.startsWith(pre)).map(k=>k.slice(pre.length));}catch(e){return [];}}});})();

/* The demo's Maya has a history: weeks before this one count as done in My progress. Real answers replace the sample. */
function mvSample(){const first={},ai={},weeks={},r=rng(41),miss={7:["stretch"],10:["judge"]};
  for(let w=1;w<NOW;w++){weeks[w]=MV.ALL.filter(k=>!(miss[w]||[]).includes(k));if(!weeks[w].includes("judge"))continue;
    for(const it of LSETS[w]){const x=r(),y=r();if(it.measured)first[it.id]=x<.52+w*.03;if(it.k==="call"){const right=it.ai.pick===it.a;ai[it.id]=MV.callKind(right,y<(right?.85:.62),true);}}}
  return {first,ai,weeks};}
const answersApi=(()=>{let api;
  const http=async(method,path,body)=>{let r;const net=()=>new MV.ApiError(window.CAI_ACCOUNT&&CAI_ACCOUNT.why()||"You seem to be offline.",{retry:true});
    try{r=await fetch("/api/c"+path,{method,headers:{"content-type":"application/json","x-cai-csrf":"1"},body:body?JSON.stringify(body):undefined});}catch(e){throw net();}
    const j=await r.json().catch(()=>null);if(r.ok&&j)return j;
    throw new MV.ApiError((j&&j.message)||"The class server didn't answer.",{status:r.status,retry:r.ok||r.status>=500||r.status===429,view:j&&j.view});};
  function demo(){const db=()=>ST.answers||(ST.answers={});
    for(const it of Object.values(LSETS).flat())if(!db()[it.id]){const a=MV.fromOld(MARK,it,(ST.lwork||{})[it.id]);if(a.length)db()[it.id]=a;}
    const L=MV.localApi({MARK,sets:LSETS,moves:MOVES,required:WEEK_MOVES,now:()=>Date.now(),thisWeek:()=>NOW,db,commit:()=>save(),sample:mvSample,
      dueAt:w=>{const d=LV(w).due;return Date.parse(`${d}, 2027 23:59:59 GMT-0${Date.parse(d+", 2027")<Date.parse("Mar 14, 2027")?5:4}00`);}});
    return Object.assign(L,{progress:(p=>()=>p(SKILL_LINES,lineOf))(L.progress)});}
  return ()=>{if(api!==undefined)return api;
    if(!window.CLS)api=demo();
    else if(!CLS.features.serverMarking||CLS.role!=="student")api=null;
    else api={local:false,week:w=>http("GET","/me/weeks/"+w),answer:b=>http("POST","/me/answers",b),progress:()=>http("GET","/me/progress")};
    return api;};})();

/* =================== screens =================== */
/* Which week and move is open lives in ST.mv {w, m, i}. WK holds the weeks as the API last gave them. */
const MVS=(function(){
const API=answersApi();if(!API)return null;
const NAME={judge:"Judge it",design:"Design it",say:"Say it",stretch:"Stretch it"};
const WHAT={judge:"Decide first. Then see what the AI said.",design:"A card with four parts: who uses it, what it decides, how it fails, who approves.",say:"A short brief that a busy person can act on.",stretch:"Three ideas of your own first. Then beat the AI's."};
const KIND=Object.assign({},LKIND,{call:"Your call, then the AI's",mcq:"Choose one",teach:"Dot got one wrong"});
const WK={},ERR={},BUSY={},LOADING={},SEEN={},AFTER=[];/* AFTER: what other cards do when a week has loaded or changed */
const q=s=>document.querySelector(s);
const wid=(w,k)=>`w${MV.nn(w)}-${k}`;
const time=t=>t?new Date(t).toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"}):"";
const dueText=wk=>wk&&wk.dueAt?new Date(wk.dueAt).toLocaleString("en-US",{timeZone:"America/New_York",weekday:"short",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}):"";
function timeLeft(wk){if(API.local||!wk.dueAt||wk.late)return "";const h=(wk.dueAt-wk.now)/36e5;return h<=0?"":h<1?", less than an hour left":h<36?`, ${Math.round(h)} hour${Math.round(h)===1?"":"s"} left`:`, ${Math.round(h/24)} days left`;}
const list=a=>a.length<2?a.join(""):a.slice(0,-1).join(", ")+" and "+a[a.length-1];
const newId=()=>window.crypto&&crypto.randomUUID?crypto.randomUUID():"s"+Date.now().toString(36)+Math.random().toString(36).slice(2,12);
const own=v=>v.attempts.filter(a=>a.stage!=="before").pop()||null,before=v=>v.attempts.find(a=>a.stage==="before")||null;

/* ---- loading a week ---- */
function took(w,d){WK[w]=d;SEEN[w]=Date.now();delete ERR[w];if(d.items)d.items=[...d.items.filter(v=>v.item.k==="call"),...d.items.filter(v=>v.item.k!=="call")];markStep(w);return d;}
function ensure(w,fresh){if(API.local){took(w,API.week(w));return WK[w];}
  if(ERR[w]&&!fresh)return WK[w];// it failed: wait for Try again, or drawing the message would ask the server again without end
  if(LOADING[w]||(WK[w]&&!(fresh&&Date.now()-SEEN[w]>30000)))return WK[w];
  LOADING[w]=true;API.week(w).then(d=>{took(w,d);resend(w);},e=>{if(!WK[w])ERR[w]=e.message;}).then(()=>{LOADING[w]=false;redraw(w);});return WK[w];}
function redraw(w){const b=q("#mvBoard");if(b&&ST.view==="week"&&(ST.week||NOW)===w)b.innerHTML=boardHTML(w);if(ST.view==="moves"&&cur().w===w)draw();AFTER.forEach(f=>f(w));}
/* the Check step of the week is this week's Judge move, so practice XP and the week's steps keep working */
function markStep(w){const d=WK[w],id=`w${w}-practice`;if(!d||!d.moves||!d.moves.judge.done||ST.done[id]&&ST.quiz["w"+w])return;
  const m=d.items.filter(v=>v.item.measured),ok=m.filter(v=>v.attempts.some(a=>a.correct)).length,score=m.length?ok/m.length:0;
  ST.quiz["w"+w]={ok:score>=.6,score,tries:1,set:true};
  if(!ST.done[id]){ST.done[id]=true;if(API.local){logEvent("completed",id,w,{score:Math.round(score*100)/100});ST.lrev=[...new Set([...(ST.lrev||[]),...m.filter(v=>v.done&&!v.attempts.some(a=>a.correct)).map(v=>v.id)])];}}save();}
if(window.CLS&&CLS.boot.practice)for(const [w,p] of Object.entries(CLS.boot.practice))if(p&&p.done){ST.done[`w${w}-practice`]=true;ST.quiz["w"+w]={ok:p.score>=.6,score:p.score,tries:1,set:true};}

/* ---- sending: one answer at a time per item, the same sendId until it lands ---- */
/* the words in an answer, so a refused one can still be copied */
const typed=r=>r.fields?MV.FIELDS.map(([k,l])=>`${l}: ${r.fields[k]||""}`).join("\n"):r.text||(r.ideas||[]).join("\n")||[r.better,r.ground,r.why].filter(Boolean).join("\n");
async function send(w,id,stage,response,after){const s=DRAFT.get(id);if(BUSY[id])return false;
  if(!s.send)s.send={stage,response,sendId:newId()};delete s.err;delete s.fail;DRAFT.put(id);BUSY[id]=true;draw();
  let ok=false,stale=false;
  try{const r=await API.answer(Object.assign({itemId:id},s.send));put(w,r);DRAFT.drop(id);ok=true;}
  catch(e){if(e.retry){s.fail=e.message;}else{const mine=typed(s.send.response);delete s.send;if(e.view){put(w,{view:e.view});DRAFT.drop(id);Object.assign(DRAFT.get(id),{err:e.message},mine?{kept:mine}:{});}else{s.err=e.message;if(e.status===403&&mine)s.kept=mine;}if(e.status===403||e.status===409)stale=true;}DRAFT.put(id);}
  delete BUSY[id];redraw(w);
  if(ST.view==="moves"&&cur().w===w)focusOn(ok?(after||"#mvfb"):"#mverr");
  if(stale&&!API.local){SEEN[w]=0;ensure(w,true);}// the deadline or another tab moved on: get the week again
  return ok;}
const TICK={n:0};
function put(w,r){TICK.n++;const d=WK[w];if(!d)return;const v=r.view,i=d.items.findIndex(x=>x.id===v.id);
  if(i>=0)d.items[i]=v;else for(const k of MV.WRITTEN)if(d.written&&d.written[k]&&d.written[k].id===v.id)d.written[k]=v;
  if(r.moves)d.moves=r.moves;if(r.credited!=null)d.credited=r.credited;SEEN[w]=Date.now();markStep(w);}
function resend(w){for(const id of DRAFT.ids())if(+id.slice(1,3)===w){const s=DRAFT.get(id);if(s.send)send(w,id,s.send.stage,s.send.response,"#mvh");}}
const resendAll=()=>Object.keys(WK).forEach(w=>resend(+w));addEventListener("online",resendAll);addEventListener("cai-back",resendAll);

/* ---- the four moves as points on a line, with Dot on the open one ---- */
const Y=[78,66,54,42];
function stateOf(d,k){const m=d.moves[k];if(m.done)return "Done";if(k==="judge")return m.have?`${m.have} of ${m.need}`:"";
  const v=d.written&&d.written[k];if(!v)return "";if(v.locked)return "Started";return hasDraft(v.id)?"Draft":"";}
function hasDraft(id){const x=DRAFT.get(id);return !!(x.send||x.d&&Object.values(x.d).some(v=>typeof v==="string"?v.trim():v&&typeof v==="object"&&Object.values(v).some(Boolean)));}
function trackHTML(w,d,on){const X=[12.5,37.5,62.5,87.5],p=(a)=>a.map((i,j)=>(j?"L":"M")+X[i]+" "+Y[i]).join(" ");let run=0;while(run<4&&d.moves[MV.ALL[run]].done)run++;
  return `<nav class="mvt" aria-label="This week's four moves"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="ahead" d="${p([0,1,2,3])}"/>${run>1?`<path class="ln" d="${p([0,1,2,3].slice(0,run))}"/>`:""}</svg>
   <ol>${MV.ALL.map((k,i)=>{const done=d.moves[k].done,st=stateOf(d,k);return `<li><button data-mvx="open|${k}" ${on===k?'aria-current="step"':""}><span class="mvpt ${done?"done":""}" style="top:${Y[i]*1.2}px">${on===k?`<span class="mvdot">${dotSVG(done?"happy":"meh")}</span>`:""}<i aria-hidden="true">${done?"✓":i+1}</i></span><span class="mvn"><span class="sr-only">Move ${i+1}: </span>${NAME[k].replace(" it","")}<span class="sr-only"> it</span></span><small>${st||(d.required.includes(k)?"To do":"Optional")}</small></button></li>`;}).join("")}</ol></nav>`;}
const openMoves=d=>d.required.filter(k=>!d.moves[k].done);
function countsLine(d){const left=openMoves(d),n=d.required.length;
  if(d.ended)return "The class has ended, so this is read only.";
  if(!n)return "These moves are practice this week. They don't count for credit.";
  const undated=!API.local&&!d.dueAt,noDate="Your instructor hasn't set the class dates yet, so there is no due date and no credit so far. Your work is saved.";
  const j=d.moves.judge,name=k=>NAME[k]+(k==="judge"&&j.have?` (${j.need-j.have} left)`:"");
  if(!left.length)return `<b>All ${n===4?"four":n} moves done.</b> ${d.credited?`Week ${d.week} counts.`:undated?noDate:"They were finished after the due date, so ask your instructor about credit."}`;
  return `<b>${n-left.length} of ${n} done.</b> Still to do: ${list(left.map(name))}. ${undated?noDate:d.late?`This week was due ${dueText(d)}. You can still do the work, but credit for it is up to your instructor.`:`Due ${dueText(d)}${timeLeft(d)}.`}`;}
const fair='You get credit for doing the work, not for being right.';

/* ---- the card on the week page ---- */
function boardHTML(w){const d=WK[w];
  if(!d)return ERR[w]?`<h3 id="mvBh">This week's four moves</h3><p role="alert">${esc(ERR[w])} Your saved work is safe.</p><button class="btn sm" data-mvx="reload|${w}">Try again</button>`:`<h3 id="mvBh">This week's four moves</h3><p class="soft" role="status">Getting your moves…</p>`;
  if(!d.open)return `<h3 id="mvBh">This week's four moves</h3><p>Week ${w} opens ${d.opensAt?esc(new Date(d.opensAt).toLocaleDateString("en-US",{timeZone:"America/New_York",weekday:"long",month:"long",day:"numeric"})):"later"}.</p>`;
  const left=openMoves(d),k=left[0]||MV.ALL.find(x=>!d.moves[x].done),busy=k&&(k==="judge"?d.moves.judge.have:stateOf(d,k));
  return `<div class="mvbh"><h3 id="mvBh">This week's four moves</h3>${d.credited?'<span class="ux-state done">Counts</span>':""}</div>
   ${Number(w)===4&&ST.persona==="student"?'<div class="mvflorida"><button type="button" class="btn alt" data-w4help>Get setup help or draft a TA message</button><span class="small soft">Optional · Ungraded</span></div>':""}
   ${Number(w)===3?'<div class="mvflorida"><button type="button" class="btn alt" data-florida-lab>Explore a worked example — Florida</button><span class="small soft">Optional · Ungraded · 5 minutes</span></div>':""}${trackHTML(w,d,k)}
   <p class="mvline">${countsLine(d)}</p>
   <div class="row">${k&&!d.ended?`<button class="btn" data-mvx="open|${k}">${busy?"Go on with":"Start"} ${NAME[k]}</button><span class="small soft mvwhat">${WHAT[k]}</span>`:`<button class="btn alt" data-mvx="open|judge">Look back at your moves</button>`}</div>
   <p class="small soft">${fair}${API.local&&w<NOW?" In the sample history Maya has already finished this week. Try its moves yourself.":""}</p>${d.corrected?'<p class="small">Your instructor corrected the credit for this week.</p>':""}`;}
addSlot({view:"week",role:"student",after:".ux-factrow",html(){const w=ST.week||NOW;ensure(w,true);return `<section id="mvBoard" class="mvboard" aria-labelledby="mvBh">${boardHTML(w)}</section>`;}});

/* ---- the open move ---- */
function cur(){const s=ST.mv||(ST.mv={w:ST.week||NOW,m:"judge",i:null});return s;}
function openMove(w,m){delete ERR[w];ST.mv={w,m,i:null};ST.week=w;if(ST.view==="moves"){save();draw();focusOn("#mvh",true);}else go("moves");}
function pageHTML(){const {w,m}=cur(),d=ensure(w);
  const crumb=`<nav class="ux-crumb" aria-label="Breadcrumb"><button class="link" data-go='{"view":"week","week":${w}}'>Week ${w}</button> <span aria-hidden="true">›</span> <span>${NAME[m]}</span></nav>`;
  if(!d||!d.open)return `${crumb}<h2 id="mvh" tabindex="-1">${NAME[m]}</h2>${boardHTML(w).replace(/<h3[^>]*>[^<]*<\/h3>/,"")}`;
  const n=MV.ALL.indexOf(m)+1;
  return `${crumb}${trackHTML(w,d,m)}
   <div class="mvhead"><h2 id="mvh" tabindex="-1">${NAME[m]}</h2><p class="mvmeta">Move ${n} of 4${d.late||d.ended||!dueText(d)?"":` · due ${dueText(d)}${timeLeft(d)}`}</p></div>
   ${d.late||d.ended?`<p class="note">${countsLine(d)}</p>`:""}
   ${m==="judge"?judgeHTML(w,d):m==="design"?designHTML(w,d):m==="say"?sayHTML(w,d):stretchHTML(w,d)}`;}
addView({id:"moves",title:"This week's moves",roles:["student"],nav:false,html:()=>`<div class="page mv" id="mvroot">${pageHTML()}</div>`,bind:bindCounts});

/* Redrawing keeps the place: the same control has focus, with the same text selected. */
function mark(){const a=document.activeElement;if(!a||!a.closest||!a.closest("#mvroot"))return null;const key=a.id?"#"+CSS.escape(a.id):a.dataset.mvx?`[data-mvx="${CSS.escape(a.dataset.mvx)}"]`:null;if(!key)return null;let sel=null;try{sel=[a.selectionStart,a.selectionEnd];}catch(e){}return {key,sel,text:a.value};}
function back(f){if(!f)return;const el=q("#mvroot "+f.key);if(!el||el.disabled)return;el.focus({preventScroll:true});if(f.sel&&f.sel[0]!=null)try{el.setSelectionRange(...f.sel);}catch(e){}}
function draw(){const root=q("#mvroot");if(!root||ST.view!=="moves")return;const f=mark();root.innerHTML=pageHTML();bindCounts();back(f);}
function focusOn(sel,top){const el=q("#mvroot "+sel)||q("#mvh");if(!el)return;el.focus({preventScroll:true});if(top)scrollTo(0,0);else el.scrollIntoView({block:el.offsetHeight>innerHeight-180?"start":"nearest"});}
{const _r=render;render=function(){const f=ST.view==="moves"?mark():null;_r();if(f&&ST.view==="moves"&&!q("#mvroot :focus"))back(f);};}

/* ---- shared pieces ---- */
const S=id=>{const s=DRAFT.get(id);if(!s.d)s.d={};return s;};
const lockSVG='<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2M3 7h10v7H3z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';
function noteHTML(id){const s=DRAFT.get(id);
  if(BUSY[id])return '<p class="mvst" role="status">Saving…</p>';
  if(s.fail)return `<div class="mverr" id="mverr" tabindex="-1" role="alert"><p><b>Not sent yet.</b> ${esc(s.fail)} Your answer is kept on this device.</p><button class="btn sm" data-mvx="retry|${id}">Try again</button></div>`;
  if(s.err)return `<div class="mverr" id="mverr" tabindex="-1" role="alert"><p>${esc(s.err)}</p>${s.kept?`<details><summary>What you typed, not saved</summary><p class="mvtext">${esc(s.kept)}</p></details>`:""}</div>`;
  return "";}
function goBtn(id,label,act){const b=BUSY[id],s=DRAFT.get(id);return s.fail||over()?"":`<button class="btn" data-mvx="${act}|${id}" ${b?'aria-disabled="true"':""}>${b?"Saving…":label}</button>`;}
const over=()=>!!(WK[cur().w]||{}).ended;// the class has ended: everything is read only
const frozen=id=>!!DRAFT.get(id).send||over();
/* one choice out of several, as radio buttons; the button below it commits */
function pickHTML(id,name,opts,val,o){o=o||{};const off=frozen(id);return `<fieldset class="mvopts"><legend class="${o.quiet?"sr-only":""}">${esc(o.legend||"Your answer")}</legend>${opts.map((x,i)=>{const no=(o.tried||[]).includes(x.id);return `<label class="${no?"no":""}"><input type="radio" id="mvo-${name}-${i}" name="mv-${name}" data-mvf="${id}|${name}" value="${esc(x.id)}" ${val===x.id?"checked":""} ${off||no?"disabled":""}><span>${esc(x.t)}${no?' <em>You tried this</em>':""}</span></label>`;}).join("")}</fieldset>`;}
/* the finished version of a choice: words mark the right one and the student's own, not only color */
function shownHTML(opts,right,mine){return `<ul class="mvshown">${opts.map(x=>`<li class="${x.id===right?"right":x.id===mine?"wrong":""}"><span>${esc(x.t)}</span>${x.id===right||x.id===mine?`<em>${x.id===right&&x.id===mine?"Yours, and right":x.id===right?"Right answer":"Yours"}</em>`:""}</li>`).join("")}</ul>`;}
const T=(opts,id)=>(opts.find(x=>x.id===id)||{}).t||"";
function areaHTML(id,key,label,o){o=o||{};const s=S(id);return `<div class="mvf"><label for="mvt-${key}">${label}</label>${o.help?`<p class="small soft" id="mvh-${key}">${esc(o.help)}</p>`:""}<textarea id="mvt-${key}" data-mvf="${id}|${key}" rows="${o.rows||4}" maxlength="4000" ${o.help?`aria-describedby="mvh-${key}"`:""} ${frozen(id)?"readonly":""}>${esc(s.d[key]||"")}</textarea>${o.count?`<p class="mvcount tiny soft" data-mvcount="${o.count}|${id}|${key}"></p>`:""}</div>`;}
function bindCounts(){document.querySelectorAll("#mvroot [data-mvcount]").forEach(el=>{const [kind,id,key]=el.dataset.mvcount.split("|"),t=(S(id).d[key]||""),miss=MV.shortfall(kind,{own:t,why:t,text:t});
  const n=words(t);el.textContent=`${n} word${n===1?"":"s"}.${miss&&n?" "+miss.text.split(". ")[1]+".":""}${t.trim()?" Draft kept on this device.":""}`;});
  const fl=q("#mvleft");if(fl){const f=S(fl.dataset.id).d,e=MV.FIELDS.filter(([k])=>!String(f[k]||"").trim()).map(x=>x[1]);fl.textContent=e.length?"Still empty: "+e.join(", ")+".":"All four parts have something in them. Draft kept on this device.";}}
const savedAt=a=>a&&a.at?`Saved ${time(a.at)}`:"Saved";

/* ---- Move 1: Judge it ---- */
const goes=d=>d.items.filter(v=>v.done).length;
function curItem(d){const s=cur();if(s.i==="end")return null;return d.items.find(v=>v.id===s.i)||d.items.find(v=>!v.done)||null;}
function judgeHTML(w,d){const v=curItem(d),n=d.items.length,left=n-goes(d);
  const dots=`<ol class="mvqs" aria-label="Quick checks">${d.items.map((x,i)=>`<li><button data-mvx="item|${x.id}" class="${x.done?"done":x.attempts.length?"part":""}" ${v&&x.id===v.id?'aria-current="true"':""} aria-label="Check ${i+1}${x.done?", done":x.attempts.length?", started":""}">${x.done?"✓":i+1}</button></li>`).join("")}</ol>`;
  if(!v)return dots+finishHTML(w,d,"judge",judgeRecap(d));
  const i=d.items.indexOf(v),it=v.item,own=v.id.endsWith("-matched");
  return `${dots}<section class="mvcard" aria-labelledby="mvqh"><p class="mvk"><b>Check ${i+1} of ${n}</b><span>${esc(own?"Without AI: work it out yourself":KIND[it.k]||"")}</span><span>${esc(LN[lineOf(v.comp)]||"")}</span>${typeof improveMark==="function"?improveMark(w,v.id):""}<span class="mvr">${left===1?"1 left":left+" left"}</span></p>
   ${it.obj?`<p class="lobj"><b>Goal:</b> ${esc(it.obj)}</p>`:""}
   <h3 id="mvqh" tabindex="-1">${esc(it.k==="call"?it.case:it.k==="blank"?it.q.replace("___","_____"):it.q)}</h3>
   ${it.ev?`<ul class="small">${it.ev.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`:""}${it.table?lsTableHTML(it.table):""}
   ${(BODY[it.k]||BODY.mcq)(w,v,it)}
   ${d.ended||BUSY[v.id]||frozen(v.id)||DRAFT.get(v.id).err?noteHTML(v.id):""}
   ${v.done?`<div class="row mvnext">${nextBtn(d,v)}</div>`:""}</section>`;}
function nextBtn(d,v){const i=d.items.indexOf(v),nx=[...d.items.slice(i+1),...d.items.slice(0,i)].find(x=>!x.done);return nx?`<button class="btn" data-mvx="item|${nx.id}">Next check</button>`:`<button class="btn" data-mvx="item|end">Finish Judge it</button>`;}
function judgeRecap(d){const m=d.items.filter(v=>v.item.measured&&v.item.k!=="pack"),a=m.filter(v=>v.done&&v.attempts[0]&&v.attempts[0].correct).length;return m.length?`You did ${d.items.length} checks and got ${a} right on the first try. It doesn't change your credit.`:"";}
/* wrong tries leave the options they ruled out */
const tried=v=>v.attempts.filter(a=>a.correct===false&&a.response).map(a=>a.response.pick);
function tryAgain(v){if(v.done||!v.attempts.length||v.locked)return "";const n=v.left;return `<div class="mvhint" id="mvfb" tabindex="-1"><p><b>Not that one.</b> ${n===1?"One try left.":n+" tries left."}</p>${v.hint?`<p><b>Hint:</b> ${esc(v.hint)}</p>`:""}</div>`;}
function why(v,o){o=o||{};const r=v.reveal||{},ok=(own(v)||{}).correct,n=v.attempts.length;
  return `<div class="mvwhy ${ok?"ok":""}" id="mvfb" tabindex="-1"><p><b>${esc(o.head||(ok?(n>1&&!v.locked?`Right, on try ${n}.`:"Right."):"Not this time."))}</b> ${esc(r.w||"")}</p>${o.more||""}${r.trap?`<p><b>Why the tempting answer is wrong:</b> ${esc(r.trap)}</p>`:""}${r.debrief?`<details><summary>Go deeper</summary><p>${esc(r.debrief.look)}</p><ul>${r.debrief.ask.map(x=>`<li>${esc(x)}</li>`).join("")}</ul></details>`:""}</div>`;}
const BODY={
 mcq(w,v,it){const s=S(v.id).d;if(v.done)return shownHTML(it.o,v.reveal.a,own(v).response&&own(v).response.pick)+why(v);
  return tryAgain(v)+pickHTML(v.id,"pick",it.o,s.pick,{quiet:true,tried:tried(v)})+goBtn(v.id,"Check my answer","only");},
 multi(w,v,it){const s=S(v.id).d,last=own(v),sel=v.done?(last.response||{sel:[]}).sel:s.sel||[];
  if(v.done)return `<ul class="mvshown">${it.o.map(x=>{const r=v.reveal.a.includes(x.id),m=sel.includes(x.id);return `<li class="${r?"right":m?"wrong":""}"><span>${esc(x.t)}</span>${r||m?`<em>${r&&m?"Yours, and right":r?"Also right":"Yours, not right"}</em>`:""}</li>`;}).join("")}</ul>`+why(v);
  return tryAgain(v)+`<fieldset class="mvopts"><legend>Select all that apply</legend>${it.o.map((x,i)=>`<label><input type="checkbox" id="mvc-${i}" data-mvc="${v.id}|sel" value="${x.id}" ${sel.includes(x.id)?"checked":""} ${frozen(v.id)?"disabled":""}><span>${esc(x.t)}</span></label>`).join("")}</fieldset>`+goBtn(v.id,"Check my answer","only");},
 blank(w,v,it){const s=S(v.id).d;if(v.done)return `<p class="mvans">Your answer: <b>${esc((own(v).response||{}).val??"not saved")}</b>${own(v).correct?"":`. The answer: <b>${esc(v.reveal.a)}</b>`}</p>`+why(v);
  return tryAgain(v)+`<div class="mvf mvone"><label for="mvt-val">Fill in the blank</label><input id="mvt-val" type="text" ${it.number?'inputmode="decimal"':""} maxlength="200" autocomplete="off" data-mvf="${v.id}|val" value="${esc(s.val||"")}" ${frozen(v.id)?"readonly":""}></div>`+goBtn(v.id,"Check my answer","only");},
 match(w,v,it){const s=S(v.id).d,last=own(v),sel=v.done?(last.response||{sel:{}}).sel:s.sel||(last&&last.response?last.response.sel:{});
  if(v.done)return `<dl class="mvpairs">${it.left.map(l=>{const a=v.reveal.a[l.id],m=sel[l.id];return `<div class="${a===m?"right":"wrong"}"><dt>${esc(l.t)}</dt><dd><b>${esc(T(it.right,a))}</b>${m&&a!==m?`<em>You chose: ${esc(T(it.right,m))}</em>`:""}</dd></div>`;}).join("")}</dl>`+why(v);
  return tryAgain(v)+`<div class="mvmatch">${it.left.map((l,i)=>`<label for="mvs-${i}"><span>${esc(l.t)}</span><select id="mvs-${i}" data-mvs="${v.id}|sel|${l.id}" ${frozen(v.id)?"disabled":""}><option value="">Choose…</option>${it.right.map(r=>`<option value="${r.id}" ${sel[l.id]===r.id?"selected":""}>${esc(r.t)}</option>`).join("")}</select></label>`).join("")}</div>`+goBtn(v.id,"Check my answer","only");},
 order(w,v,it){const last=own(v),o=orderOf(v,it);
  if(v.done)return `<ol class="mvorder done">${v.reveal.a.map((id,i)=>`<li class="${last.response&&last.response.order[i]===id?"right":"wrong"}"><span>${esc(T(it.steps,id))}</span>${last.response&&last.response.order[i]!==id?`<em>You had this at ${last.response.order.indexOf(id)+1}</em>`:""}</li>`).join("")}</ol>`+why(v);
  return tryAgain(v)+`<ol class="mvorder">${o.map((id,i)=>`<li><span>${esc(T(it.steps,id))}</span><span class="mvud"><button id="mvu-${id}" data-mvx="up|${v.id}|${id}" aria-label="Move up: ${esc(T(it.steps,id))}" ${i===0||frozen(v.id)?'aria-disabled="true"':""}>↑</button><button id="mvd-${id}" data-mvx="down|${v.id}|${id}" aria-label="Move down: ${esc(T(it.steps,id))}" ${i===o.length-1||frozen(v.id)?'aria-disabled="true"':""}>↓</button></span></li>`).join("")}</ol>`+goBtn(v.id,"Check my order","only");},
 spot(w,v,it){const s=S(v.id).d,parts=it.parts.filter(p=>typeof p==="object");
  if(v.done)return `<p class="mvspot">${it.parts.map(p=>typeof p==="string"?esc(p):`<span class="${p.id===v.reveal.a?"bad":""}">${esc(p.t)}</span>`).join("")}</p>`+shownHTML(parts,v.reveal.a,own(v).response&&own(v).response.pick)+why(v);
  return tryAgain(v)+`<p class="mvspot">${it.parts.map(p=>typeof p==="string"?esc(p):`<span>${esc(p.t)}</span>`).join("")}</p>`+pickHTML(v.id,"pick",parts,s.pick,{legend:"Which part is wrong?",tried:tried(v)})+goBtn(v.id,"Check my answer","only");},
 teach(w,v,it){const s=S(v.id).d,parts=it.parts.filter(p=>typeof p==="object");
  if(v.done){const r=own(v).response||{};return `<div class="mvdotsay"><span aria-hidden="true">${dotSVG("happy")}</span><p>${it.parts.map(p=>typeof p==="string"?esc(p):p.id===v.reveal.a?`<s>${esc(p.t)}</s>`:esc(p.t)).join(" ")}</p></div>${r.text?`<p class="mvquote"><b>You told Dot:</b> ${esc(r.text)}</p>`:""}<p><b>Dot:</b> Thanks, I've got it now. ${esc(v.reveal.fix||"")}</p>`+why(v,{head:own(v).correct?"You caught Dot's mistake.":"Dot's mistake is crossed out above."});}
  return `<div class="mvdotsay"><span aria-hidden="true">${dotSVG("meh")}</span><p>${it.parts.map(p=>typeof p==="string"?esc(p):esc(p.t)).join(" ")}</p></div>`+tryAgain(v)+pickHTML(v.id,"pick",parts,s.pick,{legend:"1. Which sentence would mislead a classmate?",tried:tried(v)})+areaHTML(v.id,"text","2. What is actually true? Tell Dot in your own words.",{rows:3,count:"teach"})+goBtn(v.id,"Tell Dot","only");},
 prompt(w,v,it){const need=it.need.map(k=>(PDIMS.find(x=>x[0]===k)||[k,k])[1]).join(", "),s=S(v.id);
  const data=it.data?`<pre class="ldata">${esc(it.data)}</pre>`:"";
  if(v.done&&!s.edit)return `${data}<p class="mvquote" id="mvmine">${esc(own(v).response.text)}</p><div class="lchips">${lsChips(own(v).response.text)}</div><div class="mvwhy ok" id="mvfb" tabindex="-1"><p><b>Saved.</b> ${esc((v.reveal||{}).w||"")}</p>${v.reveal&&v.reveal.example?`<p><b>One that works:</b> ${esc(v.reveal.example)}</p>`:""}</div><div class="row"><button class="btn sm alt" data-mvx="edit|${v.id}|text">Improve it</button><button class="link small" data-mvx="lib|${v.id}">Save to my Prompt library</button></div>`;
  return data+areaHTML(v.id,"text",`Your prompt <span class="soft small">needs: ${esc(need)}</span>`,{rows:5,count:"prompt"})+`<div class="lchips" id="mvchips">${lsChips(s.d.text||"")}</div>`+goBtn(v.id,"Save my prompt","only");},
 call(w,v,it){const s=S(v.id).d,b=before(v),calc=it.calc?calcHTML(v,it,s):"";
  if(!b)return calc+pickHTML(v.id,"pick",it.o,s.pick,{legend:"Your call first. You see the AI's after this."})+goBtn(v.id,`${lockSVG} Lock in my call`,"before");
  const mine=b.response.pick,ai=v.ai||{},same=ai.pick===mine;
  const duel=`<div class="mvduel" id="mvfb" tabindex="-1"><div><p class="mvk2">${lockSVG} You, first${b.at?`, ${time(b.at)}`:""}</p><p><b>${esc(T(it.o,mine))}</b></p></div><div class="ai"><p class="mvk2">The AI</p><p><b>${esc(T(it.o,ai.pick))}</b></p><p>${esc(ai.say||"")}</p></div></div>`;
  if(!v.done){const o=[...it.o.filter(x=>x.id===mine),...it.o.filter(x=>x.id!==mine)].map(x=>({id:x.id,t:x.id===mine?"Keep my call: "+x.t:(x.id===ai.pick?"Switch to the AI's: ":"Change to: ")+x.t}));
    return duel+`<p>${same?"You and the AI agree. Is its reason a good one?":"You and the AI disagree. Look at its reason, then decide."}</p>`+(it.calc?calcHTML(v,it,s,b):"")+pickHTML(v.id,"pick",o,s.pick,{legend:"Your second look"})+goBtn(v.id,"This is my final call","after");}
  const f=own(v),ok=f.correct,aiOK=ai.pick===v.reveal.a,k=MV.callKind(aiOK,ok,f.response.pick===ai.pick);
  const head={caught:"You caught it. The AI was wrong here.",trusted:"Good call. The AI was right, and you checked before you agreed.",missed:"The AI was wrong here, and you went along with it.",doubted:"The AI was right this time, and you turned it down."}[k]||"You were right to doubt the AI, but your call misses the point too.";
  const c=v.reveal.calc;
  return duel.replace(' id="mvfb" tabindex="-1"',"")+shownHTML(it.o,v.reveal.a,f.response.pick)+why(v,{head,more:c?`<p><b>The number:</b> ${c.exact?"":"about "}${esc(c.a)}. ${esc(c.w||"")}</p>`:""});},
 pack(w,v,it){const s=S(v.id).d,b=before(v),name=id=>T(it.sources,id);
  const src=(sel,off)=>`<fieldset class="mvopts"><legend>${off?"What you gave it":"1. What does the assistant get to read?"}</legend>${it.sources.filter(x=>!off||sel.includes(x.id)).map((x,i)=>off?`<p class="mvsrc"><b>${esc(x.t)}</b> <span class="tiny soft">${esc(x.meta)}</span></p>`:`<label><input type="checkbox" id="mvc-${i}" data-mvc="${v.id}|sel" value="${x.id}" ${sel.includes(x.id)?"checked":""} ${frozen(v.id)?"disabled":""}><span><b>${esc(x.t)}</b> <span class="tiny soft">${esc(x.meta)}</span><br>${esc(x.body)}</span></label>`).join("")}</fieldset>`;
  if(!b)return src(s.sel||[])+goBtn(v.id,`${lockSVG} Lock my pack and see the reply`,"before");
  const ai=v.ai||{},reply=`<div class="mvai" id="${v.done?"":"mvfb"}" tabindex="-1"><p class="mvk2">The assistant's reply. Written for this exercise, not a live AI.</p><p>${esc(ai.say||"")}</p></div><p><b>${ai.ok?"Good pack.":"This pack has a gap."}</b> ${esc(ai.fb||"")}</p>`;
  if(!v.done)return src(b.response.sel,true)+reply+pickHTML(v.id,"stress",it.stress.o,s.stress,{legend:"2. "+it.stress.q})+areaHTML(v.id,"note","3. What would you put in the pack next time, and why?",{rows:3,count:"why"})+goBtn(v.id,"Finish","after");
  const f=own(v).response,R=v.reveal;return src(b.response.sel,true)+reply+`<p><b>A pack that works:</b> ${esc(R.a.map(name).join(", "))}.</p>${shownHTML(it.stress.o,R.stress.a,f.stress)}<p>${esc((R.stress.why.find(x=>x.id===R.stress.a)||{}).t||"")}</p>`+why(v,{head:own(v).correct?"Well built.":"Worth another look later."})+useBtn(v);},
 eval(w,v,it){const s=S(v.id).d,b=before(v),WHO=["The agent orders","A buyer decides"];
  const rules=`<div class="mvai"><p class="mvk2">Purchasing policy</p><ul>${it.rules.map(x=>`<li>${esc(x)}</li>`).join("")}</ul></div>`;
  if(!b)return rules+`<div class="mvmatch">${it.cases.map((c,i)=>`<label for="mvs-${i}"><span><span class="tiny soft">${esc(c.kind)}</span><br>${esc(c.t)}</span><select id="mvs-${i}" data-mvs="${v.id}|sort|${c.id}|n" ${frozen(v.id)?"disabled":""}><option value="">Choose…</option>${WHO.map((o,j)=>`<option value="${j}" ${(s.sort||{})[c.id]===j?"selected":""}>${o}</option>`).join("")}</select></label>`).join("")}</div>`+goBtn(v.id,`${lockSVG} Lock my decisions and see the results`,"before");
  const R=(v.ai||{}).cases||[],mine=b.response.sort,W=n=>n===1?"Buyer":"Agent orders",off=R.filter(r=>mine[r.id]!==r.who).length;
  const log=`<div class="ltabw" id="${v.done?"":"mvfb"}" tabindex="0" role="region" aria-label="What each version did"><table class="ltab"><caption>What each version did. Written for this exercise, not a live AI.</caption><thead><tr><th scope="col">Order</th><th scope="col">You said</th><th scope="col">Policy says</th><th scope="col">Version A</th><th scope="col">Version B</th></tr></thead><tbody>${R.map(r=>`<tr><th scope="row">${esc(T(it.cases,r.id))}</th><td>${W(mine[r.id])}</td><td>${W(r.who)}</td><td>${W(r.a)}</td><td>${W(r.b)}</td></tr>`).join("")}</tbody></table></div><p>${off?`${8-off} of your 8 decisions match the policy. Look at the other ${off===1?"one":off}.`:"All eight of your decisions match the policy."}</p>`;
  const L=["Version A: missed approvals","Version A: unnecessary reviews","Version B: missed approvals","Version B: unnecessary reviews"];
  if(!v.done)return rules+log+`<p>A <b>missed approval</b> is an order the agent placed that a buyer had to see. An <b>unnecessary review</b> is a routine order it sent to a buyer.</p><div class="mvnums">${L.map((l,i)=>numHTML(v,i,l)).join("")}</div>`+pickHTML(v.id,"pick",it.pick.o,s.pick,{legend:it.pick.q})+pickHTML(v.id,"fix",it.fix.o,s.fix,{legend:it.fix.q})+areaHTML(v.id,"note",esc(it.say),{rows:3,count:"why"})+goBtn(v.id,"Finish","after");
  const f=own(v).response,z=v.reveal;return log+`<dl class="mvpairs">${L.map((l,i)=>`<div class="${+f.num[i]===z.num[i]?"right":"wrong"}"><dt>${l}</dt><dd><b>${z.num[i]}</b>${+f.num[i]===z.num[i]?"":`<em>You counted ${esc(f.num[i])}</em>`}</dd></div>`).join("")}</dl>${shownHTML(it.pick.o,z.pick.a,f.pick)}<p>${esc((z.pick.why.find(x=>x.id===z.pick.a)||{}).t||"")}</p>${shownHTML(it.fix.o,z.fix.a,f.fix)}<p>${esc((z.fix.why.find(x=>x.id===z.fix.a)||{}).t||"")}</p>`+why(v,{head:own(v).correct?"Well argued.":"Worth another look later."})+useBtn(v);},
 ledger(w,v,it){const s=S(v.id).d,L=["Tokens for 100 answers","Cost per usable answer"],su=it.setups[it.ask];
  const tab=lsLedgerTable(it,it.min,null,!v.done);
  if(v.done){const f=own(v).response||{num:[]},z=v.reveal;return tab+`<dl class="mvpairs">${L.map((l,i)=>`<div class="${Math.abs(MARK.num(f.num[i])-z.num[i])<.0051?"right":"wrong"}"><dt>${l}</dt><dd><b>$${z.num[i].toFixed(2)}</b><em>You had ${esc(f.num[i]??"nothing saved")}</em></dd></div>`).join("")}</dl>${shownHTML(it.pick.o,z.pick.a,f.pick)}<p>${esc((z.pick.why.find(x=>x.id===z.pick.a)||{}).t||"")}</p>`+why(v,{head:own(v).correct?"Well argued.":"Worth another look later."})+useBtn(v);}
  return tryAgain(v)+tab+`<p>Fill in the two missing amounts for <b>${esc(su.t)}</b>. Tokens read cost $${it.price.tin.toFixed(2)} per million and tokens written cost $${it.price.tout.toFixed(2)} per million. Add the checking cost, then divide by the usable answers. Round to the cent.</p><div class="mvnums">${L.map((l,i)=>numHTML(v,i,l,"$")).join("")}</div>`+pickHTML(v.id,"pick",it.pick.o,s.pick,{legend:it.pick.q})+areaHTML(v.id,"note",esc(it.say),{rows:3,count:"why"})+goBtn(v.id,"Check my work","only");}};
function orderOf(v,it){const s=S(v.id).d,l=own(v);return s.order||(l&&l.response?l.response.order:it.steps.map(x=>x.id));}
function numHTML(v,i,label,pre){const s=S(v.id).d;return `<label for="mvn-${i}"><span>${esc(label)}</span><span>${pre||""}<input id="mvn-${i}" type="text" inputmode="decimal" maxlength="20" autocomplete="off" data-mvs="${v.id}|num|${i}" value="${esc((s.num||{})[i]??"")}" ${frozen(v.id)?"readonly":""}></span></label>`;}
function calcHTML(v,it,s,b){const p=String(it.calc.q).split("___"),val=s.calc??(b&&b.response.calc)??"";return `<div class="mvf mvone"><label for="mvt-calc">${esc(p[0])}</label><span class="row"><input id="mvt-calc" type="text" inputmode="decimal" maxlength="20" autocomplete="off" data-mvf="${v.id}|calc" value="${esc(val)}" ${frozen(v.id)?"readonly":""} aria-describedby="mvh-calc"> ${esc(p[1]||"")}</span><p class="small soft" id="mvh-calc">${esc(it.calc.hint||"Work it out from the evidence, before you decide.")}</p></div>`;}
/* the two longest checks feed the assignment and the Week 14 portfolio, so their result is kept as plain text */
function noteText(v){const it=v.item,f=(own(v)||{}).response||{},z=v.reveal||{},n=(ST.mvnote||{})[v.id]||"";
  if(it.k==="pack")return `I gave the assistant: ${f.sel.map(x=>T(it.sources,x)).join(", ")}. It said: "${(v.ai||{}).say||""}"\nNo policy in force. I chose: ${T(it.stress.o,f.stress)}.\nWhat I would change and why: ${n}`;
  if(it.k==="eval")return `Agent test, eight orders. Version A: ${z.num[0]} missed approvals, ${z.num[1]} unnecessary reviews. Version B: ${z.num[2]} missed approvals, ${z.num[3]} unnecessary reviews.\nI would pilot: ${T(it.pick.o,f.pick)}\nFix for version A: ${T(it.fix.o,f.fix)}\nMy advice to the buyer: ${n}`;
  return `Cost ledger. ${it.setups[it.ask].t}: $${z.num[1].toFixed(2)} per usable answer, ${it.setups[it.ask].pass} of 100 usable.\nI recommend: ${T(it.pick.o,f.pick)}\nFor Finance: ${n}`;}
const useBtn=v=>`${(ST.mvnote||{})[v.id]?`<p class="mvquote"><b>You wrote:</b> ${esc(ST.mvnote[v.id])}</p>`:""}<div class="row"><button class="btn sm alt" data-mvx="use|${v.id}">Add this to my assignment</button></div>`;
{const _p=portEvidence;portEvidence=function(){return _p().map((e,i)=>{const id=PORT_FROM[i][0],w=lsWeekOf(id);if(e.note)return e;const v=((API.local?API.week(w):WK[w]||{items:[]}).items||[]).find(x=>x.id===id),t=v&&v.done&&own(v).response?noteText(v):(ST.mvkept||{})[id];return t?Object.assign({},e,{note:t}):e;});};}

/* ---- Move 2: Design it ---- */
function checksHTML(v,s,boxes){return `<fieldset class="mvself"><legend>Check it yourself</legend>${v.item.checks.map((c,i)=>`<label><input type="checkbox" id="mvk-${i}" data-mvk="${v.id}|${i}" ${boxes[i]?"checked":""} ${frozen(v.id)?"disabled":""}><span>${esc(c)}</span></label>`).join("")}<p class="tiny soft">For you only. An open box doesn't stop you.</p></fieldset>`;}
function twoHTML(a,b){return `<div class="mvtwo"><section aria-label="Yours"><h3>Yours</h3>${a}</section><section aria-label="A staff example"><h3>A staff example</h3><p class="tiny soft">On a different problem. Look at how it's built, not what it says.</p>${b}</section></div>`;}
const cardHTML=f=>`<dl class="mvdl">${MV.FIELDS.map(([k,l])=>`<div><dt>${l}</dt><dd>${esc((f||{})[k])}</dd></div>`).join("")}</dl>`;
function doneBar(w,d,m,v,key){const a=own(v),late=d.late||d.ended;return `<p class="mvsaved" id="mvfb" tabindex="-1"><span class="ux-state done">${savedAt(a)}</span> ${d.moves[m].done?"This move is done.":"This doesn't count yet."}</p>${noteHTML(v.id)}`;}
function reviseBtn(d,v,key){return d.ended||d.late?"":`<button class="btn sm alt" data-mvx="edit|${v.id}|${key}">Revise mine</button>`;}
function designHTML(w,d){const v=d.written.design,s=S(v.id),it=v.item;
  if(v.done&&!s.edit)return `<p class="mvtask">${esc(it.task)}</p>${doneBar(w,d,"design",v)}${twoHTML(cardHTML(own(v).response.fields)+reviseBtn(d,v,"user"),cardHTML((v.reveal||{}).example))}${finishHTML(w,d,"design")}`;
  if(d.ended)return `<p class="mvtask">${esc(it.task)}</p>${noteHTML(v.id)}`;
  return `<p class="mvtask">${esc(it.task)}</p><div class="mvform">${MV.FIELDS.map(([k,l],i)=>areaHTML(v.id,k,`<span class="mvfn" aria-hidden="true">${i+1}</span>${l}`,{rows:2,help:it.fields[k]})).join("")}
   <p class="small soft" id="mvleft" data-id="${v.id}"></p>${checksHTML(v,s,s.d.checks||{})}
   <div class="row">${goBtn(v.id,s.edit?"Save the new version":"Save my card","only")}${s.edit?`<button class="btn alt" data-mvx="cancel|${v.id}">Keep the old one</button>`:""}<span class="small soft">${s.edit?"Your first version already counts.":"Then you see a staff example."}</span></div>${noteHTML(v.id)}</div>`;}

/* ---- Move 3: Say it, and the client meeting before a boss brief ---- */
const clientOf=w=>{const b=(MOVES[w]||{}).boss;return b&&b.client||null;};
const meetId=w=>wid(w,"say")+"-meet";
function sayHTML(w,d){const v=d.written.say,s=S(v.id),it=v.item,c=clientOf(w),m=c?DRAFT.get(meetId(w)):null,told=c?c.facts.filter(f=>(m.told||[]).includes(f.id)):[];
  if(c&&!v.done&&!m.over&&!d.ended)return meetHTML(w,c,m,told);
  const boss=(MOVES[w]||{}).boss,notes=told.length?`<details class="mvnotes" ${v.done?"":"open"}><summary>Your notes from the meeting (${told.length})</summary><ul>${told.map(f=>`<li>${esc(f.answer)}</li>`).join("")}</ul></details>`:"";
  const head=`<p class="mvto"><span>To</span> <b>${esc(it.reader)}</b>${boss?` <span class="mvboss">Boss brief: ${esc(boss.title.replace(/^Boss brief \d+: /,""))}</span>`:""}</p><p class="mvtask">${esc(it.prompt)}</p>`;
  if(v.done&&!s.edit)return `${head}${doneBar(w,d,"say",v)}${twoHTML(`<p class="mvtext">${esc(own(v).response.text)}</p>${ticked(it.checks,own(v).response.checks)}${reviseBtn(d,v,"text")}`,`<p class="mvtext">${esc((v.reveal||{}).example||"")}</p>`)}${notes}${finishHTML(w,d,"say")}`;
  if(d.ended)return head+noteHTML(v.id);
  return `${head}${notes}<div class="mvform">${areaHTML(v.id,"text",`Your brief to ${esc(it.reader.split(",")[0])}`,{rows:7,count:"say",help:"3 to 5 sentences. Put the answer first."})}${checksHTML(v,s,s.d.checks||{})}
   <div class="row">${goBtn(v.id,s.edit?"Save the new version":"Save my brief","only")}${s.edit?`<button class="btn alt" data-mvx="cancel|${v.id}">Keep the old one</button>`:""}<span class="small soft">${s.edit?"Your first version already counts.":"Then you see a staff example."}</span></div>${noteHTML(v.id)}</div>`;}
const ticked=(checks,on)=>`<ul class="mvticks">${checks.map((c,i)=>`<li>${on&&on[i]?"✓":"○"} ${esc(c)}<span class="sr-only">${on&&on[i]?", you ticked this":", not ticked"}</span></li>`).join("")}</ul>`;
const FALLBACK="I don't have anything useful on that. What else do you need to know before you decide?";
function meetHTML(w,c,m,told){const log=m.log||[],n=c.pushback.slice(0,2),step=m.push==null?-1:m.push,asked=log.filter(x=>x[0]==="q").length,ready=told.length>=3||asked>=6,first=esc(c.name.split(" ")[0]);
  const line=(who,t,cls)=>`<li class="${cls}"><span class="sr-only">${who}: </span>${esc(t)}</li>`;
  return `<section class="mvmeet" aria-labelledby="mvmh"><header><span class="mvface" aria-hidden="true">${esc(c.name.split(" ").map(x=>x[0]).join(""))}</span><div><h3 id="mvmh" tabindex="-1">First, meet ${esc(c.name)}</h3><p class="small soft">${esc(c.role)}. A scripted meeting, with no AI. What you type stays on this device.</p></div></header>
   <div class="mvchat" id="mvchat" tabindex="0" aria-label="The meeting so far" role="log"><ol>${line(first,c.opening,"them")}${log.map(([k,t])=>k==="q"||k==="r"?line("You",t,"me"):line(first,t,"them")).join("")}</ol></div>
   ${step>=n.length?`<div class="row"><button class="btn" data-mvx="over|${w}">Write the brief</button></div>`
    :`<form class="mvask" data-mvask="${w}"><label for="mvt-ask">${step<0?`Ask ${first} a question`:`Your answer to ${first}`}</label><span class="row"><input id="mvt-ask" type="text" maxlength="400" autocomplete="off" value="${esc(m.typing||"")}"><button class="btn sm">${step<0?"Ask":"Answer"}</button></span></form>
     ${step<0?`<p class="small"><b>${told.length?`You have ${told.length} fact${told.length===1?"":"s"}.`:"No facts yet."}</b> ${told.length<c.facts.length?`${first} knows more. Ask about one thing at a time: money, risk, people, timing.`:"That's everything there is to find."}</p><button class="btn sm alt" data-mvx="wrap|${w}" ${ready?"":'aria-disabled="true" aria-describedby="mvwr"'}>I have what I need</button>${ready?"":` <span class="small soft" id="mvwr">Find 3 facts first, or ask 6 questions.</span>`}`:`<p class="small soft">${first} pushes back twice before you write. Answer in a sentence.</p>`}`}</section>`;}
function say(w,t){const c=clientOf(w),id=meetId(w),m=DRAFT.get(id);t=String(t||"").trim();if(!t){focusOn("#mvt-ask");return;}
  m.log=m.log||[];m.typing="";
  if(m.push==null){const f=MV.clientFact(c,t,m.told);m.log.push(["q",t],["a",f?f.answer:FALLBACK]);if(f)m.told=[...new Set([...(m.told||[]),f.id])];}
  else{m.push++;const n=c.pushback.slice(0,2);m.log.push(["r",t],["a",m.push<n.length?n[m.push]:c.closing]);}
  if(m.log.length>80)m.log.splice(0,2);DRAFT.put(id);draw();const b=q("#mvchat");if(b)b.scrollTop=b.scrollHeight;focusOn(q("#mvt-ask")?"#mvt-ask":`[data-mvx="over|${w}"]`);}

/* ---- Move 4: Stretch it ---- */
const CHOICE=[["rejected","Mine","The idea I pushed further."],["changed","A mix","Part of the AI's idea, joined with mine."],["kept","The AI's","It is the better one this time."]];
/* the three ideas as a list. Answers saved before there were three have one text */
const ideasHTML=r=>Array.isArray(r.ideas)?`<ol class="mvideas">${r.ideas.map(x=>`<li>${esc(x)}</li>`).join("")}</ol>`:`<p>${esc(r.own)}</p>`;
/* a class setting, after the week closes. Never a count or a name */
const commonNote=d=>typeof d.commonIdea!=="boolean"?"":`<p class="small">${d.commonIdea?"Many classmates had an idea like yours this week, going by the words used. Try for a less expected one next time.":"Your idea wasn't one of the most common ones this week, going by the words used."} This isn't a mark.</p>`;
function stretchHTML(w,d){const v=d.written.stretch,s=S(v.id),it=v.item,b=before(v),f=v.done?v.attempts.find(a=>a.stage==="after"):null;
  const head=`<p class="mvtask">${esc(it.problem)}</p><p class="mvlimit"><b>One limit:</b> ${esc(it.limit)}</p>`;
  const step=(n,t)=>`<h4 class="mvstep"><span aria-hidden="true">${n}</span>${t}</h4>`;
  if(!b)return (d.ended?head+noteHTML(v.id):`${head}<div class="mvform">${step(1,"Three ideas of your own")}<p class="small soft">One line each. Rough or strange is fine. The AI's idea stays hidden until yours are locked.</p>${[0,1,2].map(i=>`<div class="mvf"><label for="mvt-own${i}">Idea ${i+1}</label><input id="mvt-own${i}" type="text" maxlength="500" autocomplete="off" data-mvf="${v.id}|own${i}" value="${esc(s.d["own"+i]||"")}" ${frozen(v.id)?"readonly":""}></div>`).join("")}<div class="row">${goBtn(v.id,`${lockSVG} Lock in my ideas`,"before")}<span class="small soft">You can't change them after this.</span></div>${noteHTML(v.id)}</div>`)+competencyCheckHTML(w);
  const ai=v.ai&&v.ai.idea,tq=v.ai&&v.ai.technique,alike=ai?MV.overlap(b.response.own,ai):null,many=Array.isArray(b.response.ideas);
  const duel=`<div class="mvduel" ${v.done?"":'id="mvfb" tabindex="-1"'}><div><p class="mvk2">${lockSVG} Your idea${many?"s":""}${b.at?`, ${time(b.at)}`:""}</p>${ideasHTML(b.response)}</div><div class="ai"><p class="mvk2">The AI's idea, prepared for this course</p><p>${ai?esc(ai):"There is no AI idea for this week yet. Your own ideas are enough."}</p></div></div>${alike?`<p class="small soft">On wording alone, your idea${many?"s use":" uses"} ${alike==="many"?"many":alike==="some"?"some":"few"} of the same words as the AI's. That says nothing about which is better.</p>`:""}`;
  if(!ai)return `${head}${duel}${finishHTML(w,d,"stretch")}${competencyCheckHTML(w)}`;
  if(v.done){const r=f.response,c=CHOICE.find(x=>x[0]===r.ai);return `${head}${duel}<p class="mvsaved" id="mvfb" tabindex="-1"><span class="ux-state done">${savedAt(f)}</span> You would send: <b>${c[1]}</b>.</p>${r.better?`<dl class="mvsent"><dt>Your idea, pushed further</dt><dd>${esc(r.better)}</dd><dt>From Dana's business</dt><dd>${esc(r.ground)}</dd><dt>Why</dt><dd>${esc(r.why)}</dd></dl>`:`<p class="mvquote">${esc(r.why)}</p>`}${commonNote(d)}${noteHTML(v.id)}${finishHTML(w,d,"stretch")}${competencyCheckHTML(w)}`;}
  return `${head}${duel}<p class="small soft">Any company could get that AI idea. Now beat it.</p><div class="mvform">${step(2,`Push one idea further${tq?`: ${esc(tq.name.toLowerCase())}`:""}`)}${tq?`<p>${esc(tq.how)}</p><p class="small soft"><b>Example:</b> ${esc(tq.example)}</p>`:""}${areaHTML(v.id,"better","Your new idea",{rows:3,count:"better"})}
   ${step(3,"Tie it to Dana's business")}<div class="mvf"><label for="mvt-ground">One number, person or limit that only Dana has</label><p class="small soft" id="mvh-ground">If it would fit any company, it isn't specific enough.</p><input id="mvt-ground" type="text" maxlength="500" autocomplete="off" aria-describedby="mvh-ground" data-mvf="${v.id}|ground" value="${esc(s.d.ground||"")}" ${frozen(v.id)?"readonly":""}></div>
   ${step(4,"Pick one")}${pickHTML(v.id,"ai",CHOICE.map(([id,t,x])=>({id,t:t+". "+x})),s.d.ai,{legend:"Which would you send to Dana?"})}${areaHTML(v.id,"why","Why?",{rows:3,count:"why",help:"One reason that Dana could argue with."})}<div class="row">${goBtn(v.id,"Save my choice","after")}</div>${noteHTML(v.id)}</div>${competencyCheckHTML(w)}`;}

// Optional recognition checks from the Azeem practice bank. They sit within Stretch it,
// but have no answer API, grade, XP or required-move completion effect.
const COMPETENCY_CHECK_STATE = Object.create(null);
function competencyCheckHTML(w) {
  const list = COMPETENCY_CHECKS.filter((item) => item.week === w);
  if (!list.length) return "";
  return `<section class="card" aria-label="Optional competency checks"><h3>Optional competency check${list.length > 1 ? "s" : ""}</h3><p class="small soft">For practice only. These checks do not change weekly completion, credit, grades or XP.</p>${list.map(competencyCheckCardHTML).join("")}</section>`;
}
function competencyCheckCardHTML(item) {
  const state = COMPETENCY_CHECK_STATE[item.id] || {}, selected = Number.isInteger(state.choice), result = state.checked && selected ? state.choice === item.answer : null;
  return `<article class="card" data-cc-card="${esc(item.id)}"><p class="tiny soft">${esc(item.competency === "critical-design" ? "Critical design" : "Creativity")}</p><fieldset><legend>${esc(item.prompt)}</legend>${item.options.map((option, index) => `<label class="mvopt"><input type="radio" name="cc-${esc(item.id)}" data-cc-choice="${esc(item.id)}" value="${index}" ${state.choice === index ? "checked" : ""}><span>${esc(option)}</span></label>`).join("")}</fieldset>${result === null ? `<button class="btn sm" data-cc-check="${esc(item.id)}" ${selected ? "" : "disabled"}>Check answer</button>` : `<p role="status" class="small"><b>${result ? "Correct." : "Not quite."}</b> ${esc(item.explanation)}</p><button class="btn sm alt" data-cc-again="${esc(item.id)}">Try again</button>`}</article>`;
}

/* ---- a calm end to each move ---- */
function finishHTML(w,d,m,line){if(!d.moves[m].done&&m!=="judge")return "";const left=openMoves(d),nx=left.find(k=>k!==m),all=!left.length,next=(MOVES[w+1]||{}).story;
  return `<section class="mvend" aria-label="${NAME[m]}: finished"><span aria-hidden="true">${dotSVG("happy")}</span><div><h3 id="mvend" tabindex="-1">${all?`Week ${w}: all moves done`:d.moves[m].done?NAME[m]+" is done":"Some checks are still open"}</h3>${line?`<p>${line}</p>`:""}<p>${all?`${d.credited?"This week counts. ":""}${next?`Next in the story: “${esc(next.title)}”.`:"That was the last week of moves."}`:countsLine(d)}</p>
   <div class="row">${nx?`<button class="btn" data-mvx="open|${nx}">Next: ${NAME[nx]}</button>`:""}<button class="btn ${nx?"alt":""}" data-go='{"view":"week","week":${w}}'>Back to Week ${w}</button>${API.local?`<button class="link small" data-mvx="reset|${w}">Try this week again (demo)</button>`:""}</div></div></section>`;}

/* ---- acting on the page ---- */
/* The response in the shape the API wants, or {miss, at}: what is missing and the control to go to. */
function response(v,stage){const s=S(v.id).d,it=v.item,k=it.k,miss=(text,at)=>({miss:text,at}),short=(m,r,at)=>{const x=MV.shortfall(m,r);return x&&miss(x.text,at||"#mvt-"+(x.at||"text"));};
  const first=n=>`#mvroot [name="mv-${n}"]:not(:disabled)`.replace("#mvroot ","");
  if(k==="design"){const r={fields:Object.fromEntries(MV.FIELDS.map(([f])=>[f,String(s[f]||"").trim()]))};return short("design",r)||r;}
  if(k==="say"){const r={text:String(s.text||"").trim(),checks:it.checks.map((_,i)=>!!(s.checks||{})[i])};return short("say",r)||r;}
  if(k==="stretch"){if(stage==="before"){const r={ideas:[0,1,2].map(i=>String(s["own"+i]||"").trim())};return short("idea",r)||r;}
    const r={better:String(s.better||"").trim(),ground:String(s.ground||"").trim(),ai:s.ai,why:String(s.why||"").trim()},bad=short("better",{text:r.better},"#mvt-better")||short("ground",{text:r.ground},"#mvt-ground");if(bad)return bad;
    if(!s.ai)return miss("Choose which idea you would send.",first("ai"));return short("why",r,"#mvt-why")||r;}
  if(k==="prompt"){const r={text:String(s.text||"").trim()};return short("prompt",r)||r;}
  if(k==="mcq"||k==="spot")return s.pick&&!tried(v).includes(s.pick)?{pick:s.pick}:miss("Choose one first.",first("pick"));
  if(k==="teach"){if(!s.pick||tried(v).includes(s.pick))return miss("Choose the sentence first.",first("pick"));const r={pick:s.pick,text:String(s.text||"").trim()};return short("teach",r)||r;}
  if(k==="multi")return (s.sel||[]).length?{sel:s.sel}:miss("Tick at least one.","#mvc-0");
  if(k==="blank")return String(s.val||"").trim()?{val:s.val.trim()}:miss("Type an answer first.","#mvt-val");
  if(k==="match"){const l=own(v),sel=s.sel||(l&&l.response?l.response.sel:{}),i=it.left.findIndex(x=>!sel[x.id]);return i<0?{sel}:miss("Choose a match for every row.","#mvs-"+i);}
  if(k==="order")return {order:orderOf(v,it)};
  if(k==="call"){const c=s.calc??((before(v)||{response:{}}).response.calc);if(it.calc&&!String(c??"").trim())return miss("Work out the number first.","#mvt-calc");if(!s.pick)return miss("Choose one first.",first("pick"));return Object.assign({pick:s.pick},it.calc?{calc:String(c).trim()}:{});}
  const nums=n=>{const a=Array.from({length:n},(_,i)=>String((s.num||{})[i]??"").trim()),i=a.findIndex(x=>MARK.num(x)==null);return i<0?a:miss("Fill in every number.","#mvn-"+i);};
  const note=()=>short("why",{why:s.note},"#mvt-note");
  if(k==="pack"){if(stage==="before")return (s.sel||[]).length?{sel:s.sel}:miss("Tick at least one source.","#mvc-0");if(!s.stress)return miss("Choose what you'd do next.",first("stress"));return note()||{sel:before(v).response.sel,stress:s.stress};}
  if(k==="eval"){if(stage==="before"){const i=it.cases.findIndex(c=>(s.sort||{})[c.id]==null);return i<0?{sort:s.sort}:miss("Decide every order first.","#mvs-"+i);}
    const n=nums(4);if(n.miss)return n;if(!s.pick)return miss("Choose a version to pilot.",first("pick"));if(!s.fix)return miss("Choose what to fix.",first("fix"));return note()||{sort:before(v).response.sort,num:n,pick:s.pick,fix:s.fix};}
  if(k==="ledger"){const n=nums(2);if(n.miss)return n;if(!s.pick)return miss("Choose a setup.",first("pick"));return note()||{num:n,pick:s.pick};}
  return miss("This kind of check isn't supported here.");}
const viewById=id=>{const d=WK[cur().w];return d&&(d.items.find(v=>v.id===id)||Object.values(d.written||{}).find(v=>v.id===id));};
function submit(id,stage){if(BUSY[id]||frozen(id))return;const v=viewById(id);if(!v)return;const s=S(id),r=response(v,stage);
  if(r.miss){s.err=r.miss;draw();delete s.err;const el=r.at&&q("#mvroot "+r.at);if(el)el.focus();const live=q("#uxLive");if(live)live.textContent=r.miss;return;}
  if(s.d.note)(ST.mvnote=ST.mvnote||{})[id]=s.d.note.trim();
  const w=cur().w,wasDone=v.done;send(w,id,stage,r,"#mvfb").then(ok=>{if(!ok)return;const nv=viewById(id);if(nv&&nv.done&&["pack","eval","ledger"].includes(nv.item.k)){(ST.mvkept=ST.mvkept||{})[id]=noteText(nv);save();}
    if(nv&&nv.done&&!wasDone&&!openMoves(WK[w]).length)burst();});}
document.addEventListener("change",e=>{const input=e.target.closest&&e.target.closest("[data-cc-choice]");if(!input)return;const id=input.dataset.ccChoice,state=COMPETENCY_CHECK_STATE[id]||(COMPETENCY_CHECK_STATE[id]={});state.choice=Number(input.value);state.checked=false;const button=input.closest("[data-cc-card]")?.querySelector("[data-cc-check]");if(button)button.disabled=false;});
document.addEventListener("click",e=>{const cc=e.target.closest&&e.target.closest("[data-cc-check],[data-cc-again]");if(cc){const id=cc.dataset.ccCheck||cc.dataset.ccAgain,item=COMPETENCY_CHECKS.find(x=>x.id===id);if(!item)return;const state=COMPETENCY_CHECK_STATE[id]||(COMPETENCY_CHECK_STATE[id]={});if(cc.matches("[data-cc-again]")){delete COMPETENCY_CHECK_STATE[id].checked;}else{if(!Number.isInteger(state.choice))return;state.checked=true;}const card=cc.closest("[data-cc-card]");if(card)card.outerHTML=competencyCheckCardHTML(item);return;}const t=e.target.closest&&e.target.closest("[data-mvx]");if(!t||t.getAttribute("aria-disabled")==="true")return;const [act,id,x]=t.dataset.mvx.split("|"),s=cur();
  if(act==="open"){openMove(ST.view==="moves"?s.w:ST.week||NOW,id);return;}
  if(act==="reload"){delete ERR[+id];ensure(+id);redraw(+id);return;}
  if(act==="item"){s.i=id;save();draw();focusOn(id==="end"?"#mvend":"#mvqh");return;}
  if(act==="retry"){const p=DRAFT.get(id).send;if(p)send(s.w,id,p.stage,p.response);return;}
  if(act==="before"||act==="after"||act==="only"){if(s.m==="judge")s.i=id;submit(id,act);return;}
  if(act==="up"||act==="down"){const v=viewById(id),d=S(id).d,o=[...orderOf(v,v.item)],i=o.indexOf(x),j=act==="up"?i-1:i+1;if(j<0||j>=o.length)return;[o[i],o[j]]=[o[j],o[i]];d.order=o;DRAFT.put(id);draw();
    const live=q("#uxLive");if(live)live.textContent=`Now number ${j+1} of ${o.length}.`;return;}
  if(act==="edit"){const v=viewById(id),z=DRAFT.get(id),r=own(v).response;z.edit=true;z.d=v.item.k==="design"?Object.assign({},r.fields):{text:r.text,checks:Object.assign({},r.checks||{})};DRAFT.put(id);draw();focusOn("#mvt-"+x);return;}
  if(act==="cancel"){DRAFT.drop(id);draw();focusOn("#mvfb");return;}
  if(act==="lib"){const v=viewById(id);libSave(own(v).response.text,"lesson",`Week ${s.w}: ${v.item.q.slice(0,60)}`);return;}
  if(act==="use"){const v=viewById(id),k=LV(s.w).acts[2][0],n=noteText(v);ST.reflect=ST.reflect||{};const c=ST.reflect[k]||"";if(!c.includes(n))ST.reflect[k]=(c?c+"\n\n":"")+n;(ST.opened=ST.opened||{})[s.w]=k;save();go("week",{week:s.w});toast("Added to your assignment."+(v.item.next?" "+v.item.next:""));return;}
  if(act==="wrap"){const c=clientOf(+id),k=meetId(+id),m=DRAFT.get(k);m.push=0;(m.log=m.log||[]).push(["a",c.pushback[0]]);DRAFT.put(k);draw();const b=q("#mvchat");if(b)b.scrollTop=b.scrollHeight;focusOn("#mvt-ask");return;}
  if(act==="over"){const k=meetId(+id);DRAFT.get(k).over=true;DRAFT.put(k);draw();focusOn("#mvt-text");return;}
  if(act==="reset"&&API.local){API.reset(+id);TICK.n++;for(const k of DRAFT.ids())if(+k.slice(1,3)===+id)DRAFT.drop(k);openMove(+id,"judge");}});
document.addEventListener("submit",e=>{const f=e.target.closest&&e.target.closest("[data-mvask]");if(!f)return;e.preventDefault();say(+f.dataset.mvask,q("#mvt-ask").value);});
/* typing is kept at once in memory, and on the device a moment later */
const T0={};const keep=id=>{clearTimeout(T0[id]);T0[id]=setTimeout(()=>{delete T0[id];DRAFT.put(id);},250);};
const flush=()=>{for(const id of Object.keys(T0)){clearTimeout(T0[id]);delete T0[id];DRAFT.put(id);}};
["pagehide","visibilitychange"].forEach(k=>addEventListener(k,flush));
document.addEventListener("input",e=>{const el=e.target;if(!el.closest||!el.closest("#mvroot"))return;
  if(el.id==="mvt-ask"){const k=meetId(cur().w);DRAFT.get(k).typing=el.value;keep(k);return;}
  const f=el.dataset.mvf,m=el.dataset.mvs;
  if(f){const [id,key]=f.split("|");S(id).d[key]=el.value;keep(id);bindCounts();const c=q("#mvchips");if(c&&key==="text")c.innerHTML=lsChips(el.value);}
  else if(m){const [id,key,at,n]=m.split("|"),d=S(id).d,v=viewById(id),l=v&&own(v);if(!d[key])d[key]=key==="sel"&&l&&l.response?Object.assign({},l.response.sel):{};if(el.value==="")delete d[key][at];else d[key][at]=n?+el.value:el.value;keep(id);}
  else if(el.dataset.mvc){const [id,key]=el.dataset.mvc.split("|"),x=new Set(S(id).d[key]||[]);if(el.checked)x.add(el.value);else x.delete(el.value);S(id).d[key]=[...x];keep(id);}
  else if(el.dataset.mvk){const [id,i]=el.dataset.mvk.split("|"),d=S(id).d;(d.checks=d.checks||{})[i]=el.checked;keep(id);}});
document.addEventListener("keydown",e=>{if(e.key!=="Enter"||e.target.tagName!=="INPUT"||e.target.type==="checkbox"||e.target.type==="radio"||e.target.id==="mvt-ask"||!e.target.closest("#mvroot .mvcard"))return;const b=q("#mvroot .mvcard > .btn");if(b){e.preventDefault();b.click();}});

/* ---- the week's Check step opens Judge it ---- */
window.addEventListener("click",e=>{const t=e.target.closest&&e.target.closest("[data-open],[data-step],[data-nextact]");if(!t||ST.persona!=="student")return;const m=/^w(\d+)-practice$/.exec(t.dataset.open||t.dataset.step||t.dataset.nextact||"");if(!m)return;
  e.preventDefault();e.stopImmediatePropagation();ST.readFrom=null;openMove(+m[1],"judge");},true);
{const _a=actRow,_l=lessonPanel,_p=lsProgress,_m=vMyActivity;
 actRow=function(l,a,i,next){const h=_a(l,a,i,next);return a[1]==="practice"?h.replace(/\d+ items, about \d+ minutes|1 question/,"Move 1 of this week's four moves").replace(/<b>Practice set/,"<b>Judge it"):h;};
 lessonPanel=function(w){return `<div class="panel inl"><p>These checks are now the first of the week's four moves.</p><button class="btn sm" data-step="w${w}-practice">Open Judge it</button></div>`;};
 lsProgress=function(w){const d=API.local?API.week(w):WK[w];return d&&d.moves?{n:d.moves.judge.need,done:d.moves.judge.have,ok:0}:API.local?_p(w):{n:0,done:0,ok:0};};
 vMyActivity=function(){return _m().replace(/(\d+ of \d+ done), \d+ right/g,"$1");};}

/* an answer that was still on its way when the page closed goes out as soon as this person is back */
if(!API.local)setTimeout(()=>new Set(DRAFT.ids().filter(id=>DRAFT.get(id).send).map(id=>+id.slice(1,3))).forEach(w=>ensure(w,true)),0);
/* ---- signing out clears this device, so work that was never saved gets one warning first ---- */
function unsaved(){return DRAFT.ids().filter(id=>!id.endsWith("-meet")&&hasDraft(id));}
addEventListener("cai-signedout",()=>DRAFT.shut(true));
if(window.CLS)window.addEventListener("click",e=>{const t=e.target.closest&&e.target.closest('[data-act="signout"]');if(!t)return;flush();const n=unsaved();
  if(!n.length||t.dataset.sure)return;
  e.preventDefault();e.stopImmediatePropagation();const ws=[...new Set(n.map(x=>+x.slice(1,3)))];
  const d=document.createElement("dialog");d.setAttribute("aria-labelledby","mvso");d.innerHTML=`<div class="dh"><h2 id="mvso">You have work that isn't saved</h2></div><div class="db"><p>Week ${list(ws.map(String))} has ${n.length===1?"an answer":n.length+" answers"} that only this device has. Signing out clears ${n.length===1?"it":"them"}, so that nobody else on this computer can read ${n.length===1?"it":"them"}.</p><div class="row"><button class="btn" data-x="stay">Go back to it</button><button class="btn alt" data-x="out">Sign out anyway</button></div></div>`;
  document.body.appendChild(d);d.addEventListener("close",()=>d.remove());d.addEventListener("click",x=>{const b=x.target.closest("[data-x]");if(!b)return;d.close();if(b.dataset.x==="out"){t.dataset.sure="1";t.click();}else{const id=n[0],k=/-(design|say|stretch)$/.exec(id);openMove(+id.slice(1,3),k?k[1]:"judge");if(!k){cur().i=id;draw();}}});d.showModal();},true);

document.head.appendChild(Object.assign(document.createElement("style"),{textContent:`
.mvboard{border-block:1.5px solid var(--line);padding:18px 0 20px;display:flex;flex-direction:column;gap:12px}.mvbh{display:flex;gap:12px;align-items:center;flex-wrap:wrap}.mvboard h3{font-size:22px}.mvflorida{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.mvline{margin:0;max-width:70ch}.mvwhat{flex:1 1 220px}
.mvt{position:relative;height:164px;max-width:640px;width:100%}.mvt>svg{position:absolute;inset:0 0 auto;width:100%;height:120px;overflow:visible}
.mvt>svg path{fill:none;vector-effect:non-scaling-stroke;stroke-linecap:round;stroke-linejoin:round}.mvt .ahead{stroke:var(--muted);stroke-width:2;stroke-dasharray:2 7}.mvt .ln{stroke:var(--link);stroke-width:4}
.mvt ol{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));height:100%;position:relative}.mvt li,.mvt button{height:100%}
.mvt button{position:relative;width:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;text-align:center;border-radius:12px;padding-bottom:2px}
.mvt .mvpt{position:absolute;left:50%;height:0;width:0}.mvt i{position:absolute;left:-16px;top:-16px;width:32px;height:32px;border-radius:50%;display:grid;place-items:center;font:700 15px/1 var(--h);background:var(--paper);border:2.5px solid var(--muted);color:var(--ink)}
.mvt .done i{background:var(--usf);border-color:var(--usf);color:#fff}.mvt [aria-current] i{background:var(--lime);border-color:var(--ink);color:#1d2100}.mvt button:hover i{box-shadow:0 0 0 5px color-mix(in srgb,var(--lime) 45%,transparent)}
.mvt .mvdot{position:absolute;left:-19px;top:-52px}.mvt .mvdot svg{position:static;width:38px;height:38px}.mvn{font:700 16px/1.2 var(--h)}.mvt [aria-current] .mvn{text-decoration:underline;text-decoration-color:var(--lime);text-decoration-thickness:4px;text-underline-offset:3px}.mvt small{color:var(--muted);font-size:13px;line-height:18px}
.page.mv{max-width:820px;gap:18px}#mvroot :is([tabindex],button,input,textarea,select){scroll-margin-bottom:96px}.mvhead{display:flex;align-items:baseline;gap:4px 16px;flex-wrap:wrap}.mvhead h2{font-size:clamp(28px,3.4vw,36px);font-weight:800;line-height:1.05}.mvmeta{color:var(--muted)}

.mvqs{list-style:none;padding:0;display:flex;flex-wrap:wrap;gap:6px}.mvqs button{width:36px;height:36px;border-radius:50%;border:2px solid var(--line);background:var(--sheet);display:grid;place-items:center;font-weight:700;font-size:14px}.mvqs .part{border-style:dashed;border-color:var(--ink)}.mvqs .done{background:color-mix(in srgb,var(--usf) 14%,var(--sheet));border-color:var(--link);color:var(--link)}.mvqs [aria-current]{background:var(--lime);border-color:var(--ink);border-style:solid;color:#1d2100}
.mvcard,.mvform{background:var(--sheet);border:1.5px solid var(--line);border-radius:14px;padding:clamp(14px,3vw,24px);display:flex;flex-direction:column;gap:16px;min-width:0}.mvcard>.btn,.mvform>.btn{align-self:flex-start}
.mvcard h3{font:600 19px/1.4 var(--b);letter-spacing:0;overflow-wrap:anywhere}.mvk{display:flex;flex-wrap:wrap;gap:2px 14px;font-size:14px;color:var(--muted)}.mvk b{color:var(--ink)}.mvk .mvr{margin-left:auto}
.mv .btn svg{flex:none}
.mvopts,.mvself{border:0;padding:0;display:flex;flex-direction:column;gap:8px;min-width:0}.mvopts legend,.mvself legend,.mvf label{font-weight:700;padding:0;margin-bottom:8px}.mvf label{margin-bottom:2px;display:block}
.mvopts label{display:flex;gap:12px;align-items:flex-start;border:1.5px solid var(--line);border-radius:10px;padding:11px 14px;cursor:pointer;line-height:1.4;min-width:0;overflow-wrap:anywhere}.mvopts label:hover{border-color:var(--ink)}.mvopts label:has(:checked){border-color:var(--ink);background:color-mix(in srgb,var(--lime) 24%,var(--sheet))}.mvopts label:has(:focus-visible){outline:3px solid var(--ink);outline-offset:2px}.mvopts input,.mvself input{width:20px;height:20px;flex:none;margin-top:1px;accent-color:var(--usf)}.mvopts :focus-visible{outline:none}
.mvopts label.no{border-style:dashed;cursor:default;color:var(--muted)}.mvopts em,.mvshown em,.mvpairs em,.mvorder em{font-style:normal;font-size:13px;font-weight:700;white-space:nowrap}
.mvself label{display:flex;gap:10px;cursor:pointer;min-height:28px}.mvself{border-top:1.5px dashed var(--line);padding-top:14px}
.mvshown,.mvticks{list-style:none;padding:0;display:flex;flex-direction:column;gap:6px}.mvshown li{display:flex;flex-wrap:wrap;gap:2px 12px;justify-content:space-between;padding:8px 14px;border-left:4px solid var(--line);color:var(--muted)}.mvshown .right,.mvshown .wrong{color:var(--ink)}.mvshown .right{border-color:var(--link);background:color-mix(in srgb,var(--usf) 10%,var(--sheet));font-weight:600}.mvshown .wrong{border-left-style:dashed;border-color:var(--loss)}.mvshown li>span{flex:1 1 220px;min-width:0;overflow-wrap:anywhere}
.mvhint,.mvwhy,.mverr{border-left:4px solid var(--lime);padding:4px 0 4px 14px;display:flex;flex-direction:column;gap:8px}.mvwhy{border-color:var(--muted)}.mvwhy.ok{border-color:var(--link)}.mverr{border-color:var(--loss)}.mverr .btn{align-self:flex-start}.mvwhy summary{cursor:pointer;font-weight:700;min-height:28px}
.mvst{color:var(--muted)}
.mvduel{display:grid;grid-template-columns:1fr 1fr;gap:0;border:1.5px solid var(--edge);border-radius:14px;overflow:hidden}.mvduel>div{padding:14px 16px;display:flex;flex-direction:column;gap:6px;min-width:0;overflow-wrap:anywhere}.mvduel .ai{background:color-mix(in srgb,var(--lime) 26%,var(--sheet));border-left:1.5px solid var(--edge);animation:mvin .4s ease-out both}@keyframes mvin{from{opacity:0;transform:translateX(12px)}}
.mvk2{font-size:13px;font-weight:700;color:var(--muted);display:flex;gap:6px;align-items:center}.mvduel .ai .mvk2{color:var(--ink)}
:root[data-theme="dark"] .mvduel{border-color:var(--muted)}:root[data-theme="dark"] .mvduel .ai{border-color:var(--muted)}
.mvai{border:1.5px dashed var(--muted);border-radius:10px;padding:12px 14px;display:flex;flex-direction:column;gap:6px}.mvsrc{margin:0 0 4px}
.mvf{min-width:0}.mvf textarea{border:1.5px solid var(--line);border-radius:10px;min-height:0;background:var(--paper);margin-top:6px;line-height:1.5}.mvf textarea:focus,.mvf input:focus{border-color:var(--ink)}.mvone input,.mvnums input,.mvask input{border:1.5px solid var(--muted);border-radius:8px;width:12em;max-width:100%}.mvcount{min-height:20px;margin-top:4px}
.mvnums{display:flex;flex-direction:column;gap:8px}.mvnums label{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;justify-content:space-between}.mvnums input{width:6em;margin-left:4px}
.mvmatch{display:flex;flex-direction:column;gap:12px}.mvmatch label{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:6px 14px;align-items:center;border-top:1px solid var(--line);padding-top:12px}.mvmatch select{width:100%;min-width:0;text-overflow:ellipsis}
.mvpairs{display:flex;flex-direction:column;gap:8px;margin:0}.mvpairs>div{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:4px 14px;border-left:4px solid var(--link);padding:4px 0 4px 12px}.mvpairs>.wrong{border-color:var(--loss);border-left-style:dashed}.mvpairs dd em{display:block;white-space:normal;font-weight:500;color:var(--muted)}
.mvorder{display:flex;flex-direction:column;gap:6px;padding-left:26px}.mvorder li{border:1.5px solid var(--line);border-radius:10px;padding:6px 6px 6px 12px}.mvorder:not(.done) li{display:list-item}.mvorder li>span:first-child{display:inline-block;width:calc(100% - 92px);vertical-align:middle;overflow-wrap:anywhere}.mvorder.done li>span:first-child{width:auto}.mvorder.done .right{border-color:var(--link)}.mvorder.done em{display:block;color:var(--muted);font-weight:500;white-space:normal}.mvud{display:inline-flex;gap:4px;vertical-align:middle}.mvud button{width:42px;height:42px;border:1.5px solid var(--line);border-radius:8px;text-align:center;font-weight:700;background:var(--sheet)}.mvud button:hover{border-color:var(--ink)}.mvud [aria-disabled]{opacity:.35;cursor:default}
.mvstep{display:flex;gap:10px;align-items:center;font-size:18px;min-width:0}.mvstep>span{flex:none;display:grid;place-items:center;width:28px;height:28px;border-radius:50%;background:var(--usf);color:#fff;font-size:14px}.mvf~.mvstep{border-top:1.5px dashed var(--line);padding-top:16px}.mvideas{padding-left:24px;display:flex;flex-direction:column;gap:6px;overflow-wrap:anywhere}.mvsent{border-left:4px solid var(--lime);padding-left:14px;margin:0;overflow-wrap:anywhere}.mvsent dt{font-weight:700}.mvsent dd{margin:0 0 8px;white-space:pre-wrap}
.mvspot{line-height:1.9;font-size:17px}.mvspot span{border-bottom:2px dotted var(--muted)}.mvspot .bad{border-bottom:3px solid var(--loss);color:inherit}
.mvdotsay{display:flex;gap:14px;align-items:flex-start}.mvdotsay svg{width:46px;height:46px}.mvdotsay p{line-height:1.7;min-width:0}
.mvquote,.mvtext{white-space:pre-wrap;overflow-wrap:anywhere}.mvquote{border-left:4px solid var(--line);padding-left:14px}
.mvtask{font-size:18px;line-height:1.55;max-width:68ch}.mvlimit{align-self:flex-start;background:color-mix(in srgb,var(--lime) 26%,var(--sheet));padding:8px 14px;border-radius:8px;max-width:68ch}
.mvfn{display:inline-grid;place-items:center;width:24px;height:24px;border-radius:50%;background:var(--usf);color:#fff;font-size:13px;margin-right:8px}
.mvtwo{display:grid;grid-template-columns:1fr 1fr;gap:20px 28px}.mvtwo>section{display:flex;flex-direction:column;gap:12px;min-width:0}.mvtwo>section+section{border-left:1.5px dashed var(--line);padding-left:28px}.mvtwo .btn{align-self:flex-start}
.mvdl{display:flex;flex-direction:column;gap:12px;margin:0}.mvdl dt{font-weight:700}.mvdl dd{margin:0;overflow-wrap:anywhere;white-space:pre-wrap}.mvticks{font-size:14px;color:var(--muted)}
.mvsaved{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.mvto{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center}.mvboss{margin-left:auto;font-weight:700;background:var(--ink);color:var(--paper);padding:3px 12px;border-radius:99px;font-size:14px}
.mvnotes{border:1.5px dashed var(--muted);border-radius:10px;padding:10px 14px}.mvnotes summary{cursor:pointer;font-weight:700;min-height:28px}.mvnotes ul{display:flex;flex-direction:column;gap:6px;margin-top:6px}
.mvmeet{display:flex;flex-direction:column;gap:14px;background:var(--sheet);border:1.5px solid var(--line);border-radius:14px;padding:clamp(14px,3vw,24px)}.mvmeet header{display:flex;gap:14px;align-items:center}.mvmeet>.btn{align-self:flex-start}.mvface{width:52px;height:52px;border-radius:50%;background:var(--usf);color:#fff;display:grid;place-items:center;font:700 18px/1 var(--h);flex:none}
.mvchat{max-height:min(52vh,460px);overflow-y:auto;padding:4px}.mvchat ol{list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:10px}.mvchat li{max-width:min(86%,56ch);padding:10px 14px;border-radius:14px;overflow-wrap:anywhere}.mvchat .them{background:var(--paper);border:1.5px solid var(--line);border-bottom-left-radius:3px;align-self:flex-start}.mvchat .me{background:var(--usf);color:#fff;border-bottom-right-radius:3px;align-self:flex-end}
.mvask label{font-weight:700;display:block;margin-bottom:6px}.mvask .row{flex-wrap:nowrap}.mvask input{flex:1;width:auto;min-width:0}
.mvend{display:flex;gap:18px;align-items:flex-start;border-top:1.5px solid var(--line);padding-top:20px}.mvend>span svg{width:60px;height:60px}.mvend>div{display:flex;flex-direction:column;gap:10px;min-width:0}.mvend h3{font-size:22px}
.mv [aria-disabled="true"]{cursor:default}.mv .btn[aria-disabled="true"]{opacity:.6}.mv .btn.alt[aria-disabled="true"]{opacity:1;color:var(--muted);border-style:dashed;box-shadow:none}
@media (max-width:640px){.mvduel,.mvtwo,.mvmatch label,.mvpairs>div{grid-template-columns:minmax(0,1fr)}.mvduel .ai{border-left:0;border-top:1.5px solid var(--edge)}.mvtwo>section+section{border-left:0;padding-left:0;border-top:1.5px dashed var(--line);padding-top:18px}.mvtask{font-size:17px}.mvend>span{display:none}.mvk .mvr{margin-left:0}.mvboss{margin-left:0}}
@media (prefers-reduced-motion:reduce){.mvduel .ai{animation:none}}`}));
return {API,WK,SEEN,AFTER,TICK,ensure,openMove,NAME,WHAT,openMoves,list};
})();

// Optional Week 3 debrief. No network, storage, grades or course-state writes.
;(function floridaDebrief(){
if(typeof document==='undefined'||!document.addEventListener)return;
document.addEventListener('click',event=>{
 if(!event.target.closest?.('[data-florida-lab]')||document.querySelector('dialog[data-florida]'))return;
 const dialog=document.createElement('dialog');
 dialog.dataset.florida='';dialog.setAttribute('aria-label','Guided example — Florida');
 dialog.style.cssText='width:min(920px,96vw);max-width:96vw;max-height:94dvh;border:0;border-radius:20px;padding:0;background:#f6f8f4;overflow:auto;margin:auto';
 document.body.append(dialog);
 const root=dialog.appendChild(document.createElement('div')).attachShadow({mode:'open'});
 const rows=[['Machines', 24574, -1976], ['Phones', 15092, 1355], ['Chairs', 11169, -38], ['Accessories', 5862, 750], ['Paper', 2426, 833]];
 const captions=['Promote paper. It earned about 34 cents per sales dollar, the strongest margin in this group.','Promote machines. They brought in $24,574, more revenue than any other group shown.','Test phones. They earned $1,355 on $15,092 in sales, while machines lost $1,976.'];
 const prompts=['Rank by profit per dollar of sales. Report the strongest margin.','Name the best seller by sales and give a reason in two sentences.','Use profit dollars to recommend a product. Flag a high seller that lost money.'];
 const fmt=v=>v.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
 const id=n=>root.getElementById(n);
 const letter=i=>'ABC'[i];
 let first,second,metric=2,hide=false;
 root.innerHTML=`<style>
 *{box-sizing:border-box}article{background:#f6f8f4;color:#153c33;font:16px/1.5 system-ui,sans-serif}header{background:#073e33;color:white;padding:18px 5%;display:flex;justify-content:space-between;align-items:center}small,b,button{font-weight:700}header small,.ey{font-size:12px;letter-spacing:1.3px;text-transform:uppercase}header small{color:#deee66}main{padding:4% 5%}h1{font:700 clamp(26px,4vw,38px)/1.1 Georgia,serif;margin:12px 0}p{margin:10px 0 18px}.ey{color:#43675c}button,input,textarea,select{font:inherit;color:inherit;border:1px solid #9ab5ab;border-radius:10px;background:white;padding:10px;max-width:100%}button{font-weight:650;cursor:pointer;min-height:44px}button:hover{border-color:#006747;box-shadow:0 0 0 2px #006747}button:focus-visible,:focus-visible{outline:3px solid #b36b00;outline-offset:3px}header button{background:transparent;color:white}.go{background:#074d3d;color:white;padding:11px 20px}.options{display:grid;gap:12px;margin-bottom:16px}.pick{text-align:left;display:flex;gap:16px;align-items:center;font-weight:450;padding:16px}.tag{background:#e5f0ad;color:#123c32;border-radius:50%;padding:6px;flex:0 0 36px;text-align:center;font-weight:bold}.panel{padding:16px;background:white;border:1px solid #d4e0d9;border-radius:12px;margin:14px 0}.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.bar{display:grid;grid-template-columns:28% 1fr 27%;align-items:center;gap:4px;padding:7px 0;font-size:14px}.track{height:18px;background:linear-gradient(90deg,#eef3ef 49.5%,#648379 49.5% 50.5%,#eef3ef 50.5%);position:relative}.track i{position:absolute;height:100%;border-radius:3px}.value{text-align:right;font-variant-numeric:tabular-nums}textarea{width:100%;min-height:100px}footer{padding:14px 5%;border-top:1px solid #cddbd3;font-size:13px}input[type=text]{width:145px}#feedback{font-weight:bold;margin:12px 0}.notice{background:#edf3ce;padding:14px;border-radius:10px;margin:14px 0} @media(max-width:480px){.bar{font-size:12px}.pick{padding:10px;gap:8px}article{font-size:15px}}
 </style><article><header><small>Guided example • Florida | 2014–17</small><button id="exit">Close</button></header><main></main><footer>Optional practice • Staff-written examples • Closing clears your work. No grades or uploads.</footer></article>`;
 const main=root.querySelector('main');
 const page=(n,title,body)=>{main.innerHTML=`<div class="ey">Week 03 &nbsp; / &nbsp; ${n} of 4</div><h1 tabindex="-1">${title}</h1>${body}`;main.querySelector('h1').focus();dialog.scrollTop=0};
 id('exit').onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();dialog.showModal();
 function vote(revote){
 page(revote?3:1,revote?'Which note would you send now?':'One promotion. Three pitches.',`<p>This ungraded example uses Florida for everyone. Keep your TA-assigned state for your own work.</p><p>Dana wants to test a product that earned the most <b>profit dollars</b> among five selected Florida subcategories. Which analyst’s note would you send her?</p><div class="options">${captions.map((s,i)=>`<button class="pick" data-choice="${i}"><span class="tag">${letter(i)}</span>${s}</button>`).join('')}</div>${revote?'<button id="back">Review evidence</button>':'<small>Choose a note to reveal the source data.</small>'}`);
 root.querySelectorAll('.pick').forEach(el=>el.onclick=()=>{const i=Number(el.dataset.choice);if(revote){second=i;finish()}else{first=i;audit()}});
 if(revote)id('back').onclick=audit;
 }
 function audit(){
 page(2,'What changes when the metric changes?',`<p>Your first vote was <b>${letter(first)}</b>. Compare the rankings, then hide one value to test whether a recommendation still holds.</p>
 <div class="row"><label>Rank by <select id="metric"><option value="2">Profit dollars</option><option value="1">Sales</option><option value="3">Profit margin</option></select></label><label><input type="checkbox" id="hide"> Hide phone profit</label></div>
 <div class="panel"><div id="bars"></div><div aria-live="polite" id="insight"></div></div>
 <b>Check the five-row total</b><p>Use the displayed whole dollars. Each row is rounded separately. Restore any hidden value. Add the profit figures, including losses. Enter a negative number for a loss.</p>
 <form class="row"><input id="total" aria-label="Total profit" type="text" placeholder="Total profit"><button>Check total</button><button type="button" id="hint">Hint</button></form>
 <div role="status" id="feedback"></div><button class="go" id="again" hidden>Vote again →</button>`);
 id('metric').value=metric;id('hide').checked=hide;
 function draw(){
 metric=+id('metric').value;hide=id('hide').checked;
 const ranked=rows.map(r=>[r[0],hide&&r[0]==='Phones'&&metric!==1?null:metric===3?r[2]/r[1]*100:r[metric]]).sort((a,b)=>a[1]===null?1:b[1]===null?-1:b[1]-a[1]);
 const max=Math.max(...ranked.map(r=>Math.abs(r[1])));
 id('bars').innerHTML=ranked.map(([name,v])=>`<div class="bar"><span>${name}</span><span class="track" aria-hidden="true"><i style="${v<0?'right':'left'}:50%;width:${Math.abs(v)*50/max}%;background:${v<0?'#b24f32':'#007555'}"></i></span><b class="value">${v===null?'Missing':metric===3?v.toFixed(1)+'%':fmt(v)}</b></div>`).join('');
 id('insight').textContent=hide?'Sales are complete. Without one profit value, neither the profit nor the margin winner is certain.':metric===3?'Paper earns the most per sales dollar. Margin = profit ÷ sales.':metric===1?'Machines sell the most. Switch to profit to check whether that volume paid off.':'Phones lead on profit dollars. These figures describe past results, not the effect of a new promotion.';
 if(hide){id('again').hidden=true;id('feedback').textContent='Restore the missing profit to verify a total.'}else id('feedback').textContent='';
 }
 id('metric').onchange=draw;id('hide').onchange=draw;draw();
 id('hint').onclick=()=>{metric=2;id('metric').value='2';draw();id('feedback').textContent=hide?'Restore the missing value first.':'Combine the two losses, then add the three gains.'};
 id('total').oninput=()=>{id('again').hidden=true};
 root.querySelector('form').onsubmit=e=>{e.preventDefault();const s=id('total').value.trim().replace('−','-').replace('$','');const n=Number(s.replaceAll(',',''));const ok=!hide&&/^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.00?)?$/.test(s)&&n===rows.reduce((sum,r)=>sum+r[2],0);
 id('feedback').textContent=hide?'Restore the missing value first.':ok?'Correct. The five rounded rows earned $924 overall.':n===59123?'That is sales. Use profit dollars.':n===-924?'Check the sign. Do the gains exceed the losses?':'Check all five profit values and keep their signs.';id('again').hidden=!ok};
 id('again').onclick=()=>vote(true);
 }
 function finish(){
 page(4,'Brief Dana',`<div class="notice"><b>First vote ${letter(first)} → Final vote ${letter(second)}</b><br>${second===2?'C fits Dana’s objective. Historical profit supports a test, not a guarantee.':second===1?'B answers a sales question. Machines lost $1,976. C answers Dana’s profit question.':'A optimizes margin rather than total profit. C identifies the profit leader.'}</div><b>The instructions behind the notes</b>${prompts.map((s,i)=>`<p><b>${letter(i)}</b> &nbsp; ${s}</p>`).join('')}<label for="note"><b>Rewrite the prompt for another manager.</b> Specify the metric, scope and what to do if a number is missing.</label><textarea id="note" maxlength="1500"></textarea><p><b>Apply it to your TA-assigned state</b></p><label for="transfer">For Ohio, New York, Pennsylvania or Texas, which two rankings would you compare before making a recommendation? What would change your mind?</label><textarea id="transfer" maxlength="1000"></textarea><div class="row"><button class="go" id="save">Download my debrief</button><button id="reset">Try again</button></div><div role="status" id="msg"></div>`);
 id('reset').onclick=()=>{metric=2;hide=false;vote(false)};
 id('save').onclick=()=>{const note=id('note').value.trim();if(!note){id('msg').textContent='Write your revised prompt first.';return}
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['Guided example — Florida | Week 3\nFirst: '+letter(first)+'\nFinal: '+letter(second)+'\nFive-row profit verified: $924\nMy revised prompt:\n'+note+'\nAssigned-state reflection: '+id('transfer').value.trim()],{type:'text/plain'}));a.download='Florida-debrief.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)};
 }
 vote(false);
});
})();

// Week 4 help draft. All report values come from fixed choices.
;(function weekFourHelp(){
  const cases = [
    ['Tableau','Sales look doubled','Open the course data and compare row count and Sales with the same source slice.',
     'Sales appear twice as high as expected.','Look for an imported total row or a second copy of the file.','Compare the same filters and date range in the source and worksheet.','Which source or filter should I check next?'],
    ['Tableau','A count or total differs','Compare row count and total Sales with the course reference for the same filters.',
     'The count or total differs.','Check the selected sheet and whether the first row contains headers.','Compare SUM(Sales) and the count of data rows with the reference.','Can you confirm the expected slice and aggregation?'],
    ['Make.com','Success but no row','Read one sample row from the course Google Sheet.',
     'The run finished but returned no row.','Check the spreadsheet and tab selected in the module.','Run once with one known sample and inspect the returned fields.','Which range or filter should I inspect next?'],
    ['Make.com','Wrong row or fields','Read a known sample row from the course Google Sheet.',
     'The returned fields differ from the sample.','Compare the selected tab and column headers with the sample.','Compare each mapped field with the original row.','Can you help me check the column mapping?'],
    ['AI connection','401 invalid API key','Run a known-answer check through the course AI connection.',
     'The connection reports 401 invalid API key.','Check the selected provider and re-enter the key privately in account settings without extra spaces.','Retry the known-answer check once.','Can you confirm the provider and connection settings I should use?'],
    ['AI connection','429 quota exceeded','Run a known-answer check through the course AI connection.',
     'The connection reports 429 quota exceeded.','Pause requests. Do not add billing.','Wait for the indicated retry time before testing once more.','Is there a course alternative while I wait?'],
    ['AI connection','The answer is wrong','Test with four amounts of $400, $300, $200 and $100.',
     'The answer did not report both four rows and $1,000.','Verify all four numbers were supplied exactly once.','Request an exact row count and sum, then check both independently.','How should I record an incorrect result despite a working connection?'],
    ...['Canvas','Studio','Course Google account'].map(tool=>[tool,'Access blocked',
      'Open the assigned course resource in '+tool+'.','I cannot open the resource.',
      'Check that the active account matches the course account.','Try the original course link in a fresh browser session.',
      'Could you check access or direct me to the person who manages it?'])
  ];
  const outcomes=['Still blocked','Different problem','Waiting to retry','Resolved'];
  function draft(index,attempts,result){
    if(!Number.isInteger(index)||!cases[index]||!Number.isInteger(result)||!outcomes[result])return '';
    const [tool,,test,observed,first,next,question]=cases[index];
    const tried=[first,next].filter((_,i)=>attempts[i]===true);
    const request=['Request: '+question,'Request: The symptom changed. Which check should I run next?',
      'Request: '+question,'No help requested. Record the successful result in the readiness table.'][result];
    return ['CAI 3801 • Week 4 • '+tool,'Check: '+test,'Initial issue: '+observed,
      'Steps tried: '+(tried.length?tried.join(' '):'None yet.'),'Current status: '+outcomes[result],request].join('\n');
  }
  // End help model.
  if(typeof document==='undefined'||!document.addEventListener)return;
  document.addEventListener('click',event=>{
    const opener=event.target.closest?.('[data-w4help]');
    if(!opener||document.querySelector('dialog[data-w4draft]'))return;
    const dialog=document.createElement('dialog');
    dialog.dataset.w4draft='';
    dialog.setAttribute('aria-label','Week 4 setup help');
    dialog.style.cssText='width:min(650px,94vw);max-width:94vw;max-height:92dvh;margin:auto;padding:0;border:0;border-radius:16px;background:#f7f9f5;overflow:auto';
    document.body.append(dialog);
    const root=dialog.appendChild(document.createElement('div')).attachShadow({mode:'open'});
    const get=id=>root.getElementById(id);
    root.innerHTML=`<style>
      *{box-sizing:border-box}article{font:16px/1.5 system-ui;color:#123b31;background:#f7f9f5;color-scheme:light}
      header{display:flex;justify-content:space-between;align-items:center;background:#073e33;padding:14px 5%;color:#e0f072}
      main{padding:4% 5%}h2{font-size:24px;line-height:1.2;margin:0}p{margin:10px 0}
      button,select,textarea{background:white;font:inherit;color:#143e32;border:1px solid #739a8c;border-radius:9px;padding:10px;min-height:44px;max-width:100%}
      button{cursor:pointer;font-weight:650}button:focus-visible,select:focus-visible,input:focus-visible,textarea:focus-visible{outline:3px solid #c88008;outline-offset:2px}
      select,textarea{display:block;width:100%;margin:6px 0 14px}label{display:block;margin:10px 0}
      section{background:#e6f1e9;border-radius:12px;padding:14px}input{width:18px;height:18px;vertical-align:middle}
      #copy{background:#006747;color:white}small{display:block;margin:10px 0}textarea{font-size:15px}
    </style><article><header><b>WEEK 04 &nbsp; / &nbsp; SETUP</b><button id="close">Close</button></header>
    <main><h2>Get help with a blocked step</h2>
    <p>Choose the closest symptom. Try the checks you can and mark only what you actually did.</p>
    <label><b>1. What happened?</b><select id="issue"><option value="">Choose a tool and symptom</option>
    ${cases.map(([tool,title],i)=>`<option value="${i}">${tool} · ${title}</option>`).join('')}</select></label>
    <div id="detail" hidden><section><b>2. What have you tried?</b><p id="goal"></p>
    <label><input type="checkbox" id="first"> <span id="a"></span></label>
    <label><input type="checkbox" id="next"> <span id="b"></span></label></section>
    <label><b>3. Where are you now?</b><select id="status"><option value="">Choose a result</option>
    ${outcomes.map((x,i)=>`<option value="${i}">${x}</option>`).join('')}</select></label></div>
    <div id="output" hidden><label><b id="heading">Review your message</b><textarea id="report" rows="8" readonly></textarea></label>
    <p id="tip"></p><button id="copy">Copy draft</button> <button id="reset">Start over</button></div>
    <p role="status" id="notice"></p><small>Optional and ungraded. Nothing is sent or saved by Studio. Closing clears this draft. Complete the regular readiness table separately.</small></main></article>`;
    const issue=get('issue'),status=get('status'),report=get('report');
    function render(){
      const active=issue.value!=='',ready=active&&status.value!=='';
      get('detail').hidden=!active;
      get('output').hidden=!ready;
      get('notice').textContent='';
      report.value='';
      if(!active)return;
      const row=cases[+issue.value];
      get('goal').textContent=row[2];
      get('a').textContent=row[4];get('b').textContent=row[5];
      if(!ready)return;
      report.value=draft(+issue.value,[get('first').checked,get('next').checked],+status.value);
      const solved=status.value==='3';
      get('heading').textContent=solved?'Your personal notes':'Review your TA message';
      get('tip').textContent=solved?'Record the actual result in Studio. This note does not verify readiness.':'Paste into your usual TA channel. If the exact error differs, add the relevant wording after removing names, keys and account details.';
    }
    issue.onchange=()=>{status.value='';get('first').checked=get('next').checked=false;render();};
    status.onchange=get('first').onchange=get('next').onchange=render;
    get('reset').onclick=()=>{issue.value='';issue.onchange();issue.focus();};
    get('copy').onclick=async()=>{
      if(!report.value)return;
      try{await navigator.clipboard.writeText(report.value);get('notice').textContent='Copied. Nothing has been sent.';}
      catch{report.focus();report.select();get('notice').textContent='Text selected. Use Copy on your device.';}
    };
    get('close').onclick=()=>dialog.close();
    dialog.onclose=()=>{dialog.remove();if(opener.isConnected)opener.focus();};
    dialog.showModal();
  });
})();
