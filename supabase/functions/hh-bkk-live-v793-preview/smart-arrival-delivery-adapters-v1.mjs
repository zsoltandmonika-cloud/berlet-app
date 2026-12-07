import {payloadMatches,pilotScope} from './arrival-tram-pilot-scope-v1.mjs';
// Internal server-only adapter to the real v1 activation store and existing Web Push v3 device/key schema.
// Never expose this as a browser action. Does not create new VAPID keys or subscriptions.
export function createArrivalDeliveryAdapters(admin,webpush,clock=Date.now){
 const site='https://zsoltandmonika-cloud.github.io';
 const validEndpoint=s=>{try{const u=new URL(s);const h=u.hostname.toLowerCase();return typeof s==='string'&&s.length>=60&&s.length<=1800&&u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash&&(h==='fcm.googleapis.com'||h==='fcm-xm.googleapis.com'||h==='updates.push.services.mozilla.com'||h.endsWith('.push.services.mozilla.com')||h==='web.push.apple.com'||h==='webpush.push.apple.com'||h.endsWith('.push.apple.com')||h.endsWith('.notify.windows.com')||h.endsWith('.wns.windows.com'))}catch{return false}};
 const key=(s,min,max)=>typeof s==='string'&&s.length>=min&&s.length<=max&&/^[A-Za-z0-9_-]+$/.test(s);
 const read=async q=>{const {data,error}=await q;if(error)throw Error('arrival storage unavailable');return data};
 const access=a=>read(admin.from('hh_profile_access').select('profile_key').eq('user_id',a.userId).eq('profile_key',a.profile).maybeSingle());
 const device=a=>read(admin.from('sho_push_devices_v3').select('id,endpoint,p256dh,auth_secret,last_test_at').eq('id',a.deviceId).eq('user_id',a.userId).eq('profile_key',a.profile).eq('enabled',true).maybeSingle());
 const validDevice=d=>d&&d.last_test_at&&validEndpoint(d.endpoint)&&key(d.p256dh,60,200)&&key(d.auth_secret,10,150);
 async function authorize(a){return !!(await access(a))&&!!validDevice(await device(a))}
 async function claim(a,event,expiresAt){
  const args={p_id:a.id,p_event_key:event.key,p_observed_at:new Date(event.observedMs).toISOString(),p_delivery_expires_at:new Date(expiresAt).toISOString()};
  const id=await read(admin.rpc(a.watchRuleId?'sho_arrival_claim_trip_v1':'sho_arrival_claim_v1',a.watchRuleId?{...args,p_trip_instance_key:event.tripInstanceId}:args));
  return a.watchRuleId?(typeof id==='string'&&id!==a.id?{id}:null):(id===a.id?{id}:null);
 }
 async function send(a,payload){
  if(!payloadMatches(a,payload)||!pilotScope(a,clock())||payload.expiresAt<=clock())return 'expired';
  const claimed=await read(admin.from('sho_arrival_activations_v1').select('id,delivery_expires_at,watch_rule_id,watch_activation_id,observed_at').eq('id',a.id).eq('user_id',a.userId).eq('profile_key',a.profile).eq('device_id',a.deviceId).eq('route_key',a.routeKey).eq('direction_id',a.directionId).eq('stop_id',a.stopId).eq('trigger_kind',a.trigger).eq('state','claimed').maybeSingle());
  if(!claimed||Date.parse(claimed.delivery_expires_at)!==payload.expiresAt)return 'revoked';
  if(a.watchRuleId){
   if(claimed.watch_rule_id!==a.watchRuleId||claimed.watch_activation_id!==a.watchId)return 'revoked';
   const watch=await read(admin.from('sho_arrival_activations_v1').select('id,expires_at').eq('id',a.watchId).eq('watch_rule_id',a.watchRuleId).eq('user_id',a.userId).eq('profile_key',a.profile).eq('device_id',a.deviceId).eq('route_key',a.routeKey).eq('direction_id',a.directionId).eq('stop_id',a.stopId).eq('trigger_kind',a.trigger).eq('state','armed').maybeSingle());
   if(!watch||Date.parse(watch.expires_at)<=clock())return 'revoked';
  }
  if(!await access(a))return 'revoked';
  const d=await device(a);if(!validDevice(d))return 'revoked';
  const keys=await read(admin.from('sho_push_vapid_v3').select('public_key,private_key').eq('singleton',1).maybeSingle());
  if(!keys)return 'failed';
  const ttl=Math.floor((payload.expiresAt-clock())/1000);if(ttl<1)return 'expired';
  // Extend only the already-authorized encrypted push; its existing Android display stays identical.
  const observedAt=Date.parse(claimed.observed_at);
  const inbox={profile:a.profile,ruleId:a.watchRuleId||a.id,routeKey:a.routeKey,directionId:a.directionId,stopId:a.stopId,trigger:a.trigger,observedAt};
  const wirePayload=Number.isSafeInteger(observedAt)?{...payload,inbox}:payload;
  try{
   await webpush.sendNotification({endpoint:d.endpoint,keys:{p256dh:d.p256dh,auth:d.auth_secret}},JSON.stringify(wirePayload),{TTL:Math.min(ttl,60),timeout:10000,vapidDetails:{subject:site+'/berlet-app/sh9/',publicKey:keys.public_key,privateKey:keys.private_key}});
   return 'provider-accepted';
  }catch(e){const status=Number(e?.statusCode)||0;return status===404||status===410?'revoked':status>=400&&status<500?'failed':'uncertain'}
 }
 async function record(id,state){
  if(!['provider-accepted','revoked','expired','failed','uncertain'].includes(state))throw Error('invalid delivery result');
  await read(admin.from('sho_arrival_activations_v1').update({state}).eq('id',id).eq('state','claimed'));
 }
 return {authorize,claim,send,record};
}
