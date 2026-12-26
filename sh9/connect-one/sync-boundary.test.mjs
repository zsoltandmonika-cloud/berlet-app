import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAccount} from './account-model.mjs';
import {createAccountTransport} from './account-transport.mjs';
import {collectSnapshot} from './snapshot-sync.mjs';
import {createReadAdapter} from './provider-read.mjs';
const a=createAccount({profile:'z',provider:'gmail',id:'fixture',label:'Fixture'});
const m=createAccount({profile:'m',provider:'gmail',id:'fixture',label:'Fixture'});
const url='https://gmail.googleapis.com/gmail/v1/users/me/messages';
const grant=(account=a)=>({accountKey:account.key,accessToken:'synthetic-token',expiresAt:100000});
const transport=(extra={})=>createAccountTransport({account:a,authorize:async()=>grant(),fetcher:async()=>({ok:true,status:200,json:async()=>({})}),now:()=>0,...extra});
const mail=(id='a')=>({id,title:'Fixture',at:'2026-12-26T09:00:00Z',unread:true});
test('transport binds broker request and disallows redirect',async()=>{
 let binding,request;const read=transport({authorize:async(b)=>{binding=b;return grant()},fetcher:async(u,o)=>{request=o;return {ok:true,status:200,json:async()=>({ok:true})}}});
 assert.deepEqual(await read(url),{ok:true});assert.equal(binding.key,a.key);assert.equal(request.headers.Authorization,'Bearer synthetic-token');assert.equal(request.redirect,'error');assert.equal(request.credentials,'omit');
});
test('cross-account and near-expiry grants fail before fetch',async()=>{
 let calls=0;for(const g of [grant(m),{...grant(),expiresAt:29999}]){const read=transport({authorize:async()=>g,fetcher:async()=>{calls++}});await assert.rejects(read(url),/reauthentication_required/)}assert.equal(calls,0);
});
test('write, foreign URL, path, headers and escaped path rejected before authorization',async()=>{
 let calls=0;const read=transport({authorize:async()=>{calls++;return grant()}});
 await assert.rejects(read(url,{method:'POST'}),/read_only_transport/);
 for(const u of ['https://evil.example/x','https://gmail.googleapis.com.evil.example/gmail/v1/users/me/messages','https://gmail.googleapis.com/gmail/v1/users/me/profile','https://gmail.googleapis.com/gmail/v1/users/me/messages/%2F','https://user@gmail.googleapis.com/gmail/v1/users/me/messages'])await assert.rejects(read(u),/unsafe_provider_url/);
 await assert.rejects(read(url,{headers:{Authorization:'fake'}}),/unsafe_header/);assert.equal(calls,0);
});
test('provider failures have bounded error codes; broker called every request',async()=>{
 let n=0;const read=transport({authorize:async()=>{n++;return grant()},fetcher:async()=>({ok:false,status:n===1?401:429})});
 await assert.rejects(read(url),/reauthentication_required/);await assert.rejects(read(url),/provider_rate_limited/);assert.equal(n,2);
});
test('abort before authorization or during grant resolution',async()=>{
 const ac=new AbortController();let calls=0;const read=transport({authorize:async()=>{ac.abort();return grant()},fetcher:async()=>{calls++}});await assert.rejects(read(url,{signal:ac.signal}),/request_aborted/);assert.equal(calls,0);
});
test('snapshot pagination deduplicates and retains correct binding',async()=>{
 let n=0;const r=await collectSnapshot({account:a,kind:'mail',adapter:{inbox:async({cursor})=>{n++;assert.equal(cursor,n===1?null:'next');return {rows:n===1?[mail()]:[mail(),mail('b')],next:n===1?'next':null,warnings:[]}}}});
 assert.equal(r.rows.length,2);assert.equal(r.complete,true);assert.equal(r.pages,2);assert.ok(r.rows.every(x=>x.accountKey===a.key));
});
test('page limit and skipped records explicitly incomplete',async()=>{
 const r=await collectSnapshot({account:a,kind:'mail',maxPages:1,adapter:{inbox:async()=>({rows:[mail()],next:'next',warnings:[]})}});assert.equal(r.complete,false);assert.equal(r.paginationComplete,false);
 const t=await collectSnapshot({account:a,kind:'calendar',window:{start:'x',end:'y'},adapter:{calendar:async()=>({rows:[],next:null,warnings:[{code:'all_day_not_supported'}]})}});assert.equal(t.paginationComplete,true);assert.equal(t.complete,false);
});
test('pagination cycles rejected',async()=>{
 await assert.rejects(collectSnapshot({account:a,kind:'mail',adapter:{inbox:async()=>({rows:[],next:'same',warnings:[]})}}),/pagination_cycle/);
});
test('provider read receives same abort signal',async()=>{
 const ac=new AbortController();let passed;const adapter=createReadAdapter({provider:'gmail',getJson:async(u,o)=>{passed=o.signal;return {messages:[]}}});await collectSnapshot({account:a,kind:'mail',adapter,signal:ac.signal});assert.equal(passed,ac.signal);
});
test('failed later page does not yield a successful snapshot',async()=>{
 let n=0;await assert.rejects(collectSnapshot({account:a,kind:'mail',adapter:{inbox:async()=>{if(++n===2)throw Error('provider_request_failed');return {rows:[mail()],next:'next',warnings:[]}}}}),/provider_request_failed/);
});

