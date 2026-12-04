// Server-only one-shot tick; the caller authenticates the dedicated scheduler before entering.
// One shared acquisition per active tick, zero upstream calls when idle. No browser-controlled event.
import {normalizeArrivalBatch} from '../../../healthhub/guardian/smart-arrival-alert-gtfs-v1.mjs';
import {selectArrival} from '../../../healthhub/guardian/smart-arrival-alert-core-v1.mjs';
import {dispatchArrival} from './smart-arrival-dispatch-poc-v1.mjs';

export async function runArrivalTick({now,listActive,loadResolver,acquire,delivery,clock=Date.now}){
 const rows=await listActive(now);
 if(!Array.isArray(rows)||rows.length>1)return {status:'ambiguous-activation',upstream:false};
 if(!rows.length)return {status:'idle',upstream:false};
 const row=rows[0];
 const a={id:row.id,userId:row.user_id,profile:row.profile_key,deviceId:row.device_id,enabled:row.state==='armed',routeKey:row.route_key,directionId:row.direction_id,stopId:row.stop_id,trigger:row.trigger_kind,armedAt:Date.parse(row.armed_at),expiresAt:Date.parse(row.expires_at)};
 const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(s);
 if(!a.enabled||a.profile!=='zsolt'||!uuid(a.id)||!uuid(a.userId)||!uuid(a.deviceId)||a.routeKey!=='bus:260'||a.directionId!==1||
 !['F00630','008412'].includes(a.stopId)||!['approach','arrival'].includes(a.trigger)||!Number.isFinite(a.armedAt)||!Number.isFinite(a.expiresAt)||a.armedAt>now||a.expiresAt<=now||a.expiresAt-a.armedAt>7200000)return {status:'invalid-activation',upstream:false};
 if(!await delivery.authorize(a))return {status:'unauthorized',upstream:false};
 const resolve=await loadResolver(now);
 if(typeof resolve!=='function')return {status:'static-unavailable',upstream:false};
 if(clock()>=a.expiresAt)return {status:'expired',upstream:false};
 const raw=await acquire();
 const observedNow=clock();
 const result=selectArrival(a,normalizeArrivalBatch(raw,resolve,observedNow),observedNow);
 if(result.events.length!==1)return {status:result.status,upstream:true};
 const dispatched=await dispatchArrival({activation:a,event:result.events[0],now:observedNow,...delivery});
 return {status:dispatched.status,upstream:true};
}
