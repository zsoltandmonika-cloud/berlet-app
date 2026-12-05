'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const network=require('../guardian/guardian-smart-hub-network-v806.js');
const shards=require('../guardian/guardian-bkk-timetable-shards-v1172.js');
const matcher=require('../guardian/guardian-bkk-timetable-v859.js');
const router=require('../guardian/guardian-smart-hub-router-v804.js');

const guardianRoot=path.join(__dirname,'../guardian');
const timetableRoot=path.join(guardianRoot,'bkk-timetable-v1172');
const parts=(date,tz)=>Object.fromEntries(new Intl.DateTimeFormat('en-US',{
 timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',
 hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'
}).formatToParts(date).filter(x=>x.type!=='literal').map(x=>[x.type,Number(x.value)]));

function nextDayLocalNoon(now){
 const p=parts(new Date(now),'Europe/Budapest');
 const next=new Date(Date.UTC(p.year,p.month-1,p.day+1));
 const date=next.toISOString().slice(0,10);
 const guess=Date.parse(date+'T12:00:00Z');
 const local=parts(new Date(guess),'Europe/Budapest');
 const localAsUtc=Date.UTC(local.year,local.month-1,local.day,local.hour,local.minute,local.second);
 return guess-(localAsUtc-guess);
}

async function localShardFetcher(url){
 const u=new URL(String(url));
 const marker='/bkk-timetable-v1172/';
 const at=u.pathname.indexOf(marker);
 if(at<0)return {ok:false,status:404,text:async()=>'',json:async()=>null};
 const relative=decodeURIComponent(u.pathname.slice(at+marker.length));
 const file=path.resolve(timetableRoot,relative);
 if(!file.startsWith(timetableRoot+path.sep))return {ok:false,status:400,text:async()=>'',json:async()=>null};
 try{
  const raw=await fs.readFile(file,'utf8');
  return {ok:true,status:200,text:async()=>raw,json:async()=>JSON.parse(raw)};
 }catch(_){
  return {ok:false,status:404,text:async()=>'',json:async()=>null};
 }
}

test('v1180 real BKK feed: Deák Ferenc tér → Kossuth Lajos tér yields a selectable timed SHO journey',async()=>{
 const now=Date.now();
 const networkDoc=JSON.parse(await fs.readFile(path.join(guardianRoot,'bkk-network-v806.json'),'utf8'));
 const manifestDoc=JSON.parse(await fs.readFile(path.join(timetableRoot,'manifest.json'),'utf8'));
 const graph=network.validate(networkDoc);
 assert.ok(graph,'official BKK directed stop graph must validate');
 const manifest=shards.validateManifest(manifestDoc,now);
 assert.ok(manifest,'official BKK route/day manifest must validate');

 const origin={name:'Deák Ferenc tér',lat:47.4979,lng:19.0549};
 const destination={name:'Kossuth Lajos tér',lat:47.5075,lng:19.0468};
 const plans=network.plan(graph,origin,destination,'transfers');
 assert.ok(plans.length>0,'official BKK graph must find a Budapest route');

 const query={mode:'depart',at:new Date(nextDayLocalNoon(now)).toISOString()};
 const schedule=await shards.loadForPlans(plans,query,{
  manifest,baseUrl:'https://local.test/bkk-timetable-v1172/',
  fetcher:localShardFetcher,now
 });
 assert.equal(schedule.failedCount,0,'all requested route/day shards must validate');
 const verified=[];
 for(const plan of plans){
  const timing=matcher.findTimings(schedule,plan,query,1,now)[0];
  if(!timing)continue;
  const accepted=router.verifiedTiming({...plan,timing},now);
  if(accepted)verified.push({plan,timing,accepted});
 }
 assert.ok(verified.length>0,
  'at least one real GTFS path must have an exact route, stop-pattern and scheduled connection');
 const best=verified[0];
 console.log('REAL BKK SHO planner PASS:',best.plan.legs.map(x=>x.line.id).join(' → '),
  '|',best.timing.departure,'→',best.timing.arrival,
  '|',best.timing.matchedLegs.map(x=>x.routeId).join(','));
});