test('Graph mail paging accepts documented lowercase mailfolders route without rewriting opaque nextLink',async()=>{
 const account=createAccount({profile:'m',provider:'outlook',id:'fixture',label:'Fixture'});
 const next='https://graph.microsoft.com/v1.0/me/mailfolders/inbox/messages?$top=20&$skip=20&$select=id%2csubject';
 const seen=[];const getJson=createAccountTransport({account,authorize:async()=>grant(account),now:()=>0,fetcher:async(u)=>{seen.push(u);return {ok:true,status:200,json:async()=>({value:[{id:'m'+seen.length,subject:'Synthetic',receivedDateTime:'2026-12-26T09:00:00Z',isRead:false}],...(seen.length===1?{'@odata.nextLink':next}:{})})}}});
 const adapter=createReadAdapter({provider:'outlook',getJson});const r=await collectSnapshot({account,kind:'mail',adapter});assert.equal(r.rows.length,2);assert.equal(r.complete,true);assert.equal(seen[1],next);
 for(const bad of ['https://graph.microsoft.com.evil.example/v1.0/me/mailfolders/inbox/messages?$skip=1','https://graph.microsoft.com/v1.0/me/mailfolders/sentitems/messages?$skip=1','https://graph.microsoft.com/v1.0/me/mailfolders/inbox/messages/extra?$skip=1','https://user@graph.microsoft.com/v1.0/me/mailfolders/inbox/messages?$skip=1']){await assert.rejects(adapter.inbox({cursor:bad}),/unsafe_graph_nextlink/);await assert.rejects(getJson(bad),/unsafe_provider_url/)}
 assert.equal(seen.length,2);
});

test('Graph mailbox accepts literal Inbox OData key and query spaces without broadening origin or mailbox',async()=>{
 const account=createAccount({profile:'m',provider:'outlook',id:'fixture',label:'Fixture'});
 const next="https://graph.microsoft.com/v1.0/me/mailFolders('Inbox')/messages?$orderby=receivedDateTime desc&$skip=50";
 const seen=[];const getJson=createAccountTransport({account,authorize:async()=>grant(account),now:()=>0,fetcher:async(u)=>{seen.push(u);return {ok:true,status:200,json:async()=>({value:[{id:'m'+seen.length,subject:'Synthetic',receivedDateTime:'2026-12-26T09:00:00Z',isRead:false}],...(seen.length===1?{'@odata.nextLink':next}:{})})}}});
 const adapter=createReadAdapter({provider:'outlook',getJson});const r=await collectSnapshot({account,kind:'mail',adapter});assert.equal(r.rows.length,2);assert.equal(r.paginationComplete,true);assert.match(seen[0],/%24top=50/);assert.equal(seen[1],new URL(next).href);
 for(const bad of ["https://graph.microsoft.com/v1.0/me/mailFolders('SentItems')/messages?$skip=50","https://graph.microsoft.com/v1.0/users/another/mailFolders/inbox/messages?$skip=50","https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages?$skip=1#x","https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages?$skip=1\n"]) {await assert.rejects(adapter.inbox({cursor:bad}),/unsafe_graph_nextlink/);await assert.rejects(getJson(bad),/unsafe_provider_url/)}
 assert.equal(seen.length,2);
});
test('unverified provider pagination retains authorized first page and never fetches unsafe URL or logs IDs',async()=>{
 const account=createAccount({profile:'m',provider:'outlook',id:'fixture',label:'Fixture'});
 const next='https://graph.microsoft.com/v1.0/users/PRIVATE_USER_ID/mailFolders/PRIVATE_FOLDER_ID/messages?$skiptoken=PRIVATE_TOKEN';
 const seen=[],diag=[];const getJson=createAccountTransport({account,authorize:async()=>grant(account),now:()=>0,fetcher:async(u)=>{seen.push(u);return {ok:true,status:200,json:async()=>({value:[{id:'m1',subject:'Synthetic',receivedDateTime:'2026-12-26T09:00:00Z',isRead:false}],'@odata.nextLink':next})}}});
 const adapter=createReadAdapter({provider:'outlook',getJson,onMailPagingRejected:shape=>diag.push(shape)});const r=await collectSnapshot({account,kind:'mail',adapter});
 assert.equal(r.rows.length,1);assert.equal(r.complete,false);assert.equal(r.paginationComplete,false);assert.equal(r.warnings[0].code,'mail_pagination_unverified');assert.equal(seen.length,1);assert.equal(diag.length,1);assert.ok(diag[0].includes('principal=users'));assert.ok(!diag[0].includes('PRIVATE_'));
});

