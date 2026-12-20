import test from 'node:test';
import assert from 'node:assert/strict';
import {projectSnapshot,publishWorkerSnapshot} from './realtime-worker-publisher.mjs';
const ownerId='00000000-0000-4000-8000-000000000001',sha='a'.repeat(40);
const mission={id:'MC-002',kind:'travel-redesign',state:'queued',observedAt:'2026-01-01T00:00:00Z',milestones:Array(8).fill('pending'),checks:Object.fromEntries(['golden','profiles','functions','visual-qa','pwa','mobile'].map(k=>[k,'pending'])),events:[{at:'2026-01-01T00:00:00Z',code:'registered',privateNote:'excluded'}],blockers:[],pwaFailures:0,elapsedMs:null,activeMs:null,testingMs:null,waitingMs:null,developmentMs:null,evidence:sha,privateNote:'excluded'};
test('projects only allowlisted fields and stable key for retry',()=>{
 const first=projectSnapshot(mission),second=projectSnapshot({...mission,privateNote:'different'});
 assert.equal(first.eventKey,second.eventKey);assert.equal(first.kind,'snapshot');
 assert.equal(first.snapshot.privateNote,undefined);assert.equal(first.snapshot.events[0].privateNote,undefined);
 assert.notEqual(projectSnapshot({...mission,observedAt:'2026-01-01T00:00:01Z'}).eventKey,first.eventKey);
 assert.throws(()=>projectSnapshot({...mission,id:'MC-003'}),/UNVERIFIED_MISSION/);
});
test('writer fails closed for cost or evidence before append',async()=>{
 let writes=0;const args={mission,ownerId,verifyEvidence:async()=>true,costGate:async()=>true,append:async()=>{writes++;return 1}};
 assert.deepEqual(await publishWorkerSnapshot({...args,costGate:async()=>false}),{status:'cost-blocked'});
 assert.deepEqual(await publishWorkerSnapshot({...args,verifyEvidence:async()=>false}),{status:'evidence-blocked'});
 assert.equal(writes,0);assert.deepEqual(await publishWorkerSnapshot(args),{status:'recorded',mission:'MC-002',revision:1});assert.equal(writes,1);
});
