import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createShoAuthorizer} from './sho-authorizer.mjs';
import {createConnectOneHttp} from './http-handler.mjs';
const origin='https://sho.example.invalid',supabaseUrl='https://auth.example.invalid';
const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',sid='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',connectionId='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const profile='z',provider='gmail';
const claims={sub:id,session_id:sid,role:'authenticated',aud:'authenticated',iss:supabaseUrl+'/auth/v1',exp:2000};
const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
const token=(patch={})=>encode({alg:'fixture'})+'.'+encode({...claims,...patch})+'.fixture';
function authFixture({live=true,grants=[{profile_key:'zsolt'}],user={id},ok=true}={}){
 const calls=[];
 const authorizer=createShoAuthorizer({supabaseUrl,publishableKey:'sb_publishable_fixture',now:()=>1000000,checkLiveSession:async v=>{assert.deepEqual(v,{ownerId:id,sessionId:sid});return live},fetcher:async(u,o)=>{
  calls.push({u,o});
  return {ok,json:async()=>u.includes('/auth/v1/user')?user:grants};
 }});
 return {authorizer,calls};
}
test('Existing SHO Auth plus scoped profile ACL grants correct session only',async()=>{
 const f=authFixture();
 assert.deepEqual(await f.authorizer({accessToken:token()},'z'),{id,sessionId:sid});
 assert.equal(f.calls.length,2);
 assert.equal(f.calls[0].u,supabaseUrl+'/auth/v1/user');
 assert.equal(new URL(f.calls[1].u).searchParams.get('profile_key'),'eq.zsolt');
 assert.ok(f.calls.every(c=>c.o.headers.Authorization==='Bearer '+token()&&c.o.redirect==='error'));
});
test('Reject anonymous, expired, wrong issuer and wrong profile before API calls',async()=>{
 const f=authFixture();
 for(const patch of [{is_anonymous:true},{exp:999},{iss:'https://evil.invalid/auth/v1'},{role:'service_role'}])assert.equal(await f.authorizer({accessToken:token(patch)},'z'),null);
 assert.equal(await f.authorizer({accessToken:token()},'other'),null);assert.equal(f.calls.length,0);
});
test('Revocation, invalid user, ACL mismatch and upstream failure deny access',async()=>{
 for(const patch of [{live:false},{user:{id:'other'}},{grants:[]},{grants:[{profile_key:'monika'}]},{ok:false}]){
  const f=authFixture(patch);assert.equal(await f.authorizer({accessToken:token()},'z'),null);
 }
});
test('Auth adapter requires live session checker and forbids server secret as public key',()=>{
 assert.throws(()=>createShoAuthorizer({supabaseUrl,publishableKey:'sb_publishable_fixture'}),/invalid_auth_configuration/);
 assert.throws(()=>createShoAuthorizer({supabaseUrl,publishableKey:'sb_secret_fixture',checkLiveSession:async()=>true}),/invalid_auth_configuration/);
});
function httpFixture({deny=false,fail=false,senderDomain='ERTESITESEK.ALLEGRO.HU',senderBrandHint}={}){
 const calls=[];
 const service={
  begin:async args=>{calls.push(args);if(fail)throw Error('sensitive provider detail');return {authorizationUrl:'https://example.invalid/authorize',accessToken:'leak'}},
  complete:async args=>{calls.push(args);return {connectionId,profile,provider,refreshToken:'leak'}},
  connections:async args=>{calls.push(args);return [{connectionId,profile,provider,status:'active',envelope:'leak'}]},
  snapshot:async args=>{calls.push(args);return {accountKey:'fixture',kind:args.kind,rows:[{key:'r',accountKey:'fixture',profile,kind:'mail',id:'message',title:'Fixture',at:'2026-12-26T09:00:00Z',unread:true,sender:'Fixture Sender',senderDomain,senderBrandHint,senderAddress:'private@example.invalid',preview:'Synthetic preview',starred:true,hasAttachments:true,accessToken:'leak'}],warnings:[],pages:1,complete:true,paginationComplete:true,refreshToken:'leak'}}
 };
 return {calls,handle:createConnectOneHttp({service,allowedOrigin:origin,rateLimit:async()=>!deny})};
}
function req(op,body={profile,provider},headers={},method='POST',suffix=''){
 return new Request(origin+'/connect-one/v1/'+op+suffix,{method,headers:{Origin:origin,Authorization:'Bearer '+token(),'Content-Type':'application/json',...headers},...(method==='POST'?{body:JSON.stringify(body)}:{})});
}
test('Protected API denies unknown origin, method, query and missing bearer',async()=>{
 const f=httpFixture();
 assert.equal((await f.handle(req('begin',undefined,{Origin:'https://evil.invalid'}))).status,403);
 assert.equal((await f.handle(req('begin',undefined,{},'GET'))).status,405);
 assert.equal((await f.handle(req('begin',undefined,{},'POST','?x=1'))).status,404);
 assert.equal((await f.handle(req('begin',undefined,{Authorization:''}))).status,401);
 assert.equal(f.calls.length,0);
});
test('Rate limit and strict request fields deny before service call',async()=>{
 const f=httpFixture({deny:true});assert.equal((await f.handle(req('begin'))).status,429);
 const g=httpFixture();assert.equal((await g.handle(req('begin',{profile,provider,ownerId:'foreign'}))).status,400);
 assert.equal((await g.handle(req('begin',undefined,{'Content-Type':'text/plain'}))).status,400);
 assert.equal((await g.handle(req('complete',{profile,provider,state:'a'.repeat(43),code:'x'.repeat(25000)}))).status,400);
 assert.equal(g.calls.length,0);
});
test('OAuth endpoints return only authorization URL or connection metadata',async()=>{
 const f=httpFixture(),begin=await f.handle(req('begin'));
 assert.equal(begin.status,200);assert.equal(begin.headers.get('cache-control'),'no-store, private');assert.deepEqual(await begin.json(),{authorizationUrl:'https://example.invalid/authorize'});
 const done=await f.handle(req('complete',{profile,provider,state:'a'.repeat(43),code:'fixture'}));
 assert.deepEqual(await done.json(),{connectionId,profile,provider});
 assert.equal(f.calls[0].session.accessToken,token());
});
test('Connections and snapshot responses exclude internal credentials and enforce bounds',async()=>{
 const f=httpFixture();const list=await f.handle(req('connections',{profile}));
 assert.deepEqual(await list.json(),{connections:[{connectionId,profile,provider,status:'active'}]});
 const snapshot=await f.handle(req('snapshot',{profile,provider,connectionId,kind:'mail'}));const data=await snapshot.json();assert.equal(data.rows[0].title,'Fixture');assert.equal(data.rows[0].sender,'Fixture Sender');assert.equal(data.rows[0].senderDomain,'ertesitesek.allegro.hu');assert.equal('senderAddress' in data.rows[0],false);assert.equal(data.rows[0].preview,'Synthetic preview');assert.equal(data.rows[0].starred,true);assert.equal(data.rows[0].hasAttachments,true);assert.equal(f.calls.at(-1).mailListMetadata,true);assert.equal(JSON.stringify(data).includes('leak'),false);
 assert.equal((await f.handle(req('snapshot',{profile,provider,connectionId,kind:'mail',maxPages:11}))).status,400);
 assert.equal((await f.handle(req('snapshot',{profile,provider,connectionId,kind:'calendar'}))).status,400);
});
test('Unexpected server errors are redacted; CORS preflight returns no body',async()=>{
 const f=httpFixture({fail:true}),r=await f.handle(req('begin'));assert.equal(r.status,500);assert.deepEqual(await r.json(),{error:'request_failed'});
 const p=await f.handle(req('begin',undefined,{},'OPTIONS'));assert.equal(p.status,204);assert.equal(p.headers.get('access-control-allow-origin'),origin);assert.equal(await p.text(),'');
});

