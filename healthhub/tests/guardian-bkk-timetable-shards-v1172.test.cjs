'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const shards=require('../guardian/guardian-bkk-timetable-shards-v1172.js');
const network=require('../guardian/guardian-smart-hub-network-v806.js');
const matcher=require('../guardian/guardian-bkk-timetable-v859.js');
const router=require('../guardian/guardian-smart-hub-router-v804.js');

const now=Date.parse('2026-12-05T12:00:00Z');
const minute=Math.floor(now/60000);
const days=['2026-12-04','2026-12-05','2026-12-06','2026-12-07','2026-12-08'];
const hash=text=>crypto.createHash('sha256').update(text).digest('hex');

function fixture(){
 const routeId='R260',serviceDate='2026-12-05';
 const shard={
  schemaVersion:1,source:'BKK Zrt., CC BY 4.0',
  feedType:'BKK GTFS route/day shard - planned departures, NOT realtime',
  serviceDate,routeId,shortName:'260',mode:'bus',
  trips:[['TRIP_260_1',[
   ['STOP_A',minute+10,minute+10,0,0],['STOP_B',minute+20,minute+20,0,0]
  ]]]
 };
 const text=JSON.stringify(shard)+'\n';
 const digest=hash(text),path='days/'+serviceDate+'/r-'+hash(routeId)+'.json';
 const routes={};
 for(let i=0;i<99;i++)routes['EXTRA_'+i]={
  shortName:'X'+i,mode:'bus',shards:{}
 };
 routes[routeId]={
  shortName:'260',mode:'bus',
  shards:{[serviceDate]:{path,sha256:digest,bytes:Buffer.byteLength(text),tripCount:1,stopTimeRows:2}}
 };
 const manifest={
  schemaVersion:1,source:'BKK Zrt., CC BY 4.0',
  feedType:'BKK GTFS route/day manifest - planned departures, NOT realtime',
  generatedAt:new Date(now-5*60000).toISOString(),
  timezone:'Europe/Budapest',days,routeCount:Object.keys(routes).length,
  tripCount:1000,stopTimeRows:10000,bytes:Buffer.byteLength(text),routes
 };
 return {manifest,shard,text,routeId,path};
}
function itinerary(routeId='R260',line='260',mode='bus'){
 return {legs:[{
  line:{id:line,mode,gtfsRouteId:routeId},
  enter:{id:'STOP_A',name:'Induló megálló'},
  exit:{id:'STOP_B',name:'Érkező megálló'},stopCount:1
 }],approach:0,finish:0,transfer:0,walk:0};
}

test('v1181 resolves the relative local manifest base against the SHO page URL',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'../guardian/guardian-bkk-timetable-shards-v1172.js'),'utf8');
 const browserWindow={location:{href:'https://example.test/healthhub/guardian/index.html'}};
 const sandbox={window:browserWindow,URL,TextEncoder,Date,Intl,Map,Set,Array,Object,String,Number,RegExp,Math,Promise,console};
 vm.runInNewContext(source,sandbox);
 const api=browserWindow.HH_BKK_TIMETABLE_SHARDS_V1172;
 const manifest=fixture().manifest;
 manifest.generatedAt=new Date().toISOString();
 const requested=[];
 const loaded=await api.loadManifest({
  baseUrl:'./bkk-timetable-v1172/',
  fetcher:async url=>{
   requested.push(String(url));
   return {ok:true,status:200,json:async()=>manifest};
  }
 });
 assert.ok(loaded);
 assert.deepEqual(requested,[
  'https://example.test/healthhub/guardian/bkk-timetable-v1172/manifest.json'
 ]);
});

test('v1172 validates full route manifest and rejects unsafe shard paths',()=>{
 const {manifest}=fixture();
 assert.ok(shards.validateManifest(manifest,now));
 const bad=structuredClone(manifest);
 bad.routes.R260.shards['2026-12-05'].path='../private.json';
 assert.equal(shards.validateManifest(bad,now),null);
 assert.equal(shards.validateManifest({...manifest,generatedAt:new Date(now-40*3600000).toISOString()},now),null);
});

test('v1172 fetches only candidate route/day shards and verifies their checksum',async()=>{
 const {manifest,text,routeId,path}=fixture();
 const requested=[];
 const fetcher=async url=>{
  requested.push(String(url));
  return {ok:true,status:200,text:async()=>text};
 };
 const schedule=await shards.loadForPlans([itinerary()],{mode:'now'},{
  manifest,baseUrl:'https://example.test/timetable/',fetcher,now
 });
 assert.equal(schedule.trips.length,1);
 assert.equal(schedule.trips[0].routeId,routeId);
 assert.equal(schedule.trips[0].line,'260');
 assert.equal(schedule.failedCount,0);
 assert.equal(schedule.requestedCount,1);
 assert.equal(requested.length,1);
 assert.ok(requested[0].includes(path));
});

