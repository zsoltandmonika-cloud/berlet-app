// Isolated real HTTP/disk/Unix-socket integration tests. Model and executor
// responses are synthetic fixtures, never evidence of live plan use or independent QA.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtempSync,chmodSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {createLocalService,openStore} from './local-service.mjs';
import {createNativeLocalClient} from './native-local-client.mjs';
import {transition} from './workflow-state.mjs';
const permission=()=>({approved:true,personalLocalRuntime:true,planEntitlement:true,zeroExtraCost:true,expiresAt:Date.now()+60000});
const engineEvidence={chatgpt:{authenticated:true,supportedRuntime:true,planEntitlement:true,zeroExtraCost:true,liveTestPassed:true}};
function runtime({independent=true}={}){
 let count=0;
 return {
  get count(){return count},
  async prepare({scope,locked,milestone,operationId}){
   const r=scope.resources[0],now=Date.now();
   return {engineEvidence,operation:{id:operationId,missionId:scope.missionId,projectId:scope.projectId,revision:scope.revision,milestoneId:milestone.id,provider:r.provider,resourceId:r.resourceId,action:'write',destructive:false,permissionChange:false},
    evidence:{scopeCanonical:locked.canonical,operationId,withinApprovedTask:true,costVerified:true,incrementalCostHuf:0,spentHuf:0,grant:{...r,verified:true,revoked:false,issuedAt:now-1000,expiresAt:now+60000}}};
  },
  async execute({operation}){count++;return {scopeVerified:true,operationId:operation.id,candidateRef:'a'.repeat(40)}},
  async verify({candidateRef}){return {scopeVerified:true,independent,candidateRef,evidenceRef:'b'.repeat(40),result:'pass'}}
 };
}
async function gateway(directory){
 const socketPath=join(directory,'gateway.sock');let calls=0;
 const server=createServer(async(req,res)=>{
  if(req.url==='/health'){res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({version:2,status:'ready',busy:false,externalFallback:false,modes:['text']}));return}
  let raw='';for await(const c of req)raw+=c;
  const b=JSON.parse(raw);assert.equal(req.url,'/v1/stream');assert.equal(b.mode,'text');assert.equal(b.publicSearch,false);
  calls++;const answer='Teszt válasz.';
  res.writeHead(200,{'content-type':'application/x-ndjson'});
  for(const row of [{type:'delta',text:answer},{type:'evidence',mode:'text',sources:[],media:[],webCalls:0,searchStatus:'not_requested',mediaStatus:'not_requested'},{type:'done',mode:'text',answerReady:true,chars:answer.length,searchStatus:'not_requested',mediaStatus:'not_requested',ttft_ms:1,total_ms:2}])res.write(JSON.stringify(row)+'\n');
  res.end();
 });
 await new Promise((ok,no)=>{server.once('error',no);server.listen(socketPath,ok)});
 chmodSync(socketPath,0o600);
 return {socketPath,get calls(){return calls},close:()=>new Promise(ok=>server.close(ok))};
}
async function harness({executor,chatClient}={}){
 const directory=mkdtempSync(join(tmpdir(),'sho-mc-batch-')),token=randomBytes(32).toString('base64url');
 let service=createLocalService({directory,token,runtime:executor,chatClient}),addr=await service.listen();
 const api=async(path,{method='GET',data,auth=true}={})=>{
  const r=await fetch('http://127.0.0.1:'+addr.port+'/api/'+path,{method,headers:{...(auth?{authorization:'Bearer '+token}:{}),...(data?{'content-type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});
  return {status:r.status,data:await r.json()};
 };
 async function register(){
  const p=await api('projects',{method:'POST',data:{name:'Synthetic project'}});
  assert.equal(p.status,201);const projectId=p.data.id;
  const resource={projectId,provider:'github',resourceId:'synthetic-fixture',read:true,write:true};
  const draft={projectId,name:'Synthetic mission',objective:'Fixture only',inScope:'Fixture',outOfScope:'Production',acceptanceCriteria:'Fixture tests',instructions:'No external work',engine:'chatgpt',extraBudgetHuf:0,milestones:[{id:'one',name:'One',expectedOutcome:'First'},{id:'two',name:'Two',expectedOutcome:'Second'}],resources:[resource]};
  assert.equal((await api('missions',{method:'POST',data:draft})).status,409);
  assert.equal((await api('projects/'+projectId+'/access',{method:'POST',data:resource})).status,200);
  const created=await api('missions',{method:'POST',data:draft});assert.equal(created.status,201);
  const id=created.data.scope.missionId,path='missions/'+id;
  assert.equal((await api(path+'/approve',{method:'POST',data:{decision:'approve',canonical:created.data.canonical}})).status,200);
  return {id,path,projectId};
 }
 async function wait(path,state){for(let i=0;i<100;i++){const r=await api(path);if(r.data.monitor?.status===state)return r.data;await delay(15)}throw Error('TIMEOUT_WAITING_'+state)}
 return {api,register,wait,directory,async restart(){await service.close();service=createLocalService({directory,token});addr=await service.listen()},async close(){await service.close();rmSync(directory,{recursive:true,force:true})}};
}
test('real private socket: explicit authorization, text-only frames, no automatic retry',{skip:process.platform==='win32'},async()=>{
 const directory=mkdtempSync(join(tmpdir(),'sho-mc-socket-'));let g;
 try{
  g=await gateway(directory);
  const denied=createNativeLocalClient({socketPath:g.socketPath,authorize:()=>null});
  await assert.rejects(denied.reply({prompt:'fixture',purpose:'project-chat',missionId:'m-fixture'}),/AUTH_OR_COST/);assert.equal(g.calls,0);
  const client=createNativeLocalClient({socketPath:g.socketPath,authorize:permission});
  assert.equal((await client.health()).ready,true);
  const result=await client.reply({prompt:'fixture',purpose:'project-chat',missionId:'m-fixture'});assert.equal(result.text,'Teszt válasz.');assert.equal(result.independentQA,false);assert.equal(g.calls,1);
 }finally{if(g)await g.close();rmSync(directory,{recursive:true,force:true})}
});
test('private service: persisted requests, sequential execution receipts, measured time, restart and deletion',async()=>{
 const executor=runtime(),h=await harness({executor});
 try{
  const {path,projectId}=await h.register();
  assert.equal((await h.api('missions',{auth:false})).status,401);
  assert.equal((await h.api(path+'/start',{method:'POST',data:{expectedVersion:0}})).status,202);
  const done=await h.wait(path,'completed');
  assert.equal(executor.count,2);assert.equal(done.monitor.completedMilestones,2);
  assert.equal(done.measured.developmentSamples,2);assert.equal(done.measured.testingSamples,2);assert.equal(done.receipts.length,4);
  await h.restart();assert.equal((await h.api(path)).data.monitor.status,'completed');
  assert.equal((await h.api('projects/'+projectId+'/access')).data.length,1);
  assert.equal((await h.api(path,{method:'DELETE',data:{expectedVersion:done.monitor.version}})).status,200);
  assert.deepEqual((await h.api('missions')).data,[]);
 }finally{await h.close()}
});
test('unverified independent QA cannot complete a mission or dispatch another milestone',async()=>{
 const executor=runtime({independent:false}),h=await harness({executor});
 try{
  const {path}=await h.register();
  assert.equal((await h.api(path+'/start',{method:'POST',data:{expectedVersion:0}})).status,202);
  const blocked=await h.wait(path,'blocked');
  assert.equal(executor.count,1);assert.equal(blocked.monitor.completedMilestones,0);
  assert.equal(blocked.executionBlocker,'INDEPENDENT_QA_UNVERIFIED');
 }finally{await h.close()}
});
test('real HTTP and private native socket: explicit project reply, receipt, duplicate rejection',{skip:process.platform==='win32'},async()=>{
 const directory=mkdtempSync(join(tmpdir(),'sho-mc-chat-'));let g,h;
 try{
  g=await gateway(directory);
  h=await harness({chatClient:createNativeLocalClient({socketPath:g.socketPath,authorize:permission})});
  const {path}=await h.register();
  const msg=await h.api(path+'/chat',{method:'POST',data:{kind:'message',to:'lena',body:'Fixture question',expectedVersion:0}});
  assert.equal(msg.status,201);
  const request={messageId:msg.data.entries[0].id,expectedVersion:1};
  const reply=await h.api(path+'/reply',{method:'POST',data:request});assert.equal(reply.status,200);assert.equal(reply.data.reply.status,'answered');
  const chat=await h.api(path+'/chat');assert.equal(chat.data.entries.length,2);assert.equal(chat.data.entries[1].from,'lena');assert.equal(chat.data.entries[1].body,'Teszt válasz.');
  assert.equal((await h.api(path+'/reply',{method:'POST',data:{...request,expectedVersion:2}})).status,409);assert.equal(g.calls,1);
  await h.restart();assert.equal((await h.api(path+'/chat')).data.entries.length,2);
 }finally{if(h)await h.close();if(g)await g.close();rmSync(directory,{recursive:true,force:true})}
});