test('message detail is authenticated, exact-field, account-bound and strips nested credentials',async()=>{
 const messageId='AAMk_fixture=',detail={id:messageId,title:'Fixture',from:{name:'Sender',address:'test@example.invalid',token:'leak'},to:[],cc:[],at:'2026-12-26T09:00:00Z',unread:true,hasAttachments:false,body:'<script>text only</script>',bodyTruncated:false,recipientsTruncated:false,accessToken:'leak'};
 let calls=0;const service={begin:async()=>{},complete:async()=>{},connections:async()=>{},snapshot:async a=>{calls++;assert.equal(a.kind,'mail-detail');assert.equal(a.profile,'z');assert.equal(a.messageId,messageId);return {accountKey:'fixture',profile:a.profile,kind:a.kind,detail,refreshToken:'leak'}}};
 const handle=createConnectOneHttp({service,allowedOrigin:origin,rateLimit:async()=>true}),body={profile:'z',provider:'outlook',connectionId,kind:'mail-detail',messageId};
 for(const bad of [{...body,messageId:'../x'},{...body,provider:'gmail',folder:'inbox'},{...body,url:'https://evil.invalid'},{...body,maxPages:2}])assert.equal((await handle(req('snapshot',bad))).status,400);
 assert.equal((await handle(req('snapshot',body,{Authorization:''}))).status,401);assert.equal(calls,0);
 const r=await handle(req('snapshot',body));assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store, private');const data=await r.json();assert.equal(data.detail.body,detail.body);assert.equal(JSON.stringify(data).includes('leak'),false);assert.equal(calls,1);
});

test('attachment operations enforce message binding and never serialize file bytes in list',async()=>{
 const messageId='AAMk_fixture=',attachmentId='AAMk_file=',row={id:attachmentId,name:'sample.pdf',size:3,kind:'file',isInline:false,contentBytes:'YWJj',token:'leak'};
 let calls=0;const service={begin:async()=>{},complete:async()=>{},connections:async()=>{},snapshot:async a=>{calls++;return {accountKey:'fixture',profile:a.profile,kind:a.kind,messageId:a.messageId,data:a.kind==='attachment-list'?{rows:[row],complete:true}:row}}};
 const handle=createConnectOneHttp({service,allowedOrigin:origin,rateLimit:async()=>true}),body={profile:'z',provider:'outlook',connectionId,kind:'attachment-list',messageId};
 for(const bad of [{...body,attachmentId},{...body,messageId:'../x'},{...body,provider:'gmail',folder:'inbox'},{...body,kind:'attachment-file',attachmentId:'../x'}])assert.equal((await handle(req('snapshot',bad))).status,400);
 assert.equal(calls,0);
 const list=await (await handle(req('snapshot',body))).json();assert.equal('contentBytes' in list.data.rows[0],false);
 const file=await (await handle(req('snapshot',{...body,kind:'attachment-file',attachmentId}))).json();assert.equal(file.data.contentBytes,'YWJj');assert.equal(JSON.stringify(file).includes('leak'),false);
});

test('folder selection is allowlisted and excluded from unrelated operations',async()=>{
 const f=httpFixture(),base={profile:'z',provider:'outlook',connectionId,kind:'mail'};
 for(const patch of [{folder:'../x'},{folder:'sentitems',provider:'gmail'},{folder:'sentitems',kind:'calendar'}])assert.equal((await f.handle(req('snapshot',{...base,...patch}))).status,400);
 assert.equal((await f.handle(req('begin',{profile:'z',provider:'outlook',folder:'sentitems'}))).status,400);assert.equal(f.calls.length,0);
});

