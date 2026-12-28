import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildCalendarEditAction,createCalendarEditWriter} from './calendar-edit-write.mjs';
const now=Date.parse('2026-12-28T12:00:00Z'),requestId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',id='event_fixture';
const interval={startDate:'2026-12-29',startTime:'14:00',endDate:'2026-12-29',endTime:'15:00',zone:'Europe/Budapest',allDay:false};
const create={action:'create',confirmed:true,notifyGuests:true,requestId,fields:{title:'Fixture',interval,attendees:[{email:'one@example.com',optional:false}]}};
const edit={action:'edit',confirmed:true,notifyGuests:true,eventId:id,expectedRevision:'"v1"',scope:'event',fields:{title:'New title'}};
const remove={action:'remove',confirmed:true,notifyGuests:true,eventId:id,expectedRevision:'"v1"',scope:'event'};
function fixture(provider='gmail',{patch={},scope=true,status,network=false,revoke=false}={}){
 const account={key:'fixture-account',provider},calls=[];
 const row=provider==='gmail'?{id,etag:'"v1"',status:'confirmed',eventType:'default',organizer:{self:true},summary:'Fixture',start:{dateTime:'2026-12-29T13:00:00Z'},attendees:[{email:'one@example.com',responseStatus:'accepted'}]}:{id,'@odata.etag':'"v1"',type:'singleInstance',isCancelled:false,isAllDay:false,isOrganizer:true,sensitivity:'normal',subject:'Fixture',attendees:[{emailAddress:{address:'one@example.com'},type:'required',status:{response:'accepted'}}]};
 const options={account,now:()=>now,authorize:async({requiredScope})=>({accountKey:account.key,accessToken:'fixture-secret',expiresAt:now+120000,scopes:scope?[requiredScope]:[]}),beforeWrite:async()=>{if(revoke)throw Error('unauthorized_profile')},fetcher:async(url,o)=>{
  calls.push({url,...o});
  if(o.method==='GET')return new Response(JSON.stringify({...row,...patch}));
  if(network)throw Error('transport');
  if(status)return new Response(null,{status});
  if(o.method==='DELETE')return new Response(null,{status:204});
  return new Response(JSON.stringify({id:o.method==='POST'?(provider==='gmail'?JSON.parse(o.body).id:'new_graph_id'):id}),{status:o.method==='POST'?201:200});
 }};
 return {calls,options,run:createCalendarEditWriter({...options,enabled:true})};
}
test('create projection supports Google and Graph invitations and exact timed interval',()=>{
 const g=buildCalendarEditAction('gmail',create);
 assert.deepEqual(g.body.start,{dateTime:'2026-12-29T13:00:00.000Z',timeZone:'Europe/Budapest'});
 assert.equal(g.body.id,requestId.replace(/-/g,''));
 assert.equal(buildCalendarEditAction('m365',create).body.transactionId,requestId);
 assert.deepEqual(buildCalendarEditAction('outlook',create).body.start,{dateTime:'2026-12-29T14:00:00',timeZone:'Europe/Budapest'});
 for(const x of [{...create,confirmed:false},{...create,notifyGuests:false},{...create,fields:{...create.fields,attendees:[{email:'a@example.com\nBcc: b@example.com',optional:false}]}},{...create,fields:{...create.fields,arbitrary:true}},{...edit,scope:'future'},{...remove,eventId:'../other'}])assert.throws(()=>buildCalendarEditAction('gmail',x));
});
test('all-day uses exclusive end and DST ambiguity fails closed for Graph',()=>{
 const allDay={startDate:'2026-12-29',endDate:'2026-12-30',zone:'Europe/Budapest',allDay:true};
 assert.deepEqual(buildCalendarEditAction('gmail',{...create,fields:{title:'X',interval:allDay}}).body.end,{date:'2026-12-30'});
 assert.deepEqual(buildCalendarEditAction('m365',{...create,fields:{title:'X',interval:allDay}}).body.start,{dateTime:'2026-12-29T00:00:00',timeZone:'Europe/Budapest'});
 const repeated={...interval,startDate:'2026-10-25',endDate:'2026-10-25',startTime:'02:30',startChoice:'later',endTime:'04:00'};
 assert.throws(()=>buildCalendarEditAction('outlook',{...create,fields:{title:'X',interval:repeated}}),/calendar_provider_time_ambiguous/);
});
test('disabled and wrong scope make no provider calls',async()=>{
 const f=fixture();await assert.rejects(createCalendarEditWriter(f.options)(create),/calendar_write_disabled/);assert.equal(f.calls.length,0);
 const g=fixture('gmail',{scope:false});await assert.rejects(g.run(create),/calendar_write_consent_required/);assert.equal(g.calls.length,0);
});
test('each provider creates invites, updates with revision, and removes with confirmation',async()=>{
 for(const provider of ['gmail','outlook','m365']){
  const f=fixture(provider);
  assert.equal((await f.run(create)).accepted,true);
  const post=f.calls[0];assert.equal(post.method,'POST');assert.equal(JSON.parse(post.body).attendees.length,1);
  if(provider==='gmail')assert.match(post.url,/sendUpdates=all/);
  const read=await f.run({action:'read',eventId:id});assert.equal(read.event.attendees[0].status,'accepted');assert.ok(!JSON.stringify(read).includes('fixture-secret'));
  assert.equal((await f.run(edit)).accepted,true);assert.equal(f.calls.at(-1).method,'PATCH');assert.equal(f.calls.at(-1).headers['If-Match'],'"v1"');
  assert.equal((await f.run(remove)).accepted,true);assert.equal(f.calls.at(-1).method,'DELETE');assert.equal(f.calls.at(-1).body,undefined);
 }
});
test('attendee updates preserve Google response for existing recipients',async()=>{
 const f=fixture();await f.run({...edit,fields:{attendees:[{email:'one@example.com',optional:true},{email:'two@example.com',optional:false}]}});
 assert.deepEqual(JSON.parse(f.calls.at(-1).body).attendees,[{email:'one@example.com',optional:true,responseStatus:'accepted'},{email:'two@example.com',optional:false}]);
});
test('wrong revision, recurrence, private and guest changes blocked before write',async()=>{
 for(const [provider,patch] of [['gmail',{etag:'"v2"'}],['gmail',{recurringEventId:'series'}],['gmail',{visibility:'private'}],['gmail',{organizer:{self:false}}],['gmail',{conferenceData:{}}],['outlook',{type:'seriesMaster'}],['m365',{isOrganizer:false}]]){
  const f=fixture(provider,{patch});await assert.rejects(f.run(remove),/calendar_event_(changed|not_editable)/);assert.equal(f.calls.length,1);
 }
 const f=fixture();await assert.rejects(f.run({...remove,notifyGuests:false}),/calendar_guest_confirmation_required/);assert.equal(f.calls.length,1);
 const g=fixture('gmail',{revoke:true});await assert.rejects(g.run(edit),/unauthorized_profile/);assert.equal(g.calls.length,1);
});
test('conflicts and unknown outcomes never retry writes',async()=>{
 const f=fixture('gmail',{status:412});await assert.rejects(f.run(edit),/calendar_event_changed/);assert.equal(f.calls.length,2);
 const g=fixture('outlook',{network:true});await assert.rejects(g.run(create),/calendar_write_outcome_unknown/);assert.equal(g.calls.length,1);
});

