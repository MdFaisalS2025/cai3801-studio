const test=require('node:test'),assert=require('node:assert/strict');
const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'../studio-moves.js'),'utf8');
const part=src.split(';(function weekFourHelp(){')[1];
const {cases,draft}=new Function(part.split('// End help model.')[0]+';return {cases,draft}')();
test('Week 4 help only on open student board',()=>{
 const gate=src.match(/\$\{(Number\(w\)===4[^?]+)\?[^\n]+data-w4help/);
 const guard=src.indexOf('if(!d.open)return',src.indexOf('function boardHTML'));assert.ok(gate&&guard>=0&&guard<gate.index);
 const show=new Function('w','ST','return '+gate[1]);
 for(let w=1;w<=14;w++)for(const persona of ['student','ta','faculty'])
  assert.equal(show(w,{persona}),w===4&&persona==='student');
});
test('all six tools, ten symptoms, four outcomes and four combinations of attempted fixes',()=>{
 assert.equal(new Set(cases.map(c=>c[0])).size,6);assert.equal(cases.length,10);
 cases.forEach((c,i)=>{
  for(let j=0;j<4;j++)for(const steps of [[true,true],[false,true],[true,false],[false,false]]){
   const msg=draft(i,steps,j);
   assert.ok(msg.includes(c[0])&&msg.includes(c[3]));
   assert.equal(msg.includes(c[4]),steps[0]);assert.equal(msg.includes(c[5]),steps[1]);
   assert.equal(msg.includes('Request:'),j!==3);
  }
 });
});
test('unrecognized choices cannot enter a message',()=>{
 assert.equal(draft(999,[],0),'');assert.equal(draft(0,[],99),'');
 assert.ok(!draft(0,['private-key'],0).includes('private-key'));
});
test('guided Make check resets cleanly and falls back to manual copy',async()=>{
 const els={},get=k=>els[k]??={value:'',focus(){},select(){this.selected=true}};
 const root={getElementById:get};let open;
 const dialog={dataset:{},style:{},setAttribute(){},appendChild(){return {attachShadow:()=>root}},showModal(){},remove(){},close(){this.onclose()}};
 const document={addEventListener:(k,fn)=>open=fn,querySelector:()=>null,body:{append(){}},createElement:()=>dialog};
 new Function('document','navigator',';(function weekFourHelp(){'+part)(document,{});
 open({target:{closest:()=>true}});
 get('issue').value='2';get('issue').onchange();assert.equal(get('output').hidden,true);
 get('first').checked=true;get('status').value='0';get('status').onchange();
 assert.equal(get('report').value,draft(2,[true,false],0));
 await get('copy').onclick();assert.ok(get('report').selected);
 get('issue').value='4';get('issue').onchange();assert.equal(get('report').value,'');assert.equal(get('first').checked,false);
 get('reset').onclick();assert.ok(get('detail').hidden);
});
