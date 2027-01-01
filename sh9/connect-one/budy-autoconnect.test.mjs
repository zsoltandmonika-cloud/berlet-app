import test from 'node:test';
import assert from 'node:assert/strict';
import {beginBudyAutoConnect,budyAutoEligibility,budyIntent,claimBudyAutoConnect,projectBudyAutoOffer,projectBudyAutoClaim} from './budy-autoconnect-v1.mjs';
import {createBudySettingsPanel} from './budy-mail-settings-v1.mjs';
const requestId='11111111-1111-4111-8111-111111111111',ownerId='22222222-2222-4222-8222-222222222222',sessionId='33333333-3333-4333-8333-333333333333';
const session={ownerId,sessionId,accessToken:'fixture.payload.signature'},endpoint='https://fixture.invalid/'+ 'x'.repeat(80);
const eligibility={profile:'z',session,endpoint};
const offer={requestId,profile:'z',keyHash:'a'.repeat(64),proofHash:'b'.repeat(64),existingKeyHash:null};
test('one synchronous tap starts authenticated keepalive POST before package-targeted navigation',async()=>{
 const order=[];
 const result=beginBudyAutoConnect({eligibility,currentProfile:()=> 'z',randomId:()=>requestId,
  fetcher:async(url,init)=>{order.push('post');assert.equal(url,'https://sho-connect-one.duckdns.org/connect-one/v1/budy-native-pair');assert.equal(init.keepalive,true);assert.equal(init.cache,'no-store');assert.equal(init.headers.Authorization,'Bearer '+session.accessToken);assert.deepEqual(JSON.parse(init.body),{profile:'z',action:'auto-prepare',endpoint,requestId});return new Response(JSON.stringify({prepared:true}),{status:200})},
  navigate:uri=>{order.push('launch');assert.equal(uri,budyIntent(requestId));assert.ok(uri.includes('package=hu.zsoltmonika.healthhubbridge'));assert.ok(!uri.includes(session.accessToken)&&!uri.includes(endpoint))}});
 assert.deepEqual(order,['post','launch']);assert.deepEqual(await result,{prepared:true});
 assert.equal(budyIntent(requestId,true),'healthhubconnect://budy-autoconnect?request='+requestId);
});
test('wrong profile or invalid session cannot launch native handoff',()=>{
 let called=0;const args={eligibility,currentProfile:()=> 'm',randomId:()=>requestId,fetcher:()=>{called++},navigate:()=>{called++}};
 assert.throws(()=>beginBudyAutoConnect(args),/notification_device_unavailable/);
 assert.throws(()=>beginBudyAutoConnect({...args,currentProfile:()=> 'z',eligibility:{...eligibility,session:{}}}),/notification_device_unavailable/);
 assert.throws(()=>budyIntent(requestId+'&code=secret'),/invalid_notification_binding/);assert.equal(called,0);
});
test('eligibility requires active web push and existing authenticated session',async()=>{
 const nav={serviceWorker:{getRegistration:async scope=>{assert.equal(scope,'/berlet-app/sh9/');return {pushManager:{getSubscription:async()=>({endpoint})}}}}};
 const options={profile:'z',getSession:async()=>session,nav,notification:{permission:'granted'}};
 assert.deepEqual(await budyAutoEligibility(options),eligibility);
 await assert.rejects(budyAutoEligibility({...options,notification:{permission:'denied'}}),/notification_device_unavailable/);
 await assert.rejects(budyAutoEligibility({...options,getSession:async()=>null}),/notification_device_unavailable/);
});
test('native claim only accepts the matching profile, exact offer and bounded server grant',async()=>{
 assert.deepEqual(projectBudyAutoOffer(offer,'z'),offer);
 assert.equal(projectBudyAutoOffer(offer,'m'),null);
 assert.equal(projectBudyAutoOffer({...offer,proof:'secret'},'z'),null);
 assert.equal(projectBudyAutoOffer({...offer,keyHash:offer.proofHash},'z'),null);
 const state=await claimBudyAutoConnect({offer,session,fetcher:async(url,init)=>{
  assert.deepEqual(JSON.parse(init.body),{...offer,action:'auto-claim'});assert.equal(init.keepalive,false);
  return new Response(JSON.stringify({state:'grant',code:'x'.repeat(43),expiresIn:120}),{status:200});
 }});assert.deepEqual(state,{state:'grant',code:'x'.repeat(43),expiresIn:120});
 assert.deepEqual(projectBudyAutoClaim({state:'paired'}),{state:'paired'});
 assert.deepEqual(projectBudyAutoClaim({state:'pending'}),{state:'pending'});
 assert.throws(()=>projectBudyAutoClaim({state:'grant',code:'x'.repeat(43),expiresIn:600}),/invalid_live_response/);
 assert.throws(()=>projectBudyAutoClaim({state:'paired',token:'secret'}),/invalid_live_response/);
});
class El{
 constructor(tag){this.tagName=tag;this.children=[];this.textContent='';this.hidden=false;this.disabled=false;}
 append(...nodes){this.children.push(...nodes)}
 prepend(...nodes){this.children.unshift(...nodes)}
 insertBefore(node,before){this.children.splice(this.children.indexOf(before),0,node)}
 setAttribute(){}
}
const walk=n=>[n,...n.children.flatMap(walk)];
test('enabled panel has one AutoConnect button, no manual code input, no second pairing action',async()=>{
 let count=0,resolve;
 const doc={createElement:tag=>new El(tag),defaultView:{confirm:()=>true}};
 const root=createBudySettingsPanel({doc,profile:'z',rows:[],accountName:()=>'',initial:{enabled:false,sound:false,accountIds:[]},save:async()=>{},back:()=>{},isActive:()=>true,testOnly:true,nativePair:async()=>{throw Error('manual action must not run')},autoConnect:()=>{count++;return new Promise(r=>resolve=r)}});
 const nodes=walk(root),buttons=nodes.filter(n=>n.tagName==='button');
 assert.equal(buttons.filter(n=>n.textContent==='AutoConnect').length,1);
 assert.ok(!buttons.some(n=>n.textContent==='Párosítási kód'));
 assert.ok(!nodes.some(n=>n.tagName==='input'&&n.type==='text'));
 const auto=buttons.find(n=>n.textContent==='AutoConnect');
 const first=auto.onclick();await auto.onclick();assert.equal(count,1);
 resolve({prepared:true});await first;
 assert.ok(nodes.some(n=>n.textContent.includes('megnyíló HH One ablakban')));
 assert.ok(!nodes.some(n=>n.textContent.includes('BUDY Connected')));
});