test('v1172 fails closed when a downloaded route shard does not match its manifest checksum',async()=>{
 shards.clearCache();
 const {manifest}=fixture();
 const fetcher=async()=>({ok:true,status:200,text:async()=>'{"corrupt":true}'});
 const schedule=await shards.loadForPlans([itinerary()],{mode:'now'},{
  manifest,baseUrl:'https://example.test/timetable/',fetcher,now
 });
 assert.equal(schedule.trips.length,0);
 assert.equal(schedule.failedCount,1);
 const {text}=fixture();
 const recovered=await shards.loadForPlans([itinerary()],{mode:'now'},{
  manifest,baseUrl:'https://example.test/timetable/',
  fetcher:async()=>({ok:true,status:200,text:async()=>text}),now
 });
 assert.equal(recovered.failedCount,0);
 assert.equal(recovered.trips.length,1,'a transient failed shard must be retryable');
});

test('v1172 resolves legacy public line numbers only when the mode mapping is unambiguous',()=>{
 const {manifest}=fixture();
 manifest.routes.R17A={shortName:'17',mode:'tram',shards:{}};
 manifest.routes.R17B={shortName:'17',mode:'tram',shards:{}};
 const ambiguous=shards.resolveRouteIds([itinerary('','17','tram')],manifest);
 assert.deepEqual(ambiguous,[]);
 const exact=shards.resolveRouteIds([itinerary('R260')],manifest);
 assert.deepEqual(exact,['R260']);
});

test('v1180 rejects an exact GTFS route ID whose public line or mode does not match',()=>{
 const {manifest}=fixture();
 assert.deepEqual(shards.resolveRouteIds([itinerary('R260','999','bus')],manifest),[]);
 assert.deepEqual(shards.resolveRouteIds([itinerary('R260','260','tram')],manifest),[]);
});

test('v1180 shard requests follow the same fallback base that supplied the manifest',async()=>{
 shards.clearCache();
 const {manifest,text,path}=fixture();
 const calls=[];
 const fallback='https://raw.githubusercontent.com/zsoltandmonika-cloud/berlet-app/main/healthhub/guardian/bkk-timetable-v1172/';
 const fetcher=async url=>{
  const value=String(url);calls.push(value);
  if(value==='https://local.example/timetable/manifest.json')
   return {ok:false,status:404,json:async()=>null};
  if(value===fallback+'manifest.json')
   return {ok:true,status:200,json:async()=>manifest};
  if(value.startsWith(fallback+path))
   return {ok:true,status:200,text:async()=>text};
  return {ok:false,status:404,text:async()=>''};
 };
 const loaded=await shards.loadManifest({baseUrl:'https://local.example/timetable/',fetcher});
 assert.ok(loaded);
 const schedule=await shards.loadForPlans([itinerary()],{mode:'now'},{manifest:loaded,fetcher,now});
 assert.equal(schedule.trips.length,1);
 assert.ok(calls.some(x=>x.startsWith(fallback+path)),
  'route/day shard must use the exact base that supplied its manifest');
});

test('v1172 schedule matcher uses exact GTFS route IDs, not just public route numbers',()=>{
 const schedule={generatedAt:new Date(now-5*60000).toISOString(),_index:new Map(),trips:[
  {routeId:'R17BUS',line:'17',mode:'bus',tripId:'replacement-bus',stops:[
   ['STOP_A',minute+10,minute+10],['STOP_B',minute+20,minute+20]
  ]}
 ]};
 const tram=itinerary('R17TRAM','17','tram');
 assert.equal(matcher.findTiming(schedule,tram,now),null);
});

test('v1172 legacy short-name data cannot be trusted when the network has an exact GTFS route ID',()=>{
 const legacy={generatedAt:new Date(now-5*60000).toISOString(),_index:new Map(),trips:[
  {line:'17',tripId:'legacy-short-name-only',stops:[
   ['STOP_A',minute+10,minute+10],['STOP_B',minute+20,minute+20]
  ]}
 ]};
 assert.equal(matcher.findTiming(legacy,itinerary('R17TRAM','17','tram'),now),null);
 assert.ok(matcher.findTiming(legacy,{...itinerary('','17','tram'),
  legs:[{...itinerary('','17','tram').legs[0],line:{id:'17',mode:'tram'}}]},now));
});

