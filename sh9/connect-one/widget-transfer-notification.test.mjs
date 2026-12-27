import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAccount,normalizeRecord} from './account-model.mjs';
import {createWidgetConfig,widgetPresentation} from './widget-model.mjs';
import {exportWidgetSample,importWidgetSample} from './widget-transfer.mjs';
import {notificationPreference,notificationDecision} from './notification-policy.mjs';
const accounts=['gmail','outlook','m365','gmail','gmail'].map((provider,i)=>createAccount({profile:'m',provider,id:'demo-'+i,label:'sample'+i,color:'#AABBCC'}));
const input={id:'fixture',profile:'m',type:'combined',accountKeys:[accounts[0].key,accounts[2].key],opacity:0,font:125,maxRows:12,days:31,showTitles:true,firstDay:'sun',unreadOnly:true,showFrame:false,accountColors:{[accounts[0].key]:'#112233'}};
const canonical='SHOCO1:3,1,0,125,12,31,5,1,0,1,0,#112233,#AABBCC,#AABBCC,#AABBCC,#AABBCC';
test('portable code matches Android canonical fixture and contains no identities',()=>{
 const code=exportWidgetSample('m',accounts,input);assert.equal(code,canonical);
 assert.ok(!code.includes('demo-')&&!code.includes('sample'));
 const cfg=importWidgetSample('m',accounts,'new-id',code);assert.equal(cfg.id,'new-id');assert.equal(exportWidgetSample('m',accounts,cfg),code);
});
test('rejects invalid transfer formats and cross-profile imports',()=>{
 for(const bad of [canonical+',extra',canonical.replace(',125,',',999,'),canonical.replace('#112233','#GGGGGG'),canonical.replace(':3,1,',':3,2,'),canonical.replace(':3,1,',':03,1,')])assert.throws(()=>importWidgetSample('m',accounts,'x',bad),/invalid_widget_transfer/);
 assert.throws(()=>importWidgetSample('m',accounts,'x',canonical.replace(':3,1,',':3,0,')),/widget_profile_mismatch/);
});
test('explicit empty account mask remains empty',()=>{
 const cfg=importWidgetSample('m',accounts,'x',exportWidgetSample('m',accounts,{...input,accountKeys:[]}));assert.deepEqual(cfg.accountKeys,[]);
});
test('widget colors override only selected owned accounts',()=>{
 const cfg=createWidgetConfig('m',accounts,{...input,accountColors:{[accounts[0].key]:'#112233',foreign:'#123456'}});
 assert.equal(cfg.accountColors.foreign,undefined);
 const row=normalizeRecord(accounts[0],'mail',{id:'demo',title:'Fixture',at:'2026-12-26T09:00:00Z',unread:true});
 const result=widgetPresentation({profile:'m',accounts,records:[row],config:cfg,date:'2026-12-26',authorized:true});
 assert.equal(result.mail[0].color,'#112233');assert.equal(accounts[0].color,'#AABBCC');
});
const prefs={enabled:true,sound:'silent',vibration:true,quiet:true,start:'22:00',end:'07:00'};
const decision=(instant,patch={})=>notificationDecision({preference:prefs,instant,authorized:true,permission:true,...patch});
test('notification defaults hide content and disable delivery without consent',()=>{
 assert.equal(notificationPreference().showContent,false);assert.equal(notificationPreference().enabled,false);
 assert.equal(decision('2026-12-26T09:00:00Z',{authorized:false}).deliver,false);
 assert.equal(decision('2026-12-26T09:00:00Z',{permission:false}).deliver,false);
});
test('quiet hours handle midnight, boundary and Budapest winter time',()=>{
 assert.equal(decision('2026-12-26T21:00:00Z').reason,'quiet_hours');assert.equal(decision('2026-12-27T05:59:00Z').deliver,false);
 assert.deepEqual(decision('2026-12-27T06:00:00Z'),{deliver:true,sound:'silent',vibration:true,showContent:false});
});
test('quiet hours follow Budapest summer time and daytime interval',()=>{
 assert.equal(decision('2026-07-26T20:00:00Z').reason,'quiet_hours');
 assert.equal(decision('2026-07-26T10:00:00Z',{preference:{...prefs,start:'12:00',end:'13:00'}}).deliver,false);
 assert.equal(decision('2026-07-26T11:00:00Z',{preference:{...prefs,start:'12:00',end:'13:00'}}).deliver,true);
});
test('equal quiet endpoints mean all day silence; invalid times use defaults',()=>{
 assert.equal(decision('2026-12-26T12:00:00Z',{preference:{...prefs,start:'12:00',end:'12:00'}}).deliver,false);
 assert.equal(notificationPreference({start:'29:00'}).start,'22:00');
});


