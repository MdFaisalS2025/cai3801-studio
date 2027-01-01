const test=require('node:test'),assert=require('node:assert/strict');
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../studio-moments.js'),'utf8');
function setup(n,staff=false,live=false,weekOpen=true){
 const cur={id:'demo',segments:[1,2,3,4].map(id=>({id,text:'claim <'+id+'>'})),mine:{tags:Array.from({length:n},(_,i)=>({id:i+1}))}};
 const state={},msg={focus(){}};
 const code=source.split('// Week 2 priority discussion.')[1].split('// End of priority discussion.')[0].split('\n').slice(1).join('\n');
 const [ctx,render,move]=new Function('S','staffer','flawState','esc','area','btn','paint','say','$','remote','open',code+';return [priorityCase,priorityPanel,adjustPriority]')(
 ()=>state,()=>staff,()=>({done:cur.mine}),x=>String(x).replaceAll('<','&lt;'),()=>'',()=>'',()=>{},()=>{},()=>msg,()=>live,()=>weekOpen);
 return {cur,ctx,render,move,state,msg};
}
test('Week 2 students only, after submitting flags',()=>{
 const {render,cur}=setup(2);
 assert.equal(render(1,cur),'');assert.equal(render(7,cur),'');assert.equal(setup(2,true).render(2,cur),'');
 assert.equal(setup(2,false,true,false).render(2,cur),'');
 assert.equal(render(2,{...cur,mine:null}),'');assert.match(render(2,cur),/claim &lt;1/);assert.doesNotMatch(render(2,cur),/claim &lt;3/);
});
test('zero flags allows reflection without selecting a claim',()=>{
 const {cur,render}=setup(0);assert.match(render(2,cur),/no claims/);
});
for(const n of [1,2,3,4])test('preserves initial decisions and original submission for '+n+' flags',()=>{
 const {cur,ctx,move,state,msg,render}=setup(n),copy=JSON.stringify(cur),c=ctx(2,cur);
 move(c,'pick',99);assert.deepEqual(c.state.order,[]);
 for(let i=1;i<=n;i++)move(c,'pick',i);
 assert.equal(c.state.order.length,Math.min(3,n));move(c,'lock');assert.match(msg.textContent,/reasoning/);
 state[c.key+'why']='<script>';move(c,'lock');assert.equal(c.state.first[0],1);
 move(c,'pick',1);move(c,'pick',1);state[c.key+'after']='Check the policy';move(c,'lock');
 assert.equal(c.state.first[0],1);assert.equal(c.state.final[0],n===1?1:2);
 move(c,'pick',1);assert.deepEqual(c.state.order,c.state.final);assert.equal(JSON.stringify(cur),copy);
 assert.doesNotMatch(render(2,cur),/<script>/);assert.match(render(2,cur),/Discussion complete/);
 assert.notEqual(ctx(2,{...cur,id:'other'}).key,c.key);
 assert.notEqual(ctx(2,{id:cur.id,practice:cur}).key,c.key);
});
