import {pilotScope} from './arrival-tram-pilot-scope-v1.mjs';
// Server-only bounded multi-activation pilot. One BKK acquisition and normalization per tick.
import {normalizeArrivalBatch} from './smart-arrival-alert-gtfs-v1.mjs';
import {selectArrival} from './smart-arrival-alert-core-v1.mjs';
import {dispatchArrival} from './smart-arrival-dispatch-poc-v1.mjs';

export const MAX_ACTIVE=10;
const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(s);
function activation(row,now){
 if(!row||typeof row!=='object')return null;
 const a={id:row.id,userId:row.user_id,profile:row.profile_key,deviceId:row.device_id,watchRuleId:row.watch_rule_id||null,enabled:row.state==='armed',routeKey:row.route_key,directionId:row.direction_id,stopId:row.stop_id,trigger:row.trigger_kind,armedAt:Date.parse(row.armed_at),expiresAt:Date.parse(row.expires_at)};
 // Accept only the two authorized family profiles; route, direction and stop scope stay fixed.
 if(!a.enabled||!['zsolt','monika'].includes(a.profile)||!uuid(a.id)||!uuid(a.userId)||!uuid(a.deviceId)||(a.watchRuleId!==null&&!uuid(a.watchRuleId))||!pilotScope(a,now)||!['approach','arrival'].includes(a.trigger)||!Number.isFinite(a.armedAt)||!Number.isFinite(a.expiresAt)||a.armedAt>now||a.expiresAt<=now||a.expiresAt-a.armedAt>7200000)return null;
 return a;
}
export async function runArrivalTick({now,listActive,loadResolver,acquire,delivery,clock=Date.now,normalize=normalizeArrivalBatch}){
 const rows=await listActive(now);
 if(!Array.isArray(rows)||rows.length>MAX_ACTIVE)return {status:'activation-limit',upstream:false};
 if(!rows.length)return {status:'idle',upstream:false};
 // A corrupt query must not yield duplicate sends.
 const ids=rows.map(r=>r?.id);
 if(new Set(ids).size!==ids.length)return {status:'ambiguous-activation',upstream:false};
 const statuses=Array(rows.length).fill('invalid-activation');
 const finish=upstream=>{
  if(rows.length===1)return {status:statuses[0],upstream};
  const counts={};
  for(const s of statuses)counts[s]=(counts[s]||0)+1;
  return {status:'multi',upstream,instances:rows.length,counts};
 };
 const eligible=[];
 await Promise.all(rows.map(async(row,i)=>{
  const a=activation(row,now);
  if(!a)return;
  try{if(!await delivery.authorize(a)){statuses[i]='unauthorized';return}}
  catch(_){statuses[i]='authorization-unavailable';return}
  eligible.push({a,i});
 }));
 if(!eligible.length)return finish(false);
 const resolve=await loadResolver(now,eligible.map(({a})=>a));
 if(typeof resolve!=='function'){for(const {i} of eligible)statuses[i]='static-unavailable';return finish(false)}
 const active=eligible.filter(({a,i})=>{
  if(clock()>=a.expiresAt){statuses[i]='expired';return false}
  if(typeof resolve.supportsRoute==='function'&&!resolve.supportsRoute(a.routeKey)){statuses[i]='static-unavailable';return false}
  return true;
 });
 if(!active.length)return finish(false);
 const raw=await acquire(),observedNow=clock();
 const batches=new Map();
 const batchFor=key=>{const group=key==='bus:260'?'bus':'tram';if(!batches.has(group))batches.set(group,normalize(raw,resolve,observedNow,key));return batches.get(group)};
 // Evaluate independent rules against the identical normalized observation set.
 // Only exact, fresh, uniquely resolved candidates can reach the existing atomic claim.
 const candidates=[];
 for(const {a,i} of active){
  if(observedNow>=a.expiresAt){statuses[i]='expired';continue}
  const result=selectArrival(a,batchFor(a.routeKey),observedNow,[],!!a.watchRuleId);
  statuses[i]=result.status;
  for(const event of result.events)candidates.push({a,i,event});
 }
 // Bounded dispatch batches; every send still rechecks the exact owner/device/claim.
 // Per-rule failures must not block other instances or retry an uncertain send.
 for(let start=0;start<candidates.length;start+=4){
  await Promise.all(candidates.slice(start,start+4).map(async({a,i,event})=>{
   const dispatchNow=clock();
   if(dispatchNow>=a.expiresAt||dispatchNow-event.observedMs>30000){statuses[i]='expired';return}
   try{const result=await dispatchArrival({activation:a,event,now:dispatchNow,...delivery});statuses[i]=result.status}
   catch(_){statuses[i]='uncertain'}
  }));
 }
 return finish(true);
}
