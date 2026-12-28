// Read-only, bounded recent invitation history. No event content or identifiers
// returned, no local/DB persistence, no contacts scope, no invitations sent.
import {recipientAddress} from '../recipient-intelligence.mjs';
import {G_CALENDAR_WRITE_SCOPE,MS_CALENDAR_WRITE_SCOPE} from './calendar-reminder-write.mjs';
const DAY=86400000,WINDOW=90*DAY,MAX=250;
const providers=new Set(['gmail','outlook','m365']);
const scopeFor=p=>p==='gmail'?G_CALENDAR_WRITE_SCOPE:MS_CALENDAR_WRITE_SCOPE;
const name=v=>typeof v==='string'&&!/[\x00-\x1f\x7f]/.test(v)?v.trim().slice(0,120):'';
function instant(v){
 if(typeof v!=='string'||!/(Z|[+-]\d{2}:\d{2})$/i.test(v))return NaN;
 return Date.parse(v);
}
function graphInstant(x){return x?.timeZone==='UTC'&&typeof x.dateTime==='string'?instant(x.dateTime.endsWith('Z')?x.dateTime:x.dateTime+'Z'):NaN}
function collect(provider,events,now){
 const google=provider==='gmail',rows=new Map(),groups=new Map(),seen=new Set();
 for(const event of events.slice(0,MAX)){
  if(typeof event?.id!=='string'||!event.id||seen.has(event.id))continue;
  seen.add(event.id);
  if(google?(event.organizer?.self!==true||event.status!=='confirmed'||event.attendeesOmitted===true||event.eventType&&event.eventType!=='default'||!['default','public',undefined].includes(event.visibility)):
   (event.isOrganizer!==true||event.isCancelled!==false||event.sensitivity!=='normal'))continue;
  // Only past timed events, not future planned recipients or ambiguous all-day dates.
  const at=google?instant(event.end?.dateTime):graphInstant(event.end);
  if(!Number.isFinite(at)||at<now-WINDOW||at>now||!Array.isArray(event.attendees)||event.attendees.length>50)continue;
  const members=new Map();
  for(const a of event.attendees){
   if(google?(a?.self===true||a?.organizer===true||a?.resource===true):!['required','optional'].includes(a?.type))continue;
   const email=recipientAddress(google?a?.email:a?.emailAddress?.address);
   if(!email)continue;
   const k=email.toLowerCase(),display=name(google?a?.displayName:a?.emailAddress?.name);
   if(!members.has(k))members.set(k,{email,name:display});
  }
  for(const [k,member] of members){
   const old=rows.get(k);
   rows.set(k,{email:old?.email??member.email,name:at>=(old?.lastUsedAt??0)&&member.name?member.name:old?.name||member.name,lastUsedAt:Math.max(at,old?.lastUsedAt??0),count:(old?.count??0)+1});
  }
  if(members.size>=2){
   const k=[...members.keys()].sort().join(';'),old=groups.get(k);
   groups.set(k,{members:at>=(old?.lastUsedAt??0)?[...members.values()]:old.members,lastUsedAt:Math.max(at,old?.lastUsedAt??0),count:(old?.count??0)+1});
  }
 }
 const rank=(a,b)=>b.lastUsedAt-a.lastUsedAt||b.count-a.count;
 return {rows:[...rows.values()].sort(rank).slice(0,150),groups:[...groups.values()].sort(rank).slice(0,15)};
}
export function projectRecipientHistory(value){
 if(!value||typeof value.complete!=='boolean'||!Array.isArray(value.rows)||value.rows.length>150||!Array.isArray(value.groups)||value.groups.length>15)throw Error('invalid_recipient_history');
 const member=x=>{
  const email=recipientAddress(x?.email);
  if(!email||typeof x.name!=='string'||x.name.length>120||name(x.name)!==x.name)throw Error('invalid_recipient_history');
  return {email,name:x.name};
 };
 const usage=x=>{
  if(!Number.isSafeInteger(x?.lastUsedAt)||x.lastUsedAt<=0||!Number.isSafeInteger(x.count)||x.count<1||x.count>MAX)throw Error('invalid_recipient_history');
  return {lastUsedAt:x.lastUsedAt,count:x.count};
 };
 return {complete:value.complete,rows:value.rows.map(x=>({...member(x),...usage(x)})),groups:value.groups.map(g=>{
  if(!Array.isArray(g.members)||g.members.length<2||g.members.length>50)throw Error('invalid_recipient_history');
  const members=g.members.map(member);
  if(new Set(members.map(x=>x.email.toLowerCase())).size!==members.length)throw Error('invalid_recipient_history');
  return {members,...usage(g)};
 })};
}
export function createCalendarRecipientHistory({account,enabled=false,authorize,fetcher=globalThis.fetch,now=Date.now}){
 if(!providers.has(account?.provider)||typeof account.key!=='string'||typeof authorize!=='function'||typeof fetcher!=='function')throw Error('invalid_recipient_history');
 return async function read({signal}={}){
  if(!enabled)throw Error('calendar_write_disabled');
  const requiredScope=scopeFor(account.provider),grant=await authorize({requiredScope});
  if(grant?.accountKey!==account.key||!grant.scopes?.includes(requiredScope)||typeof grant.accessToken!=='string'||!grant.accessToken||!Number.isFinite(grant.expiresAt)||grant.expiresAt<=now()+30000)throw Error('calendar_write_consent_required');
  if(signal?.aborted)throw Error('request_aborted');
  const end=now(),start=new Date(end-WINDOW).toISOString(),stop=new Date(end).toISOString(),google=account.provider==='gmail';
  const url=new URL(google?'https://www.googleapis.com/calendar/v3/calendars/primary/events':'https://graph.microsoft.com/v1.0/me/calendarView');
  const params=google?{timeMin:start,timeMax:stop,singleEvents:'true',showDeleted:'false',maxResults:String(MAX),fields:'nextPageToken,items(id,status,visibility,eventType,organizer(self),attendeesOmitted,end(dateTime),attendees(email,displayName,self,organizer,resource))'}:{startDateTime:start,endDateTime:stop,'$top':String(MAX),'$select':'id,end,isOrganizer,isCancelled,sensitivity,attendees'};
  for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
  let response;try{response=await fetcher(url.href,{method:'GET',headers:{Authorization:'Bearer '+grant.accessToken,Accept:'application/json',...(google?{}:{Prefer:'outlook.timezone="UTC", IdType="ImmutableId"'})},signal,redirect:'error',cache:'no-store'})}catch{throw Error('recipient_history_unavailable')}
  if(!response.ok)throw Error(response.status===401||response.status===403?'calendar_write_consent_required':response.status===429?'provider_rate_limited':'recipient_history_unavailable');
  let value;try{value=await response.json()}catch{throw Error('recipient_history_unavailable')}
  const events=google?value?.items:value?.value;
  if(!Array.isArray(events))throw Error('recipient_history_unavailable');
  // Do not follow provider next links in this bounded initial history lookup.
  // Never claim exhaustive history if the provider paginated the results.
  const result=collect(account.provider,events,end);
  return projectRecipientHistory({...result,complete:events.length<=MAX&&!(google?value.nextPageToken:value['@odata.nextLink'])});
 };
}
