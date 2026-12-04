import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createPilotResolver} from '../guardian/smart-arrival-alert-pilot-resolver-v1.mjs';
const read=n=>JSON.parse(readFileSync(new URL('../guardian/'+n,import.meta.url),'utf8'));
const network=read('bkk-network-v806.json'), timetable=read('bkk-timetable-v859.json'), catalog=read('bkk-catalog-v801.json');
const now=Date.parse(timetable.generatedAt)+1000;
const f=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Budapest',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'});
const parts=t=>Object.fromEntries(f.formatToParts(t).map(x=>[x.type,x.value]));
test('actual static GTFS: all daytime pilot-window Bóbita trips resolve in correct direction',()=>{
 const resolve=createPilotResolver(network,timetable,catalog,now);assert.ok(resolve);
 let count=0;
 for(const t of timetable.trips){
  if(t[0]!=='260')continue;
  const st=t[2].find(x=>x[0]==='F00630');if(!st)continue;
  const d=parts(t[2][0][1]*60000),time=parts(st[1]*60000);
  if(Number(time.hour)<17||Number(time.hour)>=19)continue;
  const q={tripId:t[1],rawRouteId:'2600',startDate:d.year+d.month+d.day,directionId:1,rawStopId:'F00630',stopSequence:3,observedMs:st[1]*60000};
  const match=resolve(q);assert.ok(match,t[1]);assert.equal(match.stopId,'F00630');
  assert.equal(resolve({...q,directionId:null})?.directionId,1);
  assert.equal(resolve({...q,directionId:0}),null);
  assert.equal(resolve({...q,directionId:2}),null);
  assert.equal(resolve({...q,rawStopId:'F00631'}),null);
  assert.equal(resolve({...q,startDate:null}),null);
  assert.equal(resolve({...q,tripId:'unknown-fixture'}),null);
  count++;
 }
 assert.ok(count>0);console.log('Verified static pilot-window trip instances:',count);
});
test('stale or foreign sources are rejected',()=>{
 assert.equal(createPilotResolver({...network,source:'fake'},timetable,catalog,now),null);
 assert.equal(createPilotResolver(network,timetable,catalog,now+48*3600000),null);
});