import {createMailWriter,buildMailAction} from './mail-write.mjs';
import {accountKey} from '../account-model.mjs';
test('mail writer disabled by default, denies unconfirmed and unscoped writes; no network',async()=>{
 const account={profile:'z',provider:'outlook',id:connectionId,key:accountKey('z','outlook',connectionId)};
 const payload={action:'send',confirmed:true,expectedSender:'sender@example.invalid',to:['test@example.invalid'],subject:'Fixture',body:'Synthetic'};
 let calls=0;const opts={account,now:()=>0,authorize:async()=>({accountKey:account.key,accessToken:'fixture',expiresAt:100000,scopes:[]}),fetcher:async()=>{calls++;return new Response(null,{status:202})}};
 await assert.rejects(createMailWriter(opts)(payload),/mail_write_disabled/);
 const enabled=createMailWriter({...opts,enabled:true});
 await assert.rejects(enabled({...payload,confirmed:false}),/mail_action_confirmation_required/);
 await assert.rejects(enabled({...payload,to:['a@b.invalid\nBcc: other@example.invalid']}),/invalid_mail_recipient/);
 await assert.rejects(enabled(payload),/mail_write_consent_required/);
 assert.equal(calls,0);
});
test('mail writer uses fixed Graph endpoints, exact fields, and never retries uncertain sends',async()=>{
 const account={profile:'z',provider:'outlook',id:connectionId,key:accountKey('z','outlook',connectionId)};
 const calls=[];const writer=createMailWriter({account,enabled:true,now:()=>0,authorize:async({requiredScope})=>({accountKey:account.key,accessToken:'fixture',expiresAt:100000,scopes:[requiredScope]}),fetcher:async(url,o)=>{if(o.method==='GET')return new Response(JSON.stringify(url.includes('/messages/')?{id:'AAMk_test=',isDraft:false,replyTo:[{emailAddress:{address:'reply@example.invalid'}}]}:{mail:'sender@example.invalid'}));calls.push({url,method:o.method,body:JSON.parse(o.body),redirect:o.redirect});return new Response(null,{status:o.method==='PATCH'?200:202})}});
 const original={messageId:'AAMk_test=',folder:'inbox',confirmed:true,expectedSender:'sender@example.invalid'};
 await writer({action:'mark-read',...original,isRead:true});
 await writer({action:'send',confirmed:true,expectedSender:'sender@example.invalid',to:['a@example.invalid'],subject:'Test',body:'Body'});
 await writer({action:'reply',...original,body:'Reply',expectedReplyTo:['reply@example.invalid']});
 await writer({action:'forward',...original,to:['b@example.invalid'],body:'Forward'});
 assert.equal(calls.length,4);assert.deepEqual(calls[0].body,{isRead:true});assert.equal(calls[0].method,'PATCH');assert.equal(calls[1].url,'https://graph.microsoft.com/v1.0/me/sendMail');assert.ok(calls[2].url.endsWith('/reply'));assert.ok(calls[3].url.endsWith('/forward'));assert.ok(calls.every(c=>c.redirect==='error'));
 assert.throws(()=>buildMailAction({action:'reply',...original,messageId:'../x',body:'x'}),/invalid_mail_action/);
 assert.throws(()=>buildMailAction({action:'reply',...original,body:'x',url:'https://evil.invalid'}),/invalid_mail_action/);
 let count=0;const uncertain=createMailWriter({account,enabled:true,now:()=>0,authorize:async()=>({accountKey:account.key,accessToken:'fixture',expiresAt:100000,scopes:['mail.send']}),fetcher:async(u,o)=>{if(o.method==='GET')return new Response(JSON.stringify({mail:'sender@example.invalid'}));count++;throw Error('connection lost')}});
 await assert.rejects(uncertain({action:'send',confirmed:true,expectedSender:'sender@example.invalid',to:['a@example.invalid'],subject:'x',body:'x'}),/mail_action_outcome_unknown/);assert.equal(count,1);
});
test('Outlook delete moves a message to Deleted Items with Mail.ReadWrite and never permanently deletes',async()=>{
 const account={profile:'z',provider:'outlook',id:connectionId,key:accountKey('z','outlook',connectionId)};
 const payload={action:'delete',confirmed:true,expectedSender:'sender@example.invalid',messageId:'AAMk_test=',folder:'inbox'};
 const calls=[];let identityReads=0;
 const opts={account,enabled:true,now:()=>0,authorize:async({requiredScope})=>({accountKey:account.key,accessToken:'fixture',expiresAt:100000,scopes:[requiredScope]}),fetcher:async(url,o)=>{
  if(o.method==='GET'){identityReads++;return new Response(JSON.stringify({mail:'sender@example.invalid'}))}
  calls.push({url,method:o.method,body:JSON.parse(o.body),redirect:o.redirect,prefer:o.headers.Prefer});
  return new Response(JSON.stringify({id:'AAMk_moved='}),{status:201});
 }};
 await assert.rejects(createMailWriter({...opts,deleteEnabled:false})(payload),/mail_write_disabled/);assert.equal(identityReads,0);
 const writer=createMailWriter({...opts,enabled:false,deleteEnabled:true});
 await assert.rejects(writer({...payload,folder:'deleteditems'}),/invalid_mail_action/);
 await assert.rejects(writer({...payload,ownerId:'foreign'}),/invalid_mail_action/);
 assert.equal((await writer(payload)).accepted,true);
 await assert.rejects(writer({action:'send',confirmed:true,expectedSender:'sender@example.invalid',to:['a@example.invalid'],subject:'x',body:'x'}),/mail_write_disabled/);
 await assert.rejects(writer({action:'mark-read',confirmed:true,expectedSender:'sender@example.invalid',messageId:'AAMk_test=',folder:'inbox',isRead:true}),/mail_write_disabled/);
 assert.equal(identityReads,1);assert.equal(calls.length,1);
 assert.ok(calls[0].url.endsWith('/messages/AAMk_test%3D/move'));
 assert.equal(calls[0].method,'POST');assert.deepEqual(calls[0].body,{destinationId:'deleteditems'});
 assert.equal(calls[0].redirect,'error');assert.equal(calls[0].prefer,'IdType="ImmutableId"');
 let attempts=0;
 const uncertain=createMailWriter({...opts,enabled:false,deleteEnabled:true,fetcher:async(url,o)=>{if(o.method==='GET')return new Response(JSON.stringify({mail:'sender@example.invalid'}));attempts++;throw Error('connection lost')}});
 await assert.rejects(uncertain(payload),/mail_action_outcome_unknown/);assert.equal(attempts,1);
});
test('mail identity exposes the provider delete capability as a strict boolean',async()=>{
 const service={begin:async()=>{},complete:async()=>{},connections:async()=>[],snapshot:async a=>({accountKey:'fixture',profile:a.profile,kind:a.kind,address:'sender@example.invalid',capabilities:{send:true,markRead:false,delete:true}})};
 const handle=createConnectOneHttp({service,allowedOrigin:origin,rateLimit:async()=>true});
 const body={profile:'z',provider:'gmail',connectionId,kind:'mail-identity'};
 const response=await handle(req('snapshot',body));assert.equal(response.status,200);
 assert.deepEqual((await response.json()).capabilities,{send:true,markRead:false,delete:true});
 const invalid={...service,snapshot:async a=>({accountKey:'fixture',profile:a.profile,kind:a.kind,address:'sender@example.invalid',capabilities:{send:true,markRead:false}})};
 const rejected=await createConnectOneHttp({service:invalid,allowedOrigin:origin,rateLimit:async()=>true})(req('snapshot',body));
 assert.equal(rejected.status,422);
});
test('mail-action API requires explicit action fields, confirmation and correct provider',async()=>{
 const f=httpFixture(),mailAction={action:'send',confirmed:false,to:['a@example.invalid'],subject:'x',body:'x'};
 const base={profile:'z',provider:'outlook',connectionId,kind:'mail-action',mailAction};
 assert.equal((await f.handle(req('snapshot',base))).status,400);
 assert.equal((await f.handle(req('snapshot',{...base,provider:'gmail',mailAction:{...mailAction,confirmed:true,action:'forward',expectedSender:'sender@example.invalid'}}))).status,400);
 assert.equal(f.calls.length,0);
});

import {validateGoogleRegistration} from './setup-gmail.mjs';
test('Google client credential setup validates web client and rejects shell/env injection',()=>{
 const id='123456-fixture.apps.googleusercontent.com',secret='GOCSPX-fixture_123456789';
 assert.deepEqual(validateGoogleRegistration(id,secret),{id,secret});
 for(const [a,b] of [[id+'\nCO_X=1',secret],[id,secret+'\nCO_X=1'],['https://evil.invalid',secret],[id,'short']])assert.throws(()=>validateGoogleRegistration(a,b),/INVALID_GOOGLE_REGISTRATION/);
});

