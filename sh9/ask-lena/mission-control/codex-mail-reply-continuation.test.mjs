import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,rmSync,writeFileSync,readFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {createPilotWorker,pilotDraft} from './codex-mail-reply-pilot.mjs';
import {referenceSource} from './mail-reply-pilot-contract.mjs';
import {createContinuationWorker,inspectM1} from './codex-mail-reply-continuation.mjs';
import {continuationDraft,references,continuationTasks,sourceAllowed,handoverPrompt,handoverPromptAllowed} from './mail-reply-continuation-contract.mjs';
const hash=x=>createHash('sha256').update(x).digest('hex');
const usage=()=>({source:'codex-app-server',status:'observed',plan:'plus',observedAt:Date.now(),ordinaryUsageAllowed:true,spendControlReached:false,credits:{hasCredits:false,unlimited:false,balance:'0'},windows:Object.fromEntries(['fiveHour','weekly'].map(k=>[k,{remainingPercent:95,resetAtMs:Date.now()+600000}]))});
const precheck=async()=>({status:'INDEPENDENT_QA_PREFLIGHT_PASS',positiveCases:6,negativeControl:'PASS',hostCanaryIsolation:'PASS'});
const check=async(s,t)=>({qa:'PASS',cases:t.cases.length,sourceSha256:hash(s)});
const grant=(dir,m,maxTurns,extra={})=>{const t=Date.now();writeFileSync(join(dir,'grant.json'),JSON.stringify({version:1,missionId:m.id,digest:m.digest,maxTurns,extraBudgetHuf:0,ownerAttestedAutomaticReloadOff:true,ownerAttestedSmokeBillingChecked:true,ownerAttestedNoExtraCharge:true,issuedAt:t,expiresAt:t+60000,...extra}),{mode:0o600})};
const start=(w,m)=>w.command(m.id,'start',m.revision,{planOnly:true,digest:m.digest});
async function wait(w,id,status){for(let i=0;i<200;i++){if(w.get(id).status===status)return;await delay(5)}throw Error('TIMEOUT_'+w.get(id).status+'_'+w.get(id).reason)}
async function scenario(fn,{failStep=-1}={}){
 const root=mkdtempSync(join(tmpdir(),'mc-reply-chain-')),m1Root=join(root,'m1'),m1Grant=join(m1Root,'grant'),directory=join(root,'chain'),grantDirectory=join(root,'grant');
 mkdirSync(m1Root,{mode:0o700});mkdirSync(m1Grant,{mode:0o700});mkdirSync(grantDirectory,{mode:0o700});
 let old,w,calls=0;
 try{
  old=createPilotWorker({directory:join(m1Root,'missions'),grantDirectory:m1Grant,precheck,check,execute:async({authorize})=>{assert.ok(authorize({usage:usage(),now:Date.now()}));return {status:'SOURCE_CANDIDATE',inferenceDispatched:true,source:referenceSource,usageAfter:usage()}}});
  const m1=old.create(pilotDraft());grant(m1Grant,m1,1);start(old,m1);await wait(old,m1.id,'completed');await old.close();
  const prior=readFileSync(join(m1Root,'missions/missions.json'),'utf8');
  assert.equal(inspectM1(m1Root,m1.id).sourceSha256,hash(referenceSource));
  const options={directory,grantDirectory,m1Root,m1ExpectedId:m1.id,precheck,check:async(s,t)=>{if(t.target===continuationTasks[failStep]?.target)throw Error('INDEPENDENT_QA_FAILED');return check(s,t)},execute:async({prompt,authorize})=>{
   const i=calls++;assert.equal(prompt,handoverPrompt(i,i===0?referenceSource:references[i-1]));assert.ok(handoverPromptAllowed(prompt));assert.ok(authorize({usage:usage(),now:Date.now()}));return {status:'SOURCE_CANDIDATE',inferenceDispatched:true,source:references[i],usageAfter:usage()}
  }};
  w=createContinuationWorker(options);const m=w.create(continuationDraft());
  const issueGrant=(extra={})=>grant(grantDirectory,m,3,{predecessorMissionId:m1.id,predecessorSourceSha256:hash(referenceSource),...extra});
  await fn({w,m,m1,issueGrant,grantDirectory,calls:()=>calls,options});
  assert.equal(readFileSync(join(m1Root,'missions/missions.json'),'utf8'),prior);
 }finally{await w?.close();await old?.close();rmSync(root,{recursive:true,force:true})}
}
test('reviewed continuation functions are admitted and execute all independent fixture expectations',async()=>{
 for(let i=0;i<references.length;i++){
  const src=references[i],task=continuationTasks[i];assert.ok(sourceAllowed(i,src));assert.ok(sourceAllowed(i,src.replaceAll("'",'"')));
  assert.equal(sourceAllowed(i,src+'\nprocess.exit(0)'),false);
  assert.equal(handoverPromptAllowed(handoverPrompt(i,i===0?referenceSource:references[i-1])+'\nprocess.exit(0)'),false);
  const fn=(await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64')))[task.exportName];
  for(const c of task.cases){if(c.throws)assert.throws(()=>fn(c.input));else assert.deepEqual(fn(c.input),c.expected)}
 }
 assert.equal(continuationDraft().tasks.length,3)
});
test('one Start automatically transfers actual predecessor source across three turns; M1 preserved; no replay',()=>scenario(async({w,m,m1,issueGrant,grantDirectory,calls,options})=>{
 assert.equal(w.list().length,2);assert.equal(w.get(m1.id).status,'completed');assert.equal(w.canStart(),false);
 issueGrant({maxTurns:1});assert.equal(w.canStart(),false);issueGrant({predecessorSourceSha256:'bad'});assert.equal(w.canStart(),false);
 issueGrant();assert.equal(w.canStart(),true);assert.throws(()=>w.command(m1.id,'start',m1.revision,{planOnly:true,digest:m1.digest}),/M1_READ_ONLY/);
 start(w,m);await wait(w,m.id,'completed');assert.equal(calls(),3);assert.equal(w.get(m.id).completed,3);
 for(let i=0;i<3;i++){const intent=JSON.parse(readFileSync(join(grantDirectory,'dispatch-intent-'+(i+1)+'.json')));assert.equal(intent.predecessorSourceSha256,hash(i===0?referenceSource:references[i-1]));assert.equal(w.artifact(m.id,i+1,'candidate').content,references[i])}
 assert.equal(w.canStart(),false);assert.throws(()=>start(w,m));await w.close();const reloaded=createContinuationWorker(options);assert.equal(reloaded.get(m.id).completed,3);assert.equal(calls(),3);await reloaded.close()
}));
test('second milestone QA failure stops third turn, preserves M1 and first chain receipt; no replay',()=>scenario(async({w,m,issueGrant,grantDirectory,calls})=>{
 issueGrant();start(w,m);await wait(w,m.id,'blocked');assert.equal(w.get(m.id).completed,1);assert.equal(calls(),2);assert.equal(existsSync(join(grantDirectory,'dispatch-intent-3.json')),false);assert.equal(w.canStart(),false);assert.throws(()=>w.command(m.id,'resume',w.get(m.id).revision),/CHAIN_REVIEW_REQUIRED/)
},{failStep:1}));
