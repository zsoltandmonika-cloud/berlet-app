// Persistent, bounded owner-local Codex regression pilot. Not a hosted or generic coding engine.
import {createServer,request} from 'node:http';
import {spawn} from 'node:child_process';
import {randomUUID,createHash} from 'node:crypto';
import {mkdirSync,lstatSync,readFileSync,writeFileSync,openSync,closeSync,fsyncSync,renameSync,unlinkSync,chmodSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {homedir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {verify} from './codex-live-fixture.mjs';
const task='MC-LIVE-PILOT-001';
const initial=()=>({version:1,revision:0,mission:task,status:'idle',completed:0,attempted:0,control:null,approvalExpiresAt:null,startedAt:null,updatedAt:Date.now(),receipts:[],reason:null,operation:null});
const goodHash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const digest=x=>createHash('sha256').update(x).digest('hex');
const copy=x=>JSON.parse(JSON.stringify(x));
function privateDir(dir){mkdirSync(dir,{recursive:true,mode:0o700});const st=lstatSync(dir);if(!st.isDirectory()||st.isSymbolicLink()||st.uid!==process.getuid()||(st.mode&0o077)!==0)throw Error('PRIVATE_DIRECTORY_REQUIRED')}
export function createWorker({directory,execute,now=Date.now}){
 privateDir(directory);
 const file=join(directory,'worker.json');
 let state;
 if(existsSync(file)){const st=lstatSync(file);if(!st.isFile()||st.isSymbolicLink()||st.uid!==process.getuid()||(st.mode&0o077)!==0||st.size>65536)throw Error('UNSAFE_STATE');state=JSON.parse(readFileSync(file,'utf8'))}else state=initial();
 if(state.version!==1||!Number.isSafeInteger(state.revision)||state.revision<0||state.mission!==task||!['idle','running','paused','completed','stopped','blocked'].includes(state.status)||!Number.isInteger(state.completed)||!Number.isInteger(state.attempted)||state.completed<0||state.attempted<state.completed||state.attempted>2||!Array.isArray(state.receipts)||state.receipts.length!==state.completed||state.receipts.some((r,i)=>r.step!==i+1||!goodHash(r.artifactSha256)||r.qa!=='PASS'))throw Error('INVALID_STATE');
 let active=null,closing=false;
 function save(patch){
  const next={...state,...patch,revision:state.revision+1,updatedAt:now()},tmp=join(directory,'state-'+randomUUID()+'.tmp');
  const fd=openSync(tmp,'wx',0o600);try{writeFileSync(fd,JSON.stringify(next));fsyncSync(fd)}finally{closeSync(fd)}
  renameSync(tmp,file);const d=openSync(directory,'r');try{fsyncSync(d)}finally{closeSync(d)}
  state=next;
 }
 // A crash cannot silently replay a possibly already charged/started AI request.
 if(state.status==='running')save({status:'blocked',reason:'HOST_RESTART_REVIEW_REQUIRED',control:null});
 else if(!existsSync(file))save({});
 async function run(){
  try{
   while(!closing&&state.status==='running'){
    if(state.completed===2){save({status:'completed',control:null,operation:null});return}
    if(state.control==='stop'){save({status:'stopped',control:null});return}
    if(state.control==='pause'){save({status:'paused',control:null});return}
    if(state.approvalExpiresAt<=now()){save({status:'blocked',reason:'PLAN_APPROVAL_EXPIRED',control:null});return}
    if(state.attempted!==state.completed)throw Error('RECONCILIATION_REQUIRED');
    const step=state.completed+1,operationId=randomUUID(),start=now();
    const out=join(directory,'operation-'+operationId);
    mkdirSync(out,{mode:0o700});
    save({attempted:step,operation:{id:operationId,step,startedAt:start},reason:null});
    const result=await execute({step,directory:out,operationId});
    if(closing)return;
    const candidate=join(out,'regression-fixture.json'),stat=lstatSync(candidate);
    if(!stat.isFile()||stat.isSymbolicLink()||stat.uid!==process.getuid()||(stat.mode&0o077)!==0||stat.size>16000)throw Error('CANDIDATE_UNSAFE');
    const bytes=readFileSync(candidate),hash=digest(bytes);
    if(result?.status!=='PASS'||result?.sha!==hash)throw Error('CANDIDATE_RECEIPT_UNVERIFIED');
    // Independent deterministic check of actual persisted candidate, not AI's claim.
    verify(JSON.parse(bytes.toString('utf8')),step);
    const receipt={step,operationId,artifactSha256:hash,qa:'PASS',elapsedMs:Math.max(0,now()-start),finishedAt:now()};
    save({completed:step,receipts:[...state.receipts,receipt],operation:null});
   }
  }catch(e){if(!closing)save({status:'blocked',control:null,reason:typeof e?.message==='string'&&/^[A-Z_]{1,100}$/.test(e.message)?e.message:'EXECUTION_UNCERTAIN'})}
 }
 function launch(){active=run().finally(()=>{active=null})}
 return {
  status(){return copy(state)},
  command(cmd,expectedVersion){
   if(closing)throw Error('SHUTTING_DOWN');
   if(cmd==='status')return copy(state);
   if(expectedVersion!==state.revision)throw Error('VERSION_CONFLICT');
   if(cmd==='start-plan-only'){
    if(state.status!=='idle'||active)throw Error('START_NOT_AVAILABLE');
    save({status:'running',startedAt:now(),approvalExpiresAt:now()+30*60000,control:null});launch();
   }else if(cmd==='resume'){
    if(state.status!=='paused'||active||state.approvalExpiresAt<=now()||state.attempted!==state.completed)throw Error('RESUME_NOT_AVAILABLE');
    save({status:'running',control:null});launch();
   }else if(cmd==='pause'||cmd==='stop'){
    if(state.status==='running'){save({control:cmd});}
    else if(cmd==='stop'&&state.status==='paused'){save({status:'stopped',control:null})}
    else throw Error('COMMAND_NOT_AVAILABLE');
   }else throw Error('UNKNOWN_COMMAND');
   return copy(state);
  },
  async close(){closing=true;if(state.status==='running')save({status:'blocked',reason:'HOST_SHUTDOWN_REVIEW_REQUIRED',control:null});await active;}
 };
}
function actualExecute({step,directory}){
 return new Promise((ok,no)=>{
  const child=spawn(process.execPath,[fileURLToPath(new URL('./codex-live-fixture.mjs',import.meta.url)),'--worker-step',String(step),directory],{shell:false,stdio:['ignore','pipe','ignore'],env:{HOME:homedir(),PATH:process.env.PATH,CREDENTIALS_DIRECTORY:process.env.CREDENTIALS_DIRECTORY,LANG:'C.UTF-8'}});
  let output='',overflow=false;
  const timer=setTimeout(()=>{child.kill('SIGKILL')},390000);
  child.stdout.on('data',data=>{if(output.length+data.length>16000){overflow=true;child.kill('SIGKILL');return}output+=data.toString('utf8')});
  child.on('error',()=>{clearTimeout(timer);no(Error('PILOT_PROCESS_FAILED'))});
  child.on('close',code=>{
   clearTimeout(timer);
   const match=output.match(/(?:^|\n)ARTIFACT_SHA256=([a-f0-9]{64}) EVIDENCE_DIR=/);
   const err=output.match(/(?:^|\n)CODEX_PILOT=HOLD CODE=([A-Z_]{1,80})/);
   if(overflow||code!==0||!match||!output.includes('CODEX_TURN=PASS REAL_REGRESSION_FIXTURE=PASS'))return no(Error(err?.[1]??'LIVE_CODEX_HOLD'));
   ok({status:'PASS',sha:match[1]});
  });
 });
}
const dir=()=>join(homedir(),'.local/state/sho-mc-worker-v1');
const sock=()=>'/run/sho-mc-worker-v1/control.sock';
async function serve(){
 if(process.platform!=='linux'||process.getuid()===0||!process.env.CREDENTIALS_DIRECTORY)throw Error('OWNER_LOCAL_SERVICE_REQUIRED');
 process.umask(0o077);privateDir('/run/sho-mc-worker-v1');
 const socket=sock();if(existsSync(socket)){const st=lstatSync(socket);if(!st.isSocket()||st.uid!==process.getuid())throw Error('UNSAFE_SOCKET');unlinkSync(socket)}
 const worker=createWorker({directory:dir(),execute:actualExecute});
 const server=createServer(async(req,res)=>{
  function send(status,value){res.writeHead(status,{'content-type':'application/json','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(JSON.stringify(value))}
  try{
   if(req.headers.origin||req.headers.host!=='sho-mc-local')return send(403,{error:'PRIVATE_SOCKET_ONLY'});
   if(req.method==='GET'&&req.url==='/status')return send(200,worker.status());
   if(req.method!=='POST'||req.url!=='/command')return send(404,{error:'NOT_FOUND'});
   let raw='';for await(const c of req){raw+=c;if(raw.length>1024)return send(413,{error:'BODY_TOO_LARGE'})}
   const b=JSON.parse(raw);
   return send(200,worker.command(b.command,b.expectedVersion));
  }catch(e){send(409,{error:typeof e?.message==='string'&&/^[A-Z_]{1,100}$/.test(e.message)?e.message:'COMMAND_REJECTED'})}
 });
 server.requestTimeout=5000;
 await new Promise((ok,no)=>{server.once('error',no);server.listen(socket,ok)});chmodSync(socket,0o600);
 console.log('PERSISTENT_WORKER=READY PRIVATE_SOCKET=0600 PUBLIC_LISTENER=NO AUTOMATIC_START=NO');
 for(const sig of ['SIGINT','SIGTERM'])process.once(sig,async()=>{server.close();await worker.close();process.exit(0)});
}
function call(method,path,body){
 return new Promise((ok,no)=>{
  const req=request({socketPath:sock(),method,path,headers:{host:'sho-mc-local',...(body?{'content-type':'application/json'}:{})}},res=>{let s='';res.on('data',c=>{s+=c;if(s.length>65536)req.destroy()});res.on('end',()=>{try{const v=JSON.parse(s);if(res.statusCode!==200)return no(Error(v.error??'CONTROL_FAILED'));ok(v)}catch{no(Error('CONTROL_PROTOCOL'))}})});
  req.on('error',no);req.setTimeout(5000,()=>req.destroy());req.end(body?JSON.stringify(body):undefined);
 });
}
async function main(){
 const action=process.argv[2];
 if(action==='--serve')return serve();
 const s=await call('GET','/status');
 if(action==='--status'){console.log(JSON.stringify(s,null,2));return}
 const cmd={'--start-plan-only':'start-plan-only','--pause':'pause','--resume':'resume','--stop':'stop'}[action];
 if(!cmd)throw Error('INVALID_ACTION');
 console.log(JSON.stringify(await call('POST','/command',{command:cmd,expectedVersion:s.revision}),null,2));
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)main().catch(e=>{console.error('WORKER_HOLD='+(/^[A-Z_]{1,100}$/.test(e?.message??'')?e.message:'CONTROL_UNAVAILABLE'));process.exitCode=1});
