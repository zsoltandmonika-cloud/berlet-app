import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,rmSync,writeFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {request} from 'node:http';
import {createHash} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {createPersonalServer,ticketStore} from './oracle-mail-reply-pilot-server.mjs';
import {createPilotWorker,pilotDraft} from './codex-mail-reply-pilot.mjs';
import {referenceSource as source,replySourceAllowed,replyTask} from './mail-reply-pilot-contract.mjs';
const usage=()=>({source:'codex-app-server',status:'observed',plan:'plus',observedAt:Date.now(),ordinaryUsageAllowed:true,spendControlReached:false,credits:{hasCredits:false,unlimited:false,balance:'0'},windows:Object.fromEntries(['fiveHour','weekly'].map(k=>[k,{remainingPercent:95,resetAtMs:Date.now()+600000}]))});
test('owner PWA can start only one prepared mission; no general execution, unauthorized access or replay',async()=>{
 const root=mkdtempSync(join(tmpdir(),'mc-engine-http-')),grantDirectory=join(root,'grant');mkdirSync(grantDirectory,{mode:0o700});
 let server,w,calls=0;
 try{
  w=createPilotWorker({directory:join(root,'state'),grantDirectory,
   precheck:async()=>({status:'INDEPENDENT_QA_PREFLIGHT_PASS',positiveCases:6,negativeControl:'PASS',hostCanaryIsolation:'PASS'}),
   execute:async({authorize})=>{assert.ok(authorize({usage:usage(),now:Date.now()}));calls++;return {status:'SOURCE_CANDIDATE',inferenceDispatched:true,source,usageAfter:usage()}},
   check:async(s,t)=>({qa:'PASS',cases:t.cases.length,sourceSha256:createHash('sha256').update(s).digest('hex')})});
  const m=w.create(pilotDraft()),socket=join(root,'test.sock'),owner='owner@example.invalid',host='sho-test.example.ts.net',origin='https://zsoltandmonika-cloud.github.io';
  server=createPersonalServer({worker:w,tickets:ticketStore(join(root,'tickets')),html:'',ui:'',i18n:'',host,tailnetOwner:owner,pwaOrigin:origin,pilotMode:true,usageCache:{get:usage}});
  await new Promise((ok,no)=>{server.once('error',no);server.listen(socket,ok)});
  let auth={};const req=(url,method='GET',payload,extra={})=>new Promise((ok,no)=>{
   const q=request({socketPath:socket,path:'/pwa-api/'+url,method,headers:{host:'localhost','tailscale-user-login':owner,'x-forwarded-proto':'https','x-forwarded-host':host,origin,...auth,...(payload?{'content-type':'application/json'}:{}),...extra}},r=>{let s='';r.on('data',c=>s+=c);r.on('end',()=>ok({status:r.statusCode,data:JSON.parse(s)}))});q.on('error',no);q.end(payload?JSON.stringify(payload):undefined)
  });
  const cmd={action:'start',revision:m.revision,approval:{planOnly:true,digest:m.digest}};
  assert.equal((await req('missions/'+m.id+'/command','POST',cmd)).status,401);
  const login=await req('login','POST',{tailnet:true,personalControl:true});assert.equal(login.status,200);auth={authorization:'Bearer '+login.data.sessionToken};
  let d=(await req('missions')).data;assert.equal(d.pilotReady,false);assert.equal(d.executionReady,false);
  assert.equal((await req('missions/'+m.id+'/command','POST',cmd)).status,409);
  const t=Date.now();writeFileSync(join(grantDirectory,'grant.json'),JSON.stringify({version:1,missionId:m.id,digest:m.digest,maxTurns:1,extraBudgetHuf:0,ownerAttestedAutomaticReloadOff:true,ownerAttestedSmokeBillingChecked:true,ownerAttestedNoExtraCharge:true,issuedAt:t,expiresAt:t+60000}),{mode:0o600});
  d=(await req('missions')).data;assert.equal(d.pilotReady,true);assert.equal(d.executionReady,false);assert.equal(d.missions.length,1);
  assert.equal((await req('missions','POST',pilotDraft())).status,409);
  assert.equal((await req('missions/'+m.id+'/command','POST',{...cmd,action:'resume'})).status,409);
  assert.equal((await req('missions/'+m.id+'/command','POST',cmd,{'tailscale-user-login':'wrong@example.invalid'})).status,403);
  assert.equal((await req('missions/'+m.id+'/command','POST',{...cmd,approval:{...cmd.approval,digest:'wrong'}})).status,409);
  assert.equal(calls,0);
  assert.equal((await req('missions/'+m.id+'/command','POST',cmd)).status,200);
  for(let i=0;i<200&&w.get(m.id).status!=='completed';i++)await delay(5);
  d=(await req('missions')).data;assert.equal(d.missions[0].status,'completed');assert.equal(d.pilotReady,false);assert.equal(d.executionReady,false);assert.equal(d.missions[0].receipts[0].qa,'PASS');assert.equal(calls,1);
  assert.ok(existsSync(join(grantDirectory,'dispatch-intent.json')));
  const artifact=await req('missions/'+m.id+'/artifact/1/candidate');assert.equal(artifact.data.content,source);
  assert.equal((await req('missions/'+m.id+'/command','POST',cmd)).status,409);assert.equal(calls,1);
 }finally{if(server)await new Promise(ok=>server.close(ok));await w?.close();rmSync(root,{recursive:true,force:true})}
});
