import {calendarCollectionBase} from '../calendar-collection-id.mjs';
// Candidate primary-calendar CRUD. Disabled until the full batch release gate.
// No arbitrary URLs, provider tokens to browser, retries, or recurring/guest
// mutation disguised as single-event editing.
import {G_CALENDAR_WRITE_SCOPE,MS_CALENDAR_WRITE_SCOPE} from './calendar-reminder-write.mjs';
import {calendarDraftInterval,calendarWallTimeCandidates} from '../calendar-edit-time.mjs';
import {recipientAddress} from '../recipient-intelligence.mjs';
import {normalizeRecurrence,recurrenceBody,describeRecurrence} from './calendar-recurrence.mjs';
const providers=new Set(['gmail','outlook','m365']);
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const eventId=v=>typeof v==='string'&&v.length>0&&v.length<=512&&/^[A-Za-z0-9_+=-]+$/.test(v);
const revision=v=>typeof v==='string'&&v.length<=512&&/^(?:W\/)?"[^"\x00-\x1f\x7f]+"$/.test(v);
const object=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>keys.includes(k));
const own=(x,k)=>Object.hasOwn(x,k);
const bad=()=>{throw Error('invalid_calendar_edit_action')};
const scopeFor=p=>p==='gmail'?G_CALENDAR_WRITE_SCOPE:MS_CALENDAR_WRITE_SCOPE;
const statuses=new Set(['accepted','declined','tentative','needsAction','none','notResponded','organizer']);
function string(v,max,{required=false,multiline=false}={}){
 if(typeof v!=='string'||v.length>max||required&&!v.trim()||(multiline?/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/:/[\x00-\x1f\x7f]/).test(v))bad();
 return v;
}
function attendees(v){
 if(!Array.isArray(v)||v.length>50)bad();
 const seen=new Set(),out=[];
 for(const a of v){
  if(!object(a,['email','optional'])||typeof a.optional!=='boolean')bad();
  const email=recipientAddress(a.email);
  if(!email||seen.has(email.toLowerCase()))bad();
  seen.add(email.toLowerCase());out.push({email,optional:a.optional});
 }
 return out;
}
function reminderBody(provider,v){
 if(!object(v,['mode','items'])||!Array.isArray(v.items)||!['default','custom'].includes(v.mode)||v.items.some(x=>!object(x,['method','minutes'])||!Number.isInteger(x.minutes)||x.minutes<0||x.minutes>40320))bad();
 if(provider==='gmail'){
  if(v.items.length>5||v.items.some(x=>!['popup','email'].includes(x.method))||v.mode==='default'&&v.items.length||new Set(v.items.map(x=>x.method+':'+x.minutes)).size!==v.items.length)bad();
  return {reminders:{useDefault:v.mode==='default',overrides:v.items.map(x=>({method:x.method,minutes:x.minutes}))}};
 }
 if(v.mode!=='custom'||v.items.length>1||v.items.some(x=>x.method!=='notification'))bad();
 return v.items.length?{isReminderOn:true,reminderMinutesBeforeStart:v.items[0].minutes}:{isReminderOn:false};
}
function timeBody(provider,v){
 if(!object(v,['startDate','startTime','endDate','endTime','zone','allDay','startChoice','endChoice'])||typeof v.allDay!=='boolean'||typeof v.zone!=='string'||!v.zone||v.zone.length>100)bad();
 let x;
 try{x=calendarDraftInterval(v)}catch(e){if(['calendar_dst_gap','calendar_dst_ambiguous'].includes(e?.message))throw e;bad()}
 if(provider==='gmail')return x.allDay?{start:{date:x.startDate},end:{date:x.endDate}}:{start:{dateTime:x.start,timeZone:x.zone},end:{dateTime:x.end,timeZone:x.zone}};
 // Graph's local dateTimeTimeZone cannot disambiguate a repeated wall
 // clock in this candidate. Do not silently switch to a different instant.
 if(!x.allDay&&(calendarWallTimeCandidates(v.startDate,v.startTime,v.zone).length!==1||calendarWallTimeCandidates(v.endDate,v.endTime,v.zone).length!==1))throw Error('calendar_provider_time_ambiguous');
 return {isAllDay:x.allDay,start:{dateTime:v.startDate+'T'+(x.allDay?'00:00':v.startTime)+':00',timeZone:v.zone},end:{dateTime:v.endDate+'T'+(x.allDay?'00:00':v.endTime)+':00',timeZone:v.zone}};
}
export function buildCalendarEditAction(provider,input){
 if(!providers.has(provider)||!input||!['read','create','edit','remove','rsvp'].includes(input.action))bad();
 const action=input.action,google=provider==='gmail';
 if(action==='read'){
  if(!object(input,['action','eventId'])||!eventId(input.eventId))bad();
  return {action,eventId:input.eventId,scope:scopeFor(provider)};
 }
 if(action==='rsvp'){
  if(!object(input,['action','eventId','expectedRevision','scope','response','confirmed'])||!eventId(input.eventId)||!revision(input.expectedRevision)||!['event','occurrence','series'].includes(input.scope)||!['accepted','tentative','declined'].includes(input.response))bad();
  if(input.confirmed!==true)throw Error('calendar_edit_confirmation_required');
  return {action,eventId:input.eventId,expectedRevision:input.expectedRevision,editScope:input.scope,response:input.response,scope:scopeFor(provider)};
 }
 const create=action==='create',remove=action==='remove';
 if(!object(input,['action','confirmed','notifyGuests',...(create?['requestId']:['eventId','expectedRevision','scope']),...(remove?[]:['fields'])]))bad();
 if(input.confirmed!==true)throw Error('calendar_edit_confirmation_required');
 if(typeof input.notifyGuests!=='boolean')bad();
 if(create?!uuid.test(input.requestId??''):!eventId(input.eventId)||!revision(input.expectedRevision)||!['event','occurrence','series'].includes(input.scope))bad();
 const op={action,scope:scopeFor(provider),notifyGuests:input.notifyGuests,...(create?{requestId:input.requestId.toLowerCase()}:{eventId:input.eventId,expectedRevision:input.expectedRevision,editScope:input.scope})};
 if(remove)return op;
 const f=input.fields;
 if(!object(f,['title','description','location','interval','attendees','reminders','recurrence'])||!Object.keys(f).length||create&&(!own(f,'title')||!own(f,'interval')))bad();
 const body={};
 if(own(f,'title'))body[google?'summary':'subject']=string(f.title,240,{required:true});
 if(own(f,'description')){const text=string(f.description,12000,{multiline:true});body[google?'description':'body']=google?text:{contentType:'text',content:text}}
 if(own(f,'location')){const name=string(f.location,500);body.location=google?name:{displayName:name}}
 if(own(f,'interval'))Object.assign(body,timeBody(provider,f.interval));
 if(own(f,'reminders'))Object.assign(body,reminderBody(provider,f.reminders));
 if(own(f,'recurrence')){if(!create&&op.editScope!=='series')bad();op.recurrence=normalizeRecurrence(f.recurrence);op.recurrenceInterval=f.interval; if(create&&op.recurrence!==null)Object.assign(body,recurrenceBody(provider,op.recurrence,f.interval));}
 if(own(f,'attendees')){
  op.attendees=attendees(f.attendees);
  if(op.attendees.length&&!op.notifyGuests)throw Error('calendar_guest_confirmation_required');
 }
 if(create){
  if(google)body.id=op.requestId.replace(/-/g,'');
  else body.transactionId=op.requestId;
 }
 return {...op,body};
}
function currentAttendees(provider,row){
 const google=provider==='gmail';
 if(row.attendeesOmitted===true||(!google&&!Array.isArray(row.attendees))||row.attendees!==undefined&&!Array.isArray(row.attendees)||(row.attendees?.length??0)>50)throw Error('calendar_event_not_editable');
 const seen=new Set(),out=[];
 for(const a of row.attendees??[]){
  const email=recipientAddress(google?a.email:a.emailAddress?.address);
  if(!email||seen.has(email.toLowerCase())||google&&a.resource===true||!google&&!['required','optional'].includes(a.type))throw Error('calendar_event_not_editable');
  seen.add(email.toLowerCase());
  const rawStatus=google?a.responseStatus:a.status?.response;
  out.push({email,optional:google?a.optional===true:a.type==='optional',status:statuses.has(rawStatus)?rawStatus:'none',...(google&&a.self===true?{self:true}:{}),...(google&&a.organizer===true?{organizer:true}:{})});
 }
 return out;
}
// Read current interval from the same revision as the editable event.
// When a provider-specific zone or sub-minute value cannot be represented
// losslessly, omit interval instead of allowing an accidental time change.
function originalZone(value){
 if(value==='Central Europe Standard Time')return 'Europe/Budapest';
 if(typeof value!=='string'||value.length>100)return null;
 try{new Intl.DateTimeFormat('en',{timeZone:value});return value}catch{return null}
}
function wallValue(iso,zone){
 if(typeof iso!=='string'||!/(Z|[+-]\d{2}:\d{2})$/i.test(iso))return null;
 const ms=Date.parse(iso);
 if(!Number.isFinite(ms)||ms%60000!==0)return null;
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:zone,calendar:'gregory',numberingSystem:'latn',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(ms)).map(x=>[x.type,x.value]));
 const date=parts.year+'-'+parts.month+'-'+parts.day,time=parts.hour+':'+parts.minute,options=calendarWallTimeCandidates(date,time,zone);
 const instant=new Date(ms).toISOString();
 if(!options.includes(instant))return null;
 return {date,time,...(options.length>1?{choice:options[0]===instant?'earlier':'later'}:{})};
}
function editableInterval(provider,row){
 try{
  const google=provider==='gmail',allDay=google?typeof row.start?.date==='string':row.isAllDay;
  if(google&&allDay){
   const zone=originalZone(row.start.timeZone??row.end?.timeZone??'Europe/Budapest');
   if(!zone)return null;
   const interval={startDate:row.start.date,endDate:row.end?.date,zone,allDay:true};
   calendarDraftInterval(interval);return interval;
  }
  const startZone=originalZone(google?row.start?.timeZone??'UTC':row.originalStartTimeZone),endZone=originalZone(google?row.end?.timeZone??row.start?.timeZone??'UTC':row.originalEndTimeZone);
  if(!startZone||startZone!==endZone)return null;
  const utc=x=>x?.timeZone==='UTC'&&typeof x.dateTime==='string'?x.dateTime.endsWith('Z')?x.dateTime:x.dateTime+'Z':null;
  const a=wallValue(google?row.start?.dateTime:utc(row.start),startZone),b=wallValue(google?row.end?.dateTime:utc(row.end),startZone);
  if(!a||!b)return null;
  if(!google&&allDay&&(a.time!=='00:00'||b.time!=='00:00'))return null;
  const interval={startDate:a.date,endDate:b.date,zone:startZone,allDay,...(!allDay?{startTime:a.time,endTime:b.time,...(a.choice?{startChoice:a.choice}:{}),...(b.choice?{endChoice:b.choice}:{})}:{})};
  calendarDraftInterval(interval);return interval;
 }catch{return null}
}
function snapshot(provider,row,id){
 const google=provider==='gmail',etag=google?row?.etag:row?.['@odata.etag'];
 if(row?.id!==id||!revision(etag))throw Error('calendar_event_not_editable');
 // Existing project privacy contract and pilot bounds remain intact.
 if(google?(row.status!=='confirmed'||row.eventType&&row.eventType!=='default'||typeof row.organizer?.self!=='boolean'&&row.organizer?.self!==undefined||row.locked===true&&row.organizer?.self===true||['private','confidential'].includes(row.visibility)):
  !['singleInstance','seriesMaster','occurrence','exception'].includes(row.type)||row.isCancelled!==false||typeof row.isOrganizer!=='boolean'||typeof row.isAllDay!=='boolean'||['private','confidential'].includes(row.sensitivity))throw Error('calendar_event_not_editable');
 const organizer=google?row.organizer?.self===true:row.isOrganizer===true;
 const people=currentAttendees(provider,row);
 const self=google?people.filter(a=>a.self===true&&!a.organizer):[];
 const rawResponse=row.responseStatus?.response;
 const canRespond=!organizer&&(google?self.length===1:row.responseRequested!==false&&['accepted','declined','tentativelyAccepted','notResponded','none'].includes(rawResponse));
 if(!organizer&&!canRespond)throw Error('calendar_event_not_editable');
 const master=google?row.recurringEventId:row.seriesMasterId;
 const series=google?Array.isArray(row.recurrence)&&row.recurrence.length>0:row.type==='seriesMaster';
 const occurrence=google?Boolean(master):['occurrence','exception'].includes(row.type);
 if(occurrence&&(!eventId(master)||master===id)||series&&occurrence)throw Error('calendar_event_not_editable');
 const editScope=series?'series':occurrence?'occurrence':'event';
 return {eventId:id,revision:etag,organizer,canRespond,response:organizer?null:google?self[0].status:rawResponse==='tentativelyAccepted'?'tentative':rawResponse,editScope,seriesId:occurrence?master:null,recurrence:series?describeRecurrence(provider,row):null,recurrenceEditable:series&&describeRecurrence(provider,row)!==null,attendees:people,interval:editableInterval(provider,row),title:typeof (google?row.summary:row.subject)==='string'?(google?row.summary:row.subject).slice(0,240):'',location:typeof (google?row.location:row.location?.displayName)==='string'?(google?row.location:row.location.displayName).slice(0,500):'',allDay:google?typeof row.start?.date==='string':row.isAllDay,
  // Do not feed provider HTML into the plain text editor. Untouched body stays intact.
  description:google?(typeof row.description==='string'?row.description.slice(0,12000):''):(row.body?.contentType==='text'&&typeof row.body.content==='string'?row.body.content.slice(0,12000):null),
  descriptionEditable:google?(row.description?.length??0)<=12000:row.isOnlineMeeting!==true&&(!row.body||row.body.contentType==='text'&&(row.body.content?.length??0)<=12000),
  onlineMeeting:google?Boolean(row.conferenceData||row.hangoutLink):row.isOnlineMeeting===true};
}
function mappedAttendees(provider,desired,existing){
 const google=provider==='gmail',old=new Map(existing.map(a=>[a.email.toLowerCase(),a]));
 // Do not remove organizer/self or alter their required/optional state.
 for(const a of existing.filter(x=>x.self||x.organizer)){
  const next=desired.find(x=>x.email.toLowerCase()===a.email.toLowerCase());
  if(!next||next.optional!==a.optional)throw Error('calendar_event_not_editable');
 }
 return desired.map(a=>{
  const previous=old.get(a.email.toLowerCase());
  if(google)return {email:previous?.email??a.email,optional:a.optional,...(previous&&previous.status!=='none'?{responseStatus:previous.status}:{})};
  // Graph attendee status is provider-owned. Only address/type are writable.
  return {emailAddress:{address:previous?.email??a.email},type:a.optional?'optional':'required'};
 });
}
function rejectStatus(res,{mutation=false}={}){
 if(res.status===401||res.status===403)throw Error('calendar_write_consent_required');
 if(res.status===409||res.status===412)throw Error('calendar_event_changed');
 if(res.status===404||res.status===410)throw Error('calendar_event_unavailable');
 if(res.status===429)throw Error('provider_rate_limited');
 throw Error(mutation&&res.status>=500?'calendar_write_outcome_unknown':mutation?'calendar_write_rejected':'calendar_event_unavailable');
}
export function createCalendarEditWriter({account,enabled=false,authorize,beforeWrite=async()=>{},fetcher=globalThis.fetch,now=Date.now,calendarId=undefined}){
 if(!providers.has(account?.provider)||typeof account.key!=='string'||typeof authorize!=='function'||typeof beforeWrite!=='function'||typeof fetcher!=='function')throw Error('invalid_calendar_edit_action');
 return async function run(input,{signal}={}){
  if(!enabled)throw Error('calendar_write_disabled');
  const op=buildCalendarEditAction(account.provider,input);
  if(calendarId!==undefined&&(op.action==='rsvp'||op.attendees?.length))throw Error('calendar_secondary_meeting_unsupported');
  if(signal?.aborted)throw Error('request_aborted');
  const grant=await authorize({requiredScope:op.scope});
  if(grant?.accountKey!==account.key||!grant.scopes?.includes(op.scope)||typeof grant.accessToken!=='string'||!grant.accessToken||!Number.isFinite(grant.expiresAt)||grant.expiresAt<=now()+30000)throw Error('calendar_write_consent_required');
  const google=account.provider==='gmail',base=calendarId===undefined?(google?'https://www.googleapis.com/calendar/v3/calendars/primary/events':'https://graph.microsoft.com/v1.0/me/calendar/events'):calendarCollectionBase(account.provider,calendarId,true);
  const headers={Authorization:'Bearer '+grant.accessToken,Accept:'application/json',...(google?{}:{Prefer:'outlook.timezone="UTC", IdType="ImmutableId"'})};
  const url=op.eventId?base+'/'+encodeURIComponent(op.eventId):base;
  let previous=null;
  if(op.eventId){
   const res=await fetcher(url,{method:'GET',headers,signal,redirect:'error',cache:'no-store'});
   if(!res.ok)rejectStatus(res);
   let row;try{row=await res.json()}catch{throw Error('calendar_event_unavailable')}
   previous=snapshot(account.provider,row,op.eventId);
   if(op.action==='read')return {action:'read',event:previous};
   if(previous.revision!==op.expectedRevision)throw Error('calendar_event_changed');
   if(previous.editScope!==op.editScope)throw Error('calendar_event_not_editable');
   if(op.action==='rsvp'){
    if(previous.organizer||!previous.canRespond)throw Error('calendar_event_not_editable');
    const self=previous.attendees.find(a=>a.self===true&&!a.organizer);
    const target=google?url+'?sendUpdates=all':url+'/'+({accepted:'accept',tentative:'tentativelyAccept',declined:'decline'}[op.response]);
    const body=google?{attendeesOmitted:true,attendees:[{email:self.email,responseStatus:op.response}]}:{sendResponse:true};
    await beforeWrite();if(signal?.aborted)throw Error('request_aborted');
    if(grant.expiresAt<=now()+30000)throw Error('calendar_write_consent_required');
    let response;
    try{response=await fetcher(target,{method:google?'PATCH':'POST',headers:{...headers,'Content-Type':'application/json','If-Match':previous.revision},body:JSON.stringify(body),signal,redirect:'error',cache:'no-store'})}catch{throw Error('calendar_write_outcome_unknown')}
    if(!response.ok)rejectStatus(response,{mutation:true});
    // Graph 202 means the response was accepted for processing, not delivery.
    if(!google&&response.status!==202)throw Error('calendar_write_outcome_unknown');
    if(google){let saved;try{saved=await response.json()}catch{throw Error('calendar_write_outcome_unknown')}if(saved?.id!==op.eventId)throw Error('calendar_write_outcome_unknown')}
    return {action:'rsvp',eventId:op.eventId,accepted:true};
   }
   if(!previous.organizer)throw Error('calendar_event_not_editable');
   if(calendarId!==undefined&&previous.attendees.length)throw Error('calendar_secondary_meeting_unsupported');
   // Do not rewrite an unrepresentable existing rule or silently re-anchor it.
   if(previous.editScope==='series'&&op.body&&own(op.body,'start')&&!own(op,'recurrence'))throw Error('calendar_recurrence_unsupported');
   if(own(op,'recurrence')){if(!previous.recurrenceEditable||op.recurrence===null)throw Error('calendar_recurrence_unsupported');Object.assign(op.body,recurrenceBody(account.provider,op.recurrence,op.recurrenceInterval??previous.interval));}
   if(previous.attendees.length&&!op.notifyGuests)throw Error('calendar_guest_confirmation_required');
   if(op.body&&own(op.body,'start')&&!previous.interval)throw Error('calendar_event_not_editable');
   if(op.body&&own(op.body,google?'description':'body')&&!previous.descriptionEditable)throw Error('calendar_event_not_editable');
   // Online meeting body/attachment details must not be damaged by an
   // unverified edit. Keep online meeting mutation out of this pilot.
   if(previous.onlineMeeting)throw Error('calendar_event_not_editable');
  }
  if(op.attendees)op.body.attendees=mappedAttendees(account.provider,op.attendees,previous?.attendees??[]);
  const method=op.action==='create'?'POST':op.action==='edit'?'PATCH':'DELETE';
  const target=google?url+'?sendUpdates='+(op.notifyGuests?'all':'none')+(method==='DELETE'?'':'&supportsAttachments=true&conferenceDataVersion=1'):url;
  await beforeWrite();if(signal?.aborted)throw Error('request_aborted');
  if(grant.expiresAt<=now()+30000)throw Error('calendar_write_consent_required');
  let res;
  try{res=await fetcher(target,{method,headers:{...headers,...(op.body?{'Content-Type':'application/json'}:{}),...(previous?{'If-Match':previous.revision}:{})},...(op.body?{body:JSON.stringify(op.body)}:{}),signal,redirect:'error',cache:'no-store'})}
  catch{throw Error('calendar_write_outcome_unknown')}
  if(!res.ok)rejectStatus(res,{mutation:true});
  if(op.action==='remove'){
   if(res.status!==204)throw Error('calendar_write_outcome_unknown');
   return {action:op.action,eventId:op.eventId,accepted:true};
  }
  let saved;try{saved=await res.json()}catch{throw Error('calendar_write_outcome_unknown')}
  if(!eventId(saved?.id)||op.eventId&&saved.id!==op.eventId||google&&op.action==='create'&&saved.id!==op.body.id)throw Error('calendar_write_outcome_unknown');
  return {action:op.action,eventId:saved.id,accepted:true};
 };
}

export {snapshot as projectCalendarEditableEvent};
