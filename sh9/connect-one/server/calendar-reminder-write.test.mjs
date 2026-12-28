import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildCalendarReminderAction,createCalendarReminderWriter,G_CALENDAR_WRITE_SCOPE,MS_CALENDAR_WRITE_SCOPE} from './calendar-reminder-write.mjs';
const now=Date.parse('2026-12-28T08:00:00Z'),start='2026-12-30T11:00:00Z',eventId='event_fixture';
const googleInput={eventId,eventStart:start,confirmed:true,mode:'custom',items:[{method:'popup',minutes:15},{method:'email',minutes:60}],expected:{source:'custom',items:[{method:'popup',minutes:30}]}};
const msInput={eventId,eventStart:start,confirmed:true,mode:'custom',items:[{method:'notification',minutes:30}],expected:{source:'provider',items:[]}};
test('provider-specific validation, exact fields, explicit confirmation',()=>{
 assert.equal(buildCalendarReminderAction('gmail',googleInput).scope,G_CALENDAR_WRITE_SCOPE);
 assert.deepEqual(buildCalendarReminderAction('outlook',msInput).body,{isReminderOn:true,reminderMinutesBeforeStart:30});
 assert.equal(buildCalendarReminderAction('m365',msInput).scope,MS_CALENDAR_WRITE_SCOPE);
 assert.deepEqual(buildCalendarReminderAction('outlook',{...msInput,items:[]}).body,{isReminderOn:false});
 assert.throws(()=>buildCalendarReminderAction('gmail',{...googleInput,confirmed:false}),/calendar_reminder_confirmation_required/);
 for(const patch of [{eventId:'../x'},{items:Array.from({length:6},(_,i)=>({method:'popup',minutes:i}))},{items:[{method:'popup',minutes:40321}]},{items:[{method:'popup',minutes:1,title:'bad'}]},{title:'bad'},{items:[{method:'popup',minutes:1},{method:'popup',minutes:1}]}])assert.throws(()=>buildCalendarReminderAction('gmail',{...googleInput,...patch}),/invalid_calendar_reminder_action/);
 assert.throws(()=>buildCalendarReminderAction('outlook',{...msInput,items:[...msInput.items,{method:'notification',minutes:60}]}),/invalid_calendar_reminder_action/);
});
function fixture(provider='gmail',{patch={},scope=true,status=200,fail=false}={}){
 const account={key:'account-fixture',provider},calls=[];
 const row=provider==='gmail'?{id:eventId,status:'confirmed',eventType:'default',organizer:{self:true},etag:'"v1"',start:{dateTime:start},reminders:{useDefault:false,overrides:googleInput.expected.items}}:{id:eventId,type:'singleInstance',isCancelled:false,isAllDay:false,isOrganizer:true,attendees:[],isReminderOn:false,reminderMinutesBeforeStart:15,'@odata.etag':'W/"v1"',start:{dateTime:'2026-12-30T11:00:00',timeZone:'UTC'}};
 const options={account,now:()=>now,authorize:async({requiredScope})=>({accountKey:account.key,accessToken:'fixture',expiresAt:now+120000,scopes:scope?[requiredScope]:[]}),fetcher:async(url,o)=>{
  calls.push({url,method:o.method,headers:o.headers,body:o.body,redirect:o.redirect});
  if(o.method==='GET')return new Response(JSON.stringify({...row,...patch}));
  if(fail)throw Error('network');
  if(status!==200)return new Response(null,{status});
  return new Response(JSON.stringify({...row,...JSON.parse(o.body)}));
 }};
 return {calls,options,writer:createCalendarReminderWriter({...options,enabled:true})};
}
test('default disabled and missing scope deny before any provider request',async()=>{
 const f=fixture();await assert.rejects(createCalendarReminderWriter(f.options)(googleInput),/calendar_write_disabled/);assert.equal(f.calls.length,0);
 const g=fixture('gmail',{scope:false});await assert.rejects(g.writer(googleInput),/calendar_write_consent_required/);assert.equal(g.calls.length,0);
});
test('Google writes only reminders with ETag, explicit endpoint, no retry',async()=>{
 const f=fixture();assert.deepEqual(await f.writer(googleInput),{eventId,accepted:true});
 assert.equal(f.calls.length,2);assert.equal(f.calls[1].method,'PATCH');assert.equal(f.calls[1].headers['If-Match'],'"v1"');
 assert.match(f.calls[1].url,/calendars\/primary\/events\/event_fixture\?sendUpdates=none$/);
 assert.deepEqual(JSON.parse(f.calls[1].body),{reminders:{useDefault:false,overrides:googleInput.items}});
 const g=fixture('gmail',{fail:true});await assert.rejects(g.writer(googleInput),/calendar_write_outcome_unknown/);assert.equal(g.calls.length,2);
});
test('Outlook patch only notification fields; changed or shared events denied',async()=>{
 const f=fixture('outlook');assert.equal((await f.writer(msInput)).accepted,true);
 assert.deepEqual(JSON.parse(f.calls[1].body),{isReminderOn:true,reminderMinutesBeforeStart:30});
 for(const patch of [{attendees:[{}]},{type:'seriesMaster'},{sensitivity:'private'},{isReminderOn:true,reminderMinutesBeforeStart:10}]){
  const g=fixture('outlook',{patch});await assert.rejects(g.writer(msInput),/calendar_event_(not_editable|changed)/);assert.equal(g.calls.length,1);
 }
 const conflict=fixture('outlook',{status:412});await assert.rejects(conflict.writer(msInput),/calendar_event_changed/);assert.equal(conflict.calls.length,2);
});
