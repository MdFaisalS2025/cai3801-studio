/* =================== Whose page this is =================== */
/* A page is built for one person. On a shared computer it can stay open after someone else signs in, and then
   the browser sends its requests under the new sign-in. So every call this page makes to /api/c goes through
   here: it says whose page it is (the account's id, nothing else), and the server refuses it when that is not the
   person signed in now. The page then stops saving and asking, and says so once.
   Work the server didn't take waits in this browser under its owner's own name. A page only ever opens its own
   owner's work, and another person's is deleted after 14 days. The open demo has no accounts, so nothing here runs. */
const ACCOUNT=(function(){
  const plain=x=>!!x&&typeof x==="object"&&!Array.isArray(x);
  const flat=x=>Array.isArray(x)?"["+x.map(flat).join()+"]":plain(x)?"{"+Object.keys(x).filter(k=>x[k]!==undefined).sort().map(k=>JSON.stringify(k)+":"+flat(x[k])).join()+"}":JSON.stringify(x===undefined?null:x);
  const same=(a,b)=>flat(a)===flat(b);
  /* was: what both copies started from. mine: this browser's copy. now: the server's newer copy. A change made in one
     place is kept. When the same words were changed in both, the server's stay and mine go to clash, to be shown. */
  function merge(was,mine,now,clash,at){
    if(same(mine,was)||same(mine,now))return now;if(same(now,was))return mine;
    if(plain(mine)&&plain(now)){const o={},w=plain(was)?was:{};
      for(const k of new Set([...Object.keys(now),...Object.keys(mine)])){const v=merge(w[k],mine[k],now[k],clash,(at||[]).concat(k));if(v!==undefined)o[k]=v;}return o;}
    if(Array.isArray(mine)&&Array.isArray(now)){const has=new Set([...(Array.isArray(was)?was:[]),...now].map(flat));return now.concat(mine.filter(x=>!has.has(flat(x))));}
    if(typeof mine==="string"&&mine.trim()){if(now==null||now===""||typeof now==="string"&&mine.includes(now.trim()))return mine;
      if(typeof now==="string"&&!now.includes(mine.trim())&&/\s/.test(mine.trim()))clash.push({at:at||[],text:mine});return now;}
    return now===undefined?mine:now;}
  const B=window.CAI_BOOT,ME=B&&B.user&&B.user.id,none={merge,same,me:null,stopped:"",why:()=>""};
  if(!ME)return none;

  /* ---- work the server hasn't taken yet ---- */
  const PRE="cai-unsent:",mine=PRE+ME+":",TAB=Date.now().toString(36)+Math.random().toString(36).slice(2,7),SEEN="cai-seen:",KEEP=14*86400000;
  const keys=p=>{try{return Object.keys(localStorage).filter(k=>k.startsWith(p));}catch(e){return [];}};
  const get=k=>{try{return JSON.parse(localStorage.getItem(k)||"null");}catch(e){return null;}};
  const del=k=>{try{localStorage.removeItem(k);}catch(e){}};
  let full=false,shut=false;
  function keep(app,rec){if(shut)return false;try{localStorage.setItem(mine+app+":"+TAB,JSON.stringify(Object.assign({at:Date.now()},rec)));return true;}
    catch(e){if(!full){full=true;toast("This browser can't keep your work. Copy what you wrote before you close the page.");}return false;}}
  const mineFor=app=>keys(mine+app+":").map(k=>[k,get(k)]).filter(x=>x[1]).sort((a,b)=>a[1].at-b[1].at);
  const took={};
  /* the server's copy of one app, with what waited here put back in */
  function open(app,now){const list=mineFor(app);took[app]=list.map(x=>x[0]);if(!list.length)return now;const clash=[];let v=now;
    for(const [,r] of list)v=merge(r.was||{},r.data,v||{},clash);
    if(clash.length)keep("clash",{data:mineFor("clash").flatMap(x=>x[1].data).concat(clash).filter((c,i,a)=>a.findIndex(d=>d.text===c.text)===i)});
    return v;}
  /* everything that waited under one name, handed over once */
  const takeAll=app=>{const l=mineFor(app);took[app]=l.map(x=>x[0]);return l.map(x=>x[1]);};
  const waiting=app=>!!(took[app]||[]).length;
  function saved(app){del(mine+app+":"+TAB);(took[app]||[]).forEach(del);took[app]=[];}
  try{localStorage.setItem(SEEN+ME,String(Date.now()));
    for(const k of keys("")){const m=/^cai-unsent:([^:]+):|^cai-aitext:([^:]+):move:/.exec(k),id=m&&(m[1]||m[2]);if(!id||id===ME)continue;
      const t=+localStorage.getItem(SEEN+id);if(!t)localStorage.setItem(SEEN+id,String(Date.now()));else if(Date.now()-t>KEEP)del(k);}}catch(e){}

  /* ---- every call to the class server ---- */
  const A={merge,same,me:ME,stopped:"",keep,open,takeAll,waiting,saved,why:()=>A.stopped==="other"?"Someone else signed in in this browser.":A.stopped?"You're signed out.":"",
    /* signing out on purpose: nothing more is written here */
    leave(all){shut=true;if(all)keys(mine).forEach(del);}};
  const real=window.fetch.bind(window),ours=u=>typeof u==="string"&&u.startsWith("/api/c/"),stop=()=>{throw new Error(A.why());};
  window.fetch=async function(u,o){if(!ours(u))return real(u,o);
    if(A.stopped)stop();
    const r=await real(u,Object.assign({},o,{headers:Object.assign({},o&&o.headers,{"x-cai-user":ME})}));
    if(r.status===401||r.status===409){const j=await (r.clone?r.clone():r).json().catch(()=>null),e=j&&j.error;
      if(e==="unauthenticated")halt("out");else if(e==="other_account")halt("other");if(A.stopped)stop();}
    return r;};
  let bar=null;
  function halt(how){if(shut||A.stopped===how)return;A.stopped=how;dispatchEvent(new Event("cai-stopped"));
    if(bar)bar.remove();const old=document.querySelector(".stalebar");if(old)old.remove();
    bar=document.createElement("div");bar.className="stalebar";bar.id="acctBar";bar.setAttribute("role","alert");
    bar.innerHTML=`<span><b>${A.why()}</b> This page has stopped saving. ${full?"Copy what you wrote before you leave.":"What you wrote stays in this browser until you sign in again."}</span><button class="btn sm" type="button">Sign in again</button>`;
    bar.querySelector("button").onclick=async()=>{if(!(await back())){dispatchEvent(new Event("cai-stopped"));location.href=A.stopped==="other"?"/login#switch":"/login";}};
    document.body.appendChild(bar);document.body.classList.add("stale");}
  /* The same person may have signed in again in another tab. Then this page just goes on. */
  async function back(){try{const r=await real("/api/c/whoami",{headers:{"x-cai-user":ME}}),j=r.ok?await r.json():null;if(!j||!j.user||j.user.id!==ME)return false;}catch(e){return false;}
    if(!A.stopped)return true;A.stopped="";if(bar)bar.remove();bar=null;document.body.classList.remove("stale");dispatchEvent(new Event("cai-back"));return true;}
  let asked=Date.now();
  const look=()=>{if(document.visibilityState==="hidden"||shut)return;if(A.stopped){back();return;}if(Date.now()-asked<20000)return;asked=Date.now();window.fetch("/api/c/whoami").then(r=>r.json()).then(j=>{if(j&&"user" in j&&!j.user)halt("out");}).catch(()=>{});};
  document.addEventListener("visibilitychange",look);addEventListener("focus",look);addEventListener("pageshow",e=>{if(e.persisted){asked=0;look();}});
  /* Downloads are links, which can't say whose page they are on. So the page asks first. */
  document.addEventListener("click",async e=>{const a=e.target.closest&&e.target.closest('a[href^="/api/c/"]');if(!a||a.dataset.mine)return;e.preventDefault();
    try{const r=await window.fetch("/api/c/whoami"),j=await r.json();if(!j.user){halt("out");return;}}catch(x){if(!A.stopped)toast("You seem to be offline. Try again.");return;}
    a.dataset.mine="1";a.click();delete a.dataset.mine;},true);

  /* ---- words changed in two places: the saved copy is on the page, the other one is offered here ---- */
  A.showClash=function(){const list=mineFor("clash");if(!list.length||document.querySelector("#clashDlg"))return;const texts=list.flatMap(x=>x[1].data);
    const d=document.createElement("dialog");d.id="clashDlg";d.setAttribute("aria-labelledby","clashH");d.style.cssText="max-width:560px;width:calc(100% - 32px);border:1px solid var(--line);border-radius:12px;padding:20px;background:var(--sheet);color:inherit";
    d.innerHTML=`<h3 id="clashH" style="margin-top:0">You wrote this here too</h3><p class="small">The same box was also changed in another tab or on another device, and that copy is saved and on the page. This is the other one. Copy anything you want to keep.</p>${texts.map((c,i)=>{const w=/^w(\d+)-/.exec(c.at.find(x=>/^w\d+-/.test(x))||"");return `<label class="small" for="clash${i}"><b>${w?"Week "+w[1]:"Your text"}</b></label><textarea id="clash${i}" readonly rows="4" style="width:100%">${esc(c.text)}</textarea>`;}).join("")}<div class="row"><button class="btn sm" type="button" data-clash="later">Keep it for now</button><button class="btn sm alt" type="button" data-clash="done">Delete this copy</button></div>`;
    document.body.appendChild(d);d.addEventListener("close",()=>d.remove());d.onclick=e=>{const b=e.target.closest("[data-clash]");if(!b)return;if(b.dataset.clash==="done")list.forEach(x=>del(x[0]));d.close();};d.showModal();};
  return A;})();
window.CAI_ACCOUNT=ACCOUNT;
