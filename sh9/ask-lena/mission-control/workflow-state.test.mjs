import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkflow,transition,replay} from './workflow-state.mjs';
const config={id:'synthetic-mission',milestoneIds:['one','two'],maxRetries:2,createdAt:100};
const initial=()=>createWorkflow(config);
const step=(s,type,id='e'+s.version,at=s.updatedAt+10)=>transition(s,{id,type,at,expectedVersion:s.version});
const running=()=>step(initial(),'start');
const testing=()=>step(running(),'begin_test');
const fixtures=[
 ['initial queued',()=>assert.equal(initial().status,'queued')],
 ['reject duplicate milestones',()=>assert.throws(()=>createWorkflow({...config,milestoneIds:['a','a']}))],
 ['reject unbounded retry',()=>assert.throws(()=>createWorkflow({...config,maxRetries:4}))],
 ['start',()=>assert.equal(running().status,'running')],
 ['immutable input',()=>{const s=initial();step(s,'start');assert.equal(s.status,'queued');assert.equal(s.events.length,0)}],
 ['cannot test before start',()=>assert.throws(()=>step(initial(),'begin_test'))],
 ['pause resume running',()=>assert.equal(step(step(running(),'pause'),'resume').status,'running')],
 ['pause resume testing',()=>assert.equal(step(step(testing(),'pause'),'resume').status,'testing')],
 ['blocked recovery',()=>assert.equal(step(step(testing(),'block'),'recover').status,'testing')],
 ['invalid recover',()=>assert.throws(()=>step(running(),'recover'))],
 ['test success advances',()=>{const s=step(testing(),'test_pass');assert.equal(s.index,1);assert.equal(s.status,'running')}],
 ['all milestones complete',()=>{let s=step(testing(),'test_pass');s=step(step(s,'begin_test'),'test_pass');assert.equal(s.status,'completed');assert.equal(s.index,2)}],
 ['retry limited',()=>{let s=testing();for(let i=0;i<2;i++){s=step(s,'test_fail');assert.equal(s.status,'running');s=step(s,'begin_test')}assert.equal(step(s,'test_fail').status,'failed')}],
 ['retry resets on success',()=>{let s=step(testing(),'test_fail');s=step(step(s,'begin_test'),'test_pass');assert.equal(s.retries,0)}],
 ['stop while blocked',()=>assert.equal(step(step(running(),'block'),'stop').status,'stopped')],
 ['terminal cannot resume',()=>assert.throws(()=>step(step(running(),'stop'),'resume'))],
 ['idempotent exact duplicate',()=>{const s=running();assert.deepEqual(transition(s,{id:'e0',type:'start',at:110,expectedVersion:0}),s)}],
 ['duplicate ID conflict',()=>assert.throws(()=>transition(running(),{id:'e0',type:'stop',at:110,expectedVersion:0}))],
 ['stale version rejected',()=>assert.throws(()=>transition(running(),{id:'e1',type:'pause',at:120,expectedVersion:0}))],
 ['time regression rejected',()=>assert.throws(()=>step(running(),'pause','e1',109))],
 ['replay exact same state',()=>{const s=step(step(testing(),'block'),'recover');assert.deepEqual(replay(config,s.events),s)}],
 ['event records actual transition',()=>{const s=running();assert.deepEqual(s.events[0],{id:'e0',type:'start',at:110,expectedVersion:0,from:'queued',to:'running',milestoneIndex:0})}],
 ['unknown event rejected',()=>assert.throws(()=>step(running(),'execute_arbitrary'))]
];for(const [name,fn] of fixtures)test(name,fn);
