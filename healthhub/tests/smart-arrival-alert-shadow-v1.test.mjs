import {test} from 'node:test';
import assert from 'node:assert/strict';
import {auditPilotBatch} from '../guardian/smart-arrival-alert-shadow-v1.mjs';
test('shadow diagnostics distinguish candidate from coverage and never send',()=>{
 const now=1800000000000;
 const v={vehicle:{id:'vehicle'},trip:{tripId:'trip',routeId:'2600',startDate:'20270115',directionId:1},timestamp:now/1000,currentStopSequence:12,currentStatus:0,stopId:'F00630'};
 const resolve=q=>({routeKey:'bus:260',directionId:q.directionId,stopId:q.rawStopId,tripInstanceId:'service-trip'});
 const feed={header:{timestamp:now/1000},entity:[{vehicle:v}]};
 assert.equal(auditPilotBatch(feed,resolve,now).candidate,true);
 assert.equal(auditPilotBatch(feed,resolve,now).coverage.status,1);
 assert.equal(auditPilotBatch({...feed,entity:[{vehicle:{...v,trip:{...v.trip,directionId:0},stopId:'F00631'}}]},resolve,now).candidate,false);
 assert.equal(auditPilotBatch({...feed,header:{timestamp:now/1000-31}},resolve,now).status,'data-unavailable');
 const missing={...v};delete missing.currentStatus;
 assert.equal(auditPilotBatch({...feed,entity:[{vehicle:missing}]},resolve,now).candidate,false);
});