test('mail writer verifies actual sender with same scoped grant before any mutation',async()=>{
 const account={profile:'z',provider:'outlook',id:connectionId,key:accountKey('z','outlook',connectionId)};
 let writes=0,reads=0;
 const writer=createMailWriter({account,enabled:true,now:()=>0,authorize:async()=>({accountKey:account.key,accessToken:'fixture',expiresAt:100000,scopes:['mail.send']}),fetcher:async(u,o)=>{assert.equal(o.headers.Authorization,'Bearer fixture');if(o.method==='GET'){reads++;return new Response(JSON.stringify({mail:'actual@example.invalid'}))}writes++;return new Response(null,{status:202})}});
 const payload={action:'send',confirmed:true,expectedSender:'wrong@example.invalid',to:['a@example.invalid'],subject:'x',body:'x'};
 await assert.rejects(writer(payload),/mail_sender_changed/);assert.equal(reads,1);assert.equal(writes,0);
 assert.equal((await writer({...payload,expectedSender:'actual@example.invalid'})).accepted,true);assert.equal(writes,1);
});

import {projectReplyTargets} from './reply-target.mjs';
test('reply target prefers Reply-To; wrong or changed target prevents sending',async()=>{
 const raw={id:'AAMk_test=',isDraft:false,from:{emailAddress:{address:'from@example.invalid'}},replyTo:[{emailAddress:{address:'reply@example.invalid'}}]};
 assert.deepEqual(projectReplyTargets(raw,raw.id),['reply@example.invalid']);
 assert.deepEqual(projectReplyTargets({...raw,replyTo:[]},raw.id),['from@example.invalid']);
 assert.throws(()=>projectReplyTargets({...raw,isDraft:true},raw.id),/mail_reply_target_unavailable/);
 const account={profile:'z',provider:'outlook',id:connectionId,key:accountKey('z','outlook',connectionId)};
 let writes=0;const writer=createMailWriter({account,enabled:true,now:()=>0,authorize:async()=>({accountKey:account.key,accessToken:'fixture',expiresAt:100000,scopes:['mail.send']}),fetcher:async(u,o)=>{if(o.method==='GET')return new Response(JSON.stringify(u.includes('/messages/')?raw:{mail:'sender@example.invalid'}));writes++;return new Response(null,{status:202})}});
 const payload={action:'reply',confirmed:true,expectedSender:'sender@example.invalid',messageId:raw.id,folder:'inbox',body:'reply',expectedReplyTo:['from@example.invalid']};
 await assert.rejects(writer(payload),/mail_reply_target_changed/);assert.equal(writes,0);
 assert.equal((await writer({...payload,expectedReplyTo:['reply@example.invalid']})).accepted,true);assert.equal(writes,1);
});

import {createGmailWriter,encodeGmailMime,GMAIL_SEND_SCOPE,buildGmailDelete} from './gmail-write.mjs';
test('Gmail send encodes UTF-8 safely, blocks header injection and verifies mailbox before mutation',async()=>{
 const account={profile:'z',provider:'gmail',id:connectionId,key:accountKey('z','gmail',connectionId)};
 const payload={action:'send',confirmed:true,expectedSender:'sender@example.invalid',to:['a@example.invalid'],cc:['b@example.invalid'],subject:'Árvíztűrő tükörfúrógép',body:'Szia!\nÜdv.'};
 const mime=Buffer.from(encodeGmailMime(payload),'base64url').toString('utf8');
 assert.ok(mime.includes('From: sender@example.invalid\r\nTo: a@example.invalid\r\nCc: b@example.invalid'));
 assert.ok(mime.includes('Subject: =?UTF-8?B?'));assert.ok(mime.includes(Buffer.from('Szia!\r\nÜdv.').toString('base64')));
 assert.throws(()=>encodeGmailMime({...payload,subject:'Hi\r\nBcc: other@example.invalid'}),/invalid_mail_action/);
 assert.throws(()=>encodeGmailMime({...payload,to:['a@example.invalid\r\nBcc: b@example.invalid']}),/invalid_mail_recipient/);
 let posts=0,reads=0;const opts={account,now:()=>0,authorize:async()=>({accountKey:account.key,accessToken:'fixture',expiresAt:100000,scopes:[GMAIL_SEND_SCOPE]}),fetcher:async(u,o)=>{if(o.method==='GET'){reads++;assert.equal(u,'https://gmail.googleapis.com/gmail/v1/users/me/profile');return new Response(JSON.stringify({emailAddress:'sender@example.invalid'}))}posts++;assert.equal(u,'https://gmail.googleapis.com/gmail/v1/users/me/messages/send');assert.deepEqual(Object.keys(JSON.parse(o.body)),['raw']);assert.equal(o.redirect,'error');return new Response(JSON.stringify({id:'abc123'}))}};
 await assert.rejects(createGmailWriter(opts)(payload),/mail_write_disabled/);assert.equal(reads,0);
 const writer=createGmailWriter({...opts,enabled:true});
 await assert.rejects(writer({...payload,expectedSender:'wrong@example.invalid'}),/mail_sender_changed/);assert.equal(posts,0);
 assert.equal((await writer(payload)).accepted,true);assert.equal(posts,1);
});


