const test=require('node:test'),assert=require('node:assert/strict');
require('./sho-continuous-readback-v1.js');
const {normalize,split,createQueue}=globalThis.SHOContinuousReadback;
test('long text, punctuation, Hungarian accents, emoji and long words are preserved',()=>{
 for(const text of ['Ez egy hosszú válasz. Őrült ötlet? '.repeat(2000),'😀'.repeat(1400),'x'.repeat(9999),'  első \n második\t mondat  ']){
 const chunks=split(text);assert.ok(chunks.every(p=>p.text.length<=260&&p.text.length>0));assert.equal(chunks.map(p=>p.text+p.separator).join(''),normalize(text));
 }
});
test('all chunks play in order, not only the first',async()=>{
 const text='Ez a következő mondat. '.repeat(200),heard=[];
 const q=createQueue({generate:async t=>t,play:async t=>heard.push(t)});
 await q.start(text);assert.equal(q.state().phase,'complete');assert.deepEqual(heard,split(text).map(p=>p.text));
});
test('generation error stops at current chunk without silent skipping or auto retry',async()=>{
 let count=0;const q=createQueue({generate:async()=>{count++;throw Error('credit_gate_failed')},play:async()=>assert.fail()});
 await q.start('egy mondat '.repeat(100));assert.equal(q.state().phase,'error');assert.equal(q.state().index,0);assert.equal(count,1);
});
test('cancelled stale result cannot play after a new start',async()=>{
 let release;const heard=[];
 const q=createQueue({generate:t=>t==='első'?new Promise(r=>release=r):Promise.resolve(t),play:async t=>heard.push(t)});
 const first=q.start('első');await q.start('második');release('első');await first;assert.deepEqual(heard,['második']);
});
test('pause during play preserves the buffered chunk and resumes without regeneration',async()=>{
 let generated=0,played=0,ready;
 const q=createQueue({generate:async t=>{generated++;return t},play:async(t,signal)=>{played++;if(played===1)await new Promise(r=>{ready=r;signal.addEventListener('abort',r,{once:true})})}});
 const p=q.start('folytatás');await Promise.resolve();q.pause();await p;assert.equal(q.state().phase,'paused');await q.resume();assert.equal(generated,1);assert.equal(played,2);assert.equal(q.state().phase,'complete');
});
