// Owner-local bounded QA control. Never executes supplied commands or sends page text/images.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createPrivateKey,randomBytes,sign} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import assert from 'node:assert/strict';
const home=os.homedir(),root=path.join(home,'.local/state/kistesho/qa');
const keyFile=path.join(home,'.config/sho-mc-project-reader/identity.pem');
const endpoint='https://vhsrupphzcjkdrusonzh.supabase.co/functions/v1/sho-kistesho-control-v1';
const tools=path.join(home,'.local/share/kistesho-tools');
const browser=path.join(home,'.local/share/kistesho-browser');
const exec=promisify(execFile);
const sha=/^[a-f0-9]{40}$/;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const views=new Set(['desktop-z','desktop-m','mobile-z','mobile-m']);
const safePath=/^\/berlet-app\/(?:sh9|healthhub)\/(?:[A-Za-z0-9_.-]+\/)*(?:[A-Za-z0-9_.-]+\.html?)?$/;
async function loadKey(){
 const s=await fs.lstat(keyFile);
 if(!s.isFile()||s.uid!==process.getuid()||(s.mode&0o077)!==0||s.size>4096)throw Error('MACHINE_KEY_UNSAFE');
 const key=createPrivateKey(await fs.readFile(keyFile));
 if(key.asymmetricKeyType!=='ed25519')throw Error('MACHINE_KEY_TYPE');
 return key;
}
async function exchange(key,data){
 const at=Date.now(),nonce=randomBytes(24).toString('base64url'),payload=JSON.stringify(data);
 if(Buffer.byteLength(payload)>32768)throw Error('PAYLOAD_LIMIT');
 const signature=sign(null,Buffer.from(['KISTESHO-CONTROL-V1',String(at),nonce,payload].join('\n')),key).toString('base64url');
 const r=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({at,nonce,payload,signature}),redirect:'error',signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw Error('BRIDGE_HTTP_'+r.status);
 const v=await r.json();if(v?.ok!==true)throw Error('BRIDGE_PROTOCOL');
 return v;
}
async function latest(){
 let dirs;try{dirs=await fs.readdir(root,{withFileTypes:true})}catch(e){if(e.code==='ENOENT')return null;throw e}
 const sorted=dirs.filter(d=>d.isDirectory()&&/^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z$/.test(d.name)).map(d=>d.name).sort().reverse();
 for(const name of sorted){
   const file=path.join(root,name,'report.json');
   let st;try{st=await fs.lstat(file)}catch(e){if(e.code==='ENOENT')continue;throw e}
   if(!st.isFile()||st.size>4*1024*1024)throw Error('REPORT_UNSAFE');
   return {name,data:JSON.parse(await fs.readFile(file,'utf8'))};
 }
 return null;
}
function summarize(record){
 const r=record.data;
 if(r.schema!=='kistesho.qa/1'||!sha.test(r.commit)||!Array.isArray(r.pages)||r.pages.length>200||r.network!=='loopback-only')throw Error('REPORT_INVALID');
 const rows=r.pages.map(p=>{
   const route=typeof p.path==='string'&&safePath.test(p.path)&&!p.path.split('/').some(x=>x==='.'||x==='..')?p.path:'UNLISTED';
   const http=Number.isInteger(p.http)&&p.http>=100&&p.http<=599?p.http:null;
   const screenshot=typeof p.screenshot==='string'&&/^(desktop|mobile)-[zm]-\d{3}\.png$/.test(p.screenshot);
   return {view:views.has(p.view)?p.view:'unknown',route,http,failed:!!p.error||http===null||http>=400,failureStage:['navigation','dom','screenshot'].includes(p.failureStage)?p.failureStage:null,overflow:p.overflow===true,jsErrors:Array.isArray(p.errors)?p.errors.length:0,screenshot,ms:Number.isFinite(p.ms)?Math.max(0,Math.round(p.ms)):null};
 });
 return {schema:'kistesho.control.result/1',run:record.name,commit:r.commit,snapshotStable:r.snapshotStable===true,attempted:rows.length,loaded:rows.filter(p=>!p.failed).length,failed:rows.filter(p=>p.failed).length,overflow:rows.filter(p=>p.overflow).length,jsErrors:rows.reduce((a,p)=>a+p.jsErrors,0),screenshotsReported:rows.filter(p=>p.screenshot).length,blockedRequests:Number.isSafeInteger(r.blockCount)?r.blockCount:null,declaredLiveCalls:r.liveCalls===0?0:null,rows};
}
async function runJob(job){
 if(!uuid.test(job.id)||!uuid.test(job.lease)||!['latest_report','qa_inventory'].includes(job.action))throw Error('JOB_INVALID');
 const before=await latest();let execution='not_requested';
 if(job.action==='qa_inventory'){
   console.log('KISTESHO_QA_START '+job.id);
   try{
    await exec('/bin/bash',[path.join(tools,'run-qa.sh')],{cwd:tools,env:{...process.env,PLAYWRIGHT_BROWSERS_PATH:path.join(browser,'browsers'),KISTESHO_PLAYWRIGHT_MODULE:path.join(browser,'node_modules/playwright'),KISTESHO_MAX_PAGES:'13',CHROME_PATH:''},timeout:29*60*1000,maxBuffer:1024*1024,killSignal:'SIGTERM'});
    execution='completed';
   }catch{execution='runner_failed'}
 }
 const after=await latest();
 if(!after||(job.action==='qa_inventory'&&after.name===before?.name))return {state:'failed',result:{code:'NO_NEW_REPORT',execution}};
 const result=summarize(after);result.execution=execution;
 try{
  const x=await fetch('http://127.0.0.1:8879/__kistesho/status',{signal:AbortSignal.timeout(3000)});
  const s=await x.json();result.mirrorCommit=sha.test(s.commit)?s.commit:null;result.current=result.mirrorCommit===result.commit;
 }catch{result.current=null}
 // Report retrieval is successful even when the report records failed page loads.
 const state=job.action==='qa_inventory'&&(execution!=='completed'||!result.snapshotStable||result.failed>0)?'failed':'done';
 return {state,result};
}
if(process.argv[2]==='--self-test'){
 const fixture={name:'2026-01-01T00-00-00-000Z',data:{schema:'kistesho.qa/1',commit:'a'.repeat(40),network:'loopback-only',snapshotStable:true,liveCalls:0,blockCount:2,pages:[{view:'mobile-m',path:'/berlet-app/sh9/',http:200,screenshot:'mobile-m-001.png',title:'private fixture',links:[{label:'private fixture'}],errors:['fixture']},{view:'desktop-z',path:'/berlet-app/sh9/?token=secret',http:404,failureStage:'screenshot'}]}};
 const s=summarize(fixture);
 assert.equal(s.attempted,2);assert.equal(s.loaded,1);assert.equal(s.failed,1);assert.equal(s.screenshotsReported,1);assert.equal(s.rows[1].route,'UNLISTED');assert.equal(s.rows[1].failureStage,'screenshot');
 assert(!JSON.stringify(s).includes('secret'));assert(!JSON.stringify(s).includes('private fixture'));
 assert.throws(()=>summarize({data:{...fixture.data,network:'external'}}));
 console.log('KISTESHO_CONTROL_SELF_TEST=PASS');
}else{
 try{
  if(process.platform!=='linux'||process.getuid()===0)throw Error('OWNER_LOCAL_REQUIRED');
  const key=await loadKey(),p=await exchange(key,{op:'poll',version:'1'});
  if(!p.job){console.log('KISTESHO_BRIDGE=IDLE');}
  else{
   let answer;
   try{answer=await runJob(p.job)}catch{answer={state:'failed',result:{code:'LOCAL_JOB_FAILED'}}}
   await exchange(key,{op:'finish',id:p.job.id,lease:p.job.lease,state:answer.state,result:answer.result});
   console.log('KISTESHO_JOB='+answer.state+' '+p.job.id);
  }
 }catch(e){console.error('KISTESHO_CONTROL_HOLD='+(/^[A-Z_0-9]{1,80}$/.test(e?.message??'')?e.message:'CONTROL_FAILED'));process.exitCode=1}
}
