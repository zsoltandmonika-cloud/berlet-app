import test from 'node:test';
import assert from 'node:assert/strict';
import {patchBackend} from './patch-backend.mjs';
const fixture=`
export async function handler(data, fetch, makeLena, tick){
 const {question,profile,medicalEvidence,history=[]}=data, style='',sel={},notes={},route={fresh:false,city:null},personality={core:''},preferences={},base='https://fixture.invalid',auth='Bearer qa-caller',anon='qa-public';
 const fold=s=>String(s).toLowerCase(),stricterPrivate=q=>q.startsWith('private');
 let privateMode=!!medicalEvidence||stricterPrivate(question);
 const timeSignal=cap=>undefined;
 const stream=new ReadableStream({start(s){
  void(async()=>{
     const baseAnswer=makeLena(question,history,style,sel,notes,route.fresh,privateMode,route.city,profile,personality.core,preferences);
    if(privateMode){
     const q=fold(question),named=[];
     let kb={records:[],unavailableProfiles:[],requestedProfiles:[profile]};
     const rr=await fetch(base+'/rest/v1/sho_shared_knowledge_v1?',{headers:{authorization:auth,apikey:anon}});
     if(rr.ok)kb.records=await rr.json();
     if(medicalEvidence)kb.records=kb.records.filter(r=>r.key==='registry');
     kb.status=kb.records.length?'curated':'unavailable';
     tick('shared_kb',{status:kb.status,count:kb.records.length,unavailableProfiles:kb.unavailableProfiles.length});
     baseAnswer.input=JSON.stringify({...JSON.parse(baseAnswer.input),sharedKnowledge:kb});
    }
    if(data.review){
       const base=makeLena(question,[],style,sel,notes,route.fresh,false,route.city,profile,personality.core,preferences);
       s.enqueue(base.instructions);
    }
    s.enqueue(baseAnswer);s.close();
  })().catch(e=>s.error(e));
 }
 });
 const reader=stream.getReader(),out=[];
 while(true){const x=await reader.read();if(x.done)break;out.push(x.value)}return out;
}
`;
test('preload remains opt-in private and existing JWT gate is retained',()=>{
 const x=patchBackend(fixture);
 assert.ok(x.indexOf('const earlyKnowledge=hybridPilot&&privateMode&&!medicalEvidence')<x.indexOf('const stream=new ReadableStream'));
 assert.ok(x.includes('authorization:auth,apikey:anon'));
 assert.ok(x.includes('return medicalEvidence||!hybridPilot?kb:buildMemoryContext'));
 assert.ok(x.includes('const kb=(earlyKnowledge?await earlyKnowledge:null)||await loadHybridKnowledge()'));
 assert.equal(x.split('/rest/v1/sho_shared_knowledge_v1?').length,3);
});
test('drift, repeated patch and weakened authorization fail closed',()=>{
 assert.throws(()=>patchBackend(fixture.replace('authorization:auth,apikey:anon','authorization:service,apikey:service')));
 assert.throws(()=>patchBackend(fixture.replace('if(privateMode){','if(true){')));
 assert.throws(()=>patchBackend(patchBackend(fixture)));
 assert.throws(()=>patchBackend(fixture.replace("tick('shared_kb'","tick('renamed'")));
});
const source=patchBackend(fixture).replace("'./hybrid-memory-context.mjs'",JSON.stringify(new URL('./context.mjs',import.meta.url).href));
const {handler}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const r=(profile,key,title,summary,category='project')=>({profile,key,title,summary,category,source:'fixture',asOf:'2025-01-01'});
const kb=[r('a','registry','Registry','Synthetic catalog','registry'),r('a','pm-train','Travel','Train plans'),r('b','pm-leak','Unauthorized','Must not leak')];
async function run(data){
 const calls=[],ticks=[];
 const fetch=async (url,options)=>{
  calls.push({url,headers:options.headers});
  return {ok:true,json:async()=>url.includes('lilli-pref')?[
   {profile_key:'a',record_key:'pm-sync-lilli-pref-length',category:'project',summary:'A Léna válaszai legyenek rövidek.'},
   {profile_key:'b',record_key:'pm-sync-lilli-pref-language',category:'project',summary:'A Léna válaszoljon angolul.'}
  ]:kb};
 };
 const answers=await handler({profile:'a',question:'public query',...data},fetch,()=>({input:'{}',instructions:'BASE'}),(...a)=>ticks.push(a));
 return {answers,calls,ticks};
}
test('default public stays untouched; pilot public receives fixed style only, never raw KB',async()=>{
 const plain=await run({});assert.equal(plain.calls.length,0);assert.equal(plain.answers[0].instructions,'BASE');
 const pilot=await run({hybridMemoryPilot:true,review:true});assert.equal(pilot.calls.length,1);assert.match(pilot.calls[0].url,/lilli-pref/);
 for(const a of pilot.answers){const s=typeof a==='string'?a:a.instructions;assert.match(s,/tömör/);assert.doesNotMatch(s,/angol|Must not leak/)}
 assert.deepEqual(JSON.parse(pilot.answers.at(-1).input),{});
});
test('private pilot uses authorized ranked context; medical retains legacy catalog',async()=>{
 const p=await run({hybridMemoryPilot:true,question:'private Train'});
 assert.equal(p.calls.length,2);assert.ok(p.calls.every(c=>c.headers.authorization==='Bearer qa-caller'&&c.headers.apikey==='qa-public'));
 const context=JSON.parse(p.answers[0].input).sharedKnowledge;
 assert.ok(context.records.some(r=>r.key==='pm-train'));assert.ok(context.records.every(r=>r.profile==='a'));assert.equal(context.schema,'sho.hybrid-memory/1');
 const m=await run({hybridMemoryPilot:true,medicalEvidence:true});assert.equal(m.calls.length,1);assert.deepEqual(JSON.parse(m.answers[0].input).sharedKnowledge.records.map(r=>r.key),['registry']);assert.equal(m.answers[0].instructions,'BASE');
});
test('canonical preference intent forces private route only when enabled',async()=>{
 const p=await run({hybridMemoryPilot:true,question:'A Léna válaszai legyenek rövidek.'});assert.equal(p.calls.length,2);
 const n=await run({question:'A Léna válaszai legyenek rövidek.'});assert.equal(n.calls.length,0);
});