import {projectGmailSource,buildGmailRelated,encodeGmailRelated} from './gmail-related.mjs';
import {composePayload} from '../mail-compose.mjs';
const relatedMetadata={id:'original123',threadId:'thread123',labelIds:['INBOX'],payload:{headers:[{name:'From',value:'Example Sender <from@example.invalid>'},{name:'Reply-To',value:'"Reply, Person" <reply@example.invalid>'},{name:'Subject',value:'Árvíztűrő tükörfúrógép'},{name:'Message-ID',value:'<original@example.invalid>'},{name:'References',value:'<earlier@example.invalid>'}]}};
const relatedReply={action:'reply',confirmed:true,expectedSender:'sender@example.invalid',messageId:'original123',expectedReplyTo:['reply@example.invalid'],body:'Válasz'};
const relatedForward={action:'forward',confirmed:true,expectedSender:'sender@example.invalid',messageId:'original123',to:['receiver@example.invalid'],body:'Továbbítom'};
test('Gmail reply uses verified Reply-To and RFC threading metadata; ambiguous targets fail closed',()=>{
 const source=projectGmailSource(relatedMetadata,'original123');
 assert.deepEqual(source.targets,['reply@example.invalid']);
 const payload=encodeGmailRelated(buildGmailRelated(relatedReply),source);
 assert.equal(payload.threadId,'thread123');
 const wire=Buffer.from(payload.raw,'base64url').toString('utf8');
 assert.match(wire,/To: reply@example\.invalid\r\n/);
 assert.match(wire,/In-Reply-To: <original@example\.invalid>/);
 assert.match(wire,/References: <earlier@example\.invalid>\r\n <original@example\.invalid>/);
 for(const value of ['one@example.invalid, two@example.invalid','Name <reply@example.invalid>\r\nBcc: other@example.invalid']){
  const headers=relatedMetadata.payload.headers.map(h=>h.name==='Reply-To'?{...h,value}:h);
  assert.throws(()=>projectGmailSource({...relatedMetadata,payload:{headers}},'original123'),/mail_reply_target_unavailable/);
 }
 assert.throws(()=>projectGmailSource({...relatedMetadata,labelIds:['DRAFT']},'original123'),/mail_reply_target_unavailable/);
 assert.throws(()=>buildGmailRelated({...relatedReply,threadId:'spoof'}),/invalid_mail_action/);
});
test('Gmail forward includes exact original EML as attachment and starts independent thread',()=>{
 const original=Buffer.from('From: a@example.invalid\r\nSubject: test\r\n\r\nOriginal body\r\n');
 const payload=encodeGmailRelated(buildGmailRelated(relatedForward),projectGmailSource(relatedMetadata,'original123',{reply:false}),original);
 assert.equal('threadId' in payload,false);
 const wire=Buffer.from(payload.raw,'base64url').toString('utf8');
 assert.match(wire,/filename="forwarded-message.eml"/);
 assert.ok(wire.replace(/\r\n/g,'').includes(original.toString('base64')));
 assert.throws(()=>buildGmailRelated({...relatedForward,confirmed:false}),/mail_action_confirmation_required/);
 assert.throws(()=>encodeGmailRelated(buildGmailRelated(relatedForward),{subject:'x'},Buffer.alloc(5*1024*1024+1)),/invalid_mail_action/);
});
test('Gmail writer verifies recipient again and sends once, with original thread for reply only',async()=>{
 const account={profile:'z',provider:'gmail',id:connectionId,key:accountKey('z','gmail',connectionId)};
 const original=Buffer.from('From: from@example.invalid\r\n\r\nOriginal');
 const posts=[];
 const writer=createGmailWriter({account,enabled:true,now:()=>0,authorize:async()=>({accountKey:account.key,accessToken:'fixture',expiresAt:100000,scopes:[GMAIL_SEND_SCOPE]}),fetcher:async(u,o)=>{
  if(o.method==='POST'){posts.push(JSON.parse(o.body));return new Response(JSON.stringify({id:'sent123'}))}
  if(u.endsWith('/profile'))return new Response(JSON.stringify({emailAddress:'sender@example.invalid'}));
  if(u.endsWith('format=raw'))return new Response(JSON.stringify({id:'original123',labelIds:['INBOX'],raw:original.toString('base64url')}));
  return new Response(JSON.stringify(relatedMetadata));
 }});
 await assert.rejects(writer({...relatedReply,expectedReplyTo:['wrong@example.invalid']}),/mail_reply_target_changed/);
 assert.equal(posts.length,0);
 assert.deepEqual(await writer(relatedReply),{action:'reply',accepted:true});
 assert.deepEqual(await writer(relatedForward),{action:'forward',accepted:true});
 assert.equal(posts.length,2);assert.equal(posts[0].threadId,'thread123');assert.equal('threadId' in posts[1],false);
});
test('Gmail related API validates without Graph folders and projects reply target only',async()=>{
 let calls=0;
 const service={begin:async()=>{},complete:async()=>{},connections:async()=>{},snapshot:async a=>{calls++;return {accountKey:'fixture',profile:a.profile,kind:a.kind,messageId:a.messageId,targets:['reply@example.invalid'],secret:'leak',result:{action:a.mailAction?.action,accepted:true}}}};
 const handle=createConnectOneHttp({service,allowedOrigin:origin,rateLimit:async()=>true});
 const base={profile:'z',provider:'gmail',connectionId,kind:'reply-target',messageId:'original123'};
 assert.equal((await handle(req('snapshot',{...base,folder:'inbox'}))).status,400);
 assert.equal(calls,0);
 const r=await handle(req('snapshot',base));assert.equal(r.status,200);assert.deepEqual((await r.json()).targets,['reply@example.invalid']);
 for(const mailAction of [relatedReply,relatedForward]){
  const res=await handle(req('snapshot',{profile:'z',provider:'gmail',connectionId,kind:'mail-action',mailAction}));
  assert.equal(res.status,200);assert.deepEqual((await res.json()).result,{action:mailAction.action,accepted:true});
 }
});
test('Composer supports Gmail message IDs without Outlook folder and retains Graph folder requirement',()=>{
 const input={action:'reply',messageId:'original123',body:'Reply'};
 assert.deepEqual(composePayload({...input,provider:'gmail'}),{...input,confirmed:true});
 assert.throws(()=>composePayload(input),/invalid_mail_action/);
 assert.throws(()=>composePayload({...input,provider:'gmail',folder:'inbox'}),/invalid_mail_action/);
});


import {buildGmailMarkRead,GMAIL_MODIFY_SCOPE} from './gmail-write.mjs';
test('Gmail delete moves a message to Trash using gmail.modify and verifies the provider result',async()=>{
 const account={profile:'z',provider:'gmail',id:connectionId,key:accountKey('z','gmail',connectionId)};
 const payload={action:'delete',confirmed:true,expectedSender:'sender@example.invalid',messageId:'original123'};
 const calls=[];let reads=0;
 const opts={account,enabled:true,now:()=>0,authorize:async({requiredScope})=>{assert.equal(requiredScope,GMAIL_MODIFY_SCOPE);return {accountKey:account.key,accessToken:'fixture',expiresAt:100000,scopes:[requiredScope]}},fetcher:async(url,o)=>{
  if(o.method==='GET'){reads++;return new Response(JSON.stringify({emailAddress:'sender@example.invalid'}))}
  calls.push({url,options:o});
  return new Response(JSON.stringify({id:'original123',labelIds:['INBOX','TRASH']}));
 }};
 assert.deepEqual(buildGmailDelete(payload),{action:'delete',sender:'sender@example.invalid',messageId:'original123'});
 await assert.rejects(createGmailWriter(opts)(payload),/mail_write_disabled/);assert.equal(reads,0);
 const writer=createGmailWriter({...opts,enabled:false,deleteEnabled:true});
 for(const bad of [{confirmed:false},{messageId:'../x'},{folder:'inbox'},{url:'https://evil.invalid'}])await assert.rejects(writer({...payload,...bad}),/invalid_mail_action|mail_action_confirmation_required/);
 await assert.rejects(createGmailWriter({...opts,deleteEnabled:true,authorize:async()=>({accountKey:account.key,accessToken:'fixture',expiresAt:100000,scopes:[GMAIL_SEND_SCOPE]})})(payload),/mail_write_consent_required/);
 await assert.rejects(writer({...payload,expectedSender:'wrong@example.invalid'}),/mail_sender_changed/);
 assert.equal(calls.length,0);
 assert.deepEqual(await writer(payload),{action:'delete',accepted:true});
 await assert.rejects(writer({action:'send',confirmed:true,expectedSender:'sender@example.invalid',to:['a@example.invalid'],subject:'x',body:'x'}),/mail_write_disabled/);
 await assert.rejects(writer({action:'mark-read',confirmed:true,expectedSender:'sender@example.invalid',messageId:'original123',isRead:true}),/mail_write_disabled/);
 assert.equal(reads,2);assert.equal(calls.length,1);
 assert.equal(calls[0].url,'https://gmail.googleapis.com/gmail/v1/users/me/messages/original123/trash');
 assert.equal(calls[0].options.method,'POST');assert.equal(Object.hasOwn(calls[0].options,'body'),false);
 assert.equal(calls[0].options.redirect,'error');
 const noTrash=createGmailWriter({...opts,enabled:false,deleteEnabled:true,fetcher:async(url,o)=>o.method==='GET'?new Response(JSON.stringify({emailAddress:'sender@example.invalid'})):new Response(JSON.stringify({id:'original123',labelIds:['INBOX']}))});
 await assert.rejects(noTrash(payload),/mail_action_outcome_unknown/);
});

