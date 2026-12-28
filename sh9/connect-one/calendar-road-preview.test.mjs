import {test} from 'node:test';
import assert from 'node:assert/strict';
import {roadRequest,projectRoadEstimate,roadDepartureScenario,fetchRoadEstimate,ROAD_ROUTE_ENDPOINT} from './calendar-road-preview.mjs';
const a={lat:47.5,lng:19.1},b={lat:47.6,lng:19.2};
const now=Date.parse('2026-12-28T10:00:00Z');
const google={source:'Google Routes',trafficAware:true,distanceKm:15.2,travelMinutes:28,estimatedFareFt:10000};
const osm={source:'OpenStreetMap / OSRM',trafficAware:false,distanceKm:15.2,travelMinutes:25};
test('coordinates-only bounded request contains no calendar or identity data',()=>{
 assert.deepEqual(roadRequest(a,b),{action:'estimate',from:{location:a},to:{location:b}});
 assert.equal(roadRequest(a,a),null);assert.equal(roadRequest({lat:90,lng:19},b),null);
});
test('traffic provenance, freshness and arrival buffer',()=>{
 const e=projectRoadEstimate(google,now);
 assert.equal(e.trafficAware,true);assert.equal('estimatedFareFt' in e,false);
 assert.equal(projectRoadEstimate(osm,now).trafficAware,false);
 assert.equal(projectRoadEstimate({...osm,trafficAware:true},now),null);
 assert.equal(projectRoadEstimate({...google,travelMinutes:NaN},now),null);
 assert.equal(roadDepartureScenario(e,'2026-12-28T11:00:00Z',now).departure,Date.parse('2026-12-28T10:22:00Z'));
 assert.equal(roadDepartureScenario(e,'2026-12-28T10:20:00Z',now).late,true);
 assert.equal(roadDepartureScenario(e,'2026-12-28T11:00:00Z',now+300001),null);
});
test('authenticated route request and session-change denial',async()=>{
 const session={ownerId:'owner',sessionId:'session',accessToken:'fixture'};
 let calls=0;
 const options={origin:a,destination:b,profile:'m',publishableKey:'fixture',now:()=>now,getSession:async()=>session,fetcher:async(url,o)=>{
  calls++;assert.equal(url,ROAD_ROUTE_ENDPOINT);assert.equal(o.method,'POST');assert.equal(o.headers.Authorization,'Bearer fixture');assert.deepEqual(JSON.parse(o.body),roadRequest(a,b));assert.equal(o.redirect,'error');
  return new Response(JSON.stringify(google));
 }};
 assert.equal((await fetchRoadEstimate(options)).travelMinutes,28);
 let n=0;await assert.rejects(fetchRoadEstimate({...options,getSession:async()=>++n===1?session:{...session,sessionId:'other'}}),/route_session_unavailable/);
 await assert.rejects(fetchRoadEstimate({...options,getSession:async()=>null}),/route_session_unavailable/);
 assert.equal(calls,2);
});