import {runMailNotificationTick,createMailPushPayload} from './server/mail-notification-worker.mjs';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const binding={ownerId:'11111111-1111-4111-8111-111111111111',sessionId:'22222222-2222-4222-8222-222222222222',connectionId:'33333333-3333-4333-8333-333333333333',deviceId:'44444444-4444-4444-8444-444444444444',profile:'m',provider:'gmail'};
const morning=Date.parse('2026-12-27T09:00:00Z');
const preference=notificationPreference({enabled:true});
function notificationFixture({cursor=null,instant=morning,preferences=preference,permission=true,complete=true,failSend=false,revokedAt=Infinity}={}){
 let state=cursor,authCalls=0,reads=0,commits=0;const receipts=new Set(),sent=[];
 const config={binding,clock:()=>instant,
  authorizeBinding:async b=>({authorized:++authCalls<revokedAt&&b.ownerId===binding.ownerId,permission,preference:preferences}),
  readChanges:async()=>{reads++;return {cursor:'cursor-'+reads,complete,events:[{id:'secret-message-id',receivedAt:instant,unread:true,subject:'private',sender:'private@example.invalid'}]}},
  commitBatch:async ({expectedCursor,nextCursor,eventKeys})=>{
   commits++;if(state!==expectedCursor)return {committed:false};state=nextCursor;let claimed=0;
   for(const k of eventKeys){if(!receipts.has(k)){receipts.add(k);claimed++}}
   return {committed:true,claimed};
  },
  send:async ({payload})=>{sent.push(payload);if(failSend)throw Error('uncertain');return {accepted:true}}
 };
 return {tick:()=>runMailNotificationTick({...config,cursor:state}),stats:()=>({reads,commits,sent,receipts,state}),config};
}
test('notification baseline is silent; new arrivals emit only generic payload, replay is suppressed',async()=>{
 const x=notificationFixture();
 assert.equal((await x.tick()).status,'baseline');assert.equal(x.stats().sent.length,0);
 assert.equal((await x.tick()).status,'provider-accepted');assert.equal((await x.tick()).status,'unchanged');
 const {sent,receipts}=x.stats();assert.equal(sent.length,1);assert.equal(receipts.size,1);
 assert.deepEqual(Object.keys(sent[0]).sort(),['eventId','expiresAt','kind','silent','vibration']);
 assert.ok(!JSON.stringify(sent).includes('secret-message-id'));
});
test('notification tick fails closed for permission, partial changes, quiet hours and revocation',async()=>{
 const denied=notificationFixture({permission:false});assert.equal((await denied.tick()).status,'blocked');assert.equal(denied.stats().reads,0);
 const partial=notificationFixture({cursor:'previous',complete:false});assert.equal((await partial.tick()).status,'partial');assert.equal(partial.stats().commits,0);
 const quiet=notificationFixture({cursor:'previous',instant:Date.parse('2026-12-27T00:00:00Z'),preferences:notificationPreference({enabled:true,quiet:true})});
 assert.equal((await quiet.tick()).status,'suppressed');assert.equal(quiet.stats().sent.length,0);assert.equal(quiet.stats().receipts.size,1);
 const revoked=notificationFixture({cursor:'previous',revokedAt:3});assert.equal((await revoked.tick()).status,'suppressed');assert.equal(revoked.stats().sent.length,0);
});
test('ambiguous push consumes durable receipt; no automatic retry',async()=>{
 const x=notificationFixture({cursor:'previous',failSend:true});
 assert.equal((await x.tick()).status,'delivery-unknown');assert.equal((await x.tick()).status,'unchanged');assert.equal(x.stats().sent.length,1);
});
test('mail push service worker validates generic payload and fixed navigation; rejects extra data',async()=>{
 const listeners={},shown=[],opened=[];const now=Date.now();
 const self={registration:{scope:'https://example.invalid/berlet-app/sh9/',showNotification:async(...a)=>shown.push(a)},addEventListener:(name,fn)=>listeners[name]=fn,clients:{matchAll:async()=>[],openWindow:async url=>opened.push(url)}};
 runInNewContext(readFileSync(new URL('../sw.js',import.meta.url),'utf8'),{self,URL,Date});
 const push=async data=>{let pending;listeners.push({data:{json:()=>data},waitUntil:p=>pending=p});await pending};
 const payload=createMailPushPayload({now,preference,eventId:'55555555-5555-4555-8555-555555555555'});
 await push({...payload,subject:'private'});await push({...payload,expiresAt:now-1});assert.equal(shown.length,0);
 await push(payload);assert.equal(shown.length,1);assert.equal(shown[0][0],'SHO · Connect One');assert.equal(shown[0][1].body,'Új levél érkezett.');
 let pending;listeners.notificationclick({notification:{data:shown[0][1].data,close(){}},waitUntil:p=>pending=p});await pending;
 assert.equal(opened[0],'https://example.invalid/berlet-app/sh9/connect-one/live.html');
});