test('editable time uses fresh provider revision, preserving zone and all-day bounds',async()=>{
 const g=fixture('gmail',{patch:{start:{dateTime:'2026-12-29T13:00:00Z',timeZone:'Europe/Budapest'},end:{dateTime:'2026-12-29T14:00:00Z',timeZone:'Europe/Budapest'}}});
 assert.deepEqual((await g.run({action:'read',eventId:id})).event.interval,interval);
 const m=fixture('outlook',{patch:{originalStartTimeZone:'Central Europe Standard Time',originalEndTimeZone:'Central Europe Standard Time',start:{dateTime:'2026-12-29T13:00:00.0000000',timeZone:'UTC'},end:{dateTime:'2026-12-29T14:00:00.0000000',timeZone:'UTC'}}});
 assert.deepEqual((await m.run({action:'read',eventId:id})).event.interval,interval);
 const day=fixture('gmail',{patch:{start:{date:'2026-12-29'},end:{date:'2026-12-30'}}});
 assert.equal((await day.run({action:'read',eventId:id})).event.interval.allDay,true);
 const unknown=fixture('outlook');
 assert.equal((await unknown.run({action:'read',eventId:id})).event.interval,null);
 await assert.rejects(unknown.run({...edit,fields:{interval}}),/calendar_event_not_editable/);
});