test('Graph canonical paging is permitted only after matching the same token user and Inbox IDs',async()=>{
 const account=createAccount({profile:'m',provider:'outlook',id:'fixture',label:'Fixture'});
 const next="https://graph.microsoft.com/v1.0/users('UserABC')/mailFolders('InboxID%3D')/messages?$skip=50";
 const seen=[];let grants=0;const getJson=createAccountTransport({account,authorize:async()=>{grants++;return grant(account)},now:()=>0,fetcher:async(u)=>{seen.push(u);let data;if(u.endsWith('/me?$select=id'))data={id:'UserABC'};else if(u.endsWith('/me/mailFolders/inbox?$select=id'))data={id:'InboxID='};else data={value:[{id:'m'+seen.length,subject:'Synthetic',receivedDateTime:'2026-12-26T09:00:00Z',isRead:false}],...(seen.length===1?{'@odata.nextLink':next}:{})};return {ok:true,status:200,json:async()=>data}}});
 await assert.rejects(getJson(next),/unsafe_provider_url/);
 await assert.rejects(getJson('https://graph.microsoft.com/v1.0/me?$select=id'),/unsafe_provider_url/);
 const adapter=createReadAdapter({provider:'outlook',getJson,verifyMailNext:getJson.verifyInboxNext});const r=await collectSnapshot({account,kind:'mail',adapter});
 assert.equal(r.rows.length,2);assert.equal(r.complete,true);assert.equal(seen.length,4);assert.equal(grants,4);
 for(const bad of [
 'https://graph.microsoft.com/v1.0/users/OtherUser/mailFolders/InboxID%3D/messages?$skip=50',
 'https://graph.microsoft.com/v1.0/users/UserABC/mailFolders/OtherFolder/messages?$skip=50',
 'https://graph.microsoft.com/v1.0/users/userabc/mailFolders/InboxID%3D/messages?$skip=50',
 'https://graph.microsoft.com/v1.0/me/mailFolders/InboxID%253D/messages?$skip=50',
 'https://graph.microsoft.com/v1.0/me/mailFolders/InboxID%2Fmessages/messages?$skip=50',
 'https://graph.microsoft.com/v1.0/me/mailFolders/../messages?$skip=50',
 'https://graph.microsoft.com.evil.example/v1.0/users/UserABC/mailFolders/InboxID%3D/messages?$skip=50'
 ]){assert.equal(await getJson.verifyInboxNext(bad),false);await assert.rejects(getJson(bad),/unsafe_provider_url/)}
 assert.equal(seen.length,4);
 const other=createAccountTransport({account,authorize:async()=>grant(account),now:()=>0,fetcher:async()=>{throw Error('must_not_fetch')}});
 await assert.rejects(other(next),/unsafe_provider_url/);
});

import {normalizeGraphMessage,graphMessageUrl} from './mail-detail.mjs';

