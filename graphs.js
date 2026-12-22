(()=>{
const f=x=>x.toLocaleString('en-US',{maximumFractionDigits:2}),money=x=>(x<0?'−':'')+'$'+f(Math.abs(x))
const graphs=[
['Can volume recover the margin?',[['Price ($)',66,100,80],['Units',40,250,90]],(p,n)=>[[['Original contribution',2100],['Proposed contribution',(p-65)*n]],'At $65 unit cost, matching $2,100 requires '+Math.ceil(2100/(p-65))+' units. Difference '+money(n*(p-65)-2100)+'.',money]],
['A shared context budget',[['Document tokens',0,9000,6200,100],['Response reserve',100,2000,700,100]],(d,r)=>[[['Available tokens',8000],['Required tokens',600+d+r]],'Instructions use 600 tokens. '+(d+r>7400?'Over budget by ':'Remaining capacity is ')+f(Math.abs(7400-r-d))+' tokens.',f]],
['Ranking by dollars or growth',[['Department B new budget ($)',500000,1100000,530000,5000]],b=>[[['A • dollar increase',10000],['B • dollar increase',b-500000]],'A grew 100% on $10,000. B grew '+f((b-500000)/5000)+'% on $500,000. '+(b===510000||b===1000000?'One ranking is tied.':b>510000&&b<1000000?'The ranking rules disagree.':'Both measures select the same leader.'),money]],
['Did both rows arrive?',[['Rows retrieved',1,2,2],['Technology sales ($)',0,250,120,5]],(r,t)=>[[['Sheet',80+t],['Workflow',80+(r===2?t:0)]],r===1?'The second row is missing, even if its value is zero.':'Both records arrived. Furniture contributes $80.',money]],
['When errors cancel',[['Omitted sales ($)',0,500,100,10],['Duplicated sales ($)',0,500,100,10]],(a,b)=>[[['Source',1000],['Reported',1000-a+b],['Total affected',a+b]],'Net difference '+money(b-a)+'. '+(a===b&&a?'The totals match despite two errors.':'Inspect affected categories separately.'),money]],
['Which margin answers the question?',[['Line B sales ($)',50,1500,900,50],['Line B margin (%)',0,50,10]],(b,m)=>[[['Mean of line margins',(50+m)/2],['Company margin',(5000+b*m)/(100+b)]],'Line A earns $50 on $100. Line B earns '+money(b*m/100)+' on '+money(b)+'.',x=>f(x)+'%']],
['The sales mix reversal',[['Direct share in period 2 (%)',0,100,80]],s=>[[['Earlier overall',14],['Later overall',8+s*.2],['Later Direct',28],['Later Partner',8]],'Each channel fell 2 percentage points. '+(s>30?'Combined margin rose.':s===30?'Overall margin held steady.':'Combined margin fell.'),x=>f(x)+'%']],
['A forecast against a target',[['Central estimate ($ thousands)',350,600,480,5],['Half-width ($ thousands)',0,120,40,5]],(v,w)=>[[['Low',v-w],['Central',v],['High',v+w],['Target',500]],'The target is '+(500>v+w?'above':500<v-w?'below':'within')+' the illustrative range. Central gap '+money((v-500)*1000)+'.',x=>money(x*1000)]],
['Price and retained demand',[['Maximum discount (%)',0,30,10],['Sales retained out of 100',0,100,60]],(c,n)=>{let p=100-Math.min(20,c);return [[['Original contribution',1500],['Repriced contribution',n*(p-65)]],'Price '+money(p)+'. Minimum retained sales to match $1,500 at $65 cost = '+Math.ceil(1500/(p-65))+'.',money]}],
['A week at the Deal Desk',[['Daily requests',20,240,120,10],['Referral rate (%)',0,100,25],['Daily capacity',0,80,24]],(n,r,c)=>{let a=n*r/100;return [[['Daily referrals',a],['Daily capacity',c],['Backlog after 5 days',5*Math.max(0,a-c)]],'Expected daily flow. Starting queue is empty. '+(a>c?'Queue grows by '+f(a-c)+' per day.':'Capacity covers the average flow.'),f]}],
['Cost per accepted report',[['Review seconds per B draft',0,240,60,5],['B accepted out of 100',0,100,90],['Quality floor (%)',0,100,85]],(s,b,q)=>[[['A • 50 accepted',.92],['B • '+b+' accepted',b?(9+100*s*24/3600)/b:null]],'A '+(50>=q?'meets':'misses')+' the floor. '+(!b?'B has no usable output. Unit cost is undefined.':'B '+(b>=q?'meets':'misses')+' the floor. B batch cost '+money(9+100*s*24/3600)+'.'),money]],
['Would another attempt help?',[['Failure per attempt (%)',0,100,20,5],['Maximum attempts',1,5,3]],(r,n)=>[Array.from({length:n},(_,i)=>['After '+(i+1)+' attempt'+(i?'s':''),100*(r/100)**(i+1)]),'Chance all attempts fail if independent. '+(r===100?'Every attempt fails. Escalate.':'Shared outages violate independence.'),x=>(x>0&&x<.01?'<0.01':f(x))+'%']],
['A stale export at the desk',[['Requested discount (%)',0,30,16],['Current cap (%)',0,25,15]],(r,c)=>[[['Request',r],['Old cap',20],['Current cap',c]],'Old policy would '+(r<=20?'allow':'escalate')+'. Current policy would '+(r<=c?'allow':'escalate')+'. '+((r<=20)===(r<=c)?'The decisions agree. Check versions anyway.':'The stale record changes the decision.'),x=>f(x)+'%']],
['Five minutes before the board',[['Opening (s)',10,90,40,5],['Evidence (s)',15,150,60,5],['Workflow (s)',15,120,60,5],['Exception (s)',15,120,60,5],['Cost and risk (s)',15,120,50,5],['Decision (s)',10,90,30,5]],(...v)=>{let t=v.reduce((a,b)=>a+b);return [[['Time allowed',300],['Planned time',t]],t===300?'Exactly five minutes.':Math.abs(300-t)+' seconds '+(t>300?'over budget.':'available.'),x=>Math.floor(x/60)+':'+String(x%60).padStart(2,'0')]}]
]
function draw(el){
 const g=graphs[Number(el.dataset.caiGraph)-1];if(!g||el.dataset.ready)return
 el.dataset.ready='yes'
 function add(tag,txt='',parent=el){let n=document.createElement(tag);n.textContent=txt;parent.append(n);return n}
 add('h4',g[0]);let controls=add('div');controls.className='cg-controls'
 let sliders=g[1].map(([name,min,max,value,step=1])=>{let lab=add('label',name+' ',controls),out=add('strong','',lab),s=add('input','',lab);Object.assign(s,{type:'range',min,max,step,value});s.setAttribute('aria-label',name);s.oninput=refresh;return {s,out,value}})
 let bars=add('div'),note=add('p');note.setAttribute('aria-live','polite');let reset=add('button','Reset example');reset.type='button';reset.onclick=()=>{sliders.forEach(o=>o.s.value=o.value);refresh()}
 function refresh(){
 let [rows,summary,format]=g[2](...sliders.map(({s,out})=>{out.textContent=f(+s.value);return +s.value}))
 let max=Math.max(.000001,...rows.map(r=>r[1]||0));bars.replaceChildren()
 rows.forEach(([label,v],i)=>{let b=add('div','',bars);b.className='cg-row';add('span',label,b);add('b',v===null?'Undefined':format(v),b);let track=add('div','',b);track.className='cg-track';let fill=add('div','',track);fill.style.width=(v||0)*100/max+'%';fill.style.background=i%2?'#ac7217':'#087062'})
 note.textContent=summary
 }
 refresh()
}
function mount(root=document){root.querySelectorAll('[data-cai-graph]').forEach(draw)}
window.mountCaiReadingGraphs=mount;mount()
})()
