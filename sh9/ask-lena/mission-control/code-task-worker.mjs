// Persistent, bounded source-code task worker. Owner-local only, no public API.
import {createServer,request} from 'node:http';
import {randomUUID,createHash} from 'node:crypto';
import {mkdirSync,lstatSync,readFileSync,writeFileSync,openSync,closeSync,fsyncSync,renameSync,unlinkSync,chmodSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {homedir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {generateSource} from './codex-source-adapter.mjs';
import {taskId,taskTitle,target,taskPrompt} from './code-task-catalog.mjs';
import {sandboxCheck,preflight} from './code-qa.mjs';
const sock='/run/sho-mc-code-v1/control.sock';
const hash=x=>createHash('sha256').update(x).digest('hex');
const copy=x=>JSON.parse(JSON.stringify(x));
function privateDir(dir){mkdirSync(dir,{recursive:true,mode:0o700});const st=lstatSync(dir);if(!st.isDirectory()||st.isSymbolicLink()||st.uid!==process.getuid()||(st.mode&0o077)!==0)throw Error('PRIVATE_DIRECTORY_REQUIRED')}
export function createCodeWorker({directory,generate,check,precheck,now=Date.now}){
 privateDir(directory);const file=join(directory,'state.json');
 let state={version:1,revision:0,mission:taskId,title:taskTitle,target,status:'idle',phase:'idle',completed:0,total:2,startedAt:null,updatedAt:now(),control:null,reason:null,operation:null,receipts:[]};
 if(existsSync(file)){const st=lstatSync(file);if(!st.isFile()||st.isSymbolicLink()||st.uid!==process.getuid()||(st.mode&0o077)!==0||st.size>65536)throw Error('UNSAFE_STATE');state=JSON.parse(readFileSync(file,'utf8'))}
 if(state.version!==1||state.mission!==taskId||state.target!==target||!Number.isSafeInteger(state.revision)||!['idle','running','paused','completed','stopped','blocked'].includes(state.status)||![0,1,2].includes(state.completed)||!Array.isArray(state.receipts)||state.receipts.length!==state.completed)throw Error('INVALID_STATE');
 let active=null,closing=false;
 function save(patch){const next={...state,...patch,revision:state.revision+1,updatedAt:now()},tmp=join(directory,'state-'+randomUUID()+'.tmp'),fd=openSync(tmp,'wx',0o600);try{writeFileSync(fd,JSON.stringify(next));fsyncSync(fd)}finally{closeSync(fd)}renameSync(tmp,file);const d=openSync(directory,'r');try{fsyncSync(d)}finally{closeSync(d)}state=next}
 if(state.status==='running')save({status:'blocked',reason:'HOST_RESTART_REVIEW_REQUIRED',control:null});
 else if(!existsSync(file))save({});
 function boundary(){if(closing)return true;if(state.control==='stop'){save({status:'stopped',control:null});return true}if(state.control==='pause'){save({status:'paused',control:null});return true}return false}
 async function run(){
  try{
   if(state.completed===0){
    // No model inference before real sandbox self-test.
    await precheck();if(boundary())return;
    if(state.approvalExpiresAt<=now())throw Error('PLAN_APPROVAL_EXPIRED');
    const op=randomUUID(),out=join(directory,'operation-'+op);mkdirSync(out,{mode:0o700});
    save({phase:'generation',operation:op});const start=now();
    const source=await generate(taskPrompt);if(closing)return;
    if(typeof source!=='string'||Buffer.byteLength(source)>12000||source.length<30)throw Error('SOURCE_LIMIT');
    const path=join(out,'candidate.mjs'),fd=openSync(path,'wx',0o600);try{writeFileSync(fd,source);fsyncSync(fd)}finally{closeSync(fd)}
    const d=openSync(out,'r');try{fsyncSync(d)}finally{closeSync(d)}
    save({completed:1,phase:'candidate',receipts:[{step:1,kind:'source',sha256:hash(source),elapsedMs:now()-start,finishedAt:now()}]});
   }
   if(boundary())return;
   if(state.completed!==1||!/^[a-f0-9-]{36}$/.test(state.operation??''))throw Error('RECONCILIATION_REQUIRED');
   const out=join(directory,'operation-'+state.operation),path=join(out,'candidate.mjs'),st=lstatSync(path);
   if(!st.isFile()||st.isSymbolicLink()||st.uid!==process.getuid()||(st.mode&0o077)!==0||st.size>12000)throw Error('UNSAFE_CANDIDATE');
   const source=readFileSync(path,'utf8');if(hash(source)!==state.receipts[0].sha256)throw Error('CANDIDATE_CHANGED');
   save({phase:'qa'});const start=now(),evidence=await check(source);if(closing)return;
   if(evidence?.qa!=='PASS'||evidence.sourceSha256!==hash(source)||!Number.isInteger(evidence.cases)||evidence.cases<1)throw Error('QA_UNVERIFIED');
   const evidenceBytes=JSON.stringify(evidence),fd=openSync(join(out,'qa.json'),'wx',0o600);try{writeFileSync(fd,evidenceBytes);fsyncSync(fd)}finally{closeSync(fd)}
   const d=openSync(out,'r');try{fsyncSync(d)}finally{closeSync(d)}
   save({status:'completed',phase:'review',completed:2,control:null,receipts:[...state.receipts,{step:2,kind:'qa',qa:'PASS',cases:evidence.cases,sha256:hash(evidenceBytes),elapsedMs:now()-start,finishedAt:now()}]});
  }catch(e){if(!closing)save({status:'blocked',reason:/^[A-Z_]{1,100}$/.test(e?.message??'')?e.message:'EXECUTION_UNCERTAIN',control:null})}
 }
 function launch(){active=run().finally(()=>active=null)}
 return {status:()=>copy(state),command(cmd,revision){
  if(closing||revision!==state.revision)throw Error('VERSION_CONFLICT');
  if(cmd==='start-plan-only'){
   if(state.status!=='idle'||active)throw Error('START_NOT_AVAILABLE');
   save({status:'running',phase:'preflight',startedAt:now(),approvalExpiresAt:now()+30*60000});launch();
  }else if(cmd==='reset-preflight'){
   // Only the recorded, never-dispatched preflight failure is eligible.
   if(active||state.status!=='blocked'||state.phase!=='preflight'||state.completed!==0||state.operation!==null||state.receipts.length!==0||state.reason!=='SANDBOX_OR_CANDIDATE_FAILED')throw Error('RESET_NOT_AVAILABLE');
   const archive=join(directory,'preflight-failure-'+state.revision+'.json'),fd=openSync(archive,'wx',0o600);try{writeFileSync(fd,JSON.stringify(state));fsyncSync(fd)}finally{closeSync(fd)}
   save({status:'idle',phase:'idle',reason:null,control:null,startedAt:null,approvalExpiresAt:null});
  }else if(cmd==='pause'||cmd==='stop'){
   if(state.status==='running')save({control:cmd});
   else if(cmd==='stop'&&state.status==='paused')save({status:'stopped',control:null});
   else throw Error('COMMAND_NOT_AVAILABLE');
  }else if(cmd==='resume'){
   if(state.status!=='paused'||active||(state.completed===0&&state.approvalExpiresAt<=now()))throw Error('RESUME_NOT_AVAILABLE');
   save({status:'running',control:null});launch();
  }else throw Error('UNKNOWN_COMMAND');
  return copy(state);
 },async close(){closing=true;if(state.status==='running')save({status:'blocked',reason:'HOST_SHUTDOWN_REVIEW_REQUIRED',control:null});await active}};
}
async function serve(){
 if(process.platform!=='linux'||process.getuid()===0||!process.env.CREDENTIALS_DIRECTORY)throw Error('OWNER_LOCAL_SERVICE_REQUIRED');
 process.umask(0o077);privateDir('/run/sho-mc-code-v1');
 if(existsSync(sock)){const s=lstatSync(sock);if(!s.isSocket()||s.uid!==process.getuid())throw Error('UNSAFE_SOCKET');unlinkSync(sock)}
 const w=createCodeWorker({directory:join(homedir(),'.local/state/sho-mc-code-v1'),generate:generateSource,check:sandboxCheck,precheck:preflight});
 const server=createServer(async(req,res)=>{
  const send=(status,value)=>{res.writeHead(status,{'content-type':'application/json','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(JSON.stringify(value))};
  try{
   if(req.headers.origin||req.headers.host!=='sho-mc-code-local')return send(403,{error:'PRIVATE_SOCKET_ONLY'});
   if(req.method==='GET'&&req.url==='/status')return send(200,w.status());
   if(req.method!=='POST'||req.url!=='/command')return send(404,{error:'NOT_FOUND'});
   let raw='';for await(const c of req){raw+=c;if(raw.length>1024)return send(413,{error:'BODY_TOO_LARGE'})}
   const b=JSON.parse(raw);send(200,w.command(b.command,b.expectedVersion));
  }catch(e){send(409,{error:/^[A-Z_]{1,100}$/.test(e?.message??'')?e.message:'COMMAND_REJECTED'})}
 });
 server.requestTimeout=5000;
 await new Promise((ok,no)=>{server.once('error',no);server.listen(sock,ok)});chmodSync(sock,0o600);
 console.log('CODE_WORKER=READY PRIVATE_SOCKET=0600 PUBLIC_LISTENER=NO AUTO_START=NO');
 for(const sig of ['SIGINT','SIGTERM'])process.once(sig,async()=>{server.close();await w.close();process.exit(0)});
}
function call(method,path,body){return new Promise((ok,no)=>{const req=request({socketPath:sock,method,path,headers:{host:'sho-mc-code-local',...(body?{'content-type':'application/json'}:{})}},res=>{let s='';res.on('data',c=>{s+=c;if(s.length>65536)req.destroy()});res.on('end',()=>{try{const v=JSON.parse(s);if(res.statusCode!==200)return no(Error(v.error??'CONTROL_FAILED'));ok(v)}catch{no(Error('CONTROL_PROTOCOL'))}})});req.on('error',no);req.setTimeout(5000,()=>req.destroy());req.end(body?JSON.stringify(body):undefined)})}
async function main(){
 const action=process.argv[2];if(action==='--serve')return serve();
 if(action==='--sandbox-check'){console.log('SANDBOX_QA_PREFLIGHT=PASS CASES='+await preflight());return}
 const s=await call('GET','/status');if(action==='--status'){console.log(JSON.stringify(s));return}
 const cmd={'--start-plan-only':'start-plan-only','--reset-preflight':'reset-preflight','--pause':'pause','--resume':'resume','--stop':'stop'}[action];if(!cmd)throw Error('INVALID_ACTION');
 const rev=process.argv[3]===undefined?s.revision:Number(process.argv[3]);if(!Number.isSafeInteger(rev))throw Error('INVALID_REVISION');
 console.log(JSON.stringify(await call('POST','/command',{command:cmd,expectedVersion:rev})));
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)main().catch(e=>{console.error('CODE_WORKER_HOLD='+(/^[A-Z_]{1,100}$/.test(e?.message??'')?e.message:'CONTROL_UNAVAILABLE'));process.exitCode=1});
