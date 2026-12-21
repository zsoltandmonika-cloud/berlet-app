import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {createDynamicMissions,normalizeDraft,promptFor} from './dynamic-missions.mjs';
const source='export function solve(x){return x+1}';
const cases=[{input:1,throws:false,expected:2},{input:2,throws:false,expected:3},{input:null,throws:true}];
const task=(i)=>({name:'Task '+i,target:'sh9/test-'+i+'.mjs',mode:'create',exportName:'solve',brief:'Return x+1 for numbers, throw otherwise',cases});
const draft={project:'SHO',name:'Mission',objective:'Create code candidates',inScope:'Pure modules only',outOfScope:'Production',tasks:[task(1),task(2)]};
const qa=async(s,t)=>({qa:'PASS',cases:t.cases.length,sourceSha256:createHash('sha256').update(s).digest('hex')});
async function wait(w,id,status){for(let i=0;i<200;i++){if(w.get(id).status===status)return;await delay(5)}throw Error('TIMEOUT')}
test('scope rejects path traversal, unpinned edit, duplicate and malformed tests',()=>{
 assert.throws(()=>normalizeDraft({...draft,tasks:[{...task(1),target:'../bad.mjs'}]}),/INVALID_TARGET/);
 assert.throws(()=>normalizeDraft({...draft,tasks:[{...task(1),mode:'edit',baseCommit:'main'}]}),/PINNED_COMMIT/);
 assert.throws(()=>normalizeDraft({...draft,tasks:[task(1),task(1)]}),/DUPLICATE_TARGET/);
 assert.throws(()=>normalizeDraft({...draft,tasks:[{...task(1),cases:[cases[0],cases[0],cases[2]]}]}),/INVALID_TEST_SET/);
});
test('independent expected results excluded from model prompt',()=>{const p=promptFor(normalizeDraft(draft),task(1),null);assert.ok(!p.includes('"expected":'));assert.ok(p.includes('Required named export: solve'))});
test('two actual task dispatches in order, approval digest, receipts and persistent artifacts',async()=>{
 const d=mkdtempSync(join(tmpdir(),'sho-dynamic-'));let w;try{let calls=0;const options={directory:d,generate:async()=>{calls++;return source},check:qa,precheck:async()=>{}};w=createDynamicMissions(options);const m=w.create(draft);
 assert.throws(()=>w.command(m.id,'start',m.revision,{planOnly:true,digest:'wrong'}),/APPROVAL/);assert.equal(calls,0);
 w.command(m.id,'start',m.revision,{planOnly:true,digest:m.digest});await wait(w,m.id,'completed');assert.equal(calls,2);assert.equal(w.get(m.id).receipts.length,2);assert.equal(w.artifact(m.id,2,'candidate').content,source);
 await w.close();w=createDynamicMissions(options);assert.equal(w.get(m.id).completed,2);assert.equal(calls,2);
 }finally{await w?.close();rmSync(d,{recursive:true,force:true})}
});
test('failed QA blocks all later calls and refuses resume',async()=>{
 const d=mkdtempSync(join(tmpdir(),'sho-dynamic-'));let w;try{let calls=0;w=createDynamicMissions({directory:d,generate:async()=>{calls++;return source},check:async()=>{throw Error('INDEPENDENT_QA_FAILED')},precheck:async()=>{}});const m=w.create(draft);w.command(m.id,'start',m.revision,{planOnly:true,digest:m.digest});await wait(w,m.id,'blocked');assert.equal(calls,1);assert.equal(w.get(m.id).completed,0);assert.throws(()=>w.command(m.id,'resume',w.get(m.id).revision),/RESUME_NOT_AVAILABLE/)}finally{await w?.close();rmSync(d,{recursive:true,force:true})}
});
test('pause boundary, then resume; stale revision rejected',async()=>{
 const d=mkdtempSync(join(tmpdir(),'sho-dynamic-'));let w;try{let release,entered,calls=0;const barrier=new Promise(ok=>release=ok),started=new Promise(ok=>entered=ok);w=createDynamicMissions({directory:d,generate:async()=>{calls++;entered();await barrier;return source},check:qa,precheck:async()=>{}});const m=w.create(draft);w.command(m.id,'start',m.revision,{planOnly:true,digest:m.digest});await started;assert.throws(()=>w.command(m.id,'stop',m.revision),/VERSION_CONFLICT/);w.command(m.id,'pause',w.get(m.id).revision);release();await wait(w,m.id,'paused');assert.equal(calls,1);assert.equal(w.get(m.id).completed,1);w.command(m.id,'resume',w.get(m.id).revision);await wait(w,m.id,'completed');assert.equal(calls,2)}finally{await w?.close();rmSync(d,{recursive:true,force:true})}
});
