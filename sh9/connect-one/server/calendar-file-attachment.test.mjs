import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCalendarAttachmentService,validateCalendarAttachment,UPLOAD_MAX} from './calendar-file-attachment.mjs';
const now=Date.parse('2026-12-28T12:00:00Z'),id='event_fixture',attachmentId='file_fixture';
const row={id,'@odata.etag':'"v1"',type:'singleInstance',isCancelled:false,isAllDay:false,isOrganizer:true,sensitivity:'normal',subject:'Fixture',attendees:[]};
const file={id:attachmentId,'@odata.type':'#microsoft.graph.fileAttachment',name:'test.pdf',size:3,isInline:false,contentBytes:'YWJj'};
const add={action:'add',eventId:id,expectedRevision:'"v1"',confirmed:true,scope:'event',file:{name:'test.pdf',size:3,contentBytes:'YWJj'}};
function fixture(provider='outlook',{event={},status,network=false,revoke=false}={}){
 const calls=[],account={provider,key:'fixture-account'};
 const options={account,now:()=>now,authorize:async({requiredScope})=>({accountKey:account.key,accessToken:'secret',expiresAt:now+120000,scopes:[requiredScope]}),beforeWrite:async()=>{if(revoke)throw Error('unauthorized_profile')},fetcher:async(url,o)=>{
  calls.push({url,...o});if(o.method==='GET'){
   if(!url.includes('/attachments'))return new Response(JSON.stringify({...row,...event}));
   if(url.includes('/attachments/'))return new Response(JSON.stringify(file));
   return new Response(JSON.stringify({value:[file,{...file,id:'ref_fixture','@odata.type':'#microsoft.graph.referenceAttachment'}]}));
  }
  if(network)throw Error('transport');if(status)return new Response(null,{status});
  return o.method==='POST'?new Response(JSON.stringify(file),{status:201}):new Response(null,{status:204});
 }};
 return {calls,options,run:createCalendarAttachmentService({...options,enabled:true})};
}
test('native binary file validation: rejects URLs, Google Calendar, invalid names and size',()=>{
 assert.throws(()=>validateCalendarAttachment('gmail',add),/calendar_binary_attachment_unsupported/);
 assert.throws(()=>validateCalendarAttachment('outlook',{...add,file:{...add.file,url:'https://example.com'}}),/invalid_calendar_attachment/);
 assert.throws(()=>validateCalendarAttachment('m365',{...add,file:{...add.file,name:'../bad'}}),/invalid_calendar_attachment/);
 assert.throws(()=>validateCalendarAttachment('m365',{...add,file:{...add.file,size:UPLOAD_MAX+1}}),/attachment_too_large/);
});
test('Outlook/M365 list/download native files, add bytes and detach only within verified event',async()=>{
 for(const provider of ['outlook','m365']){
  const f=fixture(provider),list=await f.run({action:'list',eventId:id});
  assert.equal(list.rows.length,1);assert.equal(list.rows[0].kind,'file');assert.ok(!JSON.stringify(list).includes('YWJj'));
  assert.equal((await f.run({action:'download',eventId:id,attachmentId})).contentBytes,'YWJj');
  assert.equal((await f.run(add)).attachmentId,attachmentId);
  assert.deepEqual(JSON.parse(f.calls.at(-1).body),{'@odata.type':'#microsoft.graph.fileAttachment',name:'test.pdf',contentBytes:'YWJj',contentType:'application/octet-stream'});
  assert.equal((await f.run({action:'detach',eventId:id,attachmentId,expectedRevision:'"v1"',scope:'event',confirmed:true})).accepted,true);
  assert.equal(f.calls.at(-1).method,'DELETE');assert.ok(f.calls.every(c=>new URL(c.url).origin==='https://graph.microsoft.com'));
 }
});
test('no file mutation on stale revision, attendee meeting, revoked profile, disabled flag or Google',async()=>{
 for(const f of [fixture('outlook',{event:{'@odata.etag':'"v2"'}}),fixture('m365',{event:{attendees:[{type:'required',emailAddress:{address:'guest@example.com'}}]}}),fixture('outlook',{revoke:true})]){
  await assert.rejects(f.run(add));assert.equal(f.calls.filter(c=>c.method!=='GET').length,0);
 }
 const g=fixture('gmail');await assert.rejects(g.run(add),/calendar_binary_attachment_unsupported/);assert.equal(g.calls.length,0);
 const d=fixture();await assert.rejects(createCalendarAttachmentService(d.options)(add),/calendar_write_disabled/);assert.equal(d.calls.length,0);
});
test('uncertain mutation never retried',async()=>{
 const f=fixture('outlook',{network:true});await assert.rejects(f.run(add),/calendar_write_outcome_unknown/);assert.equal(f.calls.filter(c=>c.method==='POST').length,1);
});
