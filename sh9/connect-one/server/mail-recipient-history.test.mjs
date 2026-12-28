import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseSentMailboxList,createMailRecipientHistory} from './mail-recipient-history.mjs';
test('conservative mailbox parsing: quoted commas, multiple addresses, malformed syntax',()=>{
 assert.deepEqual(parseSentMailboxList('"Doe, Jane" <jane@example.com>, John <john@example.com>'),[{email:'jane@example.com',name:'Doe, Jane'},{email:'john@example.com',name:'John'}]);
 assert.deepEqual(parseSentMailboxList('a@example.com\r\nBcc: other@example.com'),[]);
 assert.deepEqual(parseSentMailboxList('"broken <a@example.com>'),[]);
});
test('bounded Graph history excludes body, BCC and draft rows; owner-bound grant',async()=>{
 const now=Date.now(),a={provider:'outlook',key:'fixture'},calls=[];
 const run=createMailRecipientHistory({account:a,enabled:true,now:()=>now,authorize:async()=>({accountKey:a.key,accessToken:'fixture',expiresAt:now+60000}),fetcher:async url=>{
  calls.push(url);return new Response(JSON.stringify({value:[{id:'one',isDraft:false,sentDateTime:new Date(now-1000).toISOString(),toRecipients:[{emailAddress:{address:'a@example.com',name:'Ágnes'}}],ccRecipients:[{emailAddress:{address:'b@example.com'}}],bccRecipients:[{emailAddress:{address:'private@example.com'}}],body:{content:'private body'}}],'@odata.nextLink':'https://example.com/unsafe'}));
 }});
 const r=await run();assert.equal(r.complete,false);assert.equal(r.rows.length,2);assert.equal(r.groups.length,1);assert.equal(calls.length,1);
 assert.ok(!JSON.stringify(r).includes('private'));assert.ok(!new URL(calls[0]).searchParams.get('$select').includes('body'));
 await assert.rejects(createMailRecipientHistory({account:a,enabled:true,authorize:async()=>({accountKey:'other',accessToken:'x',expiresAt:now+60000})})(),/reauthentication_required/);
});
test('Gmail queries only SENT To/Cc metadata, no BCC or subject',async()=>{
 const now=Date.now(),a={provider:'gmail',key:'fixture'},calls=[];
 const run=createMailRecipientHistory({account:a,enabled:true,now:()=>now,authorize:async()=>({accountKey:a.key,accessToken:'fixture',expiresAt:now+60000}),fetcher:async url=>{
  calls.push(new URL(url));return new Response(JSON.stringify(calls.length===1?{messages:[{id:'abc123'}]}:{id:'abc123',labelIds:['SENT'],internalDate:String(now-1000),payload:{headers:[{name:'To',value:'Ágnes <a@example.com>'},{name:'Cc',value:'b@example.com'},{name:'Bcc',value:'secret@example.com'}]}}));
 }});
 const r=await run();assert.equal(r.rows.length,2);assert.equal(r.groups.length,1);assert.ok(!JSON.stringify(r).includes('secret'));assert.equal(calls[0].searchParams.get('labelIds'),'SENT');assert.deepEqual(calls[1].searchParams.getAll('metadataHeaders'),['To','Cc']);
});