test('v1172 refuses trips where GTFS prohibits boarding or alighting',()=>{
 const trip=(pickup,dropoff)=>({routeId:'R260',line:'260',mode:'bus',tripId:'restricted',stops:[
  ['STOP_A',minute+10,minute+10,pickup,0],
  ['STOP_B',minute+20,minute+20,0,dropoff]
 ]});
 const schedule=(pickup,dropoff)=>({
  generatedAt:new Date(now-5*60000).toISOString(),_index:new Map(),
  trips:[trip(pickup,dropoff)]
 });
 assert.equal(matcher.findTiming(schedule(1,0),itinerary(),now),null);
 assert.equal(matcher.findTiming(schedule(0,1),itinerary(),now),null);
 assert.ok(matcher.findTiming(schedule(0,0),itinerary(),now));
});

test('v1180 legacy timetable cache never mixes same-number bus and tram services',()=>{
 const bus=itinerary('','17','bus'),tram=itinerary('','17','tram');
 const schedule={generatedAt:new Date(now-5*60000).toISOString(),_index:new Map(),trips:[
  {line:'17',mode:'bus',tripId:'bus-17',stops:[
   ['STOP_A',minute+10,minute+10],['STOP_B',minute+20,minute+20]
  ]},
  {line:'17',mode:'tram',tripId:'tram-17',stops:[
   ['STOP_A',minute+11,minute+11],['STOP_B',minute+21,minute+21]
  ]}
 ]};
 assert.equal(matcher.findTiming(schedule,bus,now).matchedLegs[0].tripId,'bus-17');
 assert.equal(matcher.findTiming(schedule,tram,now).matchedLegs[0].tripId,'tram-17');
});

test('v1180 matches the exact stop pattern and keeps branch-specific cache entries',()=>{
 const planA=itinerary(),planB=itinerary();
 planA.legs[0].line.stops=[{id:'STOP_A'},{id:'STOP_MID'},{id:'STOP_B'}];
 planB.legs[0].line.stops=[{id:'STOP_A'},{id:'STOP_ALT'},{id:'STOP_B'}];
 const schedule={generatedAt:new Date(now-5*60000).toISOString(),_index:new Map(),trips:[
  {routeId:'R260',line:'260',mode:'bus',tripId:'branch-mid',stops:[
   ['STOP_A',minute+10,minute+10],['STOP_MID',minute+15,minute+15],['STOP_B',minute+20,minute+20]
  ]},
  {routeId:'R260',line:'260',mode:'bus',tripId:'branch-alt',stops:[
   ['STOP_A',minute+11,minute+11],['STOP_ALT',minute+16,minute+16],['STOP_B',minute+22,minute+22]
  ]}
 ]};
 const a=matcher.findTiming(schedule,planA,now);
 const b=matcher.findTiming(schedule,planB,now);
 assert.equal(a.matchedLegs[0].tripId,'branch-mid');
 assert.equal(b.matchedLegs[0].tripId,'branch-alt');
});

test('v1180 preserves separate boarding and alighting branches for the same GTFS route ID',()=>{
 const line={id:'260',mode:'bus',gtfsRouteId:'R260',direction:'0'};
 const lineMid={...line,stops:[{id:'STOP_A'},{id:'STOP_MID'},{id:'STOP_B'}]};
 const lineAlt={...line,stops:[{id:'STOP_A'},{id:'STOP_ALT'},{id:'STOP_B'}]};
 const candidates=[
  {legs:[{line,enter:{id:'STOP_A'},exit:{id:'STOP_B'}}],score:1,walk:0,transfer:0},
  {legs:[{line,enter:{id:'STOP_A'},exit:{id:'STOP_C'}}],score:2,walk:0,transfer:0},
  {legs:[{line:lineMid,enter:{id:'STOP_A'},exit:{id:'STOP_B'}}],score:3,walk:0,transfer:0},
  {legs:[{line:lineAlt,enter:{id:'STOP_A'},exit:{id:'STOP_B'}}],score:4,walk:0,transfer:0}
 ];
 const distinct=network.diversifyEquivalentTrams(candidates,[line,lineMid,lineAlt]);
 assert.equal(distinct.length,4);
 assert.equal(distinct.filter(x=>x.legs[0].exit.id==='STOP_B').length,3);
 assert.deepEqual(distinct.filter(x=>x.legs[0].line.stops).map(x=>x.legs[0].line.stops[1].id).sort(),
  ['STOP_ALT','STOP_MID']);
});

test('v1180 now-mode compares later departures before choosing the fastest arrival',()=>{
 const trips=[];
 for(let i=0;i<5;i++)trips.push({
  routeId:'R260',line:'260',mode:'bus',tripId:'early-'+i,stops:[
   ['STOP_A',minute+10+i,minute+10+i,0,0],
   ['STOP_B',minute+90,minute+90,0,0]
  ]
 });
 trips.push({routeId:'R260',line:'260',mode:'bus',tripId:'fastest-later',stops:[
  ['STOP_A',minute+16,minute+16,0,0],
  ['STOP_B',minute+25,minute+25,0,0]
 ]});
 const schedule={generatedAt:new Date(now-5*60000).toISOString(),_index:new Map(),trips};
 const timing=matcher.findTiming(schedule,itinerary(),now);
 assert.ok(timing);
 assert.equal(timing.matchedLegs[0].tripId,'fastest-later');
 assert.equal(Date.parse(timing.arrival),(minute+25)*60000);
});

