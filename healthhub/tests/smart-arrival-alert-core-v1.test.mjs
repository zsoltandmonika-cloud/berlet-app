import { selectArrival } from '../guardian/smart-arrival-alert-core-v1.mjs';
import { test } from 'node:test';
const runTests = (selectArrival)=>{
 const now=1800000000000;
 const rule={id:"rule",enabled:true,routeKey:"bus:260",directionId:1,stopId:"test-stop",trigger:"approach",armedAt:now-60000,expiresAt:now+60000};
 const row={routeKey:"bus:260",directionId:1,stopId:"test-stop",stopSequence:12,tripInstanceId:"service-date-trip-1",vehicleId:"vehicle1",observedMs:now-1000,status:"INCOMING_AT"};
 const batch={schemaVersion:1,source:"BKK Zrt., CC BY 4.0",feedType:"GTFS-RT VehiclePositions",generatedMs:now-1000,observations:[row]};
 const check=(name,got,want)=>{if(got!==want)throw Error(name+": "+got+" != "+want);return name};
 const test=(name,changes={},r={},b={},claimed=[])=>check(name,selectArrival({...rule,...r},{...batch,observations:[{...row,...changes}],...b},now,claimed).events.length, name==="approaching"||name==="arrival"||name==="generic tram"||name==="arrival-only stopped"?1:0);
 const passed=[test("approaching"),test("arrival",{status:"STOPPED_AT"}),test("arrival-only stopped",{status:"STOPPED_AT"},{trigger:"arrival"}),test("arrival-only rejects approaching",{},{trigger:"arrival"}),test("wrong direction",{directionId:0}),test("wrong stop",{stopId:"other"}),test("wrong route",{routeKey:"bus:960"}),test("stale observation",{observedMs:now-31000}),test("stale batch",{},{},{generatedMs:now-31000}),test("missing status",{status:undefined}),test("in transit",{status:"IN_TRANSIT_TO"}),test("before activation",{observedMs:now-1000},{armedAt:now-500}),test("disabled",{},{enabled:false}),test("expired",{},{expiresAt:now}),test("unknown trip",{tripInstanceId:""}),test("missing sequence",{stopSequence:undefined}),test("wrong selected trip",{},{tripInstanceId:"other"}),test("generic tram",{routeKey:"tram:19"},{routeKey:"tram:19"}),test("duplicate claim",{},{},{},["previous"]),test("ambiguous two vehicles",{},{},{observations:[row,{...row,vehicleId:"vehicle2"}]}),test("ambiguous two trips",{},{},{observations:[row,{...row,tripInstanceId:"other",vehicleId:"vehicle2"}]}),test("conflicting vehicle",{},{},{observations:[row,{...row,tripInstanceId:"other",stopId:"other"}]}),test("future timestamp",{observedMs:now+1000}),test("wrong source",{},{},{source:"test"})];
 check("stable dedup key",selectArrival(rule,batch,now).events[0].key,selectArrival(rule,{...batch,observations:[{...row,vehicleId:"replacement",status:"STOPPED_AT"}]},now).events[0].key);passed.push("stable dedup key");
 return passed;
};
test('isolated arrival decision fixtures',()=>{console.log(runTests(selectArrival).length+' assertions passed');});