import {createMailNotificationProvider} from './server/mail-notification-provider.mjs';
import {accountKey as notificationAccountKey} from './account-model.mjs';
function providerFixture(provider,handler,{maxPages=3}={}){
 const b={...binding,provider},urls=[];let grants=0;
 const read=createMailNotificationProvider({clock:()=>morning,maxPages,authorize:async()=>{grants++;return {accountKey:notificationAccountKey(b.profile,provider,b.connectionId),accessToken:'fixture',expiresAt:morning+3600000}},fetcher:async(url,opts)=>{
  assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');assert.equal(opts.headers.Authorization,'Bearer fixture');
  urls.push(url);const value=handler(new URL(url),opts);return value?.status?{ok:false,status:value.status}:{ok:true,status:200,json:async()=>value};
 }});
 return {read:cursor=>read({binding:b,cursor}),urls,grants:()=>grants};
}
const ncursor=(provider,token,observedAt=morning-60000)=>JSON.stringify({v:1,provider,token,observedAt});
test('Gmail history baseline, new-message filtering, pagination and metadata only',async()=>{
 const x=providerFixture('gmail',u=>{
  if(u.pathname.endsWith('/profile'))return {historyId:'100'};
  if(u.pathname.endsWith('/history')){
   assert.equal(u.searchParams.get('historyTypes'),'messageAdded');assert.equal(u.searchParams.get('startHistoryId'),'100');
   return u.searchParams.has('pageToken')?{historyId:'102',history:[{messagesAdded:[{message:{id:'b'}}]}]}:{historyId:'102',nextPageToken:'next',history:[{messagesAdded:[{message:{id:'a'}}],labelsAdded:[{message:{id:'irrelevant'}}]}]};
  }
  assert.equal(u.searchParams.get('fields'),'id,internalDate,labelIds');
  const id=u.pathname.split('/').pop();return {id,internalDate:String(morning-1000),labelIds:id==='a'?['INBOX','UNREAD']:['SENT']};
 });
 assert.equal((await x.read(null)).cursor,ncursor('gmail','100',morning));
 const result=await x.read(ncursor('gmail','100'));
 assert.deepEqual(result.events,[{id:'a',receivedAt:morning-1000,unread:true}]);assert.equal(JSON.parse(result.cursor).token,'102');assert.equal(x.grants(),x.urls.length);
 assert.ok(!x.urls.some(u=>u.includes('irrelevant')));
});
test('Gmail expired history silently rebases and incomplete page does not advance cursor',async()=>{
 const reset=providerFixture('gmail',u=>u.pathname.endsWith('/history')?{status:404}:{historyId:'500'});
 assert.deepEqual(await reset.read(ncursor('gmail','100')),{complete:true,cursor:ncursor('gmail','500',morning),events:[],reset:true});
 const partial=providerFixture('gmail',()=>({historyId:'200',nextPageToken:'next',history:[]}),{maxPages:1});
 assert.deepEqual(await partial.read(ncursor('gmail','100')),{complete:false});
});
test('Graph delta baseline suppresses existing mail, filters old moved messages and rejects foreign links',async()=>{
 const root='https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages/delta';
 const link=root+'?$deltatoken=previous',next=root+'?$skiptoken=next',final=root+'?$deltatoken=final';
 const mail=(id,at)=>({id,receivedDateTime:new Date(at).toISOString(),isRead:false});
 const x=providerFixture('outlook',(u,opts)=>{
  assert.equal(opts.headers.Prefer,'IdType="ImmutableId"');
  if(u.searchParams.has('$skiptoken'))return {value:[mail('new',morning-500)],'@odata.deltaLink':final};
  if(u.searchParams.has('$deltatoken'))return {value:[mail('moved',morning-120000)],'@odata.nextLink':next};
  assert.equal(u.searchParams.get('changeType'),'created');return {value:[mail('baseline',morning-1000)],'@odata.deltaLink':link};
 });
 assert.deepEqual((await x.read(null)).events,[]);
 assert.deepEqual((await x.read(ncursor('outlook',link))).events,[{id:'new',receivedAt:morning-500,unread:true}]);
 const foreign=providerFixture('outlook',()=>({value:[],'@odata.nextLink':'https://evil.invalid/delta'}));
 await assert.rejects(foreign.read(null),/unsafe_notification_delta_link/);
 assert.equal(foreign.urls.length,1);
});


