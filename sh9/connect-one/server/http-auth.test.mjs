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
function httpFixture({deny=false,fail=false}={}){
 const calls=[];
 const service={
  begin:async args=>{calls.push(args);if(fail)throw Error('sensitive provider detail');return {authorizationUrl:'https://example.invalid/authorize',accessToken:'leak'}},
  complete:async args=>{calls.push(args);return {connectionId,profile,provider,refreshToken:'leak'}},
  connections:async args=>{calls.push(args);return [{connectionId,profile,provider,status:'active',envelope:'leak'}]},
  snapshot:async args=>{calls.push(args);return {accountKey:'fixture',kind:args.kind,rows:[{key:'r',accountKey:'fixture',profile,kind:'mail',id:'message',title:'Fixture',at:'2026-12-26T09:00:00Z',unread:true,accessToken:'leak'}],warnings:[],pages:1,complete:true,paginationComplete:true,refreshToken:'leak'}}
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
 const snapshot=await f.handle(req('snapshot',{profile,provider,connectionId,kind:'mail'}));const data=await snapshot.json();assert.equal(data.rows[0].title,'Fixture');assert.equal(JSON.stringify(data).includes('leak'),false);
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
test('mail-action API requires explicit action fields, confirmation and correct provider',async()=>{
 const f=httpFixture(),mailAction={action:'send',confirmed:false,to:['a@example.invalid'],subject:'x',body:'x'};
 const base={profile:'z',provider:'outlook',connectionId,kind:'mail-action',mailAction};
 assert.equal((await f.handle(req('snapshot',base))).status,400);
 assert.equal((await f.handle(req('snapshot',{...base,provider:'gmail',mailAction:{...mailAction,confirmed:true,action:'forward',expectedSender:'sender@example.invalid'}}))).status,403);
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

import {createGmailWriter,encodeGmailMime,GMAIL_SEND_SCOPE} from './gmail-write.mjs';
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
