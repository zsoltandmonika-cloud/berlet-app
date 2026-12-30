import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,rmSync,writeFileSync,readFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {createPilotWorker,pilotDraft,pilotDigest} from './codex-mail-reply-pilot.mjs';
import {referenceSource as source,replySourceAllowed,replyTask} from './mail-reply-pilot-contract.mjs';
const now=()=>Date.now();
const usage=()=>({source:'codex-app-server',status:'observed',plan:'plus',observedAt:now(),ordinaryUsageAllowed:true,spendControlReached:false,
 credits:{hasCredits:false,unlimited:false,balance:'0'},windows:Object.fromEntries(['fiveHour','weekly'].map(k=>[k,{remainingPercent:95,resetAtMs:now()+600000}]))});
const precheck=async()=>({status:'INDEPENDENT_QA_PREFLIGHT_PASS',positiveCases:6,negativeControl:'PASS',hostCanaryIsolation:'PASS'});
const check=async(s,t)=>({qa:'PASS',cases:t.cases.length,sourceSha256:createHash('sha256').update(s).digest('hex')});
async function wait(w,id,status){for(let i=0;i<200;i++){if(w.get(id).status===status)return;await delay(5)}throw Error('TIMEOUT_'+w.get(id).status+'_'+w.get(id).reason)}
async function scenario(fn,overrides={}){
 const root=mkdtempSync(join(tmpdir(),'sho-pilot-test-')),grantDirectory=join(root,'grant'),directory=join(root,'state');mkdirSync(grantDirectory,{mode:0o700});let w,calls=0;
 const options={directory,grantDirectory,precheck,check,
 execute:async({authorize})=>{calls++;assert.ok(authorize({usage:usage(),now:now()}));return {status:'SOURCE_CANDIDATE',inferenceDispatched:true,source,usageAfter:usage()}},...overrides};
 function writeGrant(m,patch={}){const t=now();writeFileSync(join(grantDirectory,'grant.json'),JSON.stringify({version:1,missionId:m.id,digest:m.digest,maxTurns:1,extraBudgetHuf:0,ownerAttestedAutomaticReloadOff:true,ownerAttestedSmokeBillingChecked:true,ownerAttestedNoExtraCharge:true,issuedAt:t,expiresAt:t+60000,...patch}),{mode:0o600})}
 try{w=createPilotWorker(options);const m=w.create(pilotDraft());await fn({w,m,writeGrant,grantDirectory,options,calls:()=>calls})}finally{await w?.close();rmSync(root,{recursive:true,force:true})}
}
const start=(w,m)=>w.command(m.id,'start',m.revision,{planOnly:true,digest:m.digest});
test('only fixed single scope and mission-bound current owner billing grant may start',()=>scenario(async({w,m,writeGrant,calls})=>{
 assert.equal(m.digest,pilotDigest);
 assert.throws(()=>w.create(pilotDraft()),/PILOT_SCOPE_ONLY/);
 assert.throws(()=>start(w,m),/PILOT_OWNER_GRANT_REQUIRED/);
 writeGrant(m,{ownerAttestedNoExtraCharge:false});assert.throws(()=>start(w,m),/PILOT_OWNER_GRANT_INVALID/);
 writeGrant(m,{expiresAt:now()-1});assert.throws(()=>start(w,m),/PILOT_OWNER_GRANT_INVALID/);
 writeGrant(m,{digest:'bad'});assert.throws(()=>start(w,m),/PILOT_OWNER_GRANT_INVALID/);
 assert.equal(calls(),0);assert.equal(w.get(m.id).status,'queued');
}));
test('actual durable worker lifecycle, synthetic provider and QA only: one intent, candidate, receipt, no replay',()=>scenario(async({w,m,writeGrant,grantDirectory,calls,options})=>{
 writeGrant(m);start(w,m);await wait(w,m.id,'completed');
 assert.equal(calls(),1);assert.equal(w.get(m.id).receipts[0].qa,'PASS');assert.equal(w.artifact(m.id,1,'candidate').content,source);
 const intent=JSON.parse(readFileSync(join(grantDirectory,'dispatch-intent.json')));assert.equal(intent.missionId,m.id);assert.equal(intent.operationId,w.get(m.id).receipts[0].operationId);
 assert.ok(existsSync(join(grantDirectory,'provider-result.json')));
 assert.throws(()=>w.command(m.id,'start',w.get(m.id).revision,{planOnly:true,digest:m.digest}),/PILOT_ALREADY_ATTEMPTED/);
 await w.close();const reloaded=createPilotWorker(options);assert.equal(reloaded.get(m.id).status,'completed');assert.equal(calls(),1);await reloaded.close()
}));
test('provider return without trusted authorization is never accepted',()=>scenario(async({w,m,writeGrant,grantDirectory})=>{
 writeGrant(m);start(w,m);await wait(w,m.id,'blocked');assert.equal(w.get(m.id).reason,'PILOT_SOURCE_UNVERIFIED');assert.ok(!existsSync(join(grantDirectory,'dispatch-intent.json')));assert.equal(w.get(m.id).completed,0)
},{execute:async()=>({status:'SOURCE_CANDIDATE',inferenceDispatched:true,source,usageAfter:usage()})}));
test('QA failure prevents provider dispatch',()=>scenario(async({w,m,writeGrant,calls})=>{
 writeGrant(m);start(w,m);await wait(w,m.id,'blocked');assert.equal(w.get(m.id).reason,'PILOT_QA_UNVERIFIED');assert.equal(calls(),0)
},{precheck:async()=>({status:'HOLD'})}));
test('uncertain provider after intent blocks without automatic replay',()=>scenario(async({w,m,writeGrant,grantDirectory})=>{
 writeGrant(m);start(w,m);await wait(w,m.id,'blocked');assert.equal(w.get(m.id).reason,'CODEX_TIMEOUT');assert.ok(existsSync(join(grantDirectory,'dispatch-intent.json')));assert.throws(()=>w.command(m.id,'start',w.get(m.id).revision,{planOnly:true,digest:m.digest}),/PILOT_ALREADY_ATTEMPTED/)
},{execute:async({authorize})=>{assert.ok(authorize({usage:usage(),now:now()}));throw Error('CODEX_TIMEOUT')}}));

test('reviewed request normalizer admits only exact contract tokens and meets synthetic fixtures',async()=>{
 assert.ok(replySourceAllowed(source));
 assert.ok(replySourceAllowed(source.replaceAll("'",'"')));
 assert.equal(replySourceAllowed(source.replace("sendMode: 'manual'","sendMode: 'auto'")),false);
 assert.equal(replySourceAllowed(source+'\nprocess.exit(0)'),false);
 assert.equal(replySourceAllowed('/* unreviewed */'+source),false);
 assert.equal(replySourceAllowed(source.replace('6000','6001')),false);
 // Only the known, reviewed reference is evaluated here, never a provider result.
 const {normalizeReplyRequest}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 for(const c of replyTask.cases){
  if(c.throws)assert.throws(()=>normalizeReplyRequest(c.input),/INVALID_REPLY_REQUEST/);
  else assert.deepEqual(normalizeReplyRequest(c.input),c.expected);
 }
 assert.equal(pilotDraft().name,'MC-COAI-007 / Smart Email Answer');
});