test('Gmail mark-read requires separate opt-in, exact action, scoped grant and verified mailbox',async()=>{
 const account={profile:'z',provider:'gmail',id:connectionId,key:accountKey('z','gmail',connectionId)};
 const payload={action:'mark-read',confirmed:true,expectedSender:'sender@example.invalid',messageId:'original123',isRead:true};
 let reads=0;const writes=[];
 const opts={account,enabled:true,now:()=>0,authorize:async({requiredScope})=>{assert.equal(requiredScope,GMAIL_MODIFY_SCOPE);return {accountKey:account.key,accessToken:'fixture',expiresAt:100000,scopes:[requiredScope]}},fetcher:async(u,o)=>{
  if(o.method==='GET'){reads++;return new Response(JSON.stringify({emailAddress:'sender@example.invalid'}))}
  assert.equal(u,'https://gmail.googleapis.com/gmail/v1/users/me/messages/original123/modify');
  const body=JSON.parse(o.body);writes.push(body);return new Response(JSON.stringify({id:'original123',labelIds:body.removeLabelIds?['INBOX']:['INBOX','UNREAD']}));
 }};
 await assert.rejects(createGmailWriter(opts)(payload),/mail_write_disabled/);assert.equal(reads,0);
 const writer=createGmailWriter({...opts,markReadEnabled:true});
 for(const bad of [{confirmed:false},{messageId:'../x'},{folder:'inbox'},{isRead:'true'},{addLabelIds:['TRASH']}])await assert.rejects(writer({...payload,...bad}),/invalid_mail_action|mail_action_confirmation_required/);
 await assert.rejects(createGmailWriter({...opts,markReadEnabled:true,authorize:async()=>({accountKey:account.key,accessToken:'fixture',expiresAt:100000,scopes:[GMAIL_SEND_SCOPE]})})(payload),/mail_write_consent_required/);
 await assert.rejects(writer({...payload,expectedSender:'wrong@example.invalid'}),/mail_sender_changed/);
 assert.equal(writes.length,0);
 assert.deepEqual(await writer(payload),{action:'mark-read',accepted:true});
 assert.deepEqual(await writer({...payload,isRead:false}),{action:'mark-read',accepted:true});
 assert.deepEqual(writes,[{removeLabelIds:['UNREAD']},{addLabelIds:['UNREAD']}]);
});
test('mail-action API accepts only confirmed provider-specific recoverable delete operations',async()=>{
 const calls=[];
 const service={begin:async()=>{},complete:async()=>{},connections:async()=>[],snapshot:async a=>{calls.push(a);return {accountKey:'fixture',profile:a.profile,kind:a.kind,result:{action:a.mailAction.action,accepted:true}}}};
 const handle=createConnectOneHttp({service,allowedOrigin:origin,rateLimit:async()=>true});
 const gmail={profile:'z',provider:'gmail',connectionId,kind:'mail-action',mailAction:{action:'delete',confirmed:true,expectedSender:'sender@example.invalid',messageId:'original123'}};
 for(const bad of [{...gmail,mailAction:{...gmail.mailAction,folder:'inbox'}},{...gmail,mailAction:{...gmail.mailAction,ownerId:'foreign'}},{...gmail,mailAction:{...gmail.mailAction,permanent:true}}])assert.equal((await handle(req('snapshot',bad))).status,400);
 const g=await handle(req('snapshot',gmail));assert.equal(g.status,200);assert.deepEqual((await g.json()).result,{action:'delete',accepted:true});
 const outlook={profile:'z',provider:'outlook',connectionId,kind:'mail-action',mailAction:{action:'delete',confirmed:true,expectedSender:'sender@example.invalid',messageId:'AAMk_test=',folder:'inbox'}};
 const o=await handle(req('snapshot',outlook));assert.equal(o.status,200);assert.deepEqual((await o.json()).result,{action:'delete',accepted:true});
 assert.equal(calls.length,2);
});
test('Gmail mark-read API rejects client label operations and projects acceptance only',async()=>{
 let calls=0;const service={begin:async()=>{},complete:async()=>{},connections:async()=>{},snapshot:async a=>{calls++;return {accountKey:'fixture',profile:a.profile,kind:a.kind,result:{action:a.mailAction.action,accepted:true,secret:'leak'}}}};
 const handle=createConnectOneHttp({service,allowedOrigin:origin,rateLimit:async()=>true});
 const action={action:'mark-read',confirmed:true,expectedSender:'sender@example.invalid',messageId:'original123',isRead:true};
 const base={profile:'z',provider:'gmail',connectionId,kind:'mail-action'};
 const bad=await handle(req('snapshot',{...base,mailAction:{...action,removeLabelIds:['INBOX']}}));assert.equal(bad.status,400);assert.equal(calls,0);
 const good=await handle(req('snapshot',{...base,mailAction:action}));assert.equal(good.status,200);assert.deepEqual((await good.json()).result,{action:'mark-read',accepted:true});assert.equal(calls,1);
});