test('provider-native recurrence create and explicit occurrence/series scope',async()=>{
 for(const provider of ['gmail','outlook','m365']){
  const f=fixture(provider);
  const a={...create,fields:{...create.fields,recurrence:{frequency:'weekly',interval:1,count:8}}};
  await f.run(a);const body=JSON.parse(f.calls[0].body);
  if(provider==='gmail')assert.deepEqual(body.recurrence,['RRULE:FREQ=WEEKLY;INTERVAL=1;COUNT=8']);
  else{assert.equal(body.recurrence.pattern.type,'weekly');assert.deepEqual(body.recurrence.pattern.daysOfWeek,['tuesday']);assert.equal(body.recurrence.range.numberOfOccurrences,8)}
  const occurrence=fixture(provider,{patch:provider==='gmail'?{recurringEventId:'master_fixture'}:{type:'occurrence',seriesMasterId:'master_fixture'}});
  const read=await occurrence.run({action:'read',eventId:id});assert.equal(read.event.editScope,'occurrence');assert.equal(read.event.seriesId,'master_fixture');
  await assert.rejects(occurrence.run(remove),/calendar_event_not_editable/);
  assert.equal((await occurrence.run({...remove,scope:'occurrence'})).accepted,true);
  const series=fixture(provider,{patch:provider==='gmail'?{recurrence:['RRULE:FREQ=DAILY;COUNT=8']}:{type:'seriesMaster',recurrence:{pattern:{type:'daily',interval:1},range:{type:'numbered',startDate:'2026-12-29',numberOfOccurrences:8}}}});
  assert.equal((await series.run({action:'read',eventId:id})).event.editScope,'series');
  await assert.rejects(series.run({...remove,scope:'occurrence'}),/calendar_event_not_editable/);
  assert.equal((await series.run({...remove,scope:'series'})).accepted,true);
 }
});
test('recurrence rejects unknown rules, future split and ambiguous monthly dates',()=>{
 assert.throws(()=>buildCalendarEditAction('gmail',{...edit,scope:'future'}),/invalid_calendar_edit_action/);
 assert.throws(()=>buildCalendarEditAction('gmail',{...create,fields:{...create.fields,recurrence:{frequency:'weekly',interval:1,count:0}}}),/invalid_calendar_recurrence/);
 assert.throws(()=>buildCalendarEditAction('outlook',{...create,fields:{...create.fields,interval:{...interval,startDate:'2026-12-31',endDate:'2026-12-31'},recurrence:{frequency:'monthly',interval:1,count:null}}}),/calendar_recurrence_unsupported/);
});

test('guest RSVP uses provider own identity and native response operation only',async()=>{
 const input={action:'rsvp',eventId:id,expectedRevision:'"v1"',scope:'event',response:'tentative',confirmed:true};
 const google=fixture('gmail',{patch:{organizer:{self:false},attendees:[{email:'me@example.com',self:true,responseStatus:'needsAction'},{email:'other@example.com',responseStatus:'accepted'}]}});
 const guest=await google.run({action:'read',eventId:id});assert.equal(guest.event.organizer,false);assert.equal(guest.event.canRespond,true);
 await assert.rejects(google.run(edit),/calendar_event_not_editable/);
 assert.equal((await google.run(input)).accepted,true);
 assert.deepEqual(JSON.parse(google.calls.at(-1).body),{attendeesOmitted:true,attendees:[{email:'me@example.com',responseStatus:'tentative'}]});
 for(const provider of ['outlook','m365']){
  const f=fixture(provider,{patch:{isOrganizer:false,responseRequested:true,responseStatus:{response:'notResponded'}}});
  const options={...f.options,fetcher:async(url,o)=>o.method==='POST'?(f.calls.push({url,...o}),new Response(null,{status:202})):f.options.fetcher(url,o)};
  const run=createCalendarEditWriter({...options,enabled:true});
  assert.equal((await run(input)).accepted,true);
  assert.match(f.calls.at(-1).url,/\/tentativelyAccept$/);assert.deepEqual(JSON.parse(f.calls.at(-1).body),{sendResponse:true});
 }
 const organizer=fixture();await assert.rejects(organizer.run(input),/calendar_event_not_editable/);
 assert.throws(()=>buildCalendarEditAction('gmail',{...input,recipient:'other@example.com'}),/invalid_calendar_edit_action/);
});
