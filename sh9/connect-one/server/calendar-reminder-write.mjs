// Server-only calendar reminder writer. Disabled by default; no calendar creation,
// event editing beyond reminders, attendee changes, or automatic retries.
import {readProviderReminders,projectCalendarReminders} from '../calendar-reminders.mjs';
export const G_CALENDAR_WRITE_SCOPE='https://www.googleapis.com/auth/calendar.events';
export const MS_CALENDAR_WRITE_SCOPE='calendars.readwrite';
const scopeFor=p=>p==='gmail'?G_CALENDAR_WRITE_SCOPE:MS_CALENDAR_WRITE_SCOPE;
const validId=s=>typeof s==='string'&&s.length>=1&&s.length<=512&&/^[A-Za-z0-9_+=-]+$/.test(s);
const validTime=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(s)&&/(Z|[+-]\d{2}:\d{2})$/i.test(s)&&Number.isFinite(Date.parse(s));
const fieldsOnly=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>keys.includes(k));
export function buildCalendarReminderAction(provider,input){
 if(!['gmail','outlook','m365'].includes(provider)||!fieldsOnly(input,['eventId','eventStart','confirmed','mode','items','expected'])||!validId(input.eventId)||!validTime(input.eventStart))throw Error('invalid_calendar_reminder_action');
 if(input.confirmed!==true)throw Error('calendar_reminder_confirmation_required');
 if(!fieldsOnly(input.expected,['source','items'])||!Array.isArray(input.expected.items)||input.expected.items.some(x=>!fieldsOnly(x,['method','minutes'])))throw Error('invalid_calendar_reminder_action');
 const expected=projectCalendarReminders(input.expected);
 if(!expected||!Array.isArray(input.items)||!['default','custom'].includes(input.mode)||input.items.some(x=>!fieldsOnly(x,['method','minutes'])))throw Error('invalid_calendar_reminder_action');
 let body;
 if(provider==='gmail'){
  if(!['default','custom'].includes(expected.source)||expected.items.some(x=>!['popup','email'].includes(x.method)||x.minutes>40320)||input.items.length>5||input.items.some(x=>!['popup','email'].includes(x.method)||!Number.isInteger(x.minutes)||x.minutes<0||x.minutes>40320)||input.mode==='default'&&input.items.length)throw Error('invalid_calendar_reminder_action');
  if(new Set(input.items.map(x=>x.method+':'+x.minutes)).size!==input.items.length)throw Error('invalid_calendar_reminder_action');
  body={reminders:{useDefault:input.mode==='default',overrides:input.items.map(x=>({method:x.method,minutes:x.minutes}))}};
 }else{
  if(expected.source!=='provider'||expected.items.length>1||expected.items.some(x=>x.method!=='notification')||input.mode!=='custom'||input.items.length>1||input.items.some(x=>x.method!=='notification'||!Number.isInteger(x.minutes)||x.minutes<0||x.minutes>2147483647))throw Error('invalid_calendar_reminder_action');
  body=input.items.length?{isReminderOn:true,reminderMinutesBeforeStart:input.items[0].minutes}:{isReminderOn:false};
 }
 return {eventId:input.eventId,eventStart:new Date(input.eventStart).toISOString(),expected,scope:scopeFor(provider),body};
}
export function createCalendarReminderWriter({account,enabled=false,authorize,beforeWrite=async()=>{},fetcher=globalThis.fetch,now=Date.now}){
 return async function write(input,{signal}={}){
  if(!enabled)throw Error('calendar_write_disabled');
  const op=buildCalendarReminderAction(account.provider,input);
  if(signal?.aborted)throw Error('request_aborted');
  const grant=await authorize({requiredScope:op.scope});
  if(grant?.accountKey!==account.key||!grant.scopes?.includes(op.scope)||typeof grant.accessToken!=='string'||!grant.accessToken||!Number.isFinite(grant.expiresAt)||grant.expiresAt<=now()+30000)throw Error('calendar_write_consent_required');
  const google=account.provider==='gmail';
  const base=(google?'https://www.googleapis.com/calendar/v3/calendars/primary/events/':'https://graph.microsoft.com/v1.0/me/calendar/events/')+encodeURIComponent(op.eventId);
  const headers={Authorization:'Bearer '+grant.accessToken,Accept:'application/json',...(google?{}:{Prefer:'outlook.timezone="UTC", IdType="ImmutableId"'})};
  const get=await fetcher(base,{method:'GET',headers,signal,redirect:'error',cache:'no-store'});
  if(!get.ok)throw Error('calendar_event_unavailable');
  const row=await get.json();
  // First pilot intentionally excludes meetings, series, exceptions, all-day and masked events.
  if(row?.id!==op.eventId||row.attendeesOmitted===true||(row.attendees!==undefined&&!Array.isArray(row.attendees))||row.attendees?.length||google&&(row.status!=='confirmed'||row.eventType&&row.eventType!=='default'||row.recurringEventId||row.recurrence?.length||row.locked||row.organizer?.self!==true||['private','confidential'].includes(row.visibility))||!google&&(row.type!=='singleInstance'||row.isCancelled!==false||row.isAllDay!==false||row.isOrganizer!==true||!Array.isArray(row.attendees)||row.isOnlineMeeting===true||['private','confidential'].includes(row.sensitivity)))throw Error('calendar_event_not_editable');
  const rawStart=google?row.start?.dateTime:row.start?.timeZone==='UTC'&&typeof row.start.dateTime==='string'?(row.start.dateTime.endsWith('Z')?row.start.dateTime:row.start.dateTime+'Z'):null;
  if(!validTime(rawStart)||new Date(rawStart).toISOString()!==op.eventStart||Date.parse(rawStart)<=now())throw Error('calendar_event_changed');
  // Google inherited default values are calendar-level; compare the default mode,
  // not a fabricated array from the individual event GET.
  const current=google&&row.reminders?.useDefault===true?{source:'default',items:[]}:readProviderReminders(account.provider,row);
  if(!current||current.source!==op.expected.source||current.source!=='default'&&JSON.stringify(current.items)!==JSON.stringify(op.expected.items))throw Error('calendar_event_changed');
  const etag=google?row.etag:row['@odata.etag'];
  if(typeof etag!=='string'||!etag||etag.length>512||/[\r\n]/.test(etag))throw Error('calendar_event_not_editable');
  await beforeWrite();if(signal?.aborted)throw Error('request_aborted');
  let result;
  try{result=await fetcher(google?base+'?sendUpdates=none':base,{method:'PATCH',headers:{...headers,'Content-Type':'application/json','If-Match':etag},body:JSON.stringify(op.body),signal,redirect:'error',cache:'no-store'})}
  catch{throw Error('calendar_write_outcome_unknown')}
  if(result.status===412)throw Error('calendar_event_changed');
  if(result.status===401||result.status===403)throw Error('calendar_write_consent_required');
  if(!result.ok)throw Error(result.status>=500?'calendar_write_outcome_unknown':'calendar_write_rejected');
  // Do not assume a successful transport response means the provider stored the exact reminders.
  let saved;try{saved=await result.json()}catch{throw Error('calendar_write_outcome_unknown')}
  if(saved?.id!==op.eventId)throw Error('calendar_write_outcome_unknown');
  const actual=google&&saved.reminders?.useDefault===true?{source:'default',items:[]}:readProviderReminders(account.provider,saved);
  const desired=google?op.body.reminders.useDefault?{source:'default',items:[]}:projectCalendarReminders({source:'custom',items:op.body.reminders.overrides}):{source:'provider',items:op.body.isReminderOn?[{method:'notification',minutes:op.body.reminderMinutesBeforeStart}]:[]};
  if(!actual||JSON.stringify(actual)!==JSON.stringify(desired))throw Error('calendar_write_outcome_unknown');
  return {eventId:op.eventId,accepted:true};
 };
}
