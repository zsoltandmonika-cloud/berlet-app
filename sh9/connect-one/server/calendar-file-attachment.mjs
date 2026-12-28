// Native binary event attachments, not reference attachments or shared URLs.
// Candidate only: primary-calendar personal events, bounded direct uploads.
import {MS_CALENDAR_WRITE_SCOPE} from './calendar-reminder-write.mjs';
import {projectCalendarEditableEvent} from './calendar-edit-write.mjs';
import {normalizeAttachmentList,projectAttachmentList,projectAttachmentFile} from '../mail-attachments.mjs';
export const UPLOAD_MAX=2*1024*1024,BODY_MAX=3*1024*1024;
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_+=-]{1,512}$/.test(x);
const rev=x=>typeof x==='string'&&/^(?:W\/)?"[^"\x00-\x1f\x7f]{1,500}"$/.test(x);
const bad=()=>{throw Error('invalid_calendar_attachment')};
function file(v){
 if(!v||Object.keys(v).sort().join(',')!=='contentBytes,name,size'||!Number.isSafeInteger(v.size)||v.size<1||typeof v.name!=='string'||!v.name.trim()||v.name.length>180||/[\x00-\x1f\x7f/\\:*?"<>|\u202a-\u202e\u2066-\u2069]/.test(v.name)||/^[. ]|[. ]$/.test(v.name))bad();
 if(v.size>UPLOAD_MAX)throw Error('attachment_too_large');
 if(typeof v.contentBytes!=='string'||v.contentBytes.length>Math.ceil(UPLOAD_MAX/3)*4||v.contentBytes.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(v.contentBytes))bad();
 const bytes=Buffer.from(v.contentBytes,'base64');
 if(bytes.length!==v.size||bytes.toString('base64')!==v.contentBytes)bad();
 return {name:v.name,size:v.size,contentBytes:v.contentBytes};
}
export function validateCalendarAttachment(provider,x){
 if(!['gmail','outlook','m365'].includes(provider)||!x||!['list','download','add','detach'].includes(x.action)||!id(x.eventId))bad();
 if(provider==='gmail')throw Error('calendar_binary_attachment_unsupported');
 const mutation=['add','detach'].includes(x.action);
 const keys=['action','eventId',...(['download','detach'].includes(x.action)?['attachmentId']:[]),...(mutation?['expectedRevision','confirmed','scope']:[]),...(x.action==='add'?['file']:[])];
 if(Object.keys(x).sort().join(',')!==keys.sort().join(',')||('attachmentId'in x&&!id(x.attachmentId))||mutation&&(x.confirmed!==true||!rev(x.expectedRevision)||x.scope!=='event'))bad();
 return {...x,...(x.action==='add'?{file:file(x.file)}:{})};
}
export function projectCalendarAttachmentResult(op,data){
 if(op.action==='list'){
  if(!rev(data?.revision)||typeof data.mutable!=='boolean')bad();
  const list=projectAttachmentList(data);
  return {revision:data.revision,mutable:data.mutable,complete:list.complete,rows:list.rows.filter(r=>r.kind==='file')};
 }
 if(op.action==='download')return projectAttachmentFile(data,op.attachmentId);
 if(data?.accepted!==true)throw Error('calendar_write_outcome_unknown');
 return {accepted:true,...(op.action==='add'&&id(data.attachmentId)?{attachmentId:data.attachmentId}:{})};
}
export function createCalendarAttachmentService({account,enabled=false,authorize,beforeWrite=async()=>{},fetcher=globalThis.fetch,now=Date.now}){
 return async function run(input,{signal}={}){
  if(!enabled)throw Error('calendar_write_disabled');
  const op=validateCalendarAttachment(account.provider,input),scope=MS_CALENDAR_WRITE_SCOPE;
  const grant=await authorize({requiredScope:scope});
  if(grant?.accountKey!==account.key||!grant.scopes?.includes(scope)||typeof grant.accessToken!=='string'||!grant.accessToken||!Number.isFinite(grant.expiresAt)||grant.expiresAt<=now()+30000)throw Error('calendar_write_consent_required');
  const base='https://graph.microsoft.com/v1.0/me/calendar/events/'+encodeURIComponent(op.eventId);
  const headers={Authorization:'Bearer '+grant.accessToken,Accept:'application/json',Prefer:'outlook.timezone="UTC", IdType="ImmutableId"'};
  async function request(url,method='GET',body,expected){
   if(signal?.aborted)throw Error('request_aborted');
   let response;try{response=await fetcher(url,{method,headers:{...headers,...(body?{'Content-Type':'application/json'}:{}),...(expected?{'If-Match':expected}:{})},...(body?{body:JSON.stringify(body)}:{}),signal,redirect:'error',cache:'no-store'})}catch{throw Error(method==='GET'?'calendar_event_unavailable':'calendar_write_outcome_unknown')}
   if(!response.ok)throw Error([409,412].includes(response.status)?'calendar_event_changed':[401,403].includes(response.status)?'calendar_write_consent_required':response.status===429?'provider_rate_limited':method!=='GET'&&response.status>=500?'calendar_write_outcome_unknown':'calendar_write_rejected');
   return response;
  }
  const row=await (await request(base)).json(),event=projectCalendarEditableEvent(account.provider,row,op.eventId);
  const mutable=event.organizer===true&&event.editScope==='event'&&!event.onlineMeeting&&event.attendees.length===0;
  if(op.action==='list'){
   const data=await (await request(base+'/attachments?%24select=id%2Cname%2Csize%2CisInline&%24top=50')).json();
   return projectCalendarAttachmentResult(op,{revision:event.revision,mutable,...normalizeAttachmentList(data)});
  }
  if(op.action==='download'){
   const data=await (await request(base+'/attachments/'+encodeURIComponent(op.attachmentId))).json();
   return projectAttachmentFile(data,op.attachmentId,true);
  }
  if(!mutable)throw Error('calendar_event_not_editable');
  if(op.expectedRevision!==event.revision)throw Error('calendar_event_changed');
  if(op.action==='detach'){
   // Resolve the target in this event, verify it is an actual file; never
   // remove reference links, inline resources, or the underlying cloud file.
   const data=await (await request(base+'/attachments/'+encodeURIComponent(op.attachmentId)+'?%24select=id%2Cname%2Csize%2CisInline')).json();
   if(data.id!==op.attachmentId||data['@odata.type']!=='#microsoft.graph.fileAttachment'||data.isInline!==false)bad();
  }
  await beforeWrite();if(signal?.aborted)throw Error('request_aborted');
  if(grant.expiresAt<=now()+30000)throw Error('calendar_write_consent_required');
  if(op.action==='detach'){
   const r=await request(base+'/attachments/'+encodeURIComponent(op.attachmentId),'DELETE',undefined,event.revision);
   if(r.status!==204)throw Error('calendar_write_outcome_unknown');
   return {accepted:true};
  }
  const r=await request(base+'/attachments','POST',{'@odata.type':'#microsoft.graph.fileAttachment',name:op.file.name,contentBytes:op.file.contentBytes,contentType:'application/octet-stream'},event.revision);
  let saved;try{saved=await r.json()}catch{throw Error('calendar_write_outcome_unknown')}
  if(r.status!==201||!id(saved?.id)||saved['@odata.type']!=='#microsoft.graph.fileAttachment')throw Error('calendar_write_outcome_unknown');
  return {accepted:true,attachmentId:saved.id};
 };
}
