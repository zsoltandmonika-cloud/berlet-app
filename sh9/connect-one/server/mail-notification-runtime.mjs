// Trusted composition: background grant authority is isolated from HTTP auth.
// No user JWT persisted. A registered session, profile ACL, active mailbox and
// tested current SHO push device must all remain valid.
import {accountKey} from '../account-model.mjs';
import {createBudyEventStore} from './budy-event-store.mjs';
import {createBudyDeliveryRouter} from './budy-native-delivery.mjs';
import {projectMailNotifications} from '../mail-notification-preferences.mjs';
import {createMailNotificationStore} from './mail-notification-store.mjs';
import {createConnectionBroker} from './connection-broker.mjs';
import {createMailNotificationProvider} from './mail-notification-provider.mjs';
import {runMailNotificationTick} from './mail-notification-worker.mjs';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export function createMailNotificationRuntime({pool,repository,envelope,tokenClient,authorizeProfile,send,fetcher=globalThis.fetch,now=Date.now,store=createMailNotificationStore({pool}),budyEnabled=false,nativeDelivery=null}){
 if(typeof send!=='function'||typeof authorizeProfile!=='function')throw Error('invalid_notification_runtime');
 const budy=budyEnabled===true?createBudyEventStore({pool}):null;
 // A native route is never enabled by configuration of an FCM project alone.
 // It requires the separately authenticated and explicitly enrolled route reader.
 const deliver=createBudyDeliveryRouter({sendWeb:send,clock:now,...(budy&&nativeDelivery?{sendNative:nativeDelivery.sendNative,readRoute:nativeDelivery.readRoute,disableRejectedRoute:nativeDelivery.disableRejectedRoute}:{})});
 async function resolve({ownerId,sessionId,profile},endpoint=null,deviceId=null){
  const r=await pool.query('SELECT sho_connect_one_private.resolve_mail_push_device($1::uuid,$2::uuid,$3,$4,$5::uuid) AS id',[ownerId,sessionId,profile,endpoint,deviceId]);
  return r.rows[0]?.id??null;
 }
 async function authorizeBinding(b){
  if(await resolve(b,null,b.deviceId)!==b.deviceId)return null;
  const preference=await store.preference(b);if(!preference)return null;
  const p=projectMailNotifications(preference);
  return p.enabled?{authorized:true,permission:true,preference:p}:null;
 }
 // Only this closure creates the trusted binding-bearing session object.
 const trusted=new WeakSet();
 const broker=createConnectionBroker({repository,envelope,tokenClient,now,authorizeProfile:async(session,profile)=>{
  if(!trusted.has(session)||session.binding.profile!==profile||!await authorizeBinding(session.binding))return null;
  return {id:session.binding.ownerId,sessionId:session.binding.sessionId};
 }});
 const readChanges=createMailNotificationProvider({fetcher,clock:now,authorize:async binding=>{
  const session={binding};trusted.add(session);
  return broker.grant({session,profile:binding.profile,provider:binding.provider,connectionId:binding.connectionId});
 }});
 let active=null,stopped=false,controller=null,timer=null;
 async function tick(){
  if(stopped)return {processed:0};
  if(active)return active;
  controller=new AbortController();
  const signal=controller.signal;
  active=(async()=>{
   let processed=0,failed=0;
   const rows=await store.listEnabled();
   for(const {cursor,...binding} of rows){
    if(signal.aborted)break;
    try{await runMailNotificationTick({binding,cursor,authorizeBinding,readChanges,commitBatch:store.commitBatch,send:deliver,clock:now,recordBudyEvent:budy?budy.record:null,signal:AbortSignal.any([signal,AbortSignal.timeout(45000)])});processed++}
    catch{failed++}
    finally{await store.touch(binding)}
   }
   await store.pruneReceipts();if(budy)await budy.prune();
   return {processed,failed};
  })();
  try{return await active}finally{active=null;controller=null}
 }
 return Object.freeze({
  async resolveEvent({session,profile,eventId,signal}){
   if(!budy)throw Error('notification_unavailable');
   if(typeof eventId!=='string'||!uuid.test(eventId)||!['z','m'].includes(profile))throw Error('invalid_notification_binding');
   const a=await authorizeProfile(session,profile);
   if(signal?.aborted||!uuid.test(a?.id??'')||!uuid.test(a?.sessionId??''))throw Error('unauthorized_profile');
   const binding={ownerId:a.id,sessionId:a.sessionId,profile};
   const v=await budy.resolve({...binding,eventId});
   if(!v||await resolve(binding,null,v.deviceId)!==v.deviceId)throw Error('connection_not_found');
   const last=await authorizeProfile(session,profile);
   if(signal?.aborted||last?.id!==a.id||last?.sessionId!==a.sessionId)throw Error('unauthorized_profile');
   return {kind:'mail',eventId:eventId.toLowerCase(),profile,provider:v.provider,connectionId:v.connectionId,itemId:v.itemId};
  },
  async deviceAction({session,profile,provider,connectionId,endpoint,action,signal}){
   if(!['status','enable','disable'].includes(action)||typeof endpoint!=='string'||endpoint.length<60||endpoint.length>1800||!uuid.test(connectionId??''))throw Error('invalid_notification_binding');
   const first=await authorizeProfile(session,profile);
   if(!uuid.test(first?.id??'')||!uuid.test(first?.sessionId??''))throw Error('unauthorized_profile');
   const b={ownerId:first.id,sessionId:first.sessionId,profile,provider,connectionId};
   const deviceId=await resolve(b,endpoint);
   const same=async()=>{const a=await authorizeProfile(session,profile);if(signal?.aborted||a?.id!==b.ownerId||a?.sessionId!==b.sessionId)throw Error('unauthorized_profile')};
   await same();
   const c=(await repository.listConnections({ownerId:b.ownerId,profile})).find(c=>c.connectionId===connectionId&&c.provider===provider);
   if(!c)throw Error('connection_not_found');
   if(!deviceId){if(action==='enable')throw Error('notification_device_unavailable');return {registered:false,active:false}}
   const binding={...b,deviceId};
   if(action==='enable'){
    if(c.status!=='active'||c.preferences?.notifications?.enabled!==true)throw Error('notification_preferences_disabled');
    if(await resolve(binding,null,deviceId)!==deviceId)throw Error('notification_device_unavailable');
    await same();await store.enrollVerified(binding);
   }else if(action==='disable'){await same();await store.disable(binding)}
   const active=Boolean(await authorizeBinding(binding));await same();
   return {registered:true,active};
  },
  tick,
  start(){if(timer||stopped)return;timer=setInterval(()=>{tick().catch(()=>console.error('CONNECT_ONE_NOTIFICATION_TICK_FAILED'))},60000);timer.unref?.()},
  async stop(){stopped=true;if(timer)clearInterval(timer);timer=null;controller?.abort();try{await active}catch{}}
 });
}
