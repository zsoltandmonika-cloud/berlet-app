import test from 'node:test';
import assert from 'node:assert/strict';
import {createPilotResolver} from '../../supabase/functions/hh-bkk-live-v793-preview/smart-arrival-alert-pilot-resolver-v1.mjs';
test('multiple validated patterns for the same 260 direction resolve independently',()=>{
 const stamp='2026-12-06T12:00:00Z',now=Date.parse(stamp);
 const base={schemaVersion:1,source:'BKK Zrt., CC BY 4.0',generatedAt:stamp};
 const a=['009153','008412','F00630','056124'],b=['009153','F00597','008412','F00630','056124'],c=['056124','F00631','F00570','009153'];
 const network={...base,feedType:'BKK GTFS static route/stop patterns; NOT time-aware / real-time',routes:[a,b,c].map((stops,i)=>({id:'260',mode:'bus',direction:i===2?'0':'1',headsign:i===2?'Óbudai rendelőintézet':'Harsánylejtő',stops:stops.map(s=>[s])}))};
 const catalog={...base,routes:[{id:'260',mode:'bus',gtfsRouteIds:['2600']}]};
 const start=now/60000;
 const timetable={...base,feedType:'BKK GTFS schedule - planned departures, NOT realtime',timezone:'Europe/Budapest',days:['2026-12-06'],trips:[a,b,c].map((stops,i)=>['260','trip'+i,stops.map((s,j)=>[s,start+j,start+j])])};
 const resolve=createPilotResolver(network,timetable,catalog,now);
 assert.equal(typeof resolve,'function');
 for(const [i,stops] of [a,b,c].entries()){
  const directionId=i===2?0:1,stop=directionId?'F00630':'F00631';
  const query={rawRouteId:'2600',tripId:'trip'+i,startDate:'20261206',directionId,rawStopId:stop,stopSequence:stops.indexOf(stop)+1,observedMs:now+stops.indexOf(stop)*60000};
  assert.equal(resolve(query)?.directionId,directionId);
  assert.equal(resolve({...query,directionId:1-directionId}),null);
  assert.equal(resolve({...query,rawStopId:directionId?'F00631':'F00630'}),null);
 }
 const invalid={...network,routes:network.routes.filter(x=>x.direction==='1')};
 assert.equal(createPilotResolver(invalid,timetable,catalog,now),null);
});
