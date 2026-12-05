import assert from 'node:assert/strict';
import {runArrivalTick} from '../../supabase/functions/hh-bkk-live-v793-preview/smart-arrival-background-tick-v1.mjs';
import {mixedResolver,normalizeMixed} from '../../supabase/functions/hh-bkk-live-v793-preview/arrival-mixed-resolver-v1.mjs';
import {payloadMatches,TRAM_PILOT_END} from '../../supabase/functions/hh-bkk-live-v793-preview/arrival-tram-pilot-scope-v1.mjs';
const now=Date.parse('2026-12-05T09:00:00Z');
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const row=(i,route,dir,stop,extra={})=>({id:uid(i),user_id:uid(100),device_id:uid(101),profile_key:'zsolt',route_key:route,direction_id:dir,stop_id:stop,trigger_kind:'arrival',armed_at:new Date(now-60000).toISOString(),expires_at:new Date(now+600000).toISOString(),state:'armed',...extra});
const b=row(1,'bus:260',1,'F00630'),a=row(2,'tram:17',1,'F00590'),c=row(3,'tram:19',0,'F00590');
const ent=(i,route,dir,stop,status=1)=>({vehicle:{trip:{tripId:'trip'+i,routeId:route,startDate:'20261205',directionId:dir},vehicle:{id:'vehicle'+i},timestamp:now/1000,currentStopSequence:5,currentStatus:status,stopId:stop}});
const eb=ent(1,'2600',1,'F00630'),ea=ent(2,'3170',1,'F00590'),ec=ent(3,'3190',0,'F00590');
const result=(q,key)=>({tripInstanceId:q.tripId+':'+q.startDate,routeKey:key,directionId:q.directionId,stopId:q.rawStopId});
const bus=q=>result(q,'bus:260'),tram=q=>result(q,q.rawRouteId==='3170'?'tram:17':'tram:19');
let checks=0;const check=(v,m)=>{assert.ok(v,m);checks++};
async function run(rows,entity,opts={}){
 let gets=0;const sent=[],claimed=new Set();
 const value=await runArrivalTick({now,clock:()=>now,listActive:async()=>rows,loadResolver:async()=>mixedResolver(opts.noBus?null:bus,opts.noTram?null:tram),normalize:normalizeMixed,acquire:async()=>{gets++;return {header:{timestamp:(now-(opts.stale?31000:0))/1000,...(opts.incremental?{incrementality:1}:{})},entity}},delivery:{
 authorize:async a=>a.id!==opts.deny,claim:async a=>{if(claimed.has(a.id)||a.id===opts.replay)return null;claimed.add(a.id);return {id:a.id}},send:async(a,p)=>{check(payloadMatches(a,p),'payload bound to exact rule');sent.push(p);return 'provider-accepted'},record:async()=>{}
 }});
 return {value,gets,sent};
}
let z=await run([b,a,c],[eb,ea,ec]);check(z.gets===1&&z.sent.length===3,'three routes one acquisition');
check(z.sent.some(p=>p.kind==='sho-arrival-v1'&&!p.routeKey),'legacy payload unchanged');
check(z.sent.some(p=>p.routeKey==='tram:17')&&z.sent.some(p=>p.routeKey==='tram:19'),'same platform independent payloads');
const reverseBus=row(4,'bus:260',0,'F00631'),reverseEntity=ent(4,'2600',0,'F00631');
z=await run([reverseBus],[reverseEntity]);check(z.sent.length===1&&z.sent[0].kind==='sho-arrival-v1','260 reverse direction to Óbudai rendelőintézet accepted');
z=await run([a,c],[ea]);check(z.sent.length===1&&z.sent[0].routeKey==='tram:17','not cross-line');
z=await run([a,c],[ea,ec],{noTram:true});check(z.gets===0&&z.sent.length===0,'no static no send');
z=await run([b,a,c],[eb,ea,ec],{noTram:true});check(z.sent.length===1&&z.sent[0].kind==='sho-arrival-v1'&&z.value.counts['static-unavailable']===2,'tram outage isolated');
z=await run([b,a,c],[eb,ea,ec],{noBus:true});check(z.sent.length===2&&z.value.counts['static-unavailable']===1,'bus outage isolated');
z=await run([a,c],[ea,ec],{replay:a.id});check(z.sent.length===1&&z.sent[0].routeKey==='tram:19','claim replay isolated');
z=await run([a,c],[ea,ec],{deny:a.id});check(z.sent.length===1&&z.sent[0].routeKey==='tram:19','authorization isolated');
z=await run([a,c],[ea,ec],{stale:true});check(z.sent.length===0,'stale no send');
z=await run([b,a,c],[eb,ea,ec],{incremental:true});check(z.sent.length===1&&z.sent[0].kind==='sho-arrival-v1','tram incremental blocked without bus regression');
z=await run([a,c],[ea,ea,ec]);check(z.sent.length===1&&z.sent[0].routeKey==='tram:19','duplicate raw record blocks only affected line');
z=await run([a,c],[ent(2,'3170',1,'F00590',2),ec]);check(z.sent.length===1&&z.sent[0].routeKey==='tram:19','transit not arrival');
z=await run([row(4,'bus:260',1,'F00630',{profile_key:'monika',device_id:uid(102)})],[eb]);check(z.sent.length===1,'Monika bus activation accepted');
for(const bad of [{direction_id:0},{stop_id:'F00595'},{profile_key:'external'},{trigger_kind:'approach'},{expires_at:new Date(TRAM_PILOT_END+1000).toISOString()}]){
 z=await run([{...a,...bad}],[ea]);check(z.gets===0&&z.sent.length===0,'scope denied');
}
check(!payloadMatches({id:a.id,routeKey:'tram:17',directionId:1,stopId:'F00590'},{kind:'sho-arrival-tram-v1',eventId:a.id,routeKey:'tram:19'}),'cross-line payload rejected');
console.log('PASS '+checks+' mixed pilot checks (including per-payload checks)');
