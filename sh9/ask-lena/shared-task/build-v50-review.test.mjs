import test from 'node:test';
import assert from 'node:assert/strict';
import {patchV50} from './build-v50-review.mjs';
import {spawnSync} from 'node:child_process';
const bundle=content=>({slug:'sho-lena-ulc-v1',version:50,ezbr_sha256:'8ffe187b12af059013da463c9d99d41770d01a4dfd18b81f8b4ba4d23c1325dc',files:[{name:'index.ts',content}]});
// Minimal synthetic source with the exact production anchors; no deployed
// source, credentials, network or real inference in this test.
const original=`async function handler(req){
 const stream=new ReadableStream({start(s){
  async function paid(payload,web,signal,onEvent,label){
   if(signal.aborted)throw new DOMException('Aborted','AbortError');
   const amount=reservation(payload,web),h=await guard('reserve',amount);
   if(!h.ok||!h.id)throw Object.assign(Error('Cost Guard: nincs elegendő keret.'),{code:'BUDGET'});
   try{
   const r=await fetch('https://api.openai.com/v1/responses',{method:'POST'});
   const out=await r.json();
   if(!out)throw Error('missing response');
   const actual=1;
   const u=await guard('settle',actual,h.id);if(!u.ok)throw Error('settlement failed');
   }catch(error){send({...live,state:signal.aborted?'cancelled':'error'});throw error;}
  }
  void(async()=>{
   try{
    googleTask=imageSubject?(async()=>{
     try{
      const response=await fetch('https://example.invalid');
      const result=await response.json();const rows=Array.isArray(result.images)?result.images:[];
      return rows;
     }catch(e){tick('google_images_unavailable',{kind:String(e?.name||'Error')});return []}
    })():Promise.resolve([]);
   }finally{mediaRelay?.close();clearInterval(heart);req.signal.removeEventListener('abort',cancel);cancel();try{s.close()}catch{}}
  })();
 }});
 return stream;
}`;
test('actual builder output parses as JS and accounts for unused and unknown holds',()=>{
 const code=patchV50(bundle(original));
 const checked=spawnSync(process.execPath,['--input-type=module','--check'],{input:code,encoding:'utf8'});
 assert.equal(checked.status,0,checked.stderr);
 assert.match(code,/accountingKnown=false;const h=await guard\('reserve',amount\)/);
 assert.match(code,/if\(signal.aborted\)\{accountingKnown=false;const unused=await guard\('settle',0,h.id\)/);
 assert.match(code,/terminal:accountingKnown&&\(!dispatched\|\|terminal\)/);
 assert.match(code,/settlement failed'\);accountingKnown=true/);
});
test('builder rejects missing or duplicate anchors and unknown baseline',()=>{
 assert.throws(()=>patchV50(bundle(original.replace("if(!out)throw Error('missing response');",""))),/anchor mismatch/);
 assert.throws(()=>patchV50(bundle(original+"\n   if(!out)throw Error('missing response');")),/anchor mismatch/);
 assert.throws(()=>patchV50({...bundle(original),version:51}),/wrong baseline/);
});
