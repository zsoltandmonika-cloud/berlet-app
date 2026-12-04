import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {selectArrival} from '../guardian/smart-arrival-alert-core-v1.mjs';
import {normalizeArrivalBatch} from '../guardian/smart-arrival-alert-gtfs-v1.mjs';
import {createPilotResolver} from '../guardian/smart-arrival-alert-pilot-resolver-v1.mjs';
import {dispatchArrival} from '../../supabase/functions/_shared/smart-arrival-dispatch-poc-v1.mjs';
const read=n=>JSON.parse(readFileSync(new URL('../guardian/'+n,import.meta.url),'utf8'));
const docs=['bkk-network-v806.json','bkk-timetable-v859.json','bkk-catalog-v801.json'].map(read);
const f=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Budapest',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'});
const parts=t=>Object.fromEntries(f.formatToParts(t).map(x=>[x.type,x.value]));
test('real static timetable, synthetic live records, simulated exact-device delivery',async()=>{
 const resolve=createPilotResolver(...docs,Date.parse(docs[1].generatedAt)+1000);assert.ok(resolve);
 const id='12345678-1234-1234-1234-123456789abc';let tested=0;
 for(const t of docs[1].trips){
  if(t[0]!=='260')continue;const st=t[2].find(x=>x[0]==='F00630');if(!st)continue;
  const date=parts(t[2][0][1]*60000),time=parts(st[1]*60000);if(Number(time.hour)<17||Number(time.hour)>=19)continue;
  const at=st[1]*60000,rule={id,enabled:true,routeKey:'bus:260',directionId:1,stopId:'F00630',trigger:'approach',armedAt:at-10000,expiresAt:at+60000};
  const vehicle={vehicle:{id:'synthetic'},trip:{tripId:t[1],routeId:'2600',startDate:date.year+date.month+date.day,directionId:1},timestamp:at/1000,currentStopSequence:12,currentStatus:0,stopId:'F00630'};
  const feed={header:{timestamp:at/1000},entity:[{vehicle}]};
  const result=selectArrival(rule,normalizeArrivalBatch(feed,resolve,at),at);
  assert.equal(result.status,'candidate',t[1]);
  const activation={...rule,userId:'12345678-1234-1234-1234-123456789abd',deviceId:'12345678-1234-1234-1234-123456789abe',profile:'zsolt'};
  let sent=0,claimed=false;
  const args={activation,event:result.events[0],now:at,authorize:async()=>true,claim:async()=>claimed?null:(claimed=true,{id}),send:async(a,p)=>{assert.equal(p.kind,'sho-arrival-v1');assert.equal(a.deviceId,activation.deviceId);sent++;return 'provider-accepted'},record:async()=>{}};
  assert.equal((await dispatchArrival(args)).status,'provider-accepted');
  assert.equal((await dispatchArrival(args)).status,'already-claimed');
  assert.equal(sent,1);
  const wrong={...feed,entity:[{vehicle:{...vehicle,trip:{...vehicle.trip,directionId:0}}}]};
  assert.equal(selectArrival(rule,normalizeArrivalBatch(wrong,resolve,at),at).events.length,0);
  const stale={...feed,header:{timestamp:at/1000-31}};
  assert.equal(selectArrival(rule,normalizeArrivalBatch(stale,resolve,at),at).events.length,0);
  tested++;
 }
 assert.ok(tested>0);console.log('Integrated simulated instances:',tested);
});
