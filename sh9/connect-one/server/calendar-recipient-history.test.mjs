import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCalendarRecipientHistory,projectRecipientHistory} from './calendar-recipient-history.mjs';
const now=Date.parse('2026-12-28T12:00:00Z');
const end='2026-12-26T14:00:00Z',old='2026-12-01T14:00:00Z';
const member=(email,displayName)=>({email,displayName});
const g={id:'fixture',status:'confirmed',organizer:{self:true},eventType:'default',end:{dateTime:end},attendees:[member('one@example.com','Ágnes'),member('two@example.com','Béla'),{email:'self@example.com',self:true},{email:'resource@example.com',resource:true}]};
function fixture(provider='gmail',{value,scope=true}={}){
 const account={key:'fixture-account',provider},calls=[];
 const options={account,now:()=>now,authorize:async({requiredScope})=>({accountKey:account.key,accessToken:'secret',expiresAt:now+120000,scopes:scope?[requiredScope]:[]}),fetcher:async(url,o)=>{calls.push({url,...o});return new Response(JSON.stringify(value??{items:[g]}))}};
 return {calls,options,run:createCalendarRecipientHistory({...options,enabled:true})};
}
test('real recent Google invitation metadata only: skip private/guest/future and dedup',async()=>{
 const f=fixture('gmail',{value:{items:[g,{...g,id:'older',end:{dateTime:old}},{...g,id:'private',visibility:'private',attendees:[member('private@example.com','Secret')]},{...g,id:'guest',organizer:{self:false}},{...g,id:'future',end:{dateTime:'2026-12-30T00:00:00Z'}},g,{...g,id:'omitted',attendeesOmitted:true}],nextPageToken:'opaque'}});
 const r=await f.run();
 assert.equal(r.complete,false);assert.equal(r.rows.length,2);assert.equal(r.rows[0].count,2);assert.equal(r.groups.length,1);assert.equal(r.groups[0].count,2);
 assert.ok(!JSON.stringify(r).includes('fixture'));assert.ok(!JSON.stringify(r).includes('secret'));assert.equal(f.calls.length,1);assert.equal(f.calls[0].method,'GET');
 const u=new URL(f.calls[0].url);assert.equal(u.origin,'https://www.googleapis.com');assert.ok(!u.searchParams.get('fields').includes('description'));
});
test('Outlook/M365 omit resource, guest and private meetings, no next-link following',async()=>{
 const event={id:'event',end:{dateTime:'2026-12-26T14:00:00.0000000',timeZone:'UTC'},isOrganizer:true,isCancelled:false,sensitivity:'normal',attendees:[{type:'required',emailAddress:{address:'one@example.com',name:'Ágnes'}},{type:'optional',emailAddress:{address:'two@example.com',name:'Béla'}},{type:'resource',emailAddress:{address:'room@example.com'}}]};
 for(const provider of ['outlook','m365']){
  const f=fixture(provider,{value:{value:[event,{...event,id:'private',sensitivity:'private'},{...event,id:'guest',isOrganizer:false}],'@odata.nextLink':'https://evil.invalid'}});
  const r=await f.run();assert.equal(r.rows.length,2);assert.equal(r.groups.length,1);assert.equal(r.complete,false);assert.equal(f.calls.length,1);assert.equal(new URL(f.calls[0].url).origin,'https://graph.microsoft.com');
 }
});
test('disabled and missing write grant do not call provider; boundary strips extra fields',async()=>{
 const f=fixture();await assert.rejects(createCalendarRecipientHistory(f.options)(),/calendar_write_disabled/);assert.equal(f.calls.length,0);
 const d=fixture('gmail',{scope:false});await assert.rejects(d.run(),/calendar_write_consent_required/);assert.equal(d.calls.length,0);
 const r=projectRecipientHistory({complete:true,rows:[{email:'one@example.com',name:'Name',count:1,lastUsedAt:now,secret:'token'}],groups:[]});
 assert.ok(!JSON.stringify(r).includes('token'));
 assert.throws(()=>projectRecipientHistory({complete:true,rows:[{email:'bad',name:'Name',count:1,lastUsedAt:now}],groups:[]}),/invalid_recipient_history/);
});
