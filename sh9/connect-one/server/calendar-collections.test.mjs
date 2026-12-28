import {test} from 'node:test';
import assert from 'node:assert/strict';
import {calendarCollectionBase,validCalendarCollectionId} from '../calendar-collection-id.mjs';
import {createCalendarCollections,requireCalendarCollection} from './calendar-collections.mjs';
import {createReadAdapter} from '../provider-read.mjs';
import {createAccountTransport} from '../account-transport.mjs';
import {accountKey} from '../account-model.mjs';
import {createCalendarEditWriter} from './calendar-edit-write.mjs';
import {G_CALENDAR_WRITE_SCOPE} from './calendar-reminder-write.mjs';
const id='owned@example.com',key=accountKey('z','gmail','fixture'),account={provider:'gmail',profile:'z',id:'fixture',key};
const now=Date.now(),grant={accountKey:key,accessToken:'fixture',expiresAt:now+60000,scopes:[G_CALENDAR_WRITE_SCOPE]};
test('directory only authorized secondary calendars, read-only sharing and bounded pages',async()=>{
 const read=createCalendarCollections({account,now:()=>now,authorize:async()=>grant,fetcher:async()=>new Response(JSON.stringify({items:[{id:'p@example.com',summary:'Primary',primary:true,accessRole:'owner'},{id,summary:'Personal',accessRole:'owner'},{id:'shared@example.com',summary:'Shared',accessRole:'writer'},{id:'busy@example.com',summary:'Busy',accessRole:'freeBusyReader'}],nextPageToken:'next'}))});
 const d=await read();assert.equal(d.complete,false);assert.equal(d.rows.length,2);assert.equal(requireCalendarCollection(d,id,{write:true}).name,'Personal');
 assert.throws(()=>requireCalendarCollection(d,'shared@example.com',{write:true}),/calendar_collection_unavailable/);
 assert.throws(()=>requireCalendarCollection(d,'unknown@example.com'),/calendar_collection_unavailable/);
});
test('calendar transport confined to selected collection, no arbitrary route',async()=>{
 const calls=[],getJson=createAccountTransport({account,calendarId:id,authorize:async()=>grant,now:()=>now,fetcher:async url=>{calls.push(url);return new Response(JSON.stringify({items:[{id:'evt',summary:'Fixture',start:{date:'2027-01-02'},end:{date:'2027-01-03'}}]}))}});
 const result=await createReadAdapter({provider:'gmail',calendarId:id,getJson,includeAllDay:true}).calendar({start:'2027-01-01T00:00:00Z',end:'2027-01-31T00:00:00Z'});
 assert.equal(result.rows[0].startDate,'2027-01-02');assert.ok(calls[0].startsWith(calendarCollectionBase('gmail',id)+'?'));
 await assert.rejects(getJson(calendarCollectionBase('gmail','other@example.com')+'?x=1'),/unsafe_provider_url/);
 assert.equal(validCalendarCollectionId('gmail','../other'),false);
});
test('secondary create routes to selected calendar, rejects meetings before mutation',async()=>{
 const calls=[],writer=createCalendarEditWriter({account,calendarId:id,enabled:true,authorize:async()=>grant,now:()=>now,fetcher:async(url,init)=>{calls.push(url);return new Response(JSON.stringify({id:JSON.parse(init.body).id}),{status:200})}});
 const op={action:'create',confirmed:true,notifyGuests:false,requestId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',fields:{title:'Fixture',interval:{startDate:'2027-01-02',endDate:'2027-01-03',zone:'Europe/Budapest',allDay:true}}};
 assert.equal((await writer(op)).accepted,true);assert.ok(calls[0].startsWith(calendarCollectionBase('gmail',id,true)+'?'));
 await assert.rejects(writer({...op,notifyGuests:true,fields:{...op.fields,attendees:[{email:'person@example.com',optional:false}]}}),/calendar_secondary_meeting_unsupported/);assert.equal(calls.length,1);
});
