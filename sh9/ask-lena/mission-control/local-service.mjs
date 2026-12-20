// M2-M7 integration candidate: local single-owner planning service.
// No provider calls, engine dispatch, public listening, or production authentication.
// Private state must be outside the repository. Never commit data or bearer tokens.
import {createServer} from 'node:http';
import {randomUUID,timingSafeEqual} from 'node:crypto';
import {mkdirSync,realpathSync,openSync,closeSync,readFileSync,writeFileSync,fsyncSync,renameSync,unlinkSync,existsSync,lstatSync} from 'node:fs';
import {join,resolve,relative,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import {normalizeScope,canonicalScope,lockScope} from './scope-guardian.mjs';
import {createWorkflow,transition} from './workflow-state.mjs';
import {deriveMonitoring} from './mission-monitor.mjs';
import {createConversation,appendEntry,readConversation} from './mission-chat.mjs';
import {createAccessRequest,revokeRequest} from './access-policy.mjs';
import {createMissionRunner,recoverInterrupted,measuredIntervals} from './mission-runner.mjs';
import {createLocalReplyManager,recoverReplies} from './local-chat-reply.mjs';
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x);
const copy=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
const fail=(status,message)=>Object.assign(Error(message),{status});
const requireValue=(ok,message='INVALID_REQUEST')=>{if(!ok)throw fail(400,message)};
const empty=()=>({version:1,projects:{},missions:{}});
function outside(root,target){const rel=relative(root,target);return rel==='..'||rel.startsWith('../')||rel.startsWith('..\\')||isAbsolute(rel)}
export function openStore(directory){
 if(typeof directory!=='string'||!isAbsolute(directory))throw Error('ABSOLUTE_PRIVATE_DATA_DIR_REQUIRED');
 const checkout=resolve(fileURLToPath(new URL('../../../',import.meta.url)));
 const requested=resolve(directory);
 if(!outside(checkout,requested))throw Error('DATA_DIR_INSIDE_CHECKOUT');
 mkdirSync(requested,{recursive:true,mode:0o700});
 const dir=realpathSync(requested);
 if(!outside(checkout,dir))throw Error('DATA_DIR_INSIDE_CHECKOUT');
 const stat=lstatSync(dir);
 if(process.platform!=='win32'&&(stat.mode&0o077)!==0)throw Error('DATA_DIR_NOT_PRIVATE');
 const lock=join(dir,'mission-control.lock'),file=join(dir,'mission-control.json');
 const fd=openSync(lock,'wx',0o600);
 let state,closed=false;
 function release(){if(closed)return;closed=true;closeSync(fd);unlinkSync(lock)}
 try{
  if(existsSync(file)){const f=lstatSync(file);if(!f.isFile()||f.isSymbolicLink()||(process.platform!=='win32'&&(f.mode&0o077)!==0))throw Error('UNSAFE_STATE_FILE')}
  state=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):empty();
  if(state.version!==1||!state.projects||!state.missions)throw Error('INVALID_STORE');
 }catch(e){release();throw e}
 function transact(fn){
  if(closed)throw Error('STORE_CLOSED');
  const next=copy(state),result=fn(next);
  const temp=join(dir,'transaction-'+randomUUID()+'.tmp');
  let out;
  try{out=openSync(temp,'wx',0o600);writeFileSync(out,JSON.stringify(next));fsyncSync(out);closeSync(out);out=undefined;renameSync(temp,file);state=next}
  catch(e){if(out!==undefined)closeSync(out);if(existsSync(temp))unlinkSync(temp);throw e}
  try{const d=openSync(dir,'r');try{fsyncSync(d)}finally{closeSync(d)}}catch{}
  return copy(result);
 }
 return {read:fn=>{if(closed)throw Error('STORE_CLOSED');return copy(fn(copy(state)))},transact,close:release};
}
const own=(o,k)=>Object.hasOwn(o,k)?o[k]:undefined;
const getMission=(s,k)=>{const m=own(s.missions,k);if(!m)throw fail(404,'MISSION_NOT_FOUND');return m};
const getProject=(s,k)=>{const p=own(s.projects,k);if(!p)throw fail(404,'PROJECT_NOT_FOUND');return p};
const actor=m=>({id:'local-owner',role:'owner',verified:true,projectId:m.scope.projectId,missionId:m.scope.missionId});
const config=m=>({id:m.scope.missionId,milestoneIds:m.scope.milestones.map(x=>x.id),createdAt:m.createdAt});
function snapshot(m,now){return {scope:m.scope,approved:!!m.locked,approval:m.locked?{id:m.locked.approvalId,at:m.locked.approvedAt}:null,executionEnabled:false,executionBlocker:m.execution?.reason??'M0_UNVERIFIED',execution:m.execution??null,controlPending:m.control??null,receipts:m.receipts??[],measured:measuredIntervals(m.receipts??[]),monitor:deriveMonitoring(config(m),m.workflow.events,now)}}
async function body(req){
 if(req.headers['content-type']?.split(';')[0]!=='application/json')throw fail(415,'JSON_REQUIRED');
 let size=0;const chunks=[];
 for await(const chunk of req){size+=chunk.length;if(size>256*1024)throw fail(413,'BODY_TOO_LARGE');chunks.push(chunk)}
 try{const v=JSON.parse(Buffer.concat(chunks).toString('utf8'));requireValue(v&&typeof v==='object'&&!Array.isArray(v));return v}catch{throw fail(400,'INVALID_JSON')}
}
export function createLocalService({directory,token,runtime,chatClient}={}){
 if(typeof token!=='string'||token.length<43||token.length>256||!/^[A-Za-z0-9_-]+$/.test(token))throw Error('HIGH_ENTROPY_TOKEN_REQUIRED');
 const store=openStore(directory),secret=Buffer.from('Bearer '+token);
 try{recoverInterrupted(store);recoverReplies(store)}catch(e){store.close();throw e}
 const runner=createMissionRunner({store,runtime}),replies=createLocalReplyManager({store,client:chatClient});
 const send=(res,status,value)=>{res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'",'referrer-policy':'no-referrer'});res.end(JSON.stringify(value))};
 const server=createServer(async(req,res)=>{
  try{
   if(!['127.0.0.1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)||req.headers.origin||!/^127\.0\.0\.1(?::\d+)?$/.test(req.headers.host??''))throw fail(403,'LOCAL_ONLY');
   const auth=Buffer.from(req.headers.authorization??'');
   if(auth.length!==secret.length||!timingSafeEqual(auth,secret))throw fail(401,'UNAUTHORIZED');
   const url=new URL(req.url,'http://127.0.0.1');
   if(url.search||!url.pathname.startsWith('/api/'))throw fail(404,'NOT_FOUND');
   const method=req.method,path=url.pathname;
   if(method==='GET'&&path==='/api/status')return send(res,200,{mode:'local-planning',executionEnabled:false,engine:'unverified',adapterConfigured:runner.connected,activeMission:runner.active,chatConfigured:replies.configured,activeChatMission:replies.active,storage:'private-local-file'});
   if(method==='GET'&&path==='/api/projects')return send(res,200,store.read(s=>Object.values(s.projects)));
   if(method==='POST'&&path==='/api/projects'){
    const b=await body(req);requireValue(typeof b.name==='string'&&b.name.trim()&&b.name.length<=160);
    return send(res,201,store.transact(s=>{if(Object.keys(s.projects).length>=30)throw fail(409,'PROJECT_LIMIT');if(Object.values(s.projects).some(p=>p.name===b.name.trim()))throw fail(409,'DUPLICATE_PROJECT');const p={id:'p-'+randomUUID(),name:b.name.trim(),createdAt:Date.now(),requests:[]};s.projects[p.id]=p;return p}));
   }
   const projectRoute=/^\/api\/projects\/([A-Za-z0-9_-]{1,100})\/access$/.exec(path);
   if(projectRoute&&method==='GET')return send(res,200,store.read(s=>getProject(s,projectRoute[1]).requests??[]));
   if(projectRoute&&method==='POST'){
    const b=await body(req);
    return send(res,200,store.transact(s=>{
     const p=getProject(s,projectRoute[1]);p.requests??=[];
     if(typeof b.read!=='boolean'||typeof b.write!=='boolean')throw fail(400,'INVALID_REQUEST');
     let item;try{item=createAccessRequest({projectId:p.id,provider:b.provider,resourceId:b.resourceId,read:b.read,write:b.write})}catch{throw fail(400,'INVALID_REQUEST')}
     const old=p.requests.findIndex(x=>x.provider===item.provider&&x.resourceId===item.resourceId);
     if(old<0){if(p.requests.length>=40)throw fail(409,'ACCESS_REQUEST_LIMIT');p.requests.push(item)}else p.requests[old]=item;
     return {requests:p.requests,effectiveGrantsVerified:false};
    }));
   }
   if(projectRoute&&method==='DELETE'){
    const b=await body(req);requireValue(typeof b.provider==='string'&&typeof b.resourceId==='string');
    return send(res,200,store.transact(s=>{const p=getProject(s,projectRoute[1]);p.requests=revokeRequest(p.requests??[],p.id,b.provider,b.resourceId);return {requests:p.requests,effectiveGrantsVerified:false}}));
   }
   if(method==='GET'&&path==='/api/missions')return send(res,200,store.read(s=>Object.values(s.missions).map(m=>snapshot(m,Date.now()))));
   if(method==='POST'&&path==='/api/missions'){
    const b=await body(req);return send(res,201,store.transact(s=>{
     const project=getProject(s,b.projectId);if(Object.keys(s.missions).length>=100)throw fail(409,'MISSION_LIMIT');
     const missionId='m-'+randomUUID(),now=Date.now();
     let scope;try{scope=normalizeScope({...b,missionId,revision:1})}catch{throw fail(400,'INVALID_SCOPE')}
     if(scope.resources.some(r=>!(project.requests??[]).some(a=>a.provider===r.provider&&a.resourceId===r.resourceId&&a.projectId===scope.projectId&&(!r.read||a.read)&&(!r.write||a.write))))throw fail(409,'PROJECT_ACCESS_REQUEST_REQUIRED');
     const m={scope,createdAt:now,locked:null,workflow:createWorkflow({id:missionId,milestoneIds:scope.milestones.map(x=>x.id),createdAt:now}),chat:createConversation({projectId:scope.projectId,missionId,createdAt:now})};
     s.missions[missionId]=m;return {...snapshot(m,now),canonical:canonicalScope(scope)};
    }));
   }
   const match=/^\/api\/missions\/([A-Za-z0-9_-]{1,100})(?:\/(approve|start|stop|pause|resume|chat|reply))?$/.exec(path);
   if(!match)throw fail(404,'NOT_FOUND');
   const [,missionId,action]=match;
   if(method==='DELETE'&&!action){
    const b=await body(req);
    return send(res,200,store.transact(s=>{
     const m=getMission(s,missionId);if(m.workflow.version!==b.expectedVersion)throw fail(409,'VERSION_CONFLICT');
     if(runner.active===missionId||replies.active===missionId||!['queued','stopped','completed','failed'].includes(m.workflow.status))throw fail(409,'STOP_BEFORE_DELETE');
     delete s.missions[missionId];return {deleted:true,missionId};
    }));
   }
   if(method==='GET'&&!action)return send(res,200,store.read(s=>{const m=getMission(s,missionId);return {...snapshot(m,Date.now()),canonical:canonicalScope(m.scope)}}));
   if(method==='GET'&&action==='chat')return send(res,200,store.read(s=>{const m=getMission(s,missionId);return {version:m.chat.version,entries:readConversation(m.chat,actor(m)),replyReceipts:m.replyReceipts??[]}}));
   if(method==='POST'&&action==='start'){
    store.read(s=>getMission(s,missionId));if(!runner.connected)throw fail(409,'M0_UNVERIFIED');
    const b=await body(req);requireValue(Number.isSafeInteger(b.expectedVersion));runner.start(missionId,b.expectedVersion);
    return send(res,202,store.read(s=>snapshot(getMission(s,missionId),Date.now())));
   }
   if(method==='POST'&&action==='approve'){
    const b=await body(req);return send(res,200,store.transact(s=>{const m=getMission(s,missionId);if(m.locked||m.workflow.status!=='queued')throw fail(409,'ALREADY_LOCKED_OR_TERMINAL');if(b.decision!=='approve'||b.canonical!==canonicalScope(m.scope))throw fail(409,'APPROVAL_MISMATCH');const now=Date.now();m.locked=lockScope(m.scope,{verified:true,decision:'approve',approvalId:'a-'+randomUUID(),approvedBy:'local-owner',approvedAt:now,canonical:b.canonical});return snapshot(m,now)}));
   }
   if(method==='POST'&&['stop','pause','resume'].includes(action)){
    const b=await body(req);requireValue(Number.isSafeInteger(b.expectedVersion));
    runner.command(missionId,action,b.expectedVersion);
    const value=store.read(s=>snapshot(getMission(s,missionId),Date.now()));
    return send(res,value.controlPending?202:200,value);
   }
   if(method==='POST'&&action==='reply'){
    if(!replies.configured)throw fail(409,'NATIVE_CHAT_UNAVAILABLE');
    const b=await body(req);requireValue(id(b.messageId)&&Number.isSafeInteger(b.expectedVersion));
    return send(res,200,await replies.reply(missionId,b.messageId,b.expectedVersion));
   }
   if(method==='POST'&&action==='chat'){
    const b=await body(req);return send(res,201,store.transact(s=>{const m=getMission(s,missionId);if(b.attachments?.length)throw fail(409,'ATTACHMENT_STORAGE_UNAVAILABLE');if(b.expectedVersion!==m.chat.version)throw fail(409,'VERSION_CONFLICT');try{m.chat=appendEntry(m.chat,{id:'c-'+randomUUID(),projectId:m.scope.projectId,missionId,kind:b.kind,to:b.to,body:b.body,at:Date.now(),expectedVersion:b.expectedVersion},actor(m))}catch{throw fail(400,'INVALID_MESSAGE')}return {version:m.chat.version,entries:readConversation(m.chat,actor(m))}}));
   }
   throw fail(405,'METHOD_NOT_ALLOWED');
  }catch(e){if(!res.headersSent&&!res.destroyed)send(res,e.status??500,{error:e.status?e.message:'INTERNAL_ERROR'})}
 });
 server.requestTimeout=15000;server.headersTimeout=10000;
 return {server,listen(port=0){return new Promise((ok,no)=>{server.once('error',no);server.listen(port,'127.0.0.1',()=>{server.off('error',no);ok(server.address())})})},async close(){try{if(server.listening)await new Promise((ok,no)=>server.close(e=>e?no(e):ok()))}finally{try{await Promise.all([runner.close(),replies.close()])}finally{store.close()}}}};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const service=createLocalService({directory:process.env.SHO_MC_DATA_DIR,token:process.env.SHO_MC_LOCAL_TOKEN});
 const addr=await service.listen(Number(process.env.SHO_MC_PORT??8787));
 console.log('Mission Control local planning API listening on 127.0.0.1:'+addr.port+'; execution disabled');
 for(const sig of ['SIGINT','SIGTERM'])process.once(sig,async()=>{await service.close();process.exit(0)});
}
