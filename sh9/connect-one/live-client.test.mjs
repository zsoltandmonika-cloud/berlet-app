import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createConnectOneClient} from './live-client.mjs';
import {createExistingShoSessionReader} from './sho-session-reader.mjs';
import {consumeOAuthMessage} from './oauth-handoff.mjs';
import {createOAuthCallbackPage} from './server/oauth-callback-page.mjs';
import {LIVE_CONFIG} from './live-config.mjs';
import {accountKey} from './account-model.mjs';
const apiOrigin='https://example.invalid',callbackUrl=apiOrigin+'/callback';
const profile='m',provider='gmail',connectionId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const session={ownerId:connectionId,sessionId:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',accessToken:'fixture-token'};
const connection={profile,provider,connectionId,status:'active'};
const state='a'.repeat(43), challenge='b'.repeat(43);
const response=(data,status=200)=>({ok:status<300,status,json:async()=>data});
const make=(fetcher,getSession=async()=>session)=>createConnectOneClient({apiOrigin,callbackUrl,fetcher,getSession});
test('pilot disabled by default; API origin and callback must share exact HTTPS origin',()=>{
 assert.equal(LIVE_CONFIG.enabled,false);
 for(const patch of [{apiOrigin:'http://example.invalid'},{apiOrigin:apiOrigin+'/path'},{callbackUrl:'https://other.invalid/callback'}])assert.throws(()=>createConnectOneClient({apiOrigin,callbackUrl,getSession:async()=>session,...patch}),/invalid_live_configuration/);
});
test('list verifies profile and removes internal response fields; fixed request origin',async()=>{
 const api=make(async(u,o)=>{assert.equal(u,apiOrigin+'/connect-one/v1/connections');assert.equal(o.headers.Authorization,'Bearer fixture-token');assert.equal(o.redirect,'error');assert.equal(o.credentials,'omit');assert.deepEqual(JSON.parse(o.body),{profile});return response({connections:[{...connection,refreshToken:'not-exposed'}]})});
 assert.deepEqual(await api.connections(profile),[connection]);
 await assert.rejects(make(async()=>response({connections:[{...connection,profile:'z'}]})).connections(profile),/invalid_live_response/);
});
test('session change during request rejects old data',async()=>{
 let n=0;const api=make(async()=>response({connections:[connection]}),async()=>++n===1?session:{...session,sessionId:'other'});
 await assert.rejects(api.connections(profile),/session_changed/);
});
test('OAuth begin validates exact authority, callback and PKCE',async()=>{
 const u=new URL('https://accounts.google.com/o/oauth2/v2/auth');
 for(const [k,v] of Object.entries({redirect_uri:callbackUrl,response_type:'code',code_challenge_method:'S256',state,code_challenge:challenge}))u.searchParams.set(k,v);
 assert.equal((await make(async()=>response({authorizationUrl:u.href})).begin(profile,provider)).state,state);
 for(const url of [u.href.replace('accounts.google.com','evil.invalid'),u.href.replace('S256','plain'),u.href.replace(encodeURIComponent(callbackUrl),encodeURIComponent('https://evil.invalid'))])await assert.rejects(make(async()=>response({authorizationUrl:url})).begin(profile,provider),/unsafe_authorization_url/);
});
test('OAuth callback must match popup origin and state',()=>{
 const popup={},data={type:'sho-connect-one-oauth-v1',state,code:'fixture'};
 const binding={popup,callbackOrigin:apiOrigin,state};
 assert.deepEqual(consumeOAuthMessage({source:popup,origin:apiOrigin,data},binding),{code:'fixture',state});
 for(const event of [{source:{},origin:apiOrigin,data},{source:popup,origin:'https://evil.invalid',data},{source:popup,origin:apiOrigin,data:{...data,state:'b'.repeat(43)}}])assert.equal(consumeOAuthMessage(event,binding),null);
});
test('callback page uses nonce CSP and no-store without embedding authorization code',async()=>{
 const r=createOAuthCallbackPage({shoOrigin:'https://sho.example.invalid'})();
 assert.equal(r.headers.get('cache-control'),'no-store, private');assert.match(r.headers.get('content-security-policy'),/script-src 'nonce-/);const html=await r.text();assert.ok(html.includes('https://sho.example.invalid')&&html.includes('history.replaceState'));assert.ok(!html.includes('fixture-token'));
});
test('snapshot rejects cross-account data; partial results cannot claim complete',async()=>{
 const key=accountKey(profile,provider,connectionId);
 const row={id:'fixture',accountKey:key,profile,kind:'mail',title:'Synthetic',at:'2026-12-26T09:00:00Z',unread:true,refreshToken:'not-exposed'};
 const base={accountKey:key,kind:'mail',rows:[row],warnings:[{code:'page_limit'}],complete:true,paginationComplete:false};
 const result=await make(async()=>response(base)).snapshot(profile,connection,{kind:'mail'});
 assert.equal(result.complete,false);assert.equal(result.rows[0].title,'Synthetic');assert.equal('refreshToken' in result.rows[0],false);
 await assert.rejects(make(async()=>response({...base,rows:[{...row,profile:'z'}]})).snapshot(profile,connection,{kind:'mail'}),/invalid_live_response/);
});
test('session reader verifies existing user and current profile',async()=>{
 let active=profile;
 const client={auth:{getSession:async()=>({data:{session:{access_token:session.accessToken}}}),getUser:async()=>({data:{user:{id:session.ownerId}}})}};
 const read=createExistingShoSessionReader({client,currentProfile:()=>active,decodePayload:()=>({sub:session.ownerId,session_id:session.sessionId})});
 assert.deepEqual(await read(profile),session);active='z';assert.equal(await read(profile),null);
});

test('readMessage binds requested connection, profile and message ID; returns plain text only',async()=>{
 const conn={...connection,provider:'outlook'},key=accountKey(profile,conn.provider,connectionId),messageId='AAMk_fixture=';
 const detail={id:messageId,title:'Fixture',from:null,to:[],cc:[],at:'2026-12-26T09:00:00Z',unread:true,hasAttachments:false,body:'<img src="https://evil.invalid">',bodyTruncated:false,recipientsTruncated:false,token:'leak'};
 const data={accountKey:key,profile,kind:'mail-detail',detail};
 const api=make(async(u,o)=>{assert.equal(u,apiOrigin+'/connect-one/v1/snapshot');assert.deepEqual(JSON.parse(o.body),{profile,provider:'outlook',connectionId,kind:'mail-detail',messageId});return response(data)});
 const r=await api.readMessage(profile,conn,{messageId});assert.equal(r.body,detail.body);assert.equal('token' in r,false);
 for(const bad of [{...data,profile:'z'},{...data,accountKey:'foreign'},{...data,detail:{...detail,id:'other'}}])await assert.rejects(make(async()=>response(bad)).readMessage(profile,conn,{messageId}),/invalid_live_response/);
});

test('attachment client rejects foreign profile, message and attachment IDs',async()=>{
 const conn={...connection,provider:'outlook'},key=accountKey(profile,conn.provider,connectionId),messageId='AAMk_fixture=',attachmentId='AAMk_file=';
 const row={id:attachmentId,name:'test.pdf',size:3,kind:'file',isInline:false,contentBytes:'YWJj'};
 const data={accountKey:key,profile,kind:'attachment-file',messageId,data:row};
 const api=make(async(u,o)=>{assert.deepEqual(JSON.parse(o.body),{profile,provider:'outlook',connectionId,kind:'attachment-file',messageId,attachmentId});return response(data)});
 assert.equal((await api.attachments(profile,conn,{messageId,attachmentId})).contentBytes,'YWJj');
 for(const bad of [{...data,profile:'z'},{...data,messageId:'other'},{...data,accountKey:'foreign'}])await assert.rejects(make(async()=>response(bad)).attachments(profile,conn,{messageId,attachmentId}),/invalid_live_response/);
});

test('folder snapshot validates echoed folder and refuses unknown folder before network',async()=>{
 const conn={...connection,provider:'outlook'},key=accountKey(profile,conn.provider,connectionId),base={accountKey:key,kind:'mail',folder:'sentitems',rows:[],warnings:[],complete:true,paginationComplete:true};
 const api=make(async(u,o)=>{assert.equal(JSON.parse(o.body).folder,'sentitems');return response(base)});
 assert.equal((await api.snapshot(profile,conn,{kind:'mail',folder:'sentitems'})).complete,true);
 await assert.rejects(api.snapshot(profile,conn,{kind:'mail',folder:'../x'}),/invalid_mail_folder/);
 await assert.rejects(make(async()=>response({...base,folder:'inbox'})).snapshot(profile,conn,{kind:'mail',folder:'sentitems'}),/invalid_live_response/);
});

import {composePayload} from './mail-compose.mjs';
test('compose payload and write client require explicit confirmation and deployment flag',async()=>{
 const payload=composePayload({action:'send',to:'a@example.invalid; b@example.invalid',cc:'c@example.invalid',subject:'Fixture',body:'Body'});
 assert.deepEqual(payload.to,['a@example.invalid','b@example.invalid']);assert.equal(payload.confirmed,true);
 assert.throws(()=>composePayload({action:'send',to:'invalid',body:'x'}),/invalid_mail_recipient/);
 const conn={...connection,provider:'outlook'},key=accountKey(profile,conn.provider,connectionId);
 let calls=0;const api=createConnectOneClient({apiOrigin,callbackUrl,getSession:async()=>session,mailWriteEnabled:true,fetcher:async(u,o)=>{calls++;assert.deepEqual(JSON.parse(o.body).mailAction,payload);return response({accountKey:key,profile,kind:'mail-action',result:{action:'send',accepted:true}})}});
 await assert.rejects(make(async()=>{throw Error('must_not_fetch')}).mailAction(profile,conn,{mailAction:payload}),/mail_write_disabled/);
 await assert.rejects(api.mailAction(profile,conn,{mailAction:{...payload,confirmed:false}}),/invalid_mail_action/);
 assert.equal((await api.mailAction(profile,conn,{mailAction:payload})).accepted,true);assert.equal(calls,1);
});

test('Gmail folder client binds list/count and selected folder to active connection',async()=>{
 const key=accountKey(profile,provider,connectionId);
 const api=make(async(u,o)=>{const b=JSON.parse(o.body);return response({accountKey:key,profile,kind:b.kind,gmailLabel:b.gmailLabel,...(b.kind==='mail'?{rows:[],warnings:[],complete:true,paginationComplete:true}:{data:b.kind==='gmail-labels'?[{id:'Label_1',name:'Munka',unread:null}]:12})})});
 assert.equal((await api.gmailLabels(profile,connection))[0].id,'Label_1');
 assert.equal(await api.gmailLabelCount(profile,connection,{gmailLabel:'INBOX'}),12);
 assert.equal((await api.snapshot(profile,connection,{kind:'mail',gmailLabel:'SENT'})).complete,true);
 await assert.rejects(api.snapshot(profile,connection,{kind:'mail',gmailLabel:'../x'}),/invalid_mail_folder/);
 const foreign=make(async()=>response({accountKey:'foreign',profile,kind:'gmail-labels',data:[]}));
 await assert.rejects(foreign.gmailLabels(profile,connection),/invalid_live_response/);
});


import {projectAccountPreferences,initialComposeBody} from './account-preferences.mjs';
test('Account preferences validate strict names and colors, normalize signature and prefill only once',()=>{
 const preferences={name:'  Munka  ',color:'#AABBCC',signature:'Üdv\r\nTeszt'};
 assert.deepEqual(projectAccountPreferences(preferences),{name:'Munka',color:'#aabbcc',signature:'Üdv\nTeszt'});
 assert.equal(initialComposeBody(preferences.signature),' \n\n-- \nÜdv\nTeszt');
 assert.equal(initialComposeBody(''),'');
 for(const patch of [{name:'x\nx'},{color:'url(https://evil.invalid)'},{signature:'x\0x'},{signature:'x'.repeat(2001)},{ownerId:'foreign'}])assert.throws(()=>projectAccountPreferences({...preferences,...patch}),/invalid_account_preferences/);
});
test('Account preference client projects connection list and validates scoped write response',async()=>{
 const key=accountKey(profile,provider,connectionId),preferences={name:'Munka',color:'#aabbcc',signature:'Teszt'};
 const api=make(async(u,o)=>{const b=JSON.parse(o.body);if(u.endsWith('/connections'))return response({connections:[{...connection,preferences}]});assert.equal(b.connectionId,connectionId);assert.deepEqual(b.preferences,preferences);return response({accountKey:key,profile,kind:b.kind,data:preferences})});
 assert.deepEqual((await api.connections(profile))[0].preferences,preferences);
 assert.deepEqual(await api.saveAccountPreferences(profile,connection,{preferences}),preferences);
 await assert.rejects(make(async()=>response({accountKey:'foreign',profile,kind:'account-preferences',data:preferences})).saveAccountPreferences(profile,connection,{preferences}),/invalid_live_response/);
});

test('Outlook selected-folder unread count binds connection and exact folder',async()=>{
 const conn={...connection,provider:'outlook'},key=accountKey(profile,'outlook',connectionId);
 const api=make(async(u,o)=>{const b=JSON.parse(o.body);assert.deepEqual(b,{profile,provider:'outlook',connectionId,kind:'folder-count',folder:'sentitems'});return response({accountKey:key,profile,kind:b.kind,folder:b.folder,data:4})});
 assert.equal(await api.folderCount(profile,conn,{folder:'sentitems'}),4);
 await assert.rejects(api.folderCount(profile,conn,{folder:'../x'}),/invalid_mail_folder/);
 await assert.rejects(api.folderCount(profile,connection,{folder:'sentitems'}),/invalid_mail_folder/);
 const foreign=make(async()=>response({accountKey:key,profile,kind:'folder-count',folder:'inbox',data:4}));
 await assert.rejects(foreign.folderCount(profile,conn,{folder:'sentitems'}),/invalid_live_response/);
});


import {SMART_BUILTINS,connectionKey,projectSmartFolders,smartSources,mergeSmartSnapshots} from './smart-folders.mjs';
test('Smart folders persist strict rules and reject foreign account selections',()=>{
 const key=connectionKey(connection),rule={id:'11111111-1111-4111-8111-111111111111',name:' Munka ',query:' Teszt ',unreadOnly:true,accountKeys:[key]};
 assert.deepEqual(projectSmartFolders([rule],{allowedKeys:[key]}),[{...rule,name:'Munka',query:'Teszt'}]);
 assert.throws(()=>projectSmartFolders([rule],{allowedKeys:[]}),/invalid_smart_folders/);
 assert.deepEqual(projectSmartFolders([rule],{allowedKeys:[],dropMissing:true})[0].accountKeys,[]);
 for(const patch of [{id:'all-inbox'},{query:'a\nb'},{accountKeys:['foreign']},{accountKeys:[key,key]},{providerQuery:'from:test'}])assert.throws(()=>projectSmartFolders([{...rule,...patch}]),/invalid_smart_folders/);
 assert.throws(()=>projectSmartFolders([rule,rule]),/invalid_smart_folders/);
});
test('Smart snapshots preserve source identities, deduplicate within accounts and mark partial data',()=>{
 const c2={...connection,provider:'outlook',connectionId:'22222222-2222-4222-8222-222222222222'};
 const foreign={...connection,profile:profile==='m'?'z':'m'},offline={...c2,status:'reauthentication_required',connectionId:'33333333-3333-4333-8333-333333333333'};
 const sources=smartSources(profile,[connection,c2,foreign,offline],SMART_BUILTINS[1]);
 assert.equal(sources.sources.length,2);assert.equal(sources.unavailable,1);
 const result=(c,at)=>{const key=connectionKey(c),r={id:'same',accountKey:key,profile,kind:'mail',title:'Teszt',at,unread:true};return {accountKey:key,result:{accountKey:key,kind:'mail',rows:[r,r,{...r,id:'read',unread:false}],complete:true}}};
 const a=result(connection,'2026-12-26T09:00:00Z'),b=result(c2,'2026-12-26T10:00:00Z');
 const merged=mergeSmartSnapshots(profile,SMART_BUILTINS[1],sources.sources,[a,b]);
 assert.equal(merged.rows.length,2);assert.equal(merged.rows[0].accountKey,connectionKey(c2));assert.equal(merged.complete,true);
 assert.equal(mergeSmartSnapshots(profile,SMART_BUILTINS[1],sources.sources,[a]).complete,false);
 assert.equal(mergeSmartSnapshots(profile,SMART_BUILTINS[1],sources.sources,[a,{accountKey:b.accountKey,result:null}]).failed,1);
 assert.throws(()=>mergeSmartSnapshots(profile,SMART_BUILTINS[1],sources.sources,[{...a,result:{...a.result,rows:[{...a.result.rows[0],profile:foreign.profile}]}}]),/invalid_smart_snapshot/);
});
test('Smart folder client validates echoed profile and sends only projected rules',async()=>{
 const rule={id:'11111111-1111-4111-8111-111111111111',name:'Munka',query:'',unreadOnly:false,accountKeys:null};
 const api=make(async(u,o)=>{const b=JSON.parse(o.body);assert.ok(u.endsWith('/connections'));assert.equal(b.profile,profile);if(b.smartFolderAction==='save')assert.deepEqual(b.rules,[rule]);return response({profile,smartFolders:[rule]})});
 assert.deepEqual(await api.smartFolders(profile),[rule]);assert.deepEqual(await api.smartFolders(profile,{rules:[rule]}),[rule]);
 await assert.rejects(make(async()=>response({profile:'z',smartFolders:[]})).smartFolders(profile==='z'?'m':profile),/invalid_live_response/);
});


import {projectMailNotifications,DEFAULT_MAIL_NOTIFICATIONS} from './mail-notification-preferences.mjs';
test('Mail notification preferences are explicit, generic, strict and disabled by default',()=>{
 assert.equal(DEFAULT_MAIL_NOTIFICATIONS.enabled,false);
 const notifications={...DEFAULT_MAIL_NOTIFICATIONS,enabled:true,sound:'silent',quiet:true,start:'21:30',end:'07:15'};
 const prefs={name:'Munka',color:'#aabbcc',signature:'Teszt',notifications};
 assert.deepEqual(projectAccountPreferences(prefs),prefs);
 for(const patch of [{enabled:'true'},{showContent:true},{sound:'custom'},{start:'25:00'},{endpoint:'https://example.invalid'}])assert.throws(()=>projectMailNotifications({...notifications,...patch}),/invalid_mail_notifications/);
});