test('v1172 backtracks when the earliest transfer cannot connect to the next leg',()=>{
 const stop=(id,name)=>({id,name,lat:47.5,lng:19.0});
 const schedule={generatedAt:new Date(now-5*60000).toISOString(),_index:new Map(),trips:[
  {routeId:'R1',line:'1',mode:'bus',tripId:'first',stops:[
   ['A',minute+10,minute+10],['X',minute+20,minute+20]
  ]},
  {routeId:'R2',line:'2',mode:'bus',tripId:'slow-transfer',stops:[
   ['X',minute+22,minute+22],['Y',minute+55,minute+55]
  ]},
  {routeId:'R2',line:'2',mode:'bus',tripId:'fast-transfer',stops:[
   ['X',minute+30,minute+30],['Y',minute+40,minute+40]
  ]},
  {routeId:'R3',line:'3',mode:'bus',tripId:'last-leg',stops:[
   ['Y',minute+50,minute+50],['Z',minute+60,minute+60]
  ]}
 ]};
 const plan={approach:0,finish:0,transfer:2,legs:[
  {line:{id:'1',mode:'bus',gtfsRouteId:'R1'},enter:stop('A','A'),exit:stop('X','X'),stopCount:1},
  {line:{id:'2',mode:'bus',gtfsRouteId:'R2'},enter:stop('X','X'),exit:stop('Y','Y'),stopCount:1},
  {line:{id:'3',mode:'bus',gtfsRouteId:'R3'},enter:stop('Y','Y'),exit:stop('Z','Z'),stopCount:1}
 ]};
 const matches=matcher.findTimings(schedule,plan,{mode:'now'},5,now);
 assert.ok(matches.length>0);
 assert.deepEqual(matches[0].matchedLegs.map(x=>x.tripId),['first','fast-transfer','last-leg']);
 assert.equal(matches[0].walkMinutes,0,'interchange buffer must not be reported as walking');
 assert.equal(matches[0].waitMinutes,14,'3-minute minimum connection buffer is reserved at both transfers');
});

test('v1180 end-to-end SHO planner path: BKK graph → exact timetable → selectable verified journey',async()=>{
 const graphDoc={
  schemaVersion:1,source:'BKK Zrt., CC BY 4.0',
  generatedAt:new Date(now-5*60000).toISOString(),
  routes:[{id:'260',mode:'bus',gtfsRouteId:'R260',direction:'0',headsign:'Érkező',
   stops:[['STOP_A','Induló',47.510000,19.041000],['STOP_B','Érkező',47.520000,19.051000]]}]
 };
 const graph=network.validate(graphDoc,1);
 assert.ok(graph);
 const plans=network.plan(graph,
  {name:'Induló cím',lat:47.510000,lng:19.041000},
  {name:'Érkező cím',lat:47.520000,lng:19.051000},'transfers');
 assert.ok(plans.length>0);
 assert.equal(plans[0].legs[0].line.gtfsRouteId,'R260');
 const {manifest,text}=fixture();
 const schedule=await shards.loadForPlans(plans,{mode:'now'},{
  manifest,baseUrl:'https://example.test/timetable/',
  fetcher:async()=>({ok:true,status:200,text:async()=>text}),now
 });
 const timing=matcher.findTiming(schedule,plans[0],now);
 assert.ok(timing);
 const verified=router.verifiedTiming({...plans[0],timing},now);
 assert.ok(verified);
 assert.equal(timing.matchedLegs[0].routeId,'R260');
 assert.equal(verified.durationMinutes,11);
});

test('v1172 exact route-ID timetable match produces a verified scheduled itinerary',async()=>{
 const {manifest,text}=fixture();
 const schedule=await shards.loadForPlans([itinerary()],{mode:'now'},{
  manifest,baseUrl:'https://example.test/timetable/',
  fetcher:async()=>({ok:true,status:200,text:async()=>text}),now
 });
 const plan=itinerary();
 const timing=matcher.findTiming(schedule,plan,now);
 assert.ok(timing);
 assert.equal(timing.matchedLegs[0].lineId,'260');
 assert.equal(timing.matchedLegs[0].routeId,'R260');
 const checked=router.verifiedTiming({...plan,timing},now);
 assert.ok(checked);
 assert.equal(checked.durationMinutes,11);
});
