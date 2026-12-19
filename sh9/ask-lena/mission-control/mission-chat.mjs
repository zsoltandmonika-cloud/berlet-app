// M6 message/decision ledger. Pure data model, never a command executor.
// An authenticated server must supply actor identity, timestamps and storage grants.
// No text, attachment or decision in this ledger grants access or modifies mission scope.
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x);
const text=(x,max)=>typeof x==='string'&&x.trim().length>0&&x.length<=max;
const freeze=x=>{if(x&&typeof x==='object'){for(const v of Object.values(x))freeze(v);Object.freeze(x)}return x};
const roles=new Set(['owner','lena','lilli']);
const targets=new Set(['lena','lilli','both','owner']);
const kinds=new Set(['message','decision','change_request']);
const allowedMime=new Set(['application/pdf','text/plain','image/png','image/jpeg']);
export function createConversation({projectId,missionId,createdAt}={}){
 if(!id(projectId)||!id(missionId)||!Number.isSafeInteger(createdAt)||createdAt<0)throw Error('INVALID_CONVERSATION');
 return freeze({projectId,missionId,createdAt,updatedAt:createdAt,version:0,entries:[]});
}
export function appendEntry(ledger,input,actor){
 if(!ledger||!input||actor?.verified!==true||actor.projectId!==ledger.projectId||actor.missionId!==ledger.missionId||!id(actor.id)||!roles.has(actor.role))throw Error('ACCESS_DENIED');
 if(input.projectId!==ledger.projectId||input.missionId!==ledger.missionId||!id(input.id)||!kinds.has(input.kind)||!targets.has(input.to)||!text(input.body,8000)||!Number.isSafeInteger(input.at)||!Number.isSafeInteger(input.expectedVersion))throw Error('INVALID_ENTRY');
 if(input.kind==='decision'&&actor.role!=='owner')throw Error('OWNER_REQUIRED');
 if(actor.role==='owner'&&input.to==='owner')throw Error('INVALID_TARGET');
 const attachments=input.attachments??[];
 if(!Array.isArray(attachments)||attachments.length>5)throw Error('INVALID_ATTACHMENT');
 const files=attachments.map(a=>{
  if(!a||!id(a.id)||a.projectId!==ledger.projectId||a.missionId!==ledger.missionId||a.verified!==true||a.scanPassed!==true||!text(a.name,180)||/[\\/\x00-\x1f\x7f]/.test(a.name)||!allowedMime.has(a.mime)||!Number.isSafeInteger(a.bytes)||a.bytes<1||a.bytes>10*1024*1024)throw Error('INVALID_ATTACHMENT');
  return {id:a.id,name:a.name,mime:a.mime,bytes:a.bytes};
 });
 if(new Set(files.map(a=>a.id)).size!==files.length)throw Error('DUPLICATE_ATTACHMENT');
 const entry={id:input.id,projectId:ledger.projectId,missionId:ledger.missionId,kind:input.kind,from:actor.role,actorId:actor.id,to:input.to,body:input.body.trim(),at:input.at,expectedVersion:input.expectedVersion,attachments:files,scopeEffect:'none',executionEffect:'none',status:input.kind==='change_request'?'parked':'recorded'};
 const existing=ledger.entries.find(e=>e.id===entry.id);
 if(existing){if(JSON.stringify(existing)!==JSON.stringify(entry))throw Error('ENTRY_ID_CONFLICT');return ledger}
 if(input.expectedVersion!==ledger.version)throw Error('VERSION_CONFLICT');
 if(input.at<ledger.updatedAt)throw Error('TIME_REGRESSION');
 if(ledger.entries.length>=2000)throw Error('ENTRY_LIMIT');
 return freeze({...ledger,version:ledger.version+1,updatedAt:input.at,entries:[...ledger.entries,entry]});
}
export function readConversation(ledger,actor){
 if(actor?.verified!==true||!id(actor.id)||!roles.has(actor.role)||actor.projectId!==ledger?.projectId||actor.missionId!==ledger?.missionId)throw Error('ACCESS_DENIED');
 return ledger.entries.filter(e=>actor.role==='owner'||e.from===actor.role||e.to===actor.role||e.to==='both');
}
