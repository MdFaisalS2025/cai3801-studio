/* Faculty: Class settings. One page for every setting in platform/backend/classroom/settings.js (a test compares
   the two lists). Saves through POST /class/features, which checks every value again. Real classes only. */
/* k: setting. does: what changes for students, in one sentence. note: more to know. opts or range: allowed values.
   warn(from,to): what a change hides or takes away, or "" when it hides nothing. */
const CLASS_SETTINGS=[
  {title:"Where work is graded",items:[
    {k:"gradebook",name:"Submissions and grades",does:"Decides where students hand in assignments and see their grades.",note:"Release or close open submissions before you switch to Canvas. You can close them on the Canvas files page.",
      opts:[["studio","In the Studio","Students submit here, and TAs grade in the grading queue."],["canvas","In Canvas","Students submit in Canvas, and the Studio shows no grades."]],
      warn:(a,b)=>b==="canvas"?"Submitting, the grading queue and grades in the Studio close. Students use Canvas for both.":""},
    {k:"metRubric",name:"Met or not met rubric",does:"New weekly work handed in here is marked met or not met on four lines, instead of 1 to 5 on three.",note:"Work already handed in keeps the rubric it had. If the AI scored it first and a TA differs from it on 2 or more of the four lines, it comes to you before the student sees it. In Canvas, import the lab rubrics from the Canvas files page.",
      warn:(a,b)=>"Work handed in from now on uses the other rubric, so the two kinds of score should not be averaged together."},
    {k:"topicRow",name:"A rubric row for the week's topic",does:"New weekly work gets a fifth line about the week's main topic, such as prompting or forecasting.",note:"It needs the met or not met rubric. Work already handed in keeps the rubric it had, and so do rubrics you already imported into Canvas.",warn:(a,b)=>"Work handed in from now on uses a different number of lines."},
    {k:"serverMarking",name:"Mark practice answers on the server",does:"The server checks practice answers, and weekly credit and progress come from that record.",note:"Practice finished while this is off doesn't count toward weekly credit or progress. The private week files must be added too, or some questions and activities stay closed.",
      warn:(a,b)=>b?"Practice that students have already finished doesn't count toward weekly credit or progress. They start from zero. Participation points they already have for it stay. Copies of prompts that students chose to share are no longer collected or shown to your teaching team.":"Progress and weekly credit that come from marked answers are no longer shown."},
    {k:"firstWeek",name:"First week in the Studio",does:"Students do earlier weeks in Canvas and start here from this week.",range:[1,14],
      warn:(a,b)=>b>a?`Weeks before week ${b} are treated as done in Canvas, even if students started them here.`:""}]},
  {title:"Tutor and AI",note:"No credit depends on AI.",items:[
    {k:"aiSource",name:"Where the tutor and AI tools get their answers",does:"Decides which AI, if any, answers students.",
      opts:[["student","Each student's own key","Students may connect a free or paid AI account of their own. It's optional. Their messages go from their browser to that company, never through this server."],
        ["usf","The course's own AI","One model on this server answers everyone, within a daily limit. Personal keys are hidden. It needs a model that USF has approved."],["off","No AI","The tutor finds readings and gives hints. No AI is called."]],
      warn:(a,b)=>a==="student"?"Students who connected their own key can't use it here any more.":"The course's own AI stops answering students."},
    {k:"aiGrading",name:"AI first pass on submissions",does:"The course's own AI may suggest scores to your TAs, and a person still decides every score.",note:"It works only when AI help is set to the course's own AI. Students' and TAs' own keys are never used on student work."}]},
  {title:"TA groups",note:"Turn groups on only after the roster is imported and the groups are set up. Until then, TAs would see no students.",items:[
    {k:"groups",name:"TA groups decide who a TA can see",does:"Each student has one TA who sees their work, instead of every TA in their section.",
      warn:(a,b)=>b?"Each TA sees only the students in their own group. A student without a group is seen by faculty only.":"TAs go back to seeing every student in their sections."},
    {k:"contactSize",name:"Students on a TA's weekly contact list",does:"Sets how many students each TA is asked to check in with every week.",range:[5,20]}]},
  {title:"Goals and activities",items:[
    {k:"groupGoal",name:"Show the group's progress",does:"Students see how many people in their own TA group finished the week, without names.",warn:(a,b)=>b?"":"Students no longer see their group's progress."},
    {k:"courseGoal",name:"Show the whole class's progress",does:"Students see one figure for how much of the class finished the week, without names.",warn:(a,b)=>b?"":"Students no longer see the class's progress."},
    {k:"goalTarget",name:"Weekly goal",unit:"percent",does:"Sets the share of active students who need to finish the week's four steps to meet the goal, rounded up to a step of 10 and never above 90.",range:[50,100]},
    {k:"minCell",name:"Smallest group a total can describe",unit:"people",does:"Students never see a total that covers fewer people than this.",range:[10,50],warn:(a,b)=>b>a?`Totals that cover fewer than ${b} people disappear.`:""},
    {k:"commonIdea",name:"Common idea note",does:"After a week closes, \"Stretch it\" tells students whether their idea was one of the most common that week.",note:"It compares words only, and shows no names or counts.",warn:(a,b)=>b?"":"Students no longer get the common idea note."},
    {k:"caughtItWeek",name:"\"Caught it\" marks start in week",does:"Students can earn a mark for catching an AI mistake from this week on.",range:[1,14],warn:(a,b)=>b>a?`"Caught it" marks from before week ${b} are hidden.`:""},
    {k:"improve",name:"Repair one skill",does:"After the week's checks, students get one short exercise on the skill that needs it most.",note:"It isn't graded and doesn't count for credit. Only the student sees it.",warn:(a,b)=>b?"":"Students no longer see their repairs. What they saved is kept."},
    {k:"ledger",name:"Value ledger",does:"Each week, students write down who gains from their idea, one number, the cost and the risk.",note:"It isn't graded. In week 14 it becomes a one-page business case that they can download.",warn:(a,b)=>b?"":"Students no longer see their value ledger. What they saved is kept."},
    {k:"fileCheck",name:"Check my file, week 5 lab",does:"Students can check their Tableau export for common mistakes before they hand it in.",note:"The file is read in the student's browser and never uploaded, and the result isn't graded. Leave this off until staff have compared its results with 30 real files checked by hand. You and your TAs can try it on the week 5 lab page.",
      warn:(a,b)=>b?"Students will rely on this check. Turn it on only if staff have compared its results with 30 real files checked by hand.":"Students no longer see the file check."},
    {k:"pods",name:"Study Pods",does:"Students discuss the week in small groups in the Studio.",warn:(a,b)=>b?"":"Study Pods close, and students can't see their posts. The posts are kept, and so are points already earned."}]}];