test('Gmail label requests are account-bound and reject arbitrary filters or other providers',async()=>{
 const calls=[];const service={begin:async()=>{},complete:async()=>{},connections:async()=>{},snapshot:async a=>{calls.push(a);return {accountKey:'fixture',profile:a.profile,kind:a.kind,gmailLabel:a.gmailLabel,data:a.kind==='gmail-labels'?[{id:'INBOX',name:'Beérkezett',unread:null,secret:'leak'}]:7}}};
 const handle=createConnectOneHttp({service,allowedOrigin:origin,rateLimit:async()=>true}),base={profile:'z',provider:'gmail',connectionId};
 for(const body of [{...base,kind:'gmail-labels',gmailLabel:'INBOX'},{...base,kind:'gmail-label-count',gmailLabel:'../x'},{...base,provider:'outlook',kind:'gmail-label-count',gmailLabel:'INBOX'},{...base,kind:'gmail-label-count',gmailLabel:'INBOX',q:'from:x'}])assert.equal((await handle(req('snapshot',body))).status,400);
 assert.equal(calls.length,0);
 const list=await handle(req('snapshot',{...base,kind:'gmail-labels'}));assert.equal(list.status,200);assert.equal(JSON.stringify(await list.json()).includes('leak'),false);
 const count=await handle(req('snapshot',{...base,kind:'gmail-label-count',gmailLabel:'INBOX'}));assert.equal(count.status,200);assert.equal((await count.json()).data,7);
});


test('Account settings endpoint permits only exact preferences on authorized connection',async()=>{
 const calls=[];const service={begin:async()=>{},complete:async()=>{},connections:async()=>[],snapshot:async a=>{calls.push(a);return {accountKey:'fixture',profile:a.profile,kind:a.kind,data:a.preferences}}};
 const handle=createConnectOneHttp({service,allowedOrigin:origin,rateLimit:async()=>true}),base={profile:'z',provider:'gmail',connectionId,kind:'account-preferences'};
 const preferences={name:'Test',color:'#aabbcc',signature:'Signature'};
 for(const patch of [{preferences:{...preferences,color:'url(x)'}},{preferences:{...preferences,provider:'outlook'}},{preferences:{...preferences,signature:'x'.repeat(2001)}},{preferences,ownerId:'foreign'}])assert.equal((await handle(req('snapshot',{...base,...patch}))).status,400);
 assert.equal(calls.length,0);
 const good=await handle(req('snapshot',{...base,preferences}));assert.equal(good.status,200);assert.deepEqual((await good.json()).data,preferences);
});

test('Outlook unread count is read-only and refuses invalid folder or provider',async()=>{
 const calls=[];const service={begin:async()=>{},complete:async()=>{},connections:async()=>[],snapshot:async a=>{calls.push(a);return {accountKey:'fixture',profile:a.profile,kind:a.kind,folder:a.folder,data:8}}};
 const handle=createConnectOneHttp({service,allowedOrigin:origin,rateLimit:async()=>true}),base={profile:'z',provider:'outlook',connectionId,kind:'folder-count',folder:'inbox'};
 for(const patch of [{folder:'../x'},{provider:'gmail'},{folder:undefined},{q:'test'}])assert.equal((await handle(req('snapshot',{...base,...patch}))).status,400);
 assert.equal(calls.length,0);
 const good=await handle(req('snapshot',base));assert.equal(good.status,200);assert.equal((await good.json()).data,8);
});


test('Smart folder list/save accepts only explicit rule fields and profile scope',async()=>{
 const calls=[];const rule={id:'11111111-1111-4111-8111-111111111111',name:'Munka',query:'',unreadOnly:false,accountKeys:null};
 const service={begin:async()=>{},complete:async()=>{},connections:async()=>[],snapshot:async()=>{},smartFolders:async a=>{calls.push(a);return a.rules??[rule]}};
 const handle=createConnectOneHttp({service,allowedOrigin:origin,rateLimit:async()=>true}),base={profile:'z',smartFolderAction:'save'};
 for(const patch of [{rules:[{...rule,ownerId:'foreign'}]},{rules:[{...rule,accountKeys:['bad']}]},{rules:[rule],ownerId:'foreign'},{smartFolderAction:'list',rules:[rule]}])assert.equal((await handle(req('connections',{...base,...patch}))).status,400);
 assert.equal(calls.length,0);
 const saved=await handle(req('connections',{...base,rules:[rule]}));assert.equal(saved.status,200);assert.deepEqual((await saved.json()).smartFolders,[rule]);assert.equal(calls[0].profile,'z');
 const loaded=await handle(req('connections',{profile:'z',smartFolderAction:'list'}));assert.equal(loaded.status,200);assert.deepEqual((await loaded.json()).smartFolders,[rule]);
});


test('notification device request permits only exact account-bound status/enable/disable',async()=>{
 const calls=[];const service={begin:async()=>{},complete:async()=>{},connections:async()=>[],snapshot:async a=>{calls.push(a);return {accountKey:'fixture',profile:a.profile,kind:a.kind,data:{registered:true,active:true,privateKey:'not-returned'}}}};
 const handle=createConnectOneHttp({service,allowedOrigin:origin,rateLimit:async()=>true}),base={profile:'z',provider:'gmail',connectionId,kind:'notification-device',action:'enable',endpoint:'https://fcm.googleapis.com/fcm/send/'+'x'.repeat(100)};
 for(const patch of [{action:'send'},{endpoint:'x'},{ownerId:'foreign'},{deviceId:'arbitrary'}])assert.equal((await handle(req('snapshot',{...base,...patch}))).status,400);
 assert.equal(calls.length,0);
 const good=await handle(req('snapshot',base));assert.equal(good.status,200);assert.deepEqual((await good.json()).data,{registered:true,active:true});
});


test('Native widget secret is accepted only by explicit read-only route, pairing requires distinct browser service',async()=>{
 const calls=[];const widget={profile:'z',version:1,type:'mail'};
 const service={begin:async()=>{},complete:async()=>{},snapshot:async()=>{throw Error('unauthorized_profile')},connections:async()=>[],nativeWidgetSnapshot:async a=>{calls.push(a);return widget},widgetPair:async a=>{calls.push(a);return {paired:a.action==='pair'}}};
 const handle=createConnectOneHttp({service,allowedOrigin:origin,rateLimit:async()=>true});
 const w={type:'mail',connectionIds:null,maxRows:5,days:7,firstDay:'mon',unreadOnly:false,showTitles:false};
 const body={profile:'z',nativeWidgetRequest:w};
 assert.equal((await handle(req('connections',body))).status,401);
 const r=req('connections',body);r.headers.set('Authorization','Bearer '+'a'.repeat(43));
 assert.equal((await handle(r)).status,200);assert.equal(calls[0].secret,'a'.repeat(43));
 assert.equal((await handle(req('connections',{profile:'z',widgetPairAction:'pair',keyHash:'a'.repeat(64),showTitles:false}))).status,200);
 assert.equal((await handle(req('connections',{profile:'z',widgetPairAction:'pair',keyHash:'a'.repeat(64),showTitles:false,ownerId:'foreign'}))).status,400);
});

