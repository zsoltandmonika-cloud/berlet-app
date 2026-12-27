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
