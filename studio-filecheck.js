/* "Check my file" for one lab: the Tableau export in week 5. It reads the file in this page and sends it nowhere.
   Not graded and not saved. A class setting (fileCheck), off until staff have checked 30 real files by hand. */
const FILECHECK=(()=>{
const WEEK=5,MAX=5e6;
/* Tableau writes a crosstab as UTF-16 with tabs, even when the name ends in .csv */
function decode(b){const u=b[0]===0xff&&b[1]===0xfe?"utf-16le":b[0]===0xfe&&b[1]===0xff?"utf-16be":"utf-8";if(u==="utf-8")return new TextDecoder("utf-8").decode(b).replace(/^\ufeff/,"");
  let s="";const hi=u==="utf-16be"?0:1;for(let i=2;i+1<b.length;i+=2)s+=String.fromCharCode(b[i+hi]*256+b[i+1-hi]);return s;}
function split(text,sep){const rows=[];let row=[],c="",q=false;for(let i=0;i<text.length;i++){const x=text[i];
  if(q){if(x==='"'){if(text[i+1]==='"'){c+='"';i++;}else q=false;}else c+=x;}
  else if(x==='"'&&!c)q=true;else if(x===sep){row.push(c.trim());c="";}else if(x==="\n"||x==="\r"){if(x==="\r"&&text[i+1]==="\n")i++;row.push(c.trim());rows.push(row);row=[];c="";}else c+=x;}
  if(c||row.length){row.push(c.trim());rows.push(row);}return rows.filter(r=>r.some(Boolean));}
function table(text){const first=text.split(/\r?\n/,1)[0],sep=["\t",",",";"].sort((a,b)=>first.split(b).length-first.split(a).length)[0];return split(text,sep);}
/* a cell as a number, or null */
function num(s){let t=String(s).replace(/[$\s,\u00a0]/g,"");const neg=/^\(.*\)$/.test(t);t=t.replace(/^\((.*)\)$/,"$1");return /^-?\d+(\.\d+)?$/.test(t)?(neg?-1:1)*Number(t):null;}
const usd=n=>"$"+Math.round(n).toLocaleString("en-US"),many=(n,o)=>`${n} ${o}${n===1?"":"s"}`;
const SECRET=/\b(sk-[A-Za-z0-9_-]{16,}|AIza[A-Za-z0-9_-]{20,}|gsk_[A-Za-z0-9]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|xox[abp]-[A-Za-z0-9-]{10,})/;
/* bytes, state -> [{id, t, is:"ok"|"look"|"unsure", say}] */
function check(bytes,state){const [sales,,lines]=LABCORE.D[state].tot,out=[],add=(id,t,is,say)=>out.push({id,t,is,say});
  if(bytes[0]===0x50&&bytes[1]===0x4b){add("table","The file opens as a table","look","This is an Excel workbook. In Excel or Sheets, save it as a CSV file and choose it again.");return out;}
  const text=decode(bytes),R=table(text);
  if(R.length<2||R[0].length<2){add("table","The file opens as a table","look","This isn't a table with a heading row. In Tableau, use Worksheet, Export, Crosstab, or Data.");return out;}
  const head=R[0].map(h=>h.toLowerCase()),body=R.slice(1);add("table","The file opens as a table","ok",`${many(body.length,"row")} under a heading row with ${many(head.length,"column")}.`);
  const secret=()=>SECRET.test(text)?add("secret","No password or key in the file","look","Something here looks like an AI key or a password. Take it out before you share the file, and make a new key."):add("secret","No password or key in the file","ok","Nothing here looks like a key.");
  const cols=head.map((h,i)=>/^(sum\(|sum of )?sales\)?$/.test(h)?i:-1).filter(i=>i>=0),isTotal=r=>r.some(c=>/^(grand |sub ?)?total$/i.test(c)),T=body.filter(isTotal);
  if(T.length)add("totals","No total rows mixed in","look",`${many(T.length,"row")} ${T.length===1?"is a total":"are totals"}. Added with the rest, ${T.length===1?"it counts":"they count"} the same sales twice.`);
  else add("totals","No total rows mixed in","ok","No row is called Total.");
  const seen=new Set();let twice=0;for(const r of body){const k=r.join("\u0001");if(seen.has(k))twice++;seen.add(k);}
  if(twice)add("twice","No row is there twice","look",`${many(twice,"row")} ${twice===1?"is an exact copy":"are exact copies"} of another. Find out if that is right.`);else add("twice","No row is there twice","ok","Every row is different.");
  const line=head.some(h=>h==="row id")||head.some(h=>h==="order id")&&head.some(h=>h==="product id"||h==="product name");
  if(line){const n=body.length-T.length;add("rows","The number of rows",n===lines?"ok":"look",n===lines?`${n} order lines, the number ${state} has.`:`${n} order lines. ${state} has ${lines}. Look at your filters.`);}
  else add("rows","The number of rows","unsure","Your file is a summary, so this check can't tell if a row is missing. Count the rows in your Tableau view and compare.");
  if(cols.length!==1){const why=cols.length?"There is more than one Sales column.":"No column is called Sales.";add("sales","One Sales column","unsure",why+" The checks on the total need exactly one.");add("total",`Sales for ${state}`,"unsure","Add up the sales yourself and compare with SUM(Sales) in Tableau.");secret();return out;}
  const c=cols[0],vals=body.map(r=>num(r[c]===undefined?"":r[c])),bad=vals.filter(v=>v===null).length;add("sales","One Sales column","ok",`Column ${c+1}, "${R[0][c]}".`);
  if(bad)add("blank","Every sales cell is a number","look",`${many(bad,"cell")} ${bad===1?"is":"are"} empty or not a number.`);else add("blank","Every sales cell is a number","ok","No blanks and no text.");
  const sum=l=>l.reduce((a,b)=>a+(b||0),0),all=sum(vals),less=sum(vals.filter((v,i)=>!isTotal(body[i]))),near=x=>Math.abs(x-sales)<=Math.max(1,body.length*0.5);
  add("total",`Sales for ${state}`,near(all)?"ok":"look",near(all)?`Your rows add up to ${usd(all)}, the total for ${state}.`:`Your rows add up to ${usd(all)}. The total for ${state} is ${usd(sales)}. ${T.length&&near(less)?"They match without the total row.":Math.abs(all-2*sales)<=Math.max(2,body.length)?"Yours is twice as big, so something is counted twice.":"Check the state filter, the dates and any missing rows."}`);
  secret();return out;}
return {WEEK,MAX,check,num};
})();