test('message read uses only fixed Inbox endpoint and immutable HTML preference; no cross-account or raw URL access',async()=>{
 const account=createAccount({profile:'m',provider:'outlook',id:'fixture',label:'Fixture'}),id='AAMk_test=';
 const body={id,subject:'Synthetic',from:{emailAddress:{name:'Example',address:'example@example.invalid'}},toRecipients:[],ccRecipients:[],receivedDateTime:'2026-12-26T09:00:00Z',isRead:false,hasAttachments:true,body:{contentType:'text',content:'<img src="https://evil.invalid">'},refreshToken:'not-exposed'};
 let calls=0;
 const read=createAccountTransport({account,authorize:async()=>grant(account),now:()=>0,fetcher:async(u,o)=>{calls++;assert.equal(u,graphMessageUrl(id));assert.equal(o.method,'GET');assert.match(o.headers.Prefer,/body-content-type="html"/);return new Response(JSON.stringify(body))}});
 await assert.rejects(read(graphMessageUrl(id)),/unsafe_provider_url/);
 for(const bad of ['../test','test/attachments','%2F','https://evil.invalid'])await assert.rejects(read.readInboxMessage(bad),/invalid_message_id/);
 const d=normalizeGraphMessage(await read.readInboxMessage(id),id);assert.equal(d.body,body.body.content);assert.equal(d.hasAttachments,true);assert.equal(d.from.name,'Example');assert.equal(d.unread,true);assert.equal('refreshToken' in d,false);assert.equal(calls,1);
 assert.throws(()=>normalizeGraphMessage({...body,id:'other'},id),/invalid_message_response/);
 const html=normalizeGraphMessage({...body,body:{contentType:'html',content:'<script>bad</script>'}},id);assert.equal(html.bodyFormat,'html');assert.equal(html.body,'<script>bad</script>');
 assert.throws(()=>normalizeGraphMessage({...body,body:{contentType:'unknown',content:'bad'}},id),/message_text_unavailable/);
 assert.equal(normalizeGraphMessage({...body,body:{contentType:'text',content:'x'.repeat(200001)}},id).bodyTruncated,true);
 const wrong=createAccountTransport({account,authorize:async()=>grant(a),now:()=>0,fetcher:async()=>{throw Error('must_not_fetch')}});
 await assert.rejects(wrong.readInboxMessage(id),/reauthentication_required/);
 const large=createAccountTransport({account,authorize:async()=>grant(account),now:()=>0,fetcher:async()=>new Response('x'.repeat(2097153))});
 await assert.rejects(large.readInboxMessage(id),/message_too_large/);
});

import {graphAttachmentUrl,normalizeAttachmentList,projectAttachmentFile} from './mail-attachments.mjs';
test('attachment transport uses fixed message scope; bounded file-only projection',async()=>{
 const account=createAccount({profile:'m',provider:'outlook',id:'fixture',label:'Fixture'}),mid='AAMk_test=',aid='AAMk_file=';
 const row={'@odata.type':'#microsoft.graph.fileAttachment',id:aid,name:'../invoice.pdf',size:3,isInline:false,contentBytes:'YWJj',refreshToken:'leak'};
 let calls=0;const read=createAccountTransport({account,authorize:async()=>grant(account),now:()=>0,fetcher:async(u,o)=>{calls++;assert.equal(o.method,'GET');assert.ok([graphAttachmentUrl(mid),graphAttachmentUrl(mid,aid)].includes(u));return new Response(JSON.stringify(u===graphAttachmentUrl(mid)?{value:[row],'@odata.nextLink':'https://evil.invalid'}:row))}});
 await assert.rejects(read(graphAttachmentUrl(mid,aid)),/unsafe_provider_url/);
 await assert.rejects(read.readInboxAttachments(mid,'../x'),/invalid_attachment_id/);
 const list=normalizeAttachmentList(await read.readInboxAttachments(mid));assert.equal(list.complete,false);assert.equal(list.rows[0].downloadable,true);assert.equal('contentBytes' in list.rows[0],false);assert.equal(list.rows[0].name,'_invoice.pdf');
 const file=projectAttachmentFile(await read.readInboxAttachments(mid,aid),aid,true);assert.equal(file.contentBytes,'YWJj');assert.equal('refreshToken' in file,false);assert.equal(calls,2);
 assert.throws(()=>projectAttachmentFile({...row,'@odata.type':'#microsoft.graph.referenceAttachment'},aid,true),/unsupported_attachment/);
 assert.throws(()=>projectAttachmentFile({...row,size:6000000},aid,true),/attachment_too_large/);
 assert.throws(()=>projectAttachmentFile({...row,contentBytes:'bad!'},aid,true),/invalid_attachment_response/);
 assert.throws(()=>projectAttachmentFile({...row,id:'other'},aid,true),/unsupported_attachment/);
});

