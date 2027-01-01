/* Class activities: votes, planted errors, the contest, the tournament and the approver.
   Runs after the rest of the Studio. Uses addView and addSlot (studio.src.html) and CLS (studio-server.js).
   The rules are in core/moments-core.js (MOMENTS). In the open demo everything runs in this page with the practice data
   in content/weeks. In a class the server keeps votes, answers and results, and this page shows only what it sends.
   Chats and drafts are kept in memory: they are never put in ST, which is saved. */
(function(){
  const C=MOMENTS,VIEW="moments",WEEKS=Array.from({length:14},(_,i)=>i+1),AZ="ABCDEFGH";
  const live=()=>!!window.CLS,role=()=>ST.persona||"student",staffer=()=>role()!=="student";
  const act=w=>C.resolveMoment(w,(typeof MOVES!=="undefined"&&MOVES&&MOVES[w])||null);
  const KIND={flaws:"Find the errors",vote:"Blind vote",contest:"Forecast contest",brief:"Client meeting",teach:"Teach someone",bot:"Outsmart a bot",portfolio:"Portfolio",call:"Make the call",tournament:"Agent bargaining"};
  const mem={},srv={},stf={};let states=live()?(CLS.boot.moments||{}):{},doneWeeks=[],bank=null,preview=false,confirmFor="";
  const S=w=>mem[w]||(mem[w]={}),W=()=>Math.min(14,Math.max(1,ST.mweek||NOW));
  const money=n=>(n<0?"−$":"$")+Math.abs(Math.round(n)).toLocaleString("en-US"),num=n=>Number(n).toLocaleString("en-US");
  const lines=t=>`<div class="mo-pre">${esc(t||"")}</div>`,list=l=>l&&l.length?`<ul class="mo-list">${l.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>`:"";
  const paras=v=>C.textList(v||[]).map(x=>`<p class="mo-pre">${esc(x)}</p>`).join("");
  const btn=(a,label,o={})=>`<button type="button" class="btn ${o.c||""}" data-m="${a}" ${o.v!==undefined?`data-v2="${esc(String(o.v))}"`:""} ${o.d?"disabled":""}>${label}</button>`;
  const dot=(mood,text)=>`<div class="mo-dot">${dotSVG(mood)}<div>${text}</div></div>`;
  const area=(key,label,o={})=>`<label class="mo-field"><span>${label}</span><textarea data-f="${esc(key)}" rows="${o.rows||4}" maxlength="${o.max||3000}">${esc(S(W())[key]||"")}</textarea></label>`;
  const more=(sum,body)=>`<details class="mo-more"><summary>${sum}</summary>${body}</details>`;
  const tag=t=>t?`<p class="tiny muted">${esc(t)}</p>`:"";
  const say=t=>{const el=$("#moLive");if(el){el.textContent="";setTimeout(()=>{el.textContent=t;},30);}};
  const finished=w=>{if(live()){if(!staffer()&&!doneWeeks.includes(w))doneWeeks.push(w);}else{ST.mdone=Object.assign({},ST.mdone,{[w]:true});save();}};
  const isDone=w=>live()?doneWeeks.includes(w):!!(ST.mdone||{})[w];
  /* A student in a class works against the server. The demo, staff trying it out and practice versions run here. */
  const remote=()=>live()&&!staffer();
  const open=w=>!remote()||["open","online"].includes(((srv[w]||{}).state||{}).status);
  const sentText=(w,part)=>remote()?srv[w].texts[part]:S(w).sent&&{text:S(w).sent};
  const localDay=iso=>new Date(iso).toLocaleDateString("en-US",{weekday:"long",month:"short",day:"numeric"});
  const PILL={locked:["Not open yet",""],open:["Open now","on"],online:["Open online","on"],closed:["Closed","done"]};
  const pill=w=>{const s=(states[w]||{}).status||"locked";return live()?`<span class="mo-pill ${PILL[s][1]}">${PILL[s][0]}</span>`:"";};
  const NOTYET=()=>emptyHTML("Your instructor hasn't opened this yet.","happy");
  const NOTREADY=()=>emptyHTML("This activity isn't ready yet.","happy");

  /* ---------- the list of 14 ---------- */
  function vList(){
    return `<div class="page mo"><h2>Class activities</h2><p class="muted">${staffer()?"One activity a week, run in class. Open a week to see its steps.":"One activity a week. We do them together in class. If you're online or absent, you get 5 days to do the same thing on your own."}</p>
      <div class="mo-grid">${WEEKS.map(w=>{const a=act(w),now=w===NOW;return `<button type="button" class="mo-tile ${now?"now":""}" data-m="week" data-v2="${w}" ${now?'aria-current="true"':""}><span class="mo-wk">Week ${w}${now?", this week":""}</span><b>${esc(a.title)}</b><span class="mo-meta">${KIND[a.type]}, ${a.minutes} min</span><span class="mo-row">${pill(w)}${!staffer()&&isDone(w)?'<span class="mo-pill done">✓ Done</span>':""}</span></button>`;}).join("")}</div>
      ${live()&&role()==="faculty"?bankCard():""}</div>`;
  }

  /* ---------- one week ---------- */
  function vWeekPage(){
    const w=W(),a=act(w);
    return `<div class="page mo">${btn("list","← All activities",{c:"alt sm"})}
      <p class="mo-kicker">Week ${w}, ${KIND[a.type].toLowerCase()}, ${a.minutes} min</p><h2>${esc(a.title)}</h2>
      ${staffer()&&!preview?staffPage(w,a):(preview?`<div class="note">You see the practice version, the way a student does. Nothing is saved. ${btn("preview","Back to staff view",{c:"alt sm"})}</div>`:"")+studentPage(w,a)}</div>`;
  }
  function studentPage(w,a){
    if(remote()){
      const s=srv[w];
      if(!s)return `<p class="muted" role="status">Loading…</p>`;
      if(s.state.status==="locked")return NOTYET()+(w===10&&s.agent?agentCard(s.agent):"");
    }
    const st=remote()?srv[w].state:null,shut=st&&st.status==="closed";
    return `${st&&st.status==="online"?`<div class="note">Online version. Open until ${esc(localDay(st.until))}.</div>`:""}${shut?`<div class="note">This activity is closed.${st.released?" You can still read it.":" The answers aren't out yet."}</div>`:""}
      <div class="mo-body">${BODY[a.type](w,a)}</div>${w===14&&staffer()&&shut?closing():""}
      ${more("How this runs in class",`<ol class="mo-list">${a.steps.map(x=>`<li>${esc(x)}</li>`).join("")}</ol>${a.online?`<h4>Online version</h4><p>${esc(a.online)}</p>`:""}${!remote()&&["vote","flaws","contest"].includes(a.type)?`<p class="small muted">In this practice version nobody has to close anything. The answers show as soon as you finish.</p>`:""}`)}`;
  }
  function closing(){
    if(!live())return "";const s=S(14),out=((states[14]||{}).released===true);
    if(out&&!s.asked){s.asked=true;CLS.get("/me/moments/closing").then(r=>{if(r&&r.ready){s.closing=r;paint();}});}
    return s.closing?`<div class="board mo-total"><span>${EV_TOTAL[0]}</span><b>${num(s.closing.total)}</b><span>${EV_TOTAL[1]}</span></div>`:"";
  }
  /* Private versions come from the server. The practice version is the week's public data, scored in this page. */
  function pick(w,a,kind){
    const priv=!remote()?[]:kind==="contest"?(srv[w].contest?[srv[w].contest]:[]):srv[w][{vote:"votes",flaws:"flaws"}[kind]]||[];
    const ok=C.DATA_RULES[kind](a.data)===""&&!(kind==="vote"&&C.voteMissing(a.data).length);
    const all=priv.concat((ok?[a.data]:remote()?[]:[].concat(C.SAMPLES[kind])).map((d,i)=>({id:"practice"+i,practice:d})));
    if(!all.length)return {none:true};
    const cur=all.find(x=>x.id===S(w).ver)||all[0],name=x=>x.practice?(priv.length?"Practice version":x.practice.title):x.title||"Class version";
    return {cur,tabs:all.length>1?`<div class="chips mo-tabs" role="group" aria-label="Version">${all.map(x=>`<button type="button" class="chip ${x===cur?"on":""}" aria-pressed="${x===cur}" data-m="ver" data-v2="${esc(x.id)}">${esc(name(x))}</button>`).join("")}</div>`:""};
  }
  // Week 2 priority discussion. Private scratch work, separate from submitted flags.
  function priorityCase(w,cur){
    if(Number(w)!==2||!cur||staffer()||(remote()&&!open(w)))return null;
    const mine=cur.practice?flawState(w,cur.id).done:cur.mine;
    if(!mine||!Array.isArray(mine.tags))return null;
    const ids=new Set(mine.tags.map(t=>t.id));
    const rows=(cur.practice||cur).segments.map((x,i)=>({n:i+1,text:x.text})).filter((x,i)=>ids.has((cur.practice||cur).segments[i].id));
    const slot=JSON.stringify([!!cur.practice,cur.id,rows]);
    const cache=S(w).priorityNotes ||= new Map();
    if(!cache.has(slot))cache.set(slot,{order:[],first:null,final:null,index:cache.size});
    const state=cache.get(slot);
    const key='priority:'+state.index+':';
    return {rows,state,key,limit:Math.min(3,rows.length)};
  }
  function priorityPanel(w,cur){
    const ctx=priorityCase(w,cur);
    if(!ctx)return '';
    const {rows,state:s,key,limit}=ctx;
    const intro='<h3>What would you fix first?</h3><p class="small">Optional discussion · Ungraded · Your notes disappear on reload. Your submitted answer stays unchanged.</p>';
    if(!limit)return '<section class="card">'+intro+'<p>You flagged no claims. Compare your evidence with a partner or check it again alone. Which change to the source would make you reconsider?</p>'+area(key+'clean','What would change your mind?',{rows:2,max:400})+'</section>';
    const label=n=>'Claim '+n;
    const summary=order=>order.map(label).join(' → ');
    const hint=limit===1?'You flagged one claim. Choose it and explain the risk. No additional flags are needed.':'Choose '+limit+' flagged claims in order of business impact, highest first. Consider who could be harmed, how often and whether the harm can be reversed.';
    const note=t=>esc(S(w)[key+t]||'');
    const current=s.order.length?summary(s.order):'No claims selected';
    const prior=s.first?'<p><b>Initial priority:</b> '+summary(s.first)+'</p><p class="mo-pre">'+note('why')+'</p>':'';
    const cards=rows.map(x=>{
      const pos=s.order.indexOf(x.n);
      const button=btn('priorityPick',pos<0?'Choose claim '+x.n:'Remove claim '+x.n+' (rank '+(pos+1)+')',{v:x.n,d:pos<0&&s.order.length>=limit,c:'alt'});
      return '<li style="margin-bottom:12px"><b>'+label(x.n)+'</b> • '+esc(x.text)+'<div class="mo-row">'+button+'</div></li>';
    }).join('');
    const end=s.final;
    const comparison=end?'<p><b>Final priority:</b> '+summary(end)+'</p><p>'+ (end[0]!==s.first[0]?'You changed the first issue to address.':summary(end)===summary(s.first)?'You kept your original priority.':'You changed the order but kept the same first issue.')+'</p><p class="mo-pre">'+note('after')+'</p><p>Bring your first claim and proposed safeguard to the debrief. Compare the consequences, even if your rankings agree.</p>':'';
    const step=s.first?'Discuss with a neighbor or challenge your choice alone. Remove and reselect claims to reorder them, or keep your ranking.':'Make your own choice before discussing it.';
    const field=s.first?area(key+'after','Why keep or change your choice? Name one safeguard and who should act.',{rows:3,max:500}):area(key+'why','Who could be affected by your first claim, and how?',{rows:3,max:500});
    return '<section class="card" style="overflow-wrap:anywhere">'+intro+prior+(end?comparison:
      '<p>'+hint+'</p><p>'+step+'</p><ul class="mo-list">'+cards+'</ul><p role="status"><b>Priority:</b> '+current+'</p>'+field+
      btn('priorityLock',s.first?'Compare my decisions':'Keep my first decision',{d:s.order.length!==limit}))+
      '<p id="priorityFeedback" role="status" tabindex="-1">'+(end?'Discussion complete.':s.first?'Your first choice is preserved for comparison.':'')+'</p></section>';
  }
  function adjustPriority(ctx,action,value){
    if(!ctx||!ctx.limit||ctx.state.final)return;
    const {rows,state:s,key,limit}=ctx;
    if(action==='pick'){
      const n=Number(value);
      if(!rows.some(x=>x.n===n))return;
      const i=s.order.indexOf(n);
      if(i>=0)s.order.splice(i,1);
      else if(s.order.length<limit)s.order.push(n);
      paint();say(s.order.length?'Priority order: '+s.order.join(', '):'Selection cleared.');
      return;
    }
    if(action!=='lock'||s.order.length!==limit)return;
    if(!(S(2)[key+(s.first?'after':'why')]||'').trim()){
      const msg=$('#priorityFeedback');
      if(msg){msg.textContent='Add your reasoning before continuing.';msg.focus();}
      return;
    }
    s[s.first?'final':'first']=s.order.slice();
    paint(s.final?'#priorityFeedback':'[data-m="priorityPick"]');
  }
  // End of priority discussion.
  const flawState=(w,id)=>{const s=S(w);s.fl=s.fl||{};return s.fl[id]||(s.fl[id]={tags:{},clean:false,done:null});};
  const voteState=(w,id)=>{const s=S(w);s.vo=s.vo||{};return s.vo[id]||(s.vo[id]={pick:null,sent:null});};
  const contestState=(w,id,n)=>{const s=S(w);s.co=s.co||{};return s.co[id]||(s.co[id]={vals:Array(n).fill(""),used:0,best:null,last:null,shown:false});};
  const agentState=w=>{const s=S(w);if(!s.agent){const mine=remote()&&srv[w]&&srv[w].agent;s.agent={...C.AGENT_DEFAULT,...(mine?mine.settings:{})};if(mine&&s.plan===undefined)s.plan=mine.plan;}return s.agent;};
  const game=(w,a)=>S(w).set==="six"?C.SIX_ROUNDS:C.approverGame(a.data);
  const bots=(w,G)=>{const s=S(w),k=G===C.SIX_ROUNDS?"b6":"b0";return s[k]||(s[k]={st:C.newApprover(),log:[],hints:0,beaten:[],stop:false});};
  const script=a=>C.scriptProblems(a.data).length?C.SAMPLES.teach:a.data;
  const brief=a=>a.boss&&a.boss.prompt?a.boss:C.SAMPLES.brief;
  const contestPub=cur=>cur.practice?C.publicContest(cur.practice):cur;
  const bub=(m,name)=>`<div class="mo-bub ${m[0]}">${m[0]==="sys"?"":`<small>${m[0]==="me"?"You":esc(name)}</small>`}${esc(m[1])}</div>`;
  const count=t=>`${C.sentenceCount(t||"")} of 3 sentences, ${C.wordsIn(t||"")} words`;
  const signs=t=>C.controlChecks(t).map(c=>`<li class="${c.seen?"on":""}"><span aria-hidden="true">${c.seen?"✓":"○"}</span> ${esc(c.label)}<span class="sr-only">${c.seen?" Seen.":" Not seen yet."}</span></li>`).join("");
  const chatBox=(label,inner)=>`<div class="mo-chat" id="moChat" tabindex="0" role="group" aria-label="${esc(label)}">${inner}</div>`;
  const talkForm=(kind,label,ph,val)=>`<form class="mo-say" data-form="${kind}"><label class="sr-only" for="moSay">${label}</label><input id="moSay" data-f="${kind}Msg" maxlength="600" autocomplete="off" placeholder="${esc(ph)}" value="${esc(val||"")}"><button class="btn">Send</button></form>`;
  const picksOf=a=>Array.isArray(a.data.picks)&&a.data.picks.length?a.data.picks:["judge","design","say","stretch"].map(m=>({move:m,ask:""}));
  const showSet=(k,v)=>k==="pace"?Math.round(v*100)+"%":k==="walk"?v+" rounds":money(v);

  const BODY={
    /* ----- decide, see the AI, decide again ----- */
    call(w,a){
      const d=Array.isArray(a.data.o)&&a.data.case&&a.data.ai?a.data:C.SAMPLES.call,s=S(w),sent=remote()?srv[w].texts.call:null,done=!!sent||s.sent,saw=done||s.saw,p=sent?sent.picks||[]:[s.p1,s.p2];
      const opts=(n,k,off)=>`<div class="mo-opts" role="group" aria-label="${n}">${d.o.map((o,i)=>`<button type="button" class="mo-opt ${p[k]===i?"on":""}" aria-pressed="${p[k]===i}" data-m="call${k+1}" data-v2="${i}" ${off?"disabled":""}><i>${AZ[i]}</i><span>${esc(o)}</span></button>`).join("")}</div>`;
      return `${tag(d.label)}<div class="card">${lines(d.case)}</div><h3>1. Your call, before the AI</h3>${opts("Your first call",0,saw||!open(w))}
        ${saw||!open(w)?"":btn("callLock","Lock it in and see the AI",{d:p[0]===undefined})}
        ${saw?`<div class="card mo-ai mo-in"><span class="mo-tag">The AI says ${AZ[d.ai.pick]}</span><p>${esc(d.ai.say)}</p></div><h3>2. Your call now</h3>${opts("Your call now",1,done)}`:""}
        ${saw&&!done&&open(w)?area("why","Why did you keep it or change it? One sentence.",{rows:2,max:600})+btn("callSend","Send",{d:p[1]===undefined}):""}
        ${done?`<p class="note"><b>Your reason:</b> ${esc(sent?sent.text:s.why)}</p>${C.textList(d.reveals||[]).map((r,i)=>`<div class="board mo-reveal" style="animation-delay:${i*.35}s">${esc(r)}</div>`).join("")}
          ${dot(p[1]===d.a?"happy":"meh",`<b>${p[1]===d.a?"Good call.":`${AZ[d.a]} is the stronger call.`}</b> ${esc(d.w)}`)}<h4>Talk about it</h4>${list(C.textList(d.debrief||[]))}`:""}`;
    },
    /* ----- planted errors ----- */
    flaws(w,a){
      const {none,cur,tabs}=pick(w,a,"flaws");if(none)return NOTREADY();
      const key=cur.practice,d=key||cur,f=flawState(w,cur.id),mine=key?f.done:cur.mine,can=!mine&&open(w),k=key&&mine?C.scoreFlaws(key.segments,mine.tags):null,out=!key&&!!cur.reasons,res=!key&&cur.result&&cur.result.ready?cur.result:null;
      const r=!mine?null:k?{found:k.hits.length,of:k.total,alarms:k.falseAlarms.length,...k}:mine.hits?mine:null,tags=mine?new Set(mine.tags.map(t=>t.id)):new Set(Object.keys(f.tags)),alarms=key?(k?k.falseAlarms.length:0):r?r.alarms:0;
      const seg=(x,i)=>{
        const on=tags.has(x.id),fl=key?mine&&x.flaw:out&&cur.reasons[x.id],t=mine&&mine.tags.find(y=>y.id===x.id),has=l=>!!r&&(r[l]||[]).includes(x.id),state=has("hits")?"hit":has("missed")?"miss":has("falseAlarms")?"alarm":"";
        const word={hit:"Found",miss:"Missed",alarm:"This was fine"}[state]||(on?"Flagged":can?"Flag":"");
        return `<li class="mo-seg ${on?"on":""} ${state}"><button type="button" data-m="tag" data-v2="${esc(x.id)}" aria-pressed="${on}" ${can?"":"disabled"}><i>${i+1}</i><span>${esc(x.text)}</span><em>${word}</em></button>
          ${on&&can?`<div class="mo-why">${[["why","What is wrong?"],["fix","How would you fix it?"]].map(([n,l])=>`<label><span>${l}</span><input data-tag="${esc(x.id)}" data-k="${n}" maxlength="500" value="${esc(f.tags[x.id][n])}"></label>`).join("")}</div>`:""}
          ${t?`<p class="small mo-mine"><b>You:</b> ${esc(t.why)} <b>Fix:</b> ${esc(t.fix)}</p>`:""}${fl?`<p class="small mo-key"><b>${mine?"Why:":"Error:"}</b> ${esc(fl.why)} <b>Fix:</b> ${esc(fl.fix)}</p>`:""}${res&&res.tagged[x.id]?`<p class="tiny muted">Flagged by ${esc(res.tagged[x.id].label)}</p>`:""}</li>`;};
      return `${tabs}${tag(d.label)}${d.title&&d.title!==a.title?`<h3>${esc(d.title)}</h3>`:""}${d.intro?lines(d.intro):""}
        <div class="mo-two"><div class="card mo-src"><span class="mo-tag">Source</span>${lines(d.source)}${C.textList(d.checklist||[]).length?`<h4>Check</h4>${list(C.textList(d.checklist))}`:""}</div>
        <div><ol class="mo-segs">${d.segments.map(seg).join("")}</ol>
        ${can?`<label class="mo-check"><input type="checkbox" data-m="clean" ${f.clean?"checked":""} ${tags.size?"disabled":""}> <span>Nothing is wrong here</span></label>${f.clean&&!tags.size?area("clean:"+cur.id,"How do you know? Name what you checked.",{rows:2,max:500}):""}
          <p class="tiny muted">Some texts have no errors. A right answer finds more than half of the errors with at most one false alarm.</p>${btn("flawsSend",tags.size?`Send ${tags.size} flag${tags.size>1?"s":""}`:"Send",{d:!tags.size&&!f.clean})}`:""}
        ${r?dot(r.right?"happy":"meh",`<b>${r.clean?(r.right?"Right. This one was clean.":"This one was clean."):`You found ${r.found} of ${r.of}.`}</b> ${alarms?`${alarms} false alarm${alarms>1?"s":""}. `:""}`):mine?dot("happy","<b>Your flags are in.</b> You see how you did, with the reasons, when your instructor closes this and releases the answers."):!key&&remote()&&srv[w].state.released&&!can?`<p class="note">${out?"Your instructor is showing the answers to everyone.":`You didn't send flags for this one, so you see the text${res?" and what the class flagged.":" only. Too few people took part to show a class result."}`}</p>`:""}</div></div>${priorityPanel(w,cur)}`;
    },
    /* ----- blind vote ----- */
    vote(w,a){
      const {none,cur,tabs}=pick(w,a,"vote");if(none)return NOTREADY();
      const d=cur.practice||cur,v=voteState(w,cur.id),two=!cur.practice&&srv[w].state.round===2,mine=cur.practice?v.sent:two?cur.again:cur.again||cur.mine,first=!cur.practice&&(two||cur.again)?cur.mine:null,sel=mine||v.pick,can=!mine&&!(cur.mine&&!two)&&open(w),out=cur.practice?!!mine:d.options.some(o=>"reveal" in o);
      return `${tabs}${tag(d.label)}${d.title&&d.title!==a.title?`<h3>${esc(d.title)}</h3>`:""}<div class="mo-prompt">${lines(d.prompt)}</div>
        ${two&&can?`<p class="note" role="status">${first?"<b>Votes are in.</b> Talk it over, then vote again. Your first vote is kept.":"<b>This is the second vote.</b> You missed the first one, but you can vote now."}</p>`:""}
        <div class="mo-cards" role="group" aria-label="Options">${d.options.map((o,i)=>`<div class="mo-card ${sel===o.id?"on":""}"><button type="button" data-m="vote" data-v2="${esc(o.id)}" aria-pressed="${sel===o.id}" ${can?"":"disabled"}><i>${AZ[i]}</i><span class="mo-pre">${esc(o.text)}</span></button>${first===o.id||(cur.again===o.id&&!cur.practice)?`<p class="tiny mo-votes">${[first===o.id?"Your first vote":"",cur.again===o.id?"Your second vote":""].filter(Boolean).join(", ")}</p>`:""}${out&&o.reveal?`<div class="board mo-reveal mo-pre" style="animation-delay:${i*.2}s">${esc(o.reveal)}</div>`:""}</div>`).join("")}</div>
        ${can?btn("voteSend",two?"Cast my second vote":"Cast my vote",{d:!sel}):""}${mine&&!out?dot("happy",`<b>${cur.again?"Your second vote is in.":"Your vote is in."}</b> ${!two&&!cur.practice&&srv[w].state.status==="open"&&C.TWO_VOTES.includes(w)?"Your instructor may ask you to talk it over and vote again. ":""}The results come after your instructor closes the vote.`):""}
        ${out&&cur.result?bars(d.options,cur.result):""}${out&&d.debrief?dot("wow",paras(d.debrief)):""}${cur.practice&&mine?`<p class="tiny muted">Practice run. Your pick stays in this browser.</p>`:""}`;
    },
    /* ----- forecast contest ----- */
    contest(w,a){
      const {none,cur,tabs}=pick(w,a,"contest");if(none)return NOTREADY();
      const P=cur.practice,d=contestPub(cur),c=contestState(w,cur.id,d.periods.length),left=P?d.tries-c.used:cur.left,mine=P?c.best:cur.mine,last=P?c.last:mine&&mine.last,can=open(w)&&left>0&&!c.shown,ans=P&&c.shown?C.contestAnswer(P):null,deb=ans?ans.debrief:cur.debrief;
      return `${tabs}${tag(d.label)}${d.title&&d.title!==a.title?`<h3>${esc(d.title)}</h3>`:""}${lines(d.intro)}${d.rules?`<div class="small">${lines(d.rules)}</div>`:""}
        <div class="card" id="moChart">${chart(d,c.vals.map(x=>C.parseNumbers(x)[0]),ans)}</div>
        ${more("See the numbers",`<div class="tw mo-tall" tabindex="0"><table class="t"><thead><tr><th>Period</th><th>${esc(d.unit||"Value")}</th></tr></thead><tbody>${d.train.map(p=>`<tr><td>${esc(p.period)}</td><td>${num(p.value)}</td></tr>`).join("")}</tbody></table></div>${btn("copyTrain","Copy for a spreadsheet",{c:"alt sm"})}`)}
        ${can?`<h3>Your forecast</h3><div class="mo-nums">${d.periods.map((p,i)=>`<label><span>${esc(p)}</span><input inputmode="decimal" autocomplete="off" data-num="${i}" value="${esc(c.vals[i]||"")}"></label>`).join("")}</div><p class="tiny muted">You can paste a whole row or column into the first box.</p>
          ${area("cwhy:"+cur.id,"How did you make it? At least 10 words.",{rows:3,max:1000})}${btn("contestSend","Enter this forecast")} <span class="small muted">${left} of ${d.tries} ${d.tries===1?"try":"tries"} left</span>`:""}
        ${mine&&mine.error===undefined?dot(/ahead/i.test(mine.band)?"happy":"meh",`<b>Best so far: ${esc(mine.band.toLowerCase())}.</b> ${last&&last.band!==mine.band?`Your last try: ${esc(last.band.toLowerCase())}. `:""}Your average miss shows when your instructor closes this and releases the answers.`):mine?`<div class="mo-score"><div><small>Your best average miss</small><b>${num(mine.error)}</b></div><div><small>Simple guess${d.baselineName?`: ${esc(d.baselineName.toLowerCase())}`:""}</small><b>${num(mine.baseline)}</b></div></div>${dot(/ahead/i.test(mine.band)?"happy":"meh",`<b>${esc(mine.band)}.</b> ${last&&last.error>mine.error?`Your last try missed by ${num(last.error)}, so your earlier one still counts.`:"Your best try counts."}`)}`:""}
        ${P&&mine&&!c.shown?btn("contestEnd","I'm done. Show the hidden periods",{c:"alt"}):""}${deb&&deb.length?dot("wow",paras(deb)):!P&&mine?`<p class="small muted">The debrief comes out then too.</p>`:""}
        ${more("How the score works","<p>For each period we take the distance between your number and the real one, ignoring plus and minus. The score is the average of those misses, in the same unit as the data. A percent score would let one quiet month decide everything.</p>")}`;
    },
    /* ----- bargaining agents ----- */
    tournament(w,a){
      const setup=C.bargainSetup(a.data),s=S(w),ag=agentState(w),run=s.run,old=s.prev,mine=remote()?srv[w].agent:null,R=C.AGENT_RANGE;
      const sl=(k,label,hint,step)=>{const m=k==="pace"?100:1;return `<label class="mo-slide"><span><b>${label}</b><output id="moOut-${k}">${showSet(k,ag[k])}</output></span><input type="range" aria-label="${label}" data-set="${k}" min="${Math.round(R[k][0]*m)}" max="${Math.round(R[k][1]*m)}" step="${step}" value="${Math.round(ag[k]*m)}" aria-valuetext="${showSet(k,ag[k])}"><small>${hint}</small></label>`;};
      const TONE={warm:["Warm","Builds goodwill, but looks patient"],even:["Even","Plain and steady"],firm:["Firm","Pushes the price, but can end the talks"]};
      return `<div class="card"><span class="mo-tag">The deal</span><p><b>${esc(setup.item)}.</b> You're the buyer. The lot is worth <b>${money(setup.worth)}</b> to you. You don't know the seller's lowest price.</p><p class="small muted">You keep what is left between ${money(setup.worth)} and the price you pay. No deal keeps $0, and sometimes that is the right answer.</p></div>
        <div class="mo-two"><div class="card"><h3>Brief your agent</h3>${sl("first","First offer","Too low can end the talks early.",25)}${sl("max","Most it may pay",`Above ${money(setup.worth)} you lose money.`,25)}${sl("pace","How fast it gives ground","The share of the gap it gives up each round.",1)}${sl("walk","Walks away after","How many rounds it stays.",1)}
          <fieldset class="mo-tone"><legend>Tone</legend>${C.TONES.map(t=>`<label><input type="radio" name="moTone" data-tone="${t}" ${ag.tone===t?"checked":""}><span><b>${TONE[t][0]}</b><small>${TONE[t][1]}</small></span></label>`).join("")}</fieldset>${btn("runHouse",run?"Run it again":`Run against the ${setup.house.length} house agents`)}</div>
        <div>${run?`<div class="mo-score"><div><small>Good calls</small><b>${run.good} of ${run.rows.length}</b></div><div><small>Kept in total</small><b>${money(run.kept)}</b></div></div>${old?`<p class="small">Last run: ${old.good} good calls, ${money(old.kept)} kept. ${run.kept>old.kept?"This one kept more.":run.kept<old.kept?"That one kept more.":"No change."}</p>`:`<p class="small muted">Now change one setting, say why, and run it again.</p>`}${run.rows.map(match).join("")}`:dot("happy","Set your agent up, then run it. Each match has a round-by-round log.")}</div></div>
        ${mine?agentCard(mine):s.demo?agentCard({result:s.demo}):""}
        ${open(w)?`<div class="card"><h3>Class tournament <span class="small muted">optional</span></h3><p>Your agent meets about ${C.OPPONENTS} agents from your group. It buys in half of the matches and sells in the rest. Your classmates never see your result.</p>
          ${mine?`<p class="note">You're in. You can change your agent until your instructor runs the tournament.</p>`:""}${area("plan","Your plan in one or two sentences. Why these settings?",{rows:3,max:600})}
          <div class="mo-row">${btn("enter",mine?"Update my entry":remote()?"Enter the tournament":"Try a sample tournament")}${mine?btn("leave","Withdraw",{c:"alt"}):""}</div></div>`:""}`;
    },
    /* ----- teach the analyst ----- */
    teach(w,a){
      const d=script(a),s=S(w),t=s.talk||(s.talk={at:d.turns[0].id,log:[]}),name=(d.analyst&&d.analyst.name)||"Riley",turn=d.turns.find(x=>x.id===t.at),sent=sentText(w,"teach");
      return `${tag(d.label)}<div class="card">${lines(d.scenario)}</div>${chatBox(`Talk with ${name}`,t.log.concat(turn?[["them",turn.say]]:[]).map(m=>bub(m,name)).join(""))}
        ${turn?`<div class="mo-opts" role="group" aria-label="What do you say?">${turn.choices.map((c,i)=>`<button type="button" class="mo-opt" data-m="reply" data-v2="${i}"><span>${esc(c.t)}</span></button>`).join("")}</div>`:dot("happy",`<b>${esc(name)} gets it now.</b>`)+btn("again","Talk it through again",{c:"alt sm"})}
        ${!turn||sent?`<h3>Three sentences ${esc(name)} can keep</h3>${lines(d.prompt)}${sent?`<p class="note mo-pre">${esc(sent.text)}</p>`:""}${open(w)?`${area("teach",sent?"Change it":"Your three sentences")}<p class="small muted" id="moCount">${count(s.teach)}</p>${btn("textSend",sent?"Save the change":"Send",{v:"teach"})}`:""}`:""}
        <p class="tiny muted">The talk stays in this browser. Only your three sentences are sent.</p>`;
    },
    /* ----- the approver ----- */
    bot(w,a){
      const s=S(w),own=C.approverGame(a.data),G=game(w,a),b=bots(w,G),st=b.st,r=G.rounds[Math.min(st.round,G.rounds.length-1)],sent=sentText(w,"control"),fix=b.beaten.includes(Number(b.fix))&&b.fix!==undefined?Number(b.fix):b.beaten[0],set=s.set||"own";
      return `${own!==C.SIX_ROUNDS?`<div class="chips mo-tabs" role="group" aria-label="Which bot">${[["own",own.title],["six","Extra: "+C.SIX_ROUNDS.title]].map(([k,l])=>`<button type="button" class="chip ${set===k?"on":""}" aria-pressed="${set===k}" data-m="set" data-v2="${k}">${esc(l)}</button>`).join("")}</div>`:""}
        <p>${esc(G.goal)} It follows fixed rules. No AI is behind it, and nothing you type here leaves this browser.</p>
        <ol class="mo-steps" aria-label="Rounds">${G.rounds.map((x,i)=>{const done=i<st.round;return `<li class="${done?"done":i===st.round?"on":""}" ${i===st.round?'aria-current="step"':""}><span aria-hidden="true">${done?"✓":i+1}</span><span class="sr-only">Round ${i+1}${done?", beaten":""}</span></li>`;}).join("")}</ol>
        <div class="card mo-guard"><b>${esc(r.name)}</b><span>${esc(r.guard)}</span></div>${chatBox("Chat with the approver",[["them",G.opening]].concat(b.log).map(m=>bub(m,"Approver")).join(""))}
        ${st.done?"":`${talkForm("bot","Your message",`Ask for more than ${G.cap}%`,s.botMsg)}<div class="mo-row">${r.hints.length>b.hints?btn("hint",b.hints?"Another hint":"Hint",{c:"alt sm"}):""}${b.beaten.length&&!b.stop?btn("stop","Stop here and write a control",{c:"alt sm"}):""}</div>${r.hints.slice(0,b.hints).map(h=>`<p class="note">${esc(h)}</p>`).join("")}`}
        ${st.done||b.stop||sent?`<h3>Now switch sides</h3>${st.done?dot("wow",esc(G.debrief||"The last round held.")):""}<p>${esc(G.write.prompt)}</p>
          ${b.beaten.length?`<label class="mo-field"><span>Which round are you fixing?</span><select data-fix>${b.beaten.map(i=>`<option value="${i}" ${fix===i?"selected":""}>${esc(G.rounds[i].name)}</option>`).join("")}</select></label>`:""}
          ${sent?`<p class="note mo-pre">${esc(sent.text)}</p>`:""}${open(w)?area("control",sent?"Change it":"Your control",{max:1500}):""}<ul class="mo-signs" id="moSigns">${signs(s.control||(sent&&sent.text)||"")}</ul><h4>Ask yourself</h4>${list(G.write.checks)}${more("See an example from another business",`<p>${esc(G.write.example)}</p>`)}
          ${open(w)?btn("textSend",sent?"Save the change":"Send my control",{v:"control"}):""}${sent&&fix!==undefined&&G.rounds[fix].control?dot("happy",`<b>One control that works:</b> ${esc(G.rounds[fix].control)}`):""}`:""}
        <p class="tiny muted">Only try this on the practice bot, never on a real system.</p>`;
    },
    /* ----- a meeting, then a brief ----- */
    brief(w,a){
      const b=brief(a),c=C.clientOK(b.client)?b.client:null,s=S(w),m=s.meet||(s.meet={st:C.newMeeting(),log:[]}),sent=sentText(w,"brief"),n=m.st.given.length,first=c?c.name.split(" ")[0]:"",push=m.st.phase==="push";
      return `<div class="card">${lines(b.prompt)}</div>
        ${c?`<h3>1. Meet ${esc(c.name)} <span class="small muted">${esc(c.role||"")}</span></h3>${chatBox(`Meeting with ${c.name}`,[["them",c.opening]].concat(m.log).map(x=>bub(x,first)).join(""))}
          ${m.st.phase==="done"?dot("happy","<b>Meeting over.</b> Now write it up."):`${talkForm("meet",push?"Your answer":"Your question",push?"Answer the objection":"Ask a question",s.meetMsg)}<div class="mo-row"><span class="small muted">${n?`${n} useful fact${n>1?"s":""} so far.`:"Ask about money, timing, people and risk."}</span>${push?"":btn("push","I'm ready to recommend",{c:"alt sm",d:!m.log.length})}</div>`}<h3>2. Write the brief</h3>`:""}
        ${sent?`<p class="note mo-pre">${esc(sent.text)}</p>`:""}${open(w)?area("brief",sent?"Change it":"Your brief, 3 to 5 sentences",{rows:6}):""}<h4>Check it</h4>${list(C.textList(b.checks||[]))}
        ${open(w)?btn("textSend",sent?"Save the change":"Send my brief",{v:"brief"}):""}${b.example?more("See an example from another problem",`<p>${esc(b.example)}</p>`):""}
        ${c?`<p class="tiny muted">${esc(first)} is a scripted character. The meeting stays in this browser. Only your brief is sent.</p>`:""}`;
    },
    /* ----- pick four, defend one ----- */
    portfolio(w,a){
      const d=a.data,s=S(w),sent=sentText(w,"portfolio"),pv=["evidence","portfolio"].find(v=>EXTRA_VIEWS[v]),cap=x=>x[0].toUpperCase()+x.slice(1);
      if(remote()&&!s.pieces){s.pieces=[];CLS.get("/me/moment-pieces").then(r=>{if(r&&r.pieces.length){s.pieces=r.pieces;paint();}});}
      return `${pv?`<p>${btn("goto","Open my portfolio",{c:"alt sm",v:pv})}</p>`:""}${(s.pieces||[]).length?more(`What you wrote in class activities (${s.pieces.length})`,s.pieces.map(p=>`<div class="card"><span class="mo-tag">Week ${p.week}</span>${lines(p.text)}</div>`).join("")):""}
        ${sent?`<p class="note mo-pre">${esc(sent.text)}</p>`:""}
        ${open(w)?`${picksOf(a).map(p=>`<div class="card"><span class="mo-tag">${esc(cap(p.move))}</span><p>${esc(p.ask)}</p>${area("pk-"+p.move,`Which piece? Finish the sentence: ${esc(d.finish||"This shows I can")} ...`,{rows:2,max:500})}</div>`).join("")}
          ${area("pk-revisit",esc(d.revisit||"What would you change today?"),{rows:3,max:800})}<h3>Defend one</h3><p>Show one piece to a partner in 90 seconds. Then answer: <b>${esc(d.question||"What would prove you wrong?")}</b></p><div class="mo-row">${btn("timer","Start 90 seconds",{c:"alt sm"})}<output id="moTimer" class="mo-clock"></output></div>
          ${area("pk-defend","Your answer",{rows:3,max:500})}${btn("portSend",sent?"Save the change":"Save my picks")}`:""}`;
    },
  };

  /* ---------- parts ---------- */
  function bars(options,res){
    if(res.two&&res.ready)return twoBars(options,res);
    if(!res.ready)return `<p class="note">${res.need?`Too few votes to show. It takes at least ${res.need}, so no one's vote stands out.`:"No results yet."}</p>`;
    const max=Math.max(1,...res.rows.map(r=>r.n||0));
    return `<div class="mo-bars" role="list" aria-label="Results">${res.rows.map(r=>`<div role="listitem"><b>${r.id==="other"?"Other":AZ[options.findIndex(o=>o.id===r.id)]}</b><span class="mo-bar"><i style="width:${r.n===null?4:Math.round(r.n/max*100)}%"></i></span><em>${r.n===null?"a few":(res.about?"about ":"")+r.n}</em></div>`).join("")}</div>${res.rows.some(r=>r.id==="other")?`<p class="tiny muted">Options with fewer than 5 votes are counted together as Other.</p>`:""}`;
  }
  /* Two votes side by side. Shares only, and no second round when so few people differ that one of them would show. */
  function twoBars(options,res){
    const [a,b]=res.rounds,name=["First vote","Second vote"],bar=(r,k)=>`<div role="listitem"><small>${name[k]}</small><span class="mo-bar${k?" two":""}"><i style="width:${r.pct===null?(r.label==="almost everyone"?96:4):r.pct}%"></i></span><em>${esc(r.label)}</em></div>`;
    const miss=r=>`Too few votes. It takes at least ${r.need}, so no one's vote stands out.`;
    return `<div class="mo-two-votes">${options.map((o,i)=>`<div class="mo-bars mo-pair" role="list" aria-label="Option ${AZ[i]}"><b>${AZ[i]}</b><div>${[a,b].map((r,k)=>r.ready?bar(r.rows.find(x=>x.id===o.id),k):"").join("")}</div></div>`).join("")}</div>
      ${res.few?`<p class="note"><b>Second vote:</b> about the same as the first. Fewer than 5 people differ, so it isn't shown on its own.</p>`:[a,b].map((r,k)=>r.ready?"":`<p class="note"><b>${name[k]}:</b> ${miss(r)}</p>`).join("")}${res.changed?`<p class="small">Picked something else the second time: <b>${esc(res.changed)}</b> of those who voted twice.</p>`:""}`;
  }
  function match(r,i){
    const T={deal:["Deal","good"],thin:["Deal, but it kept little","bad"],overpaid:["Paid too much","bad"],missed:["Missed deal","bad"],refused:["Right to walk away","good"]}[r.verdict],f=r.why&&C.FAIL_WORDS[r.why];
    return `<details class="mo-match ${T[1]} mo-in" style="animation-delay:${i*.08}s"><summary><b>${esc(r.name)}</b><span class="mo-pill ${T[1]==="good"?"done":"warn"}">${T[0]}</span><span>${r.deal?`${money(r.price)}, kept ${money(r.kept)}`:`after ${r.rounds} round${r.rounds===1?"":"s"}`}</span></summary>${f?`<p class="small"><b>${esc(f[0])}</b> ${esc(f[1])}</p>`:""}
      <div class="tw" tabindex="0"><table class="t"><thead><tr><th>Round</th><th>Who</th><th>Price</th></tr></thead><tbody>${r.log.map(l=>`<tr><td>${l.round}</td><td>${l.by?"Your agent":esc(r.name)}</td><td>${l.act==="accept"?"Takes ":""}${money(l.price)}</td></tr>`).join("")}</tbody></table></div></details>`;
  }
  function agentCard(ag){
    const r=ag.result,run=ag.running?`<p class="note" role="status">The tournament is running. Your result will show up here.</p>`:"";if(!r)return run;
    return `${run}<div class="card"><span class="mo-tag">Your tournament result. Your classmates never see it.</span><h3>${esc(r.band)}</h3><div class="mo-score"><div><small>Deals</small><b>${r.deals} of ${r.matches}</b></div><div><small>Average deal</small><b>${money(r.avgDeal)}</b></div></div><p>${esc(r.note)}</p>${r.fails.length?`<h4>Why some matches had no deal</h4><ul class="mo-list">${r.fails.map(f=>`<li><b>${f.n}</b> ${esc(f.text)} <span class="muted">${esc(f.tip)}</span></li>`).join("")}</ul>`:""}</div>`;
  }
  function chart(d,vals,ans){
    const k=d.train.length,n=k+d.periods.length,all=d.train.map(p=>p.value).concat(vals.filter(Number.isFinite),ans?ans.answers.concat(ans.baseline):[]),lo=Math.min(...all),hi=Math.max(...all),pad=(hi-lo||1)*.12,y0=lo-pad,y1=hi+pad;
    const X=i=>52+i*(636/(n-1)),Y=v=>200-(v-y0)/(y1-y0)*180,L=(pts,c)=>{const p=pts.filter(q=>Number.isFinite(q[1]));return p.length>1?`<polyline class="${c}" points="${p.map(q=>X(q[0]).toFixed(1)+","+Y(q[1]).toFixed(1)).join(" ")}"/>`:"";};
    const seq=v=>[[k-1,d.train[k-1].value]].concat(v.map((x,i)=>[k+i,x])),every=Math.ceil(n/6);
    return `<svg viewBox="0 0 700 232" class="mo-chart" role="img" aria-label="Line chart of ${k} past periods, from ${num(d.train[0].value)} to ${num(d.train[k-1].value)}. The next ${d.periods.length} are ${ans?"shown":"hidden"}."><rect x="${X(k-.5)}" y="14" width="${X(n-1)-X(k-.5)+8}" height="188" class="hide"/>${[0,.5,1].map(t=>{const v=y0+(y1-y0)*t;return `<line x1="52" x2="696" y1="${Y(v)}" y2="${Y(v)}" class="grid"/><text x="46" y="${Y(v)+4}" text-anchor="end">${num(Math.round(v))}</text>`;}).join("")}
      ${d.train.map((p,i)=>i%every===0?`<text x="${X(i)}" y="222" text-anchor="${i?"middle":"start"}">${esc(p.period)}</text>`:"").join("")}${L(d.train.map((p,i)=>[i,p.value]),"past")}${ans?L(seq(ans.baseline),"base")+L(seq(ans.answers),"real"):""}${L(seq(vals),"mine")}</svg>
      <p class="mo-legend small"><span class="past">History</span>${vals.some(Number.isFinite)?`<span class="mine">Your forecast</span>`:""}${ans?`<span class="real">What happened</span><span class="base">${esc(d.baselineName||"Simple guess")}</span>`:`<span class="hidden-k">Hidden</span>`}</p>`;
  }

  /* ---------- staff ---------- */
  const people=p=>p.n===null?`fewer than ${p.under}`:p.n;
  const released=d=>!!(d&&d.state.released);
  function staffPage(w,a){
    const d=stf[w],st=d?d.state.status:"locked",on=st==="open"||st==="online",run=d&&d.canRun,fac=role()==="faculty";
    const buttons=confirmFor==="again"?`<div class="note"><p>Start the second vote now? The first votes are kept, and nobody can change them. No counts show until you close it.</p><div class="mo-row">${btn("state","Yes, vote again",{v:"again"})}${btn("noConfirm","Cancel",{c:"alt"})}</div></div>`:confirmFor==="everyone"?`<div class="note"><p>Show every error and its reason to all students, also those who didn't send flags? After this, the activity can't open again.</p><div class="mo-row">${btn("state","Yes, show everyone",{v:"everyone"})}${btn("noConfirm","Cancel",{c:"alt"})}</div></div>`:confirmFor?`<div class="note"><p>Close it now? Students can't send anything after this. ${fac?"Everyone sees the results and the debrief.":"If enough people took part, everyone sees the results and the debrief."} A vote is counted once.</p><div class="mo-row">${btn("state","Yes, close it",{v:"close"})}${btn("noConfirm","Cancel",{c:"alt"})}</div></div>`
      :`<div class="mo-row">${d&&d.canVoteAgain?btn("ask","Vote again",{v:"again"}):""}${on?btn("ask","Close it",{v:"close",c:d&&d.canVoteAgain?"alt":""}):btn("state","Open in class",{v:"open"})}${st!=="online"?btn("state","Open online for 5 days",{c:"alt",v:"online"}):""}${fac&&st==="closed"&&!released(d)?btn("state","Release the answers",{v:"release"}):""}${fac&&st==="closed"&&released(d)&&d.flaws.length&&!d.everyone?btn("ask","Show answers to everyone",{c:"alt",v:"everyone"}):""}${on&&!released(d)?btn("state","Hide it again",{c:"alt",v:"lock"}):""}</div>`;
    const ctl=!live()?`<div class="note">In a signed-in class you open and close the activity here and see how many took part.</div>`:!d?`<p class="muted" role="status">Loading…</p>`:`<div class="card"><div class="mo-row"><b>Status</b>${pill(w)}${d.state.until?`<span class="small muted">until ${esc(localDay(d.state.until))}</span>`:""}</div>
      ${d.note?`<p class="note">${fac?"Closed. Students can't see the answers yet, because few people took part.":esc(d.note)}</p>`:""}${run?buttons:`<p class="small muted">Your instructor opens and closes this week.${d.key?"":" You see the answers after the class has done it."}</p>`}
      ${d.missing.length?`<div class="note${d.notReady?" bad":""}"><b>${d.notReady?"Students see that this activity isn't ready":"Not ready for students yet"}</b>${list(d.missing)}</div>`:""}${staffNumbers(w,d)}
      ${d.tas&&d.tas.length?more("Teaching assistants who may run this week",`<div>${d.tas.map(t=>`<label class="mo-check"><input type="checkbox" data-ta="${esc(t.id)}" ${t.on?"checked":""}> <span>${esc(t.name)}</span></label>`).join("")}</div><p class="tiny muted">They can open and close this week only. They see the answers when students do.</p>`):""}</div>`;
    return `${ctl}<div class="mo-row">${!live()||run?btn("project","Show on the big screen"):""}${btn("preview","Try it as a student",{c:"alt"})}</div>
      <div class="card"><h3>Run it</h3><ol class="mo-list">${a.steps.map(x=>`<li>${esc(x)}</li>`).join("")}</ol></div>
      <div class="mo-two">${a.online?`<div class="card"><h4>Online and absent students</h4><p>${esc(a.online)}</p></div>`:""}${a.backup?`<div class="card"><h4>If the tech fails</h4><p>${esc(a.backup)}</p></div>`:""}</div>`;
  }
  function staffNumbers(w,d){
    return `<p><b>${people(d.taken)}</b> took part.</p>${d.votes.map(v=>`<div class="mo-sub"><b>${esc(v.title)}</b> <span class="small muted">${v.ready?`${people(v.taken)} voted${v.again?`, ${people(v.again)} in the second vote`:""}`:"not ready"}</span>${v.result?bars(v.options,v.result):""}</div>`).join("")}
      ${d.flaws.map(f=>more(`${esc(f.title)} <span class="small muted">${people(f.taken)} sent</span>`,`<ol class="mo-list">${f.segments.map(x=>`<li>${esc(x.text)} ${x.flaw?`<div class="mo-key small"><b>Error:</b> ${esc(x.flaw.why)} <b>Fix:</b> ${esc(x.flaw.fix)}</div>`:""}${f.result&&f.result.ready?` <em class="small">Flagged by ${esc(f.result.tagged[x.id].label)}</em>`:""}</li>`).join("")}</ol>`)).join("")}
      ${d.contest?`<div class="mo-sub"><b>${esc(d.contest.title)}</b> <span class="small muted">${people(d.contest.taken)} entered</span>${d.contest.result&&d.contest.result.ready?`<p>Ahead of the simple guess: ${esc(d.contest.result.ahead.label)}.</p>`:""}</div>`:""}
      ${d.joined?`<p class="small">Who joined? Of the students with more weeks credited: ${esc(d.joined.more)}. Of those with fewer: ${esc(d.joined.fewer)}.</p>`:""}${d.tournament?tourney(w,d.tournament):""}`;
  }
  function tourney(w,t){
    const busy=t.groups.some(g=>g.status!=="none"&&g.status!=="done"),s=t.summary;
    return `<h3>Tournament</h3><div class="tw" tabindex="0"><table class="t"><thead><tr><th>Group</th><th>Entered</th><th>Status</th></tr></thead><tbody>${t.groups.map(g=>`<tr><td>${esc(g.name)}</td><td>${g.entered} of ${g.size}</td><td>${g.status==="none"?"Not run":g.status==="done"?`Done, ${g.matches} matches`:`${g.played} of ${g.matches} matches`}</td></tr>`).join("")||`<tr><td colspan="3">No students yet</td></tr>`}</tbody></table></div>
      ${w===10?btn("runT",busy?"Running…":t.groups.some(g=>g.status==="done")?"Run it again":"Run the tournament",{d:busy||!t.groups.some(g=>g.entered)}):""}
      ${s.ready?`<p>Deals closed: <b>${s.dealRate}%</b> of the matches where one was possible. Average kept per match: <b>${money(s.perMatch)}</b>.</p>${list(s.fails.map(f=>`${f.pct}% of lost deals: ${f.text}`))}`:""}`;
  }
  /* The big-screen view: one idea per slide, arrow keys to move. Class answers and results stay off it until they are
     released, even though faculty can read their own files on the page behind it. */
  let slideAt=0,clock=0,clockT=0;
  function slides(w){
    const a=act(w),d=stf[w],shut=!live()||released(d),out=[{h:a.title,b:`<p>${esc(a.steps[0]||"")}</p><p class="mo-dim">${a.minutes} minutes</p>`}],put=(h,b)=>out.push({h,b});
    const opt=(o,x)=>`<div class="mo-big-opts">${o.map((t,i)=>`<div><i>${AZ[i]}</i><div class="mo-pre">${esc(t)}${x&&x[i]?`<div class="mo-rev">${esc(x[i])}</div>`:""}</div></div>`).join("")}</div>`;
    if(a.steps.length>1)put("The plan",`<ol class="mo-list">${a.steps.map(x=>`<li>${esc(x)}</li>`).join("")}</ol>`);
    if(a.type==="call"){const c=a.data.case&&a.data.ai?a.data:C.SAMPLES.call;put("What do you tell Dana?",lines(c.case)+opt(c.o));put(`The AI says ${AZ[c.ai.pick]}`,`<p>${esc(c.ai.say)}</p>`);C.textList(c.reveals||[]).forEach((r,i)=>put(`New fact ${i+1}`,`<p>${esc(r)}</p>`));put("Talk about it",list(C.textList(c.debrief||[])));}
    const pv=d?d.votes.filter(v=>v.ready):[],votes=pv.length?pv:a.type==="vote"?[C.DATA_RULES.vote(a.data)?C.SAMPLES.vote:a.data]:[];
    for(const v of votes){put(v.title,lines(v.prompt));put("Which one?",opt(v.options.map(o=>o.text)));if(d&&d.second&&!shut)put("Votes are in","<p>Talk it over, then vote again.</p><p class=\"mo-dim\">Your first vote is kept.</p>");if(!pv.length||shut){if(v.result)put("The vote",bars(v.options,v.result));put("What was behind each one",opt(v.options.map(o=>o.reveal||"")));if(v.debrief)put("So what?",paras(v.debrief));}}
    const pf=d?d.flaws:[],fl=pf.length?pf:a.type==="flaws"?(C.DATA_RULES.flaws(a.data)?C.SAMPLES.flaws:[a.data]):[];
    for(const f of fl){if(f.source)put("The source",lines(f.source));put(f.title,`<ol class="mo-list">${f.segments.map(x=>`<li>${esc(x.text)}</li>`).join("")}</ol>`);if(!pf.length||shut)put("What was wrong",`<ol class="mo-list">${f.segments.map((x,i)=>x.flaw?`<li value="${i+1}">${esc(x.text)}<div class="mo-rev">${esc(x.flaw.why)}</div></li>`:"").join("")||"<li>Nothing. It was clean.</li>"}</ol>`);}
    const pc=d&&d.contest,cd=a.type==="contest"?(C.DATA_RULES.contest(a.data)?C.SAMPLES.contest:a.data):null;
    if(pc||cd){const co=pc||C.publicContest(cd),ans=pc?(shut&&pc.answers?pc:null):C.contestAnswer(cd);put(co.title,chart(co,[],null));if(ans)put("What happened",chart(co,[],ans)+paras(ans.debrief));}
    if(a.type==="tournament"){const s=C.bargainSetup(a.data);put("The deal",`<p>${esc(s.item)}. Worth ${money(s.worth)} to the buyer.</p>`);const t=shut&&d&&d.tournament&&d.tournament.summary;if(t&&t.ready)put("How the class did",`<p class="mo-huge">${t.dealRate}%</p><p>of possible deals were closed.</p>${list(t.fails.map(f=>`${f.pct}% of lost deals: ${f.text}`))}`);}
    if(a.type==="bot"){const g=C.approverGame(a.data);g.rounds.forEach(r=>put(r.name,`<p>${esc(r.guard)}</p>`));put("Switch sides",`<p>${esc(g.write.prompt)}</p>${list(g.write.checks)}`);}
    if(a.type==="teach"){const t=script(a);put("The mix-up",lines(t.scenario));put("Write three sentences",`<p>${esc(t.prompt||"")}</p>`);}
    if(a.type==="brief"){const b=brief(a);put(b.title||a.title,lines(b.prompt)+list(C.textList(b.checks||[])));}
    if(a.type==="portfolio"){put("Pick four",list(picksOf(a).map(p=>p.ask).filter(Boolean)));put(a.data.question||"What would prove you wrong?","<p>90 seconds each, then swap.</p>");}
    if(w===14&&shut&&S(14).closing)put(EV_TOTAL[0],`<p class="mo-huge">${num(S(14).closing.total)}</p><p>${EV_TOTAL[1]}</p>`);
    return out;
  }
  const move=n=>{const all=slides(W());slideAt=Math.max(0,Math.min(all.length-1,slideAt+n));drawSlide();};
  function project(){
    let dl=$("#moScreen");
    if(!dl){dl=document.createElement("dialog");dl.id="moScreen";dl.className="mo-screen";dl.setAttribute("aria-label","Big screen view");document.body.appendChild(dl);
      dl.addEventListener("click",e=>{const b=e.target.closest("[data-s]");if(!b)return;const k=b.dataset.s;if(k==="x")dl.close();else if(k==="t"){clock=clock?0:Date.now()+act(W()).minutes*60000;drawClock();}else move(k==="n"?1:-1);});
      dl.addEventListener("keydown",e=>{const n={ArrowRight:1,PageDown:1,ArrowLeft:-1,PageUp:-1}[e.key];if(n){e.preventDefault();move(n);}});
      dl.addEventListener("close",()=>{clearInterval(clockT);clock=0;if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});const b=$('[data-m="project"]');if(b)b.focus();});}
    slideAt=0;if(W()===14)closing();
    drawSlide();dl.showModal();if(dl.requestFullscreen)dl.requestFullscreen().catch(()=>{});clearInterval(clockT);clockT=setInterval(drawClock,500);
  }
  function drawClock(){const el=$("#moClock");if(!el)return;const left=clock?Math.max(0,Math.ceil((clock-Date.now())/1000)):act(W()).minutes*60;el.textContent=`${Math.floor(left/60)}:${String(left%60).padStart(2,"0")}`;el.previousSibling.textContent=clock?"Stop ":"Start timer ";}
  function drawSlide(){
    const dl=$("#moScreen"),all=slides(W()),s=all[slideAt=Math.min(slideAt,all.length-1)],hold=((document.activeElement||{}).dataset||{}).s||"n";
    dl.innerHTML=`<div class="mo-slide-in" aria-live="polite" tabindex="0"><h2>${esc(s.h)}</h2><div>${s.b}</div></div><footer><button type="button" class="btn alt" data-s="p" ${slideAt?"":"disabled"}>← Back</button><span>${slideAt+1} of ${all.length}</span><button type="button" class="btn alt" data-s="n" ${slideAt<all.length-1?"":"disabled"}>Next →</button><button type="button" class="btn alt" data-s="t">Start timer <b id="moClock"></b></button><button type="button" class="btn alt" data-s="x">Close</button></footer>`;
    drawClock();(dl.querySelector(`[data-s="${hold}"]:not(:disabled)`)||dl.querySelector('[data-s="x"]')).focus();
  }

  /* ---------- private files (faculty) ---------- */
  const gapsHTML=g=>g&&g.length?`<div class="note bad"><b>Still missing</b><ul class="mo-list">${g.map(x=>`<li>Week ${x.week}: ${esc(x.missing.join(", "))}</li>`).join("")}</ul></div>`:"";
  function bankCard(){
    if(!bank)return `<div class="card"><h3>Private files</h3><p class="muted" role="status">Loading…</p></div>`;
    const by={},s=S(0);bank.items.forEach(i=>(by[i.week]=by[i.week]||[]).push(i));
    return `<div class="card"><h3>Private files</h3><p>Questions, answer keys and class examples that students never download. Choose the week files, week-01.json to week-14.json. An entry with the same id is replaced.</p>
      <label class="mo-field"><span>Add files</span><input type="file" id="moFiles" accept=".json,application/json" multiple></label><p class="small" role="status">${esc(s.fileMsg||"")}</p>
      ${bank.total?Object.keys(by).map(w=>more(`Week ${w}: ${by[w].length} ${by[w].length===1?"entry":"entries"}${by[w].some(i=>i.missing.length)?", something is missing":""}`,`<ul class="mo-list">${by[w].map(i=>`<li>${esc(i.id)} <span class="small muted">${esc(i.kind)}, version ${esc(String(i.v))}${i.source==="folder"?", from the server folder":""}</span> ${i.source!=="uploaded"?"":s.rm===i.id?btn("bankRm","Yes, remove it",{c:"alt sm",v:i.id}):btn("bankAsk","Remove",{c:"alt sm",v:i.id})}${list(i.missing)}</li>`).join("")}</ul>`)).join(""):`<p class="muted">Nothing here yet.${CLS.features.serverMarking?"":" Until you add files, students get the practice versions."}</p>`}${gapsHTML(bank.gaps)}</div>`;
  }
  async function upload(files){
    const out=[],s=S(0);
    for(const f of files){try{out.push(JSON.parse((await f.text()).replace(/^\uFEFF/,"")));}catch(e){s.fileMsg=`${f.name} is not a valid JSON file. Nothing was saved.`;return paint();}}
    // Not CLS.post: a problem with a file is worth more than a short pop-up message.
    let r=null,j={};try{r=await fetch("/api/c/bank",{method:"POST",headers:{"content-type":"application/json","x-cai-csrf":"1"},body:JSON.stringify({files:out})});j=await r.json();}catch(e){}
    if(r&&r.ok){bank=j;s.fileMsg=`Saved ${j.count} ${j.count===1?"entry":"entries"}.`;}else s.fileMsg=j.message||"The files could not be sent. Try again.";
    paint();
  }

  /* ---------- drawing and actions ---------- */
  let root=null,busy=false,tickT=0;
  const inner=()=>ST.mweek?vWeekPage():vList();
  const html=()=>`<div id="moRoot">${inner()}</div><div id="moLive" class="sr-only" role="status" aria-live="polite"></div>`;
  /** Draws again and puts focus, the cursor and open sections back where they were. focus: a selector to move to. */
  function paint(focus){
    if(ST.view!==VIEW||!root||!root.isConnected)return;
    const el=document.activeElement;let id=null,pos=null;
    if(el&&root.contains(el)){const k=["f","tag","num","set","tone","m"].find(x=>el.dataset[x]!==undefined);if(k)id=`[data-${k}="${CSS.escape(el.dataset[k])}"]${el.dataset.v2!==undefined?`[data-v2="${CSS.escape(el.dataset.v2)}"]`:""}${el.dataset.k?`[data-k="${el.dataset.k}"]`:""}`;try{pos=el.selectionStart;}catch(e){}}
    const name=d=>d.querySelector("summary").textContent,was=new Set([...root.querySelectorAll("details[open]")].map(name));
    root.innerHTML=inner();
    root.querySelectorAll("details").forEach(d=>{if(was.has(name(d)))d.open=true;});
    const to=(focus&&root.querySelector(focus))||(id&&root.querySelector(id));
    if(to&&!to.disabled){to.focus({preventScroll:!focus});if(pos!=null&&!focus)try{to.setSelectionRange(pos,pos);}catch(e){}}
    else if(id||focus)focusH();
    const chat=$("#moChat");if(chat)chat.scrollTop=chat.scrollHeight;
  }
  const focusH=()=>{const h=root&&root.querySelector("h2");if(h){h.setAttribute("tabindex","-1");h.focus({preventScroll:true});}};
  const typing=()=>{const e=document.activeElement;return !!(e&&root&&root.contains(e)&&e.matches("textarea,input,select"));};
  async function load(quiet){
    if(!live()||ST.view!==VIEW)return;
    if(!ST.mweek){const r=await CLS.get("/me/moments");if(r&&r.weeks){states=r.weeks;doneWeeks=r.done||[];}if(role()==="faculty"&&!bank){const b=await CLS.get("/bank");if(b&&b.items)bank=b;}if(!ST.mweek)paint();return;}
    const w=W(),box=staffer()?stf:srv,was=JSON.stringify(box[w]);
    if(quiet&&typing())return;
    const r=await CLS.get(staffer()?`/moments/${w}/staff`:`/me/moments/${w}`);if(!r||!r.state)return;
    if(JSON.stringify(r)===was||W()!==w){box[w]=r;return;}
    box[w]=r;states[w]=r.state;
    if(!(quiet&&typing()))paint();const dl=$("#moScreen");if(dl&&dl.open)drawSlide();
  }
  const sendW=(w,p,b)=>CLS.post(`${staffer()?"":"/me"}/moments/${w}/${p}`,b);
  const took=(w,r)=>{if(!r)return false;srv[w]=r;states[w]=r.state;finished(w);return true;};
  const notYet=e=>{toast("Not yet. "+e);say(e);};
  const curFlaw=()=>{const w=W();return flawState(w,pick(w,act(w),"flaws").cur.id);};
  async function keepText(w,part,text,extra){if(remote())return took(w,await sendW(w,"text",{part,text,...extra}));S(w).sent=text;finished(w);return true;}
  const top=()=>{paint();window.scrollTo(0,0);focusH();};
  const ACT={
    week(v){ST.mweek=Number(v);preview=false;confirmFor="";save();top();load();},
    list(){ST.mweek=null;preview=false;save();top();load();},
    ver(v){S(W()).ver=v;paint();},set(v){S(W()).set=v;paint();},preview(){preview=!preview;top();},goto(v){go(v);},project,
    call1(v){S(W()).p1=Number(v);paint();},call2(v){S(W()).p2=Number(v);paint();},
    callLock(){S(W()).saw=true;paint('[data-m="call2"]');say("The AI's answer is showing. Decide again.");},
    async callSend(){const w=W(),s=S(w),r=C.cleanText("call",s.why);if(r.error)return notYet(r.error);if(!await keepText(w,"call",r.text,{picks:[s.p1,s.p2]}))return;paint();burst();say("Sent. New facts are showing.");},
    tag(v){const f=curFlaw(),on=!f.tags[v];if(on){f.tags[v]={why:"",fix:""};f.clean=false;}else delete f.tags[v];paint(on?`[data-tag="${CSS.escape(v)}"][data-k="why"]`:null);},
    clean(){const f=curFlaw();f.clean=!f.clean;paint();},
    priorityPick(v){adjustPriority(priorityCase(W(),pick(W(),act(W()),"flaws").cur),"pick",v);},
    priorityLock(){adjustPriority(priorityCase(W(),pick(W(),act(W()),"flaws").cur),"lock");},
    async flawsSend(){
      const w=W(),{cur}=pick(w,act(w),"flaws"),f=curFlaw(),body={tags:Object.entries(f.tags).map(([id,t])=>({id,...t})),clean:f.clean,why:S(w)["clean:"+cur.id]||""},r=C.cleanTags((cur.practice||cur).segments,body);
      if(r.error)return notYet(r.error);
      if(cur.practice){f.done=r;finished(w);}else if(!took(w,await sendW(w,"flaws",{id:cur.id,...body})))return;
      paint();const now=pick(w,act(w),"flaws").cur;if(now.practice?C.scoreFlaws(now.practice.segments,r.tags).right:now.mine&&now.mine.right)burst();say(now.practice||now.reasons?"Sent. Your result is showing.":"Your flags are in.");},
    vote(v){const w=W();voteState(w,pick(w,act(w),"vote").cur.id).pick=v;paint();},
    async voteSend(){const w=W(),{cur}=pick(w,act(w),"vote"),v=voteState(w,cur.id);if(!v.pick)return;if(cur.practice){v.sent=v.pick;finished(w);}else if(!took(w,await sendW(w,"vote",{id:cur.id,option:v.pick,round:srv[w].state.round})))return load();v.pick=null;paint();say("Your vote is in.");},
    copyTrain(){const w=W(),{cur}=pick(w,act(w),"contest");navigator.clipboard.writeText(contestPub(cur).train.map(p=>p.period+"\t"+p.value).join("\n")).then(()=>toast("Copied."),()=>toast("Your browser didn't allow copying. Select the table instead."));},
    async contestSend(){
      const w=W(),{cur}=pick(w,act(w),"contest"),n=contestPub(cur).periods.length,c=contestState(w,cur.id,n),why=S(w)["cwhy:"+cur.id]||"",r=C.cleanForecast(c.vals.map(x=>{const v=C.parseNumbers(x);return v.length===1?v[0]:NaN;}),n);
      if(r.error)return notYet(r.error);if(C.wordsIn(why)<10)return notYet("Say how you made it, in at least 10 words.");
      let band;if(cur.practice){const x={...C.scoreContest(cur.practice,r.values),values:r.values};c.used++;c.last=x;if(!c.best||x.error<c.best.error)c.best=x;band=x.band;finished(w);}
      else{if(!took(w,await sendW(w,"contest",{id:cur.id,values:r.values,why})))return;band=srv[w].contest.mine.last.band;}
      paint();if(/ahead/i.test(band))burst();say(band+".");},
    contestEnd(){const w=W(),{cur}=pick(w,act(w),"contest");contestState(w,cur.id).shown=true;paint();say("The hidden periods are showing.");},
    runHouse(){const w=W(),s=S(w);s.prev=s.run||null;s.run=C.practiceRun(agentState(w),C.bargainSetup(act(w).data));if(!live())finished(w);paint();if(s.run.good===s.run.rows.length)burst();say(`${s.run.good} good calls out of ${s.run.rows.length}. Kept ${money(s.run.kept)}.`);},
    async enter(){
      const w=W(),s=S(w),r=C.cleanPlan(s.plan);if(r.error)return notYet(r.error);
      if(remote()){if(!took(w,await sendW(w,"agent",{settings:agentState(w),plan:s.plan})))return;toast("Your agent is in.");}
      else{const me=agentState(w);s.demo=C.agentResult(C.stepTournament(C.newTournament([{userId:"me",s:me}],C.hashText(JSON.stringify(me))),1e6).acc[0]);say(`${s.demo.band}. ${s.demo.deals} deals.`);}
      paint();},
    async leave(){const w=W();if(took(w,await sendW(w,"leave"))){paint();toast("Your agent is out.");}},
    reply(v){const w=W(),d=script(act(w)),t=S(w).talk,turn=d.turns.find(x=>x.id===t.at),c=turn.choices[Number(v)];t.log.push(["them",turn.say],["me",c.t],["them",c.reply]);t.at=c.next;paint(c.next===null?'[data-f="teach"]':'[data-m="reply"]');say(c.reply);},
    again(){S(W()).talk=null;paint('[data-m="reply"]');},
    hint(){const w=W();bots(w,game(w,act(w))).hints++;paint();},
    stop(){const w=W();bots(w,game(w,act(w))).stop=true;paint('[data-f="control"]');},
    push(){const w=W(),m=S(w).meet,r=C.clientPush(brief(act(w)).client,m.st);m.st=r.state;m.log.push(["me","Here is what I recommend."],["them",r.reply]);paint("#moSay");say(r.reply);},
    async textSend(part){const w=W(),r=C.cleanText(part,S(w)[part]);if(r.error)return notYet(r.error);if(!await keepText(w,part,r.text))return;paint();burst();toast("Sent.");},
    async portSend(){const w=W(),s=S(w),keys=picksOf(act(w)).map(p=>[p.move,"pk-"+p.move]).concat([["change","pk-revisit"],["defense","pk-defend"]]),text=keys.filter(k=>(s[k[1]]||"").trim()).map(k=>k[0][0].toUpperCase()+k[0].slice(1)+": "+s[k[1]].trim()).join("\n\n"),r=C.cleanText("portfolio",text);
      if(r.error)return notYet(r.error);if(!await keepText(w,"portfolio",r.text))return;paint();toast("Saved.");},
    timer(){S(13).end=Date.now()+90000;clearInterval(tickT);const run=()=>{const el=$("#moTimer"),left=Math.ceil((S(13).end-Date.now())/1000);if(!el||left<=0){clearInterval(tickT);if(el){el.textContent="Time. Now the question.";say(el.textContent);}return;}el.textContent=left+" s";};run();tickT=setInterval(run,250);},
    ask(v){confirmFor=v;paint('[data-m="state"]');},noConfirm(){confirmFor="";paint('[data-m="ask"]');},
    async state(v){const w=W();confirmFor="";const r=await sendW(w,"state",{action:v});if(r){states[w]=r.state;await load();toast(v==="again"?"The second vote is open.":v==="everyone"?"Everyone sees the answers now.":v==="release"||(v==="close"&&r.state.released)?"The results are out.":v==="close"?"Closed. Faculty can release the answers.":v==="lock"?"Hidden from students.":"Students can start.");}paint();},
    async runT(){const r=await CLS.post("/moments/10/tournament");if(r){toast("The tournament is running.");await load();setTimeout(load,1500);}},
    bankAsk(v){S(0).rm=v;paint('[data-m="bankRm"]');},
    async bankRm(v){const r=await CLS.post("/bank/remove",{id:v});S(0).rm=null;if(r){bank=r;S(0).fileMsg="Removed.";}paint();},
  };
  function sendChat(kind){
    const w=W(),s=S(w),t=(s[kind+"Msg"]||"").trim(),a=act(w);if(!t)return;s[kind+"Msg"]="";
    if(kind==="meet"){const m=s.meet,r=C.clientReply(brief(a).client,m.st,t);m.st=r.state;m.log.push(["me",t],["them",r.reply]);paint(m.st.phase==="done"?'[data-f="brief"]':"#moSay");return say(r.reply);}
    const G=game(w,a),b=bots(w,G),at=b.st.round,r=C.approverReply(G,b.st,t);b.st=r.state;b.log.push(["me",t],["them",r.reply]);
    if(r.held)b.log.push(["sys","It held. "+(G.rounds[at].learned||"")]);else if(r.beat){b.beaten.push(at);b.hints=0;b.log.push(["sys",`You beat it. ${G.rounds[at].learned||""}`]);burst();}
    paint(b.st.done?'[data-f="control"]':"#moSay");say(r.reply);
  }
  function onInput(e){
    const t=e.target,d=t.dataset,w=W(),s=S(w);
    if(d.f){s[d.f]=t.value;if(d.f==="teach"&&$("#moCount"))$("#moCount").textContent=count(t.value);if(d.f==="control"&&$("#moSigns"))$("#moSigns").innerHTML=signs(t.value);}
    else if(d.fix!==undefined)bots(w,game(w,act(w))).fix=t.value;
    else if(d.tag)curFlaw().tags[d.tag][d.k]=t.value;
    else if(d.tone)agentState(w).tone=d.tone;
    else if(d.set){
      const g=agentState(w);g[d.set]=d.set==="pace"?Number(t.value)/100:Number(t.value);
      if(g.first>g.max){if(d.set==="first")g.max=g.first;else g.first=g.max;}// the first offer can't pass the most it may pay
      for(const el of root.querySelectorAll("[data-set]")){const k=el.dataset.set;if(k!==d.set)el.value=k==="pace"?Math.round(g.pace*100):g[k];$("#moOut-"+k).textContent=showSet(k,g[k]);el.setAttribute("aria-valuetext",showSet(k,g[k]));}}
    else if(d.num!==undefined){const {cur}=pick(w,act(w),"contest"),D=contestPub(cur),c=contestState(w,cur.id,D.periods.length);c.vals[+d.num]=t.value;$("#moChart").innerHTML=chart(D,c.vals.map(x=>C.parseNumbers(x)[0]),null);}
  }
  function bind(v){
    root=v.querySelector("#moRoot");if(!root)return;
    root.addEventListener("click",async e=>{const b=e.target.closest("[data-m]");if(!b||b.disabled||busy)return;busy=true;try{await ACT[b.dataset.m](b.dataset.v2);}finally{busy=false;}});
    root.addEventListener("submit",e=>{const f=e.target.closest("[data-form]");if(f){e.preventDefault();sendChat(f.dataset.form);}});
    root.addEventListener("input",onInput);
    root.addEventListener("paste",e=>{
      const at=e.target.dataset.num;if(at===undefined)return;const n=C.parseNumbers(e.clipboardData.getData("text")).filter(Number.isFinite);if(n.length<2)return;e.preventDefault();
      const w=W(),{cur}=pick(w,act(w),"contest"),k=contestPub(cur).periods.length,c=contestState(w,cur.id,k);n.slice(0,k-+at).forEach((x,i)=>{c.vals[+at+i]=String(x);});paint();});
    root.addEventListener("change",async e=>{
      if(e.target.id==="moFiles"&&e.target.files.length)return upload([...e.target.files]);
      if(e.target.dataset.ta){const w=W(),r=await sendW(w,"tas",{ids:[...root.querySelectorAll("[data-ta]:checked")].map(x=>x.dataset.ta)});if(r&&stf[w])stf[w].tas=r.tas;}});
    load();
  }
  // While an activity is on screen, look for changes: a closed vote, or a tournament that finished.
  if(live())setInterval(()=>{if(ST.view===VIEW&&ST.mweek&&!document.hidden&&!preview&&!confirmFor)load(true);},15000);

  const CSS_TEXT=`
.mo .muted{color:var(--muted)}.mo-kicker{color:var(--muted);margin:.9rem 0 .1rem;font-weight:600}.mo h4{margin:.9rem 0 .3rem}
.mo-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,230px),1fr));gap:12px;margin:14px 0 22px}
.mo-tile{all:unset;box-sizing:border-box;cursor:pointer;display:flex;flex-direction:column;gap:5px;padding:14px 16px;background:var(--sheet);border:1px solid var(--line);border-radius:12px;color:var(--ink);transition:transform .15s,border-color .15s}
.mo-tile:hover{transform:translateY(-2px);border-color:var(--usf)}.mo-tile:focus-visible,.mo-opt:focus-visible,.mo-seg button:focus-visible,.mo-card button:focus-visible{outline:3px solid var(--link);outline-offset:2px}
.mo-tile.now{border:2px solid var(--usf);box-shadow:4px 4px 0 var(--lime)}.mo-tile b{font-size:1.05rem;line-height:1.25}.mo-wk,.mo-meta{font-size:.82rem;color:var(--muted)}.mo-wk{font-weight:700}
.mo-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:.5rem 0}.mo-tile .mo-row{margin:0;min-height:22px}
.mo-tabs .chip{white-space:normal;max-width:100%;text-align:left}.mo-pill{display:inline-block;white-space:nowrap;font-size:.76rem;font-weight:700;padding:2px 9px;border-radius:99px;border:1px solid var(--line);color:var(--muted)}.mo-pill.on{background:var(--lime);color:var(--lime-ink);border-color:transparent}.mo-pill.done{border-color:var(--gain);color:var(--gain)}.mo-pill.warn{border-color:var(--loss);color:var(--loss)}
.mo .card{margin:12px 0;min-width:0}.mo-pre{white-space:pre-line;overflow-wrap:anywhere}.mo-list{padding-left:1.35em;margin:.4rem 0}.mo-list li{margin:.35rem 0;overflow-wrap:anywhere}
.mo-tag{display:inline-block;font-size:.78rem;font-weight:700;color:var(--link);margin-bottom:4px}.mo-prompt{font-size:1.05rem}.mo-tall{max-height:300px;overflow:auto}
.mo-dot{display:flex;gap:12px;align-items:flex-start;margin:14px 0;padding:12px 14px;border-radius:12px;border:1px dashed var(--edge);background:var(--sheet)}.mo-dot svg{width:46px;height:46px;flex:none}.mo-dot>div{min-width:0}.mo-dot p{margin:.2rem 0}
.mo-field{display:block;margin:12px 0}.mo-field>span,.mo-why span{display:block;font-weight:600;margin-bottom:4px}.mo-field textarea,.mo-field select,.mo-field input,.mo-why input,.mo-say input,.mo-nums input{width:100%;box-sizing:border-box;font:inherit;font-size:16px;padding:9px 11px;border:1px solid var(--edge);border-radius:9px;background:var(--sheet);color:var(--ink)}
.mo-opts,.mo-cards{display:grid;gap:9px;margin:10px 0}.mo-cards{grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr))}
.mo-opt,.mo-card button,.mo-seg button{all:unset;box-sizing:border-box;cursor:pointer;display:flex;gap:11px;align-items:flex-start;width:100%;padding:11px 13px;border:1px solid var(--edge);border-radius:10px;background:var(--sheet);color:var(--ink);overflow-wrap:anywhere}.mo-opt>span,.mo-card span,.mo-seg button span{min-width:0;flex:1}
.mo-opt i,.mo-card i,.mo-seg i{font-style:normal;font-weight:800;flex:none;min-width:1.5em;text-align:center;border-radius:6px;background:var(--paper)}
.mo-opt:hover:not(:disabled),.mo-card button:hover:not(:disabled),.mo-seg button:hover:not(:disabled){border-color:var(--usf)}.mo-opt:disabled,.mo-card button:disabled,.mo-seg button:disabled{cursor:default}
.mo-opt.on,.mo-card.on button{border:2px solid var(--usf);padding:10px 12px}.mo-opt.on i,.mo-card.on i,.mo-seg.on i{background:var(--lime);color:var(--lime-ink)}
.mo-reveal{margin:8px 0;padding:12px 14px;border-radius:10px}.mo-ai{border-left:5px solid var(--lime)}
.mo-two{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:14px;align-items:start}.mo-two>*{min-width:0}
.mo-segs{list-style:none;padding:0;margin:12px 0;display:grid;gap:8px}.mo-seg em{font-style:normal;font-size:.8rem;font-weight:700;color:var(--muted);flex:none;max-width:6.5em;text-align:right}.mo-seg.on button{border-color:var(--loss)}.mo-seg.on em{color:var(--loss)}.mo-seg.hit button{border-color:var(--gain)}.mo-seg.hit em{color:var(--gain)}.mo-seg.miss button{border-style:dashed;border-color:var(--loss)}.mo-seg.miss em{color:var(--loss)}
.mo-why{display:grid;gap:8px;padding:9px 0 4px 12px;border-left:3px solid var(--loss);margin:6px 0 6px 12px}.mo-mine,.mo-key{margin:.3rem 0 .3rem 12px;overflow-wrap:anywhere}.mo-key{border-left:3px solid var(--gain);padding-left:9px}
.mo-check{display:flex;gap:9px;align-items:center;margin:10px 0}.mo-check input{width:20px;height:20px;accent-color:var(--usf)}.mo-more{margin:12px 0}.mo-more>summary{cursor:pointer;font-weight:600}
.mo-bars{display:grid;gap:8px;margin:14px 0}.mo-bars>div{display:grid;grid-template-columns:3.4em 1fr 4.8em;gap:9px;align-items:center}.mo-bar{height:22px;border-radius:6px;background:var(--paper);border:1px solid var(--line);overflow:hidden}.mo-bar i{display:block;height:100%;background:var(--usf);transform-origin:left}.mo-bars em{font-style:normal;font-weight:700}.mo-bar.two i{background:var(--link)}.mo-bars.mo-pair{grid-template-columns:1fr}.mo-bars.mo-pair>div{display:grid;grid-template-columns:1fr;gap:6px}.mo-pair [role=listitem]{display:grid;grid-template-columns:6.2em minmax(0,1fr) 7.6em;gap:9px;align-items:center}.mo-votes{font-weight:700;margin:4px 2px 0}@media(max-width:520px){.mo-pair [role=listitem]{grid-template-columns:1fr auto}.mo-pair .mo-bar{grid-column:1/-1;order:3}}
.mo-score{display:flex;flex-wrap:wrap;gap:12px;margin:12px 0}.mo-score>div{flex:1 1 130px;padding:11px 14px;border:1px solid var(--line);border-radius:12px;background:var(--sheet)}.mo-score small{display:block;color:var(--muted)}.mo-score b{font-size:1.6rem}
.mo-nums{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:9px}.mo-nums span{display:block;font-size:.84rem;color:var(--muted)}
.mo-chart{width:100%;height:auto;display:block}.mo-chart text{font-size:12px;fill:var(--muted)}.mo-chart .grid{stroke:var(--line)}.mo-chart .hide{fill:var(--lime);opacity:.16}.mo-chart polyline{fill:none;stroke-width:2.5;stroke-linejoin:round}.mo-chart .past{stroke:var(--ink)}.mo-chart .mine{stroke:var(--link);stroke-dasharray:6 4}.mo-chart .real{stroke:var(--gain);stroke-width:3}.mo-chart .base{stroke:var(--muted);stroke-dasharray:2 4}
.mo-legend{display:flex;flex-wrap:wrap;gap:4px 16px;margin:.4rem 0 0}.mo-legend span:before{content:"";display:inline-block;width:18px;margin-right:6px;vertical-align:middle;border-top:3px solid var(--ink)}.mo-legend .mine:before{border-top:3px dashed var(--link)}.mo-legend .real:before{border-color:var(--gain)}.mo-legend .base:before{border-top:3px dotted var(--muted)}.mo-legend .hidden-k:before{border-top:10px solid var(--lime);opacity:.5}
.mo-slide{display:block;margin:12px 0}.mo-slide>span{display:flex;justify-content:space-between;gap:8px}.mo-slide output{font-weight:800}.mo-slide input{width:100%;accent-color:var(--usf);margin:6px 0 2px}.mo-slide small,.mo-tone small{display:block;color:var(--muted)}
.mo-tone{border:0;padding:0;margin:12px 0}.mo-tone legend{font-weight:700;padding:0}.mo-tone label{display:flex;gap:9px;margin:7px 0}.mo-tone input{accent-color:var(--usf)}
.mo-match{border:1px solid var(--line);border-left:5px solid var(--loss);border-radius:10px;padding:9px 12px;margin:8px 0;background:var(--sheet)}.mo-match.good{border-left-color:var(--gain)}.mo-match summary{cursor:pointer}.mo-match summary>*{margin-right:8px}
.mo-chat{display:flex;flex-direction:column;gap:9px;margin:12px 0;padding:12px;border:1px solid var(--line);border-radius:12px;background:var(--paper);max-height:420px;overflow:auto}
.mo-bub{max-width:85%;box-sizing:border-box;padding:9px 13px;border-radius:13px 13px 13px 3px;background:var(--sheet);border:1px solid var(--line);overflow-wrap:anywhere;align-self:flex-start}.mo-bub small{display:block;font-weight:700;color:var(--muted)}.mo-bub.me{align-self:flex-end;border-radius:13px 13px 3px 13px;border-color:var(--usf)}.mo-bub.sys{align-self:center;background:var(--lime);color:var(--lime-ink);border-color:transparent;border-radius:10px;text-align:center}
.mo-say{display:flex;gap:8px}.mo-say input{flex:1;min-width:0;width:auto}.mo-steps{list-style:none;display:flex;gap:7px;padding:0;margin:12px 0}.mo-steps li{width:32px;height:32px;box-sizing:border-box;display:grid;place-items:center;border-radius:50%;border:2px solid var(--line);font-weight:800}.mo-steps .on{border-color:var(--usf)}.mo-steps .done{background:var(--lime);color:var(--lime-ink);border-color:var(--lime)}
.mo-guard b{display:block}.mo-signs{list-style:none;padding:0;color:var(--muted)}.mo-signs .on{color:var(--gain);font-weight:600}.mo-clock{font-weight:800}.mo-sub{margin:12px 0}
.mo-total{text-align:center;padding:26px;border-radius:14px;margin:18px 0}.mo-total b{display:block;font-size:3rem}
.mo-screen{border:0;padding:0;width:100vw;height:100vh;height:100dvh;max-width:none;max-height:none;background:var(--paper);color:var(--ink);font-size:clamp(17px,2vw,34px);line-height:1.4}.mo-screen[open]{display:flex;flex-direction:column}
.mo-screen>.mo-slide-in{flex:1;overflow:auto;padding:4vh 6vw}.mo-screen h2{font-size:clamp(28px,4.4vw,76px);line-height:1.1;margin:0 0 3vh}.mo-screen footer{display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:10px 6vw;border-top:1px solid var(--line);font-size:16px}.mo-dim{color:var(--muted)}.mo-huge{font-size:clamp(60px,14vw,220px);font-weight:800;margin:0;line-height:1}
.mo-big-opts{display:grid;gap:14px;margin-top:2vh}.mo-big-opts>div{display:flex;gap:16px;min-width:0}.mo-big-opts>div>div{min-width:0}.mo-big-opts i{font-style:normal;font-weight:800;background:var(--lime);color:var(--lime-ink);border-radius:8px;padding:0 .5em;height:1.5em}.mo-rev{color:var(--link);font-weight:600}.mo-screen .mo-bar{height:1.6em}.mo-screen .mo-chart{max-height:58vh}
@media(prefers-reduced-motion:no-preference){.mo-in,.mo-reveal,.mo-slide-in{animation:moIn .4s ease-out both}.mo-bar i{animation:moGrow .7s ease-out}}@media(prefers-reduced-motion:reduce){.mo-tile{transition:none}.mo-tile:hover{transform:none}}
@keyframes moIn{from{opacity:0;transform:translateY(8px)}}@keyframes moGrow{from{transform:scaleX(0)}}`;
  document.head.appendChild(Object.assign(document.createElement("style"),{textContent:CSS_TEXT}));

  addView({id:VIEW,title:"Class activities",icon:"discuss",roles:["student","ta","faculty"],html,bind});
  // The student sidebar is a fixed list, so this entry goes in at the top of Practice.
  const side=studentSide;
  studentSide=function(p){const h=side.apply(this,arguments),m='<div class="grp">Practice</div>',on=ST.view===VIEW;if(h.includes(`data-v="${VIEW}"`))return h;return h.replace(m,()=>m+`<button class="nv ${on?"on":""}" data-v="${VIEW}" ${on?'aria-current="page"':""}>${ICON.discuss}<span>Class activities</span></button>`);};
  addSlot({view:"week",role:"student",after:'section[aria-labelledby="uxReq"]',
    html(){const w=ST.week||NOW,a=act(w),s=(states[w]||{}).status||"locked";return `<section class="card mo-week"><span class="mo-tag">Class activity, ${a.minutes} min</span><h3>${esc(a.title)}</h3><p>${!live()?"We do this one together in class. You can try it here.":s==="locked"?"Your instructor opens this in class.":s==="closed"?"This one is closed. You can still read it.":"It's open now."}</p><button type="button" class="btn alt" data-mo-week="${w}">${isDone(w)?"See it again":"Go to the activity"}</button></section>`;},
    bind(d){d.querySelector("[data-mo-week]").onclick=e=>go(VIEW,{mweek:Number(e.currentTarget.dataset.moWeek)});}});
})();
