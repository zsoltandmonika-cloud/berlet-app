// Real owner-gated HTTP; no real project, provider or generated source.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {request} from 'node:http';
import {createPersonalServer,ticketStore} from './oracle-clean-gauge-server.mjs';
test('clean start is empty and read-only; old project and new execution commands fail closed',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'mc-clean-start-'));let server;
 try{
  const owner='owner@example.invalid',host='sho-test.example.ts.net',origin='https://zsoltandmonika-cloud.github.io',socket=join(dir,'test.sock');
  let mutations=0,quotaReads=0;
  const worker={list:()=>[],active:null,create:()=>{mutations++},command:()=>{mutations++}};
  const projectControl={list:()=>{throw Error('LEGACY_READ_DENIED')},command:()=>{mutations++}};
  server=createPersonalServer({worker,tickets:ticketStore(join(dir,'tickets')),html:'<h1>Test</h1>',ui:'',i18n:'',host,tailnetOwner:owner,pwaOrigin:origin,projectControl,usageCache:{get(){quotaReads++;return {source:'codex-app-server',status:'observed',plan:'plus',windows:{fiveHour:{remainingPercent:96}}}}}});
  await new Promise((ok,no)=>{server.once('error',no);server.listen(socket,ok)});
  const headers={host:'localhost','tailscale-user-login':owner,'x-forwarded-proto':'https','x-forwarded-host':host,origin};
  const req=(url,method='GET',h={},payload)=>new Promise((ok,no)=>{
   const q=request({socketPath:socket,path:url,method,headers:{...headers,...h}},r=>{let s='';r.on('data',c=>s+=c);r.on('end',()=>ok({status:r.statusCode,data:s?JSON.parse(s):null}))});q.on('error',no);q.end(payload===undefined?undefined:JSON.stringify(payload))
  });
  assert.equal((await req('/pwa-api/projects')).status,401);assert.equal((await req('/pwa-api/missions')).status,401);assert.equal(quotaReads,0);
  const login=await req('/pwa-api/login','POST',{'content-type':'application/json'},{tailnet:true,personalControl:true});
  assert.equal(login.status,200);const auth={authorization:'Bearer '+login.data.sessionToken};
  const p=await req('/pwa-api/projects','GET',auth);
  assert.equal(p.status,200);assert.equal(p.data.mode,'clean-start');assert.deepEqual(p.data.projects,[]);assert.deepEqual(p.data.autonomy,[]);assert.equal(p.data.releaseAuthorized,false);assert.equal(p.data.productionWrites,false);
  const m=await req('/pwa-api/missions','GET',auth);
  assert.equal(m.data.executionReady,false);assert.equal(m.data.codexUsage.windows.fiveHour.remainingPercent,96);assert.equal(quotaReads,1);assert.deepEqual(m.data.missions,[]);
  for(const [path,data,error] of [
   ['/pwa-api/projects/MC-003/command',{action:'resume',revision:0},'LEGACY_PROJECT_ARCHIVED'],
   ['/pwa-api/missions',{},'NEW_CODEX_ADAPTER_NOT_ENABLED'],
   ['/pwa-api/missions/m-12345678-1234-1234-1234-123456789abc/command',{action:'start',revision:0},'NEW_CODEX_ADAPTER_NOT_ENABLED'],
   ['/pwa-api/missions/m-12345678-1234-1234-1234-123456789abc/command',{action:'resume',revision:0},'NEW_CODEX_ADAPTER_NOT_ENABLED']
  ]){
   const q=await req(path,'POST',{...auth,'content-type':'application/json'},data);
   assert.equal(q.status,409);assert.equal(q.data.error,error);
  }
  assert.equal(mutations,0);assert.equal(quotaReads,1);
  assert.equal((await req('/pwa-api/projects','GET',{...auth,'tailscale-user-login':'other@example.invalid'})).status,403);
 }finally{if(server)await new Promise(ok=>server.close(ok));rmSync(dir,{recursive:true,force:true})}
});
