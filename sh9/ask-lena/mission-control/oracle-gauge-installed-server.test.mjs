// Run only with the exact installed-server candidate in an isolated test directory.
// Fake quota and project control, real HTTP access gates. No live provider or project execution.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync,writeFileSync,chmodSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {request} from 'node:http';
import {createPersonalServer,ticketStore,readGaugeOwnerAccount} from './oracle-gauge-installed-server-candidate.mjs';
test('exact installed server retains project status and command guards; gauge remains owner-only',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'mc-installed-gauge-'));let server;
 try{
  let quotaReads=0,commands=0,projectReads=0,missionCommands=0;
  const host='sho-test.example.ts.net',owner='owner@example.invalid',origin='https://zsoltandmonika-cloud.github.io';
  const socket=join(dir,'test.sock'),tickets=ticketStore(join(dir,'tickets'));
  const worker={list:()=>[],active:null,command:()=>{missionCommands++;return {ok:true}}};
  const projectStatus={list:()=>{projectReads++;return {version:1,projects:[{requestId:'MC-002'},{requestId:'MC-003'}]}}};
  const projectControl={list:()=>[{requestId:'MC-002',state:'queued'}],observer:()=>({mode:'development-execution',status:'RUNNING'}),integration:()=>({mode:'development-execution',activationEnabled:true}),command:async(id,body)=>{commands++;return {id,action:body.action}}};
  const usageCache={get:()=>{quotaReads++;return {source:'codex-app-server',status:'observed',plan:'plus',windows:{fiveHour:{remainingPercent:96}}}}};
  server=createPersonalServer({worker,tickets,html:'<h1>Test</h1>',ui:'',i18n:'',gaugeUi:'export const gauge=true;',host,tailnetOwner:owner,pwaOrigin:origin,projectStatus,projectControl,usageCache});
  await new Promise((ok,no)=>{server.once('error',no);server.listen(socket,ok)});
  const headers={host:'localhost','tailscale-user-login':owner,'x-forwarded-proto':'https','x-forwarded-host':host,origin};
  const req=(url,method='GET',h={},payload)=>new Promise((ok,no)=>{
   const q=request({socketPath:socket,path:url,method,headers:{...headers,...h}},r=>{let s='';r.on('data',c=>s+=c);r.on('end',()=>ok({status:r.statusCode,data:s?JSON.parse(s):null}))});q.on('error',no);q.end(payload===undefined?undefined:JSON.stringify(payload))
  });
  assert.equal((await req('/pwa-api/missions')).status,401);
  assert.equal((await req('/pwa-api/projects')).status,401);
  assert.equal(quotaReads,0);assert.equal(projectReads,0);
  const login=await req('/pwa-api/login','POST',{'content-type':'application/json'},{tailnet:true,personalControl:true});
  assert.equal(login.status,200);assert.equal(quotaReads,0);
  const auth={authorization:'Bearer '+login.data.sessionToken};
  const result=await req('/pwa-api/missions','GET',auth);
  assert.equal(result.status,200);assert.equal(result.data.codexUsage.windows.fiveHour.remainingPercent,96);assert.equal(quotaReads,1);
  const p=await req('/pwa-api/projects','GET',auth);
  assert.equal(p.status,200);assert.equal(p.data.projects.length,2);assert.equal(p.data.autonomy[0].state,'queued');assert.equal(p.data.observer.status,'RUNNING');assert.equal(p.data.integration.activationEnabled,true);assert.equal(projectReads,1);
  const cmd=await req('/pwa-api/projects/MC-002/command','POST',{...auth,'content-type':'application/json'},{action:'pause',revision:0});
  assert.equal(cmd.status,200);assert.equal(commands,1);assert.equal(quotaReads,1);
  const busy=await req('/pwa-api/missions/m-12345678-1234-1234-1234-123456789abc/command','POST',{...auth,'content-type':'application/json'},{action:'start',revision:0});
  assert.equal(busy.status,409);assert.equal(busy.data.error,'PROJECT_EXECUTION_BUSY');assert.equal(missionCommands,0);
  assert.equal((await req('/pwa-api/missions','GET',{...auth,'tailscale-user-login':'other@example.invalid'})).status,403);assert.equal(quotaReads,1);
  await req('/pwa-api/logout','POST',{...auth,'content-type':'application/json'},{});
  assert.equal((await req('/pwa-api/missions','GET',auth)).status,401);assert.equal(quotaReads,1);
 }finally{if(server)await new Promise(ok=>server.close(ok));rmSync(dir,{recursive:true,force:true})}
});

test('gauge enrollment fails closed for missing, public or symlinked account files',()=>{
 const home=mkdtempSync(join(tmpdir(),'mc-gauge-owner-'));
 try{
  const dir=join(home,'.config','sho-mc-gauge'),file=join(dir,'owner-email');
  assert.equal(readGaugeOwnerAccount(home),undefined);
  mkdirSync(dir,{recursive:true,mode:0o700});
  writeFileSync(file,'owner@example.invalid\n',{mode:0o600});
  assert.equal(readGaugeOwnerAccount(home),'owner@example.invalid');
  chmodSync(file,0o644);assert.equal(readGaugeOwnerAccount(home),undefined);
  chmodSync(file,0o600);writeFileSync(file,'invalid');assert.equal(readGaugeOwnerAccount(home),undefined);
  rmSync(file);const other=join(home,'other');writeFileSync(other,'owner@example.invalid',{mode:0o600});symlinkSync(other,file);
  assert.equal(readGaugeOwnerAccount(home),undefined);
 }finally{rmSync(home,{recursive:true,force:true})}
});
