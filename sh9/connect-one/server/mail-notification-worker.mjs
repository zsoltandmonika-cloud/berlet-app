// Trusted scheduler candidate. No public route, credentials, timers or delivery adapter.
// The production adapters MUST enforce the owner/session/profile/account/device binding,
// current subscription permission, and atomic cursor + deduplication transaction.
import {createHash,randomUUID} from 'node:crypto';
import {projectMailNotifications} from '../mail-notification-preferences.mjs';
import {notificationDecision} from '../notification-policy.mjs';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const validCursor=c=>typeof c==='string'&&c.length>0&&c.length<=16000&&!/[\x00-\x1f\x7f]/.test(c);
function checkBinding(b){
 if(!b||!['z','m'].includes(b.profile)||!['gmail','outlook','m365'].includes(b.provider)||!['ownerId','sessionId','connectionId','deviceId'].every(k=>uuid.test(b[k]??'')))throw Error('invalid_notification_binding');
 return Object.freeze({ownerId:b.ownerId,sessionId:b.sessionId,profile:b.profile,provider:b.provider,connectionId:b.connectionId,deviceId:b.deviceId});
}
function eventKeys(binding,events,now){
 if(!Array.isArray(events)||events.length>100)throw Error('invalid_notification_changes');
 const keys=new Map();
 for(const event of events){
  if(!event||typeof event.id!=='string'||!event.id||event.id.length>512||/[\x00-\x1f\x7f]/.test(event.id)||typeof event.unread!=='boolean'||!Number.isSafeInteger(event.receivedAt)||event.receivedAt<0||event.receivedAt>now+60000)throw Error('invalid_notification_changes');
  // Do not alert for old, moved or already-read mail. The provider adapter must
  // additionally establish that the event is a new arrival, not a label change.
  if(!event.unread||event.receivedAt<now-86400000)continue;
  const key=createHash('sha256').update(JSON.stringify([binding.ownerId,binding.profile,binding.provider,binding.connectionId,binding.deviceId,event.id])).digest('hex');
  if(!keys.has(key)||keys.get(key).receivedAt<event.receivedAt)keys.set(key,{id:event.id,receivedAt:event.receivedAt});
 }
 return keys;
}
export function createMailPushPayload({now,preference,eventId=randomUUID()}){
 const p=projectMailNotifications(preference);
 if(!Number.isSafeInteger(now)||now<0||!uuid.test(eventId))throw Error('invalid_mail_push');
 // No sender, subject, body, account identifier, endpoint or arbitrary URL.
 return {kind:'sho-connect-one-mail-v1',eventId,expiresAt:now+60000,silent:p.sound==='silent',vibration:p.vibration&&p.sound!=='silent'};
}
export async function runMailNotificationTick({binding:input,cursor=null,authorizeBinding,readChanges,commitBatch,send,clock=Date.now,signal,recordBudyEvent=null}){
 const binding=checkBinding(input);
 if(cursor!==null&&!validCursor(cursor)||![authorizeBinding,readChanges,commitBatch,send,clock].every(x=>typeof x==='function'))throw Error('invalid_notification_worker');
 async function check(){
  if(signal?.aborted)return null;
  const a=await authorizeBinding(binding,{signal});
  if(a?.authorized!==true||a.permission!==true)return null;
  const preference=projectMailNotifications(a.preference);
  return preference.enabled?preference:null;
 }
 if(!await check())return {status:'blocked'};
 const changes=await readChanges({binding,cursor,signal});
 if(signal?.aborted)return {status:'blocked'};
 if(changes?.complete!==true)return {status:'partial'};
 if(!validCursor(changes.cursor))throw Error('invalid_notification_changes');
 const now=clock();if(!Number.isSafeInteger(now)||now<0)throw Error('invalid_notification_time');
 const items=eventKeys(binding,changes.events,now),keys=[...items.keys()].sort();
 if(changes.reset===true&&keys.length)throw Error('invalid_notification_changes');
 const preference=await check();if(!preference)return {status:'blocked'};
 // A first run records a baseline silently. commitBatch must atomically compare
 // the expected cursor and consume unique keys, including quiet-hour suppression.
 const result=await commitBatch({binding,expectedCursor:cursor,nextCursor:changes.cursor,eventKeys:cursor===null?[]:keys,signal,...(recordBudyEvent?{includeClaimedKeys:true}:{})});
 if(result?.committed!==true)return {status:'concurrent'};
 if(!Number.isInteger(result.claimed)||result.claimed<0||result.claimed>(cursor===null?0:keys.length))throw Error('invalid_notification_commit');
 if(cursor===null||changes.reset===true)return {status:'baseline'};
 if(result.claimed===0)return {status:'unchanged'};
 const current=await check();if(!current)return {status:'suppressed'};
 const instant=clock();
 const decision=notificationDecision({preference:current,instant,authorized:true,permission:true});
 if(!decision.deliver)return {status:'suppressed'};
 // Consume before sending; ambiguous upstream results are never auto-retried.
 // One generic notification per batch limits bursts.
 try{
  const payload=createMailPushPayload({now:instant,preference:current});
  if(recordBudyEvent){
   // One push per batch: select the newest actually claimed arrival, never an old deduped item.
   const claimed=result.claimedKeys;
   if(Array.isArray(claimed)&&claimed.length===result.claimed&&new Set(claimed).size===claimed.length&&claimed.every(k=>items.has(k))){
    const latest=claimed.map(k=>items.get(k)).sort((a,b)=>b.receivedAt-a.receivedAt||a.id.localeCompare(b.id))[0];
    if(latest)try{await recordBudyEvent({binding,eventId:payload.eventId,itemId:latest.id})}catch{/* generic notification remains available */}
   }
  }
  if(recordBudyEvent&&(signal?.aborted||!await check()))return {status:'suppressed'};
  const delivered=await send({binding,payload,signal});
  return {status:delivered?.accepted===true?'provider-accepted':'delivery-unknown'};
 }catch{return {status:'delivery-unknown'}}
}