(function(){
if(!window.CLS)return;const staff=CLS.role!=="student";if(!staff&&!CLS.features.fileCheck)return;
const MARK={ok:["✓","Fine"],look:["!","Look here"],unsure:["?","Can't tell"]};
const html=()=>`<section class="card" id="fc" aria-labelledby="fcH"><h3 id="fcH">Check my file</h3><p>Choose the file you exported from Tableau for this lab. It's read here in your browser and never leaves your computer. This isn't graded, and nothing is saved.</p>
  ${staff?`<p class="note"><b>${CLS.features.fileCheck?"This is on for students.":"Students can't see this."}</b> Before you turn it on in Class settings, compare its results with 30 real files that staff have checked by hand.</p>`:""}
  <div class="row"><label class="small">State <select id="fcSt">${Object.keys(LABCORE.D).map(s=>`<option ${s===lbState()?"selected":""}>${esc(s)}</option>`).join("")}</select></label><label class="small">CSV or text file <input type="file" id="fcIn" accept=".csv,.txt,.tsv,text/csv,text/plain"></label></div><div id="fcOut" role="status"></div></section>`;
let last=null;
function show(){const o=document.getElementById("fcOut");if(!o||!last)return;const r=FILECHECK.check(last.b,document.getElementById("fcSt").value),n=r.filter(x=>x.is==="look").length;
  o.innerHTML=`<h4>${n?`${n} thing${n===1?"":"s"} to look at in ${esc(last.name)}`:`Nothing stands out in ${esc(last.name)}`}</h4><ul class="fcl">${r.map(x=>`<li><span class="fcm ${x.is}" aria-hidden="true">${MARK[x.is][0]}</span><span><b>${esc(x.t)}: ${MARK[x.is][1].toLowerCase()}.</b> ${esc(x.say)}</span></li>`).join("")}</ul><p class="small soft">It can miss mistakes. You still have to compare the numbers in the AI summary with Tableau yourself.</p>`;}
function bind(d){const i=d.querySelector("#fcIn");if(!i)return;d.querySelector("#fcSt").addEventListener("change",show);
  i.addEventListener("change",async()=>{const f=i.files&&i.files[0],o=d.querySelector("#fcOut");if(!f)return;last=null;if(f.size>FILECHECK.MAX){o.textContent="That file is over 5 MB. A crosstab for one state is much smaller, so check that you exported the right view.";return;}
    try{last={name:f.name,b:new Uint8Array(await f.arrayBuffer())};show();}catch(e){o.textContent="The browser could not read this file. Close it in other programs and choose it again.";}});}
const here=v=>v==="labs"?ST.labw===FILECHECK.WEEK:(ST.week||NOW)===FILECHECK.WEEK;
addSlot({view:"labs",role:CLS.role,after:"#lab",html:()=>here("labs")?html():"",bind});
if(!staff)addSlot({view:"week",role:"student",after:"#lab",html:()=>here("week")&&!document.getElementById("fc")?html():"",bind});
document.head.appendChild(Object.assign(document.createElement("style"),{textContent:`.fcl{list-style:none;margin:8px 0;padding:0}.fcl li{display:flex;gap:12px;align-items:flex-start;padding:8px 0;border-top:1px solid var(--line)}.fcm{flex:none;width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-weight:800;border:2px solid var(--muted)}.fcm.look{background:var(--ink);color:var(--sheet);border-color:var(--ink)}.fcm.ok{border-color:var(--link);color:var(--link)}#fc input[type=file]{max-width:100%}#fcOut h4{margin-top:12px;overflow-wrap:anywhere}`}));
})();