import {graphFolderPageUrl,graphFolderIdUrl,matchesFolderPage,createFolderReader,filterLoadedMail} from './mail-folders.mjs';
test('well-known folder list and detail stay bound to the selected mailbox folder',async()=>{
 const account=createAccount({profile:'m',provider:'outlook',id:'fixture',label:'Fixture'}),folder='sentitems';
 const next='https://graph.microsoft.com/v1.0/me/mailFolders/sentitems/messages?$skip=50';
 const seen=[];const transport=createAccountTransport({account,authorize:async()=>grant(account),now:()=>0,fetcher:async u=>{seen.push(u);return {ok:true,status:200,json:async()=>({value:[{id:'m'+seen.length,subject:'Synthetic',receivedDateTime:'2026-12-26T09:00:00Z',isRead:false}],...(seen.length===1?{'@odata.nextLink':next}:{})})}}});
 const result=await collectSnapshot({account,kind:'mail',adapter:createFolderReader({folder,transport})});assert.equal(result.rows.length,2);assert.equal(result.complete,true);assert.equal(seen[0],graphFolderPageUrl(folder));assert.equal(seen[1],next);
 assert.equal(matchesFolderPage(next,'inbox'),false);assert.equal(matchesFolderPage(next,folder),true);
 assert.equal(matchesFolderPage('https://evil.invalid/v1.0/me/mailFolders/sentitems/messages?$skip=50',folder),false);
 await assert.rejects(transport.readFolderPage('other'),/invalid_mail_folder/);
 assert.equal(filterLoadedMail(result.rows,'synthetic',true).length,2);assert.equal(filterLoadedMail(result.rows,'absent').length,0);
});

test('canonical folder identity cannot cross aliases or users',()=>{
 const identity={user:'User123',folder:'AAMk_folder='};
 assert.equal(matchesFolderPage('https://graph.microsoft.com/v1.0/users/User123/mailFolders/AAMk_folder=/messages?$skip=50','sentitems',identity),true);
 assert.equal(matchesFolderPage('https://graph.microsoft.com/v1.0/users/Other/mailFolders/AAMk_folder=/messages?$skip=50','sentitems',identity),false);
 assert.equal(matchesFolderPage('https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages?$skip=50','sentitems',{...identity,folder:'inbox'}),false);
});

import {normalizeGmailMessage,normalizeGmailAttachments,readGmailAttachment} from './gmail-detail.mjs';
const gm={id:'fixture',internalDate:'1798275600000',labelIds:['UNREAD'],payload:{mimeType:'multipart/mixed',headers:[{name:'Subject',value:'Teszt'},{name:'From',value:'Fixture <a@example.invalid>'}],parts:[{mimeType:'multipart/alternative',parts:[{mimeType:'text/plain',body:{size:3,data:'YWJj'}},{mimeType:'text/html',body:{size:8,data:'PGI-YTwvYj4'}}]},{mimeType:'application/octet-stream',filename:'../x.bin',body:{size:3,attachmentId:'fixture_token'}}]}};
test('Gmail MIME selects HTML and projects attachment references without provider token exposure',async()=>{
 const detail=normalizeGmailMessage(gm,'fixture');assert.equal(detail.body,'<b>a</b>');assert.equal(detail.bodyFormat,'html');assert.equal(detail.hasAttachments,true);assert.equal(detail.unread,true);
 const list=normalizeGmailAttachments(gm,'fixture');assert.equal(list.rows.length,1);assert.equal(list.rows[0].id,'part_4');assert.ok(!JSON.stringify(list).includes('fixture_token'));assert.ok(!list.rows[0].name.includes('/'));
 const file=await readGmailAttachment(gm,'fixture','part_4',async token=>{assert.equal(token,'fixture_token');return {size:3,data:'YWJj'}});assert.equal(file.contentBytes,'YWJj');
 await assert.rejects(readGmailAttachment(gm,'fixture','part_0',async()=>{throw Error('must not fetch')}),/unsupported_attachment/);
 assert.throws(()=>normalizeGmailMessage(gm,'other'),/invalid_message_response/);
});
test('Gmail attachment transport uses fixed provider URL only and validates before authorizing',async()=>{
 let calls=0;const read=transport({fetcher:async(u,o)=>{calls++;assert.equal(o.redirect,'error');assert.equal(u,url+'/fixture/attachments/fixture_token');return new Response(JSON.stringify({size:3,data:'YWJj'}))}});
 await assert.rejects(read.readGmailAttachment('fixture','../escape'),/invalid_attachment_id/);
 await assert.rejects(read(url+'/fixture/attachments/fixture_token'),/unsafe_provider_url/);
 assert.equal(calls,0);assert.equal((await read.readGmailAttachment('fixture','fixture_token')).size,3);assert.equal(calls,1);
});
