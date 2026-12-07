import test from 'node:test';
import assert from 'node:assert/strict';
import {runArrivalTick,MAX_ACTIVE} from '../../supabase/functions/hh-bkk-live-v793-preview/smart-arrival-background-tick-v1.mjs';
const now=Date.parse('2026-12-05T06:00:00Z');
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const row=(i,stop='F00630',extra={})=>({id:uid(i),user_id:uid(100),device_id:uid(101),profile_key:'zsolt',route_key:'bus:260',direction_id:1,stop_id:stop,trigger_kind:'arrival',armed_at:new Date(now-60000).toISOString(),expires_at:new Date(now+600000).toISOString(),state:'armed',...extra});
const entity=(i,stop,status=1,dir=1,offset=0)=>({vehicle:{trip:{tripId:'trip'+i,routeId:'2600',startDate:'20261205',directionId:dir},vehicle:{id:'vehicle'+i},timestamp:(now+offset)/1000,currentStopSequence:5,currentStatus:status,stopId:stop}});
const resolve=q=>({tripInstanceId:q.tripId+':'+q.startDate,routeKey:'bus:260',directionId:q.directionId,stopId:q.rawStopId});
async function simulate(rows,entities,opts={}){
 let gets=0,loads=0,sends=[],claimed=new Set(),records=[];
 const result=await runArrivalTick({now,clock:()=>now,listActive:async()=>rows,loadResolver:async()=>{loads++;return opts.noResolver?null:resolve},acquire:async()=>{gets++;return {header:{timestamp:(now+(opts.stale?-31000:0))/1000},entity:entities}},delivery:{
 authorize:async a=>{if(opts.throwAuth===a.id)throw Error("auth");return a.id!==opts.deny},
 claim:async a=>{if(claimed.has(a.id)||a.id===opts.alreadyClaimed)return null;claimed.add(a.id);return {id:a.id}},
 send:async(a,p)=>{sends.push({id:a.id,profile:a.profile,deviceId:a.deviceId,p});if(opts.throwSend===a.id)throw Error("send");return "provider-accepted"},
 record:async(id,status)=>{records.push({id,status})}
 }});
 return {result,gets,loads,sends,records};
}
test('idle does not acquire',async()=>{const z=await simulate([],[]);assert.equal(z.gets,0);assert.equal(z.result.status,'idle')});
test('single Harsánylejtő pilot remains compatible',async()=>{const z=await simulate([row(1)],[entity(1,'F00630')]);assert.equal(z.result.status,'provider-accepted');assert.equal(z.sends.length,1)});
test('reverse 260 direction to Óbudai rendelőintézet is eligible at Bóbita utca',async()=>{
 const reverse=row(4,'F00631',{direction_id:0});
 const z=await simulate([reverse],[entity(4,'F00631',1,0)]);
 assert.equal(z.result.status,'provider-accepted');
 assert.equal(z.sends.length,1);
 assert.equal(z.sends[0].id,uid(4));
});
test('three rules share one fetch and separate atomic claims',async()=>{const z=await simulate([row(1),row(2,'008412'),row(3)],[entity(1,'F00630'),entity(2,'008412')]);assert.equal(z.gets,1);assert.equal(z.loads,1);assert.equal(z.result.counts['provider-accepted'],3);assert.equal(new Set(z.sends.map(s=>s.id)).size,3)});
test('auth error/denial cannot prevent eligible rule or leak sends',async()=>{for(const opts of [{deny:uid(1)},{throwAuth:uid(1)}]){const z=await simulate([row(1),row(2,'008412')],[entity(1,'F00630'),entity(2,'008412')],opts);assert.deepEqual(z.sends.map(s=>s.id),[uid(2)])}});
test('no alert for stale data or IN_TRANSIT_TO',async()=>{const rows=[row(1),row(2,'008412')];let z=await simulate(rows,[entity(1,'F00630',2),entity(2,'008412')]);assert.deepEqual(z.sends.map(s=>s.id),[uid(2)]);z=await simulate(rows,[entity(1,'F00630'),entity(2,'008412')],{stale:true});assert.equal(z.sends.length,0)});
test('Zsolt and Monika activations dispatch independently to their profile-owned devices',async()=>{
 const zsolt=row(1,'F00630',{profile_key:'zsolt',device_id:uid(201)});
 const monika=row(2,'008412',{profile_key:'monika',device_id:uid(202)});
 const z=await simulate([zsolt,monika],[entity(1,'F00630'),entity(2,'008412')]);
 assert.equal(z.gets,1);
 assert.equal(z.sends.length,2);
 assert.deepEqual(z.sends.map(s=>[s.profile,s.deviceId]).sort((a,b)=>a[0].localeCompare(b[0])),[['monika',uid(202)],['zsolt',uid(201)]]);
 assert.equal(z.result.counts['provider-accepted'],2);
});
test('duplicates, overflow and unknown profiles are fail closed',async()=>{for(const rows of [[row(1),row(1)],Array.from({length:MAX_ACTIVE+1},(_,i)=>row(i+1)),[row(1,'F00630',{profile_key:'external'})]]){const z=await simulate(rows,[]);assert.equal(z.gets,0);assert.equal(z.sends.length,0)}});
test('replays and uncertain sends are isolated',async()=>{const rows=[row(1),row(2,'008412')],entities=[entity(1,'F00630'),entity(2,'008412')];let z=await simulate(rows,entities,{alreadyClaimed:uid(1)});assert.equal(z.result.counts['already-claimed'],1);assert.equal(z.sends.length,1);z=await simulate(rows,entities,{throwSend:uid(1)});assert.equal(z.result.counts.uncertain,1);assert.equal(z.result.counts['provider-accepted'],1)});
test('unavailable resolver and ambiguous observations do not fabricate arrivals',async()=>{const rows=[row(1),row(2,'008412')];let z=await simulate(rows,[],{noResolver:true});assert.equal(z.gets,0);z=await simulate(rows,[entity(1,'F00630'),entity(2,'F00630'),entity(3,'008412')]);assert.equal(z.result.counts.ambiguous,1);assert.deepEqual(z.sends.map(s=>s.id),[uid(2)])});