test('widget HTTP routes return exactly requested V1/V2, reject mismatched version, type and profile',async()=>{
 const w={type:'mail',connectionIds:null,maxRows:5,days:7,firstDay:'mon',unreadOnly:false,showTitles:false};
 let override={};
 const reply=async a=>({profile:a.profile,version:a.request.version??1,type:a.request.type,...override});
 const service={begin:async()=>{},complete:async()=>{},snapshot:async()=>{},connections:async()=>[],nativeWidgetSnapshot:reply,widgetSnapshot:reply};
 const handle=createConnectOneHttp({service,allowedOrigin:origin,rateLimit:async()=>true});
 for(const route of ['nativeWidgetRequest','widgetRequest']){
  const send=async v=>{const r=req('connections',{profile:'z',[route]:v});if(route==='nativeWidgetRequest')r.headers.set('Authorization','Bearer '+'a'.repeat(43));return handle(r)};
  for(const v of [w,{...w,version:2,showDetails:false,showPreview:false}]){
   override={};const ok=await send(v);assert.equal(ok.status,200);assert.equal((await ok.json()).widget.version,v.version??1);
   for(const patch of [{version:v.version===2?1:2},{profile:'m'},{type:'agenda'}]){override=patch;assert.ok((await send(v)).status>=400)}
  }
 }
});


import {projectMailCapabilities} from './service.mjs';
test('delete-only mailbox capabilities never expose send or mark-read',()=>{
 const grant={mailCapabilities:{send:true,markRead:true,delete:true}};
 assert.deepEqual(projectMailCapabilities({grant,provider:'outlook',registrations:{outlook:{mailWrite:false,mailDelete:true}}}),{send:false,markRead:false,delete:true});
 assert.deepEqual(projectMailCapabilities({grant,provider:'gmail',registrations:{gmail:{mailWrite:false,mailDelete:true,markRead:true}}}),{send:false,markRead:false,delete:true});
 assert.deepEqual(projectMailCapabilities({grant,provider:'gmail',registrations:{gmail:{mailWrite:true,mailDelete:false,markRead:false}}}),{send:true,markRead:false,delete:false});
});

test('calendar reminder read response preserves only validated metadata',async()=>{
 const service={begin:async()=>{},complete:async()=>{},connections:async()=>{},snapshot:async a=>{
  assert.equal(a.includeCalendarReminders,true);assert.equal(a.widgetMetadata,true);
  return {accountKey:'fixture',kind:a.kind,rows:[{key:'r',accountKey:'fixture',profile,kind:'calendar',id:'fixture',title:'Fixture',start:'2026-12-30T11:00:00Z',end:'2026-12-30T12:00:00Z',location:'Fixture street',reminders:{source:'custom',items:[{method:'popup',minutes:30,token:'leak'}],token:'leak'},accessToken:'leak'}],warnings:[],pages:1,complete:true,paginationComplete:true};
 }};
 const handle=createConnectOneHttp({service,allowedOrigin:origin,rateLimit:async()=>true});
 const r=await handle(req('snapshot',{profile,provider,connectionId,kind:'calendar',window:{start:'2026-12-30T00:00:00Z',end:'2026-12-31T00:00:00Z'}}));
 assert.equal(r.status,200);const data=await r.json();assert.equal(data.rows[0].location,'Fixture street');assert.deepEqual(data.rows[0].reminders,{source:'custom',items:[{method:'popup',minutes:30}]});assert.equal(JSON.stringify(data).includes('leak'),false);
});
test('calendar reminder action rejects unconfirmed or foreign fields before service',async()=>{
 const calls=[];const service={begin:async()=>{},complete:async()=>{},connections:async()=>{},snapshot:async a=>{calls.push(a);return {accountKey:'fixture',profile,kind:a.kind,result:{eventId:a.calendarReminderAction.eventId,accepted:true,token:'leak'}}}};
 const handle=createConnectOneHttp({service,allowedOrigin:origin,rateLimit:async()=>true});
 const action={eventId:'fixture',eventStart:'2026-12-30T11:00:00Z',confirmed:true,mode:'custom',items:[{method:'popup',minutes:15}],expected:{source:'custom',items:[]}};
 const body={profile,provider,connectionId,kind:'calendar-reminder-action',calendarReminderAction:action};
 for(const calendarReminderAction of [{...action,confirmed:false},{...action,eventId:'../foreign'},{...action,title:'change'}])assert.equal((await handle(req('snapshot',{...body,calendarReminderAction}))).status,400);
 assert.equal(calls.length,0);
 const res=await handle(req('snapshot',body));assert.equal(res.status,200);assert.deepEqual((await res.json()).result,{eventId:'fixture',accepted:true});
});

test('departure API denies unconfirmed and foreign fields and projects only status',async()=>{
 const calls=[];const service={begin:async()=>{},complete:async()=>{},connections:async()=>{},snapshot:async a=>{calls.push(a);return {accountKey:'fixture',profile,kind:a.kind,data:{registered:true,state:'pending',dueAt:1798620000000,token:'leak'}}}};
 const handle=createConnectOneHttp({service,allowedOrigin:origin,rateLimit:async()=>true});
 const action={action:'enroll',endpoint:'https://fcm.googleapis.com/fcm/send/'+ 'a'.repeat(80),eventId:'fixture',eventStart:1798622400000,departureAt:1798620000000,confirmed:true};
 const body={profile,provider,connectionId,kind:'departure-action',departureAction:action};
 for(const departureAction of [{...action,confirmed:false},{...action,ownerId:'foreign'},{...action,departureAt:action.eventStart}])assert.equal((await handle(req('snapshot',{...body,departureAction}))).status,400);
 assert.equal(calls.length,0);
 const res=await handle(req('snapshot',body));assert.equal(res.status,200);assert.deepEqual((await res.json()).data,{registered:true,state:'pending',dueAt:1798620000000});
});

test('HTTP mail snapshot preserves only valid optional sender domain',async()=>{
 for(const senderDomain of [null,{},'allegro.hu/','news@allegro.hu','allegro..hu','a'.repeat(254)]){
  const f=httpFixture({senderDomain});const res=await f.handle(req('snapshot',{profile,provider,connectionId,kind:'mail'}));assert.equal(res.status,200);const data=await res.json();assert.equal('senderDomain' in data.rows[0],false);assert.equal('senderAddress' in data.rows[0],false);assert.equal(data.rows[0].sender,'Fixture Sender');
 }
});

 test('HTTP mail snapshot preserves only approved exact brand hint with matching domain',async()=>{
 for(const [senderDomain,senderBrandHint,expected] of [['menedzserpraxis.hu','adopraxis',true],['example.invalid','adopraxis',false],['menedzserpraxis.hu','unknown',false]]){const f=httpFixture({senderDomain,senderBrandHint});const res=await f.handle(req('snapshot',{profile,provider,connectionId,kind:'mail'}));assert.equal(res.status,200);const data=await res.json();assert.equal('senderBrandHint' in data.rows[0],expected);if(expected)assert.equal(data.rows[0].senderBrandHint,'adopraxis');assert.equal('senderAddress' in data.rows[0],false);}
 });