import {createMailPushDelivery} from './server/mail-notification-delivery.mjs';
import {createMailNotificationRuntime} from './server/mail-notification-runtime.mjs';
import {dispatchVerifiedMailPush,signMailPush} from '../../supabase/functions/sho-connect-one-mail-push-v1/contract.mjs';
test('signed internal delivery reuses only the verified device and consumes the event before sending',async()=>{
 const secret='a'.repeat(64),claimed=new Set(),deliveries=[],requests=[];
 const endpoint='https://fcm.googleapis.com/fcm/send/'+'x'.repeat(100);
 const payload={kind:'sho-connect-one-mail-v1',eventId:'77777777-7777-4777-8777-777777777777',expiresAt:morning+60000,silent:false,vibration:true};
 const b={...binding};
 const device={id:b.deviceId,user_id:b.ownerId,profile_key:b.profile==='z'?'zsolt':'monika',endpoint,enabled:true,last_test_at:'fixture'};
 const handle=async(raw,signature,override={})=>dispatchVerifiedMailPush({raw,signature,secret,clock:()=>morning,findDevice:async()=>device,claim:async id=>{if(claimed.has(id))return false;claimed.add(id);return true},deliver:async(d,p)=>{deliveries.push({d,p});return true},...override});
 const send=createMailPushDelivery({supabaseUrl:'https://fixture.supabase.co',secret,clock:()=>morning,fetcher:async(url,opts)=>{
  assert.equal(url,'https://fixture.supabase.co/functions/v1/sho-connect-one-mail-push-v1');
  assert.equal(opts.redirect,'error');assert.equal(opts.headers.Authorization,undefined);requests.push(opts);
  const r=await handle(opts.body,opts.headers['x-sho-mail-signature']);return {ok:r.status===200,json:async()=>r};
 }});
 assert.deepEqual(await send({binding:b,payload}),{accepted:true});
 assert.deepEqual(await send({binding:b,payload}),{accepted:false});
 assert.equal(deliveries.length,1);
 const first=requests[0],raw=first.body,sig=first.headers['x-sho-mail-signature'];
 assert.equal(sig,await signMailPush(raw,secret));
 assert.equal(JSON.stringify(JSON.parse(raw)).includes(b.sessionId),false);
 assert.equal((await handle(raw+' ',sig)).status,401);
 const wrong=JSON.stringify({...JSON.parse(raw),profile:b.profile==='z'?'m':'z'});
 assert.equal((await handle(wrong,await signMailPush(wrong,secret))).status,403);
 const extra=JSON.stringify({...JSON.parse(raw),payload:{...payload,title:'private'}});
 assert.equal((await handle(extra,await signMailPush(extra,secret))).status,400);
});
test('notification scheduler uses stored enrollment, trusted provider grant and fresh device authorization',async()=>{
 const b={...binding},endpoint='https://fcm.googleapis.com/fcm/send/'+'x'.repeat(100);
 const preference={enabled:true,sound:'system',vibration:true,quiet:false,start:'22:00',end:'07:00',showContent:false};
 let allowed=true,cursor=null,enrolled=false,reads=0,delivered=0;
 const pool={query:async(sql,args)=>{assert.match(sql,/resolve_mail_push_device/);return {rows:[{id:allowed&&(args[3]===endpoint||args[4]===b.deviceId)?b.deviceId:null}]}}};
 const store={enrollVerified:async v=>{assert.deepEqual(v,b);enrolled=true;return {cursor}},disable:async()=>{enrolled=false;cursor=null},preference:async()=>enrolled?preference:null,listEnabled:async()=>enrolled?[{...b,cursor}]:[],touch:async()=>{},pruneReceipts:async()=>{},commitBatch:async x=>{assert.equal(x.expectedCursor,cursor);cursor=x.nextCursor;return {committed:true,claimed:x.eventKeys.length}}};
 const repository={listConnections:async()=>[{connectionId:b.connectionId,profile:b.profile,provider:b.provider,status:'active',preferences:{notifications:preference}}],withConnectionLock:async(filter,fn)=>fn({read:async()=>({...filter,issuer:'fixture',subject:'fixture',status:'active',envelope:{}})})};
 const runtime=createMailNotificationRuntime({pool,store,repository,envelope:{seal:()=>{},open:()=>({accessToken:'fixture-token',expiresAt:morning+3600000,scopes:[]})},tokenClient:{refresh:async()=>{throw Error('unexpected_refresh')}},authorizeProfile:async()=>({id:b.ownerId,sessionId:b.sessionId}),now:()=>morning,send:async x=>{assert.deepEqual(x.binding,b);delivered++;return {accepted:true}},fetcher:async url=>{
  reads++;const u=new URL(url);let result;
  if(u.pathname.endsWith('/profile'))result={historyId:'100'};
  else if(u.pathname.endsWith('/history'))result={historyId:'101',history:[{messagesAdded:[{message:{id:'a'}}]}]};
  else result={id:'a',internalDate:String(morning),labelIds:['INBOX','UNREAD']};
  return {ok:true,json:async()=>result};
 }});
 const action={session:{accessToken:'not-persisted'},profile:b.profile,provider:b.provider,connectionId:b.connectionId,endpoint};
 assert.deepEqual(await runtime.deviceAction({...action,action:'status'}),{registered:true,active:false});
 assert.deepEqual(await runtime.deviceAction({...action,action:'enable'}),{registered:true,active:true});
 await runtime.tick();assert.equal(delivered,0);assert.equal(reads,1);
 await runtime.tick();assert.equal(delivered,1);assert.equal(reads,3);
 allowed=false;await runtime.tick();assert.equal(reads,3);assert.equal(delivered,1);
 await runtime.stop();
});