test('scheduled ATI watch sends separate trips, deduplicates replay, and stays armed across polls',async()=>{
 const watch=row(1,'F00617',{watch_rule_id:uid(301)});
 const sent=[],claimed=new Map(),recorded=[];
 let next=500;
 const tick=entities=>runArrivalTick({
  now,clock:()=>now,listActive:async()=>[watch],loadResolver:async()=>resolve,
  acquire:async()=>({header:{timestamp:now/1000},entity:entities}),
  delivery:{
   authorize:async a=>a.id===watch.id,
   claim:async(a,event)=>{
    const key=a.watchRuleId+':'+event.tripInstanceId;
    if(claimed.has(key))return null;
    const id=uid(next++);claimed.set(key,id);return {id};
   },
   send:async(a,p)=>{
    assert.equal(a.watchId,watch.id);assert.notEqual(a.id,watch.id);assert.equal(p.eventId,a.id);
    sent.push(a.id);return 'provider-accepted';
   },
   record:async(id,status)=>recorded.push({id,status})
  }
 });
 await tick([entity(1,'F00617'),entity(2,'F00617')]);
 assert.equal(sent.length,2,'two distinct simultaneous trips');
 await tick([entity(1,'F00617'),entity(2,'F00617'),entity(3,'F00617')]);
 assert.equal(sent.length,3,'replays skipped, third distinct trip sent');
 assert.equal(new Set(sent).size,3);
 assert.equal(recorded.filter(x=>x.status==='provider-accepted').length,3);
});

test('scheduled arrival recovers a missed stop from two fresh, consistent 260 observations',async()=>{
 const watch=row(1,'F00630',{watch_rule_id:uid(301)});
 let clock=now,snapshot=null,failStorage=false;
 const sent=[],events=[],claimed=new Set();
 const sample=(n,stop,seq,status,dir=1,vehicle=n)=>({vehicle:{trip:{tripId:'trip'+n,routeId:'2600',startDate:'20261205',directionId:dir},vehicle:{id:'vehicle'+vehicle},timestamp:clock/1000,currentStopSequence:seq,currentStatus:status,stopId:stop}});
 const resolver=q=>({...resolve(q),nextStopId:q.rawStopId==='F00630'?'F00617':null});
 const tick=entities=>runArrivalTick({now:clock,clock:()=>clock,listActive:async()=>[watch],loadResolver:async()=>resolver,acquire:async()=>({header:{timestamp:clock/1000},entity:entities}),exchangeBusSnapshot:async batch=>{if(failStorage)throw Error('unavailable');const prior=snapshot;snapshot=batch;return prior},delivery:{
  authorize:async()=>true,
  claim:async(a,e)=>{if(claimed.has(e.tripInstanceId))return null;claimed.add(e.tripInstanceId);events.push(e);return {id:uid(500+events.length)}},
  send:async(a,p)=>{sent.push(p.eventId);return 'provider-accepted'},record:async()=>{}
 }});
 await tick([sample(1,'F00630',10,0)]);assert.equal(sent.length,0);
 clock+=15000;await tick([sample(1,'F00617',11,2)]);assert.equal(sent.length,1);assert.equal(events[0].evidence,'next-stop-transition');
 clock+=15000;await tick([sample(1,'F00630',10,1),sample(2,'F00630',10,1),sample(3,'F00630',10,0)]);assert.equal(sent.length,2);
 clock+=15000;await tick([sample(3,'F00617',11,2,0)]);assert.equal(sent.length,2);
 clock+=15000;await tick([sample(4,'F00630',10,0)]);clock+=15000;await tick([sample(4,'F00617',11,2,1,44)]);assert.equal(sent.length,2);
 clock+=15000;await tick([sample(5,'F00630',10,2)]);clock+=61000;await tick([sample(5,'F00617',11,2)]);assert.equal(sent.length,2);
 failStorage=true;clock+=15000;await tick([sample(6,'F00630',10,1)]);assert.equal(sent.length,3);
});
