import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createPilotResolver} from '../guardian/smart-arrival-alert-pilot-resolver-v1.mjs';
import {runArrivalTick} from '../../supabase/functions/_shared/smart-arrival-background-tick-v1.mjs';
import {authorizedScheduler} from '../../supabase/functions/hh-bkk-live-v793-preview/arrival-background-runtime-v1.mjs';
const read=n=>JSON.parse(readFileSync(new URL('../guardian/'+n,import.meta.url),'utf8'));
const docs=['bkk-network-v806.json','bkk-timetable-v859.json','bkk-catalog-v801.json'].map(read);
const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Budapest',year:'numeric',month:'2-digit',day:'2-digit'});
const parts=t=>Object.fromEntries(fmt.formatToParts(t).map(x=>[x.type,x.value]));
test('background tick exact Bécsi outbound platform, no calls while idle, no duplicate send',async()=>{
 const resolve=createPilotResolver(...docs,Date.parse(docs[1].generatedAt)+1000);
 assert.ok(resolve);const id='12345678-1234-1234-1234-123456789abc';let tested=0;
 for(const t of docs[1].trips){
  if(t[0]!=='260')continue;const st=t[2].find(x=>x[0]==='008412');if(!st)continue;
  const d=parts(t[2][0][1]*60000),at=st[1]*60000;
  const row={id,user_id:id,device_id:id,profile_key:'zsolt',route_key:'bus:260',direction_id:1,stop_id:'008412',trigger_kind:'approach',state:'armed',armed_at:new Date(at-60000).toISOString(),expires_at:new Date(at+60000).toISOString()};
  const vehicle={vehicle:{id:'fixture'},trip:{tripId:t[1],routeId:'2600',startDate:d.year+d.month+d.day},timestamp:at/1000,currentStopSequence:12,currentStatus:0,stopId:'008412'};
  const feed={header:{timestamp:at/1000},entity:[{vehicle}]};let calls=0,sends=0,claimed=false;
  const args={now:at,listActive:async()=>[row],loadResolver:async()=>resolve,acquire:async()=>{calls++;return feed},delivery:{authorize:async()=>true,claim:async()=>claimed?null:(claimed=true,{id}),send:async()=>{sends++;return 'provider-accepted'},record:async()=>{}},clock:()=>at};
  const res=await runArrivalTick(args);if(res.status==='watching')continue;
  assert.equal(res.status,'provider-accepted');assert.equal(sends,1);assert.equal(calls,1);
  assert.equal((await runArrivalTick(args)).status,'already-claimed');assert.equal(sends,1);
  assert.equal((await runArrivalTick({...args,listActive:async()=>[]})).status,'idle');assert.equal(calls,2);
  assert.equal((await runArrivalTick({...args,listActive:async()=>[row,row]})).status,'ambiguous-activation');assert.equal(calls,2);
  assert.equal((await runArrivalTick({...args,loadResolver:async()=>null})).status,'static-unavailable');assert.equal(calls,2);
  assert.equal((await runArrivalTick({...args,acquire:async()=>({...feed,entity:[{vehicle:{...vehicle,stopId:'F00680'}}]})})).status,'watching');assert.equal(sends,1);
  tested++;
 }
 assert.ok(tested>0);console.log('Integrated background static-backed simulated instances:',tested);
});
test('dedicated scheduler auth rejects missing, wrong, short and GET credentials',async()=>{
 const secret='fixture-only-not-a-real-credential-'.repeat(2);
 const req=(method,s)=>new Request('https://example.invalid/',{method,headers:s?{authorization:'Bearer '+s}:{}});
 assert.equal(await authorizedScheduler(req('POST',secret),secret),true);
 assert.equal(await authorizedScheduler(req('POST',secret+'x'),secret),false);
 assert.equal(await authorizedScheduler(req('POST'),secret),false);
 assert.equal(await authorizedScheduler(req('POST',secret),undefined),false);
 assert.equal(await authorizedScheduler(req('POST','short'),'short'),false);
 assert.equal(await authorizedScheduler(req('GET',secret),secret),false);
});