/* What a change takes away from people who already use it, one line each. */
function settingWarnings(cur,change){return CLASS_SETTINGS.flatMap(g=>g.items).filter(s=>s.k in change&&s.warn&&change[s.k]!==cur[s.k]).map(s=>s.warn(cur[s.k],change[s.k])).filter(Boolean);}

if(window.CLS&&CLS.role==="faculty")(function(){
  const ITEMS=CLASS_SETTINGS.flatMap(g=>g.items),NOTE="cai-settings-saved",cur=CLS.features,aiMissing=CLS.boot.aiMissing||[];
  let draft={},busy=false,saved=false,told=false,looked=false;// edits not saved yet: another part of the page may redraw this view
  try{saved=sessionStorage.getItem(NOTE)==="1";sessionStorage.removeItem(NOTE);}catch(e){}
  const val=s=>s.k in draft?draft[s.k]:cur[s.k];
  const say=(s,v)=>s.opts?(s.opts.find(o=>o[0]===v)||["","Not set"])[1]:typeof v==="boolean"?(v?"On":"Off"):v===undefined?"Not set":v+(s.unit?" "+s.unit:"");
  /* why TA groups can't be turned on yet, in the server's words; "" when they can. Turning them off always works. */
  let groupsWhy=cur.groups?"":"Checking the TA groups…",use=null;
  const locked=s=>s.k==="groups"&&!cur.groups&&!!groupsWhy;
  function field(s){const v=val(s),id="cs-"+s.k,hint=`<p class="small soft" id="${id}-d">${esc(s.does)}${s.note?" "+esc(s.note):""}</p>`,now=`<span class="pill g">Now: ${esc(say(s,cur[s.k]))}</span>`;
    if(s.opts)return `<fieldset class="pcset csrow" aria-describedby="${id}-d"><legend><b>${esc(s.name)}</b> ${now}</legend>${hint}${s.opts.map(([o,n,d])=>`<label><input type="radio" name="${id}" value="${o}" data-cs="${s.k}" ${o===v?"checked":""}> <b>${esc(n)}</b><br><span class="small soft">${esc(d)}${o==="usf"&&aiMissing.length?` <b>Not set up on this server, so students see the version without AI.</b> The person who runs the server needs to set: ${esc(aiMissing.join(", "))}.`:""}</span></label>`).join("")}</fieldset>`;
    if(s.range)return `<div class="csrow"><div class="cshd"><label for="${id}"><b>${esc(s.name)}</b></label> ${now}</div>${hint}<p class="small"><input type="number" id="${id}" data-cs="${s.k}" min="${s.range[0]}" max="${s.range[1]}" step="1" value="${esc(v===undefined?"":v)}" aria-describedby="${id}-d ${id}-r"> <span id="${id}-r">${s.unit?esc(s.unit)+", ":""}${s.range[0]} to ${s.range[1]}</span></p></div>`;
    return `<div class="csrow"><div class="cshd"><label for="${id}"><input type="checkbox" id="${id}" data-cs="${s.k}" ${v&&!locked(s)?"checked":""} ${locked(s)?"disabled":""} aria-describedby="${id}-d${locked(s)?` ${id}-w`:""}"> <b>${esc(s.name)}</b></label> ${now}</div>${hint}${locked(s)?`<p class="small" id="${id}-w"><b>Not available yet.</b> ${esc(groupsWhy)}</p>`:""}</div>`;}
  /* the course's own AI: is a limit close, and the day before in rounded numbers. Never a live count */
  const LEVEL={low:"There is plenty left",high:"More than 80% is used","almost out":"Almost all of it is used"};
  function useHTML(){if(!use)return "";const L=use.last,day=new Date(L.day+"T12:00:00Z").toLocaleDateString("en-US",{month:"long",day:"numeric",timeZone:"UTC"});
    return `<h4 style="margin:0">The course's own AI</h4><ul class="small" style="padding-left:18px"><li>Today's class limit: ${LEVEL[use.today]}.</li><li>Term limit: ${LEVEL[use.term]}.</li><li>${L.few?`On ${day}, too few students used it to show a number.`:`On ${day}, students sent ${L.requests} requests, and ${L.answered} got an answer.`}</li><li>Each student may ask ${Number(use.perStudent).toLocaleString("en-US")} times a day.</li></ul><p class="tiny soft">Numbers are rounded and one day old, so nobody can tell who asked. What they asked is never saved. To stop the AI at once, choose No AI and save.</p>`;}
  async function look(){const get=p=>fetch("/api/c"+p).then(async r=>({s:r.status,j:await r.json().catch(()=>null)||{}})).catch(()=>({s:0,j:{}}));
    if(!cur.groups)get("/class/groups").then(({s,j})=>{groupsWhy=s===200?(j.state==="fixed"?"":"TA groups are not ready. Draw them and fix them on the Canvas roster and TA groups page first."):s===404?"This server doesn't have TA groups yet.":"The page couldn't check the TA groups. Reload to try again.";if(groupsWhy)delete draft.groups;swap("groups");});
    if(cur.aiSource==="usf"&&!aiMissing.length)get("/class/ai-use").then(({s,j})=>{use=s===200?j:null;const b=$("#csUse");if(b){b.innerHTML=useHTML();b.hidden=!use;}});}
  /* redraws one setting, so nothing typed elsewhere on the page is lost */
  function swap(k){const i=$("#cs-"+k),row=i&&i.closest(".csrow");if(!row)return;const had=document.activeElement===i;row.outerHTML=field(ITEMS.find(s=>s.k===k));const v=$("#view"),x=$("#cs-"+k);if(x){watch(x,v);if(had&&!x.disabled)x.focus();}const c=$("#csCount");if(c)c.textContent=count();}
  function watch(i,v){i.addEventListener(i.type==="number"?"input":"change",()=>{saved=false;const s=ITEMS.find(x=>x.k===i.dataset.cs);
      draft[s.k]=i.type==="checkbox"?i.checked:i.type==="number"?(/^\d{1,3}$/.test(i.value.trim())?+i.value:i.value):i.value;i.removeAttribute("aria-invalid");v.querySelector("#csCount").textContent=count();});}
  function html(){return `<div class="page"><h2>Class settings</h2><p class="soft lede">What this class uses, and what students see. Sections, dates and invitations are in Accounts &amp; invitations.</p>
    ${saved?'<p class="note" id="csSaved" role="status" tabindex="-1">Saved. Students get the change the next time they open the page.</p>':""}${gaps()}
    <form id="csForm" novalidate>${CLASS_SETTINGS.map(g=>`<section class="card"><h3>${esc(g.title)}</h3>${g.note?`<p class="small"><b>${esc(g.note)}</b></p>`:""}${g.items.map(field).join("")}${g.title==="Tutor and AI"?`<div class="csrow" id="csUse" ${use?"":"hidden"}>${useHTML()}</div>`:""}</section>`).join("")}
    <div class="note bad" id="csErr" role="alert" tabindex="-1" hidden></div>
    <div class="row"><button class="btn" id="csSave">Save changes</button><button type="button" class="btn alt" id="csUndo">Undo my changes</button><span class="small soft" id="csCount" aria-live="polite">${count()}</span></div></form></div>`;}
  /* Weeks whose private files are missing. The list comes with the page, for a class that marks on the server. */
  function gaps(){const g=cur.serverMarking&&CLS.boot.bankGaps||[];if(!g.length)return "";
    return `<div class="note bad" id="csGaps"><b>Private files are missing for ${g.length} week${g.length===1?"":"s"}</b><p class="small">Students can't get these parts yet. Add the files under <button type="button" class="link" data-go='{"view":"moments"}'>Class activities</button>, in Private files.</p><details><summary class="small" style="padding:6px 0;min-height:32px">See what each week needs</summary><ul class="small">${g.map(x=>`<li>Week ${x.week}: ${esc(x.missing.join(", "))}</li>`).join("")}</ul></details></div>`;}
  const changed=()=>ITEMS.filter(s=>s.k in draft&&draft[s.k]!==cur[s.k]);
  function count(){const n=changed().length;return n?`${n} change${n===1?"":"s"} not saved`:"No changes to save";}
  function bind(v){const err=v.querySelector("#csErr"),btn=v.querySelector("#csSave");btn.disabled=busy;
    const fail=t=>{err.textContent=t;err.hidden=false;err.focus();};
    // after the reload the page may be drawn more than once, so the message stays until the next edit and is focused once
    if(saved&&!told){told=true;setTimeout(()=>{const n=$("#csSaved");if(n)n.focus();},300);}
    v.querySelectorAll("[data-cs]").forEach(i=>watch(i,v));if(!looked){looked=true;look();}
    v.querySelector("#csUndo").onclick=()=>{draft={};render();const h=$("#view h2");if(h){h.tabIndex=-1;h.focus();}};
    v.querySelector("#csForm").onsubmit=async e=>{e.preventDefault();if(busy)return;err.hidden=true;
      const list=changed();if(!list.length)return fail("There is nothing to save yet. Change a setting first.");
      const bad=list.find(s=>s.range&&!(Number.isInteger(draft[s.k])&&draft[s.k]>=s.range[0]&&draft[s.k]<=s.range[1]));
      if(bad){const i=v.querySelector("#cs-"+bad.k);i.setAttribute("aria-invalid","true");err.textContent=`${bad.name}: type a whole number from ${bad.range[0]} to ${bad.range[1]}.`;err.hidden=false;i.focus();return;}
      const body=Object.fromEntries(list.map(s=>[s.k,draft[s.k]])),warns=settingWarnings(cur,body);
      if(warns.length&&await CLS.choose({title:"Save these changes?",body:`<ul>${warns.map(w=>`<li>${esc(w)}</li>`).join("")}</ul>${body.groups?"<p><b>Are the roster and the groups set up?</b> If not, cancel and do that first.</p>":""}`,buttons:[["go","Save changes"],["no","Cancel"]]})!=="go")return;
      busy=true;btn.disabled=true;let r=null,j={};
      try{r=await fetch("/api/c/class/features",{method:"POST",headers:{"content-type":"application/json","x-cai-csrf":"1"},body:JSON.stringify(body)});j=await r.json().catch(()=>({}));}catch(_){}
      busy=false;btn.disabled=false;
      if(r&&r.status===401){location.href="/login";return;}
      // a refusal (submissions still open, for example) is shown in the server's own words, and the choices stay on the page
      if(r&&j.error==="groups_not_ready"){groupsWhy=j.message;delete draft.groups;swap("groups");}
      if(!r||!r.ok)return fail(r?`Nothing was saved. ${j.message||"Something went wrong. Try again."}`:"Nothing was saved. You seem to be offline. Try again.");
      // menus, and which addresses the page may call, are decided when it loads
      draft={};try{sessionStorage.setItem(NOTE,"1");}catch(_){}
      await CLS.reload();};}
  addView({id:"classset",title:"Class settings",icon:"info",roles:["faculty"],html,bind});
})();
