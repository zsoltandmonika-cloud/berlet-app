import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkflow,transition} from './workflow-state.mjs';
import {deriveMonitoring,formatLap} from './mission-monitor.mjs';
const cfg={id:'synthetic',milestoneIds:['a','b'],createdAt:100,maxRetries:1};
const build=rows=>rows.reduce((s,[type,at],i)=>transition(s,{id:'event-'+i,type,at,expectedVersion:s.version}),createWorkflow(cfg));
const get=(rows,at)=>deriveMonitoring(cfg,build(rows).events,at);
const fixtures=[
 ['queued wait only',()=>{const m=get([],150);assert.equal(m.waitingMs,50);assert.equal(m.activeMs,0);assert.equal(m.startedAt,null)}],
 ['running from recorded start',()=>{const m=get([['start',110]],150);assert.equal(m.developmentMs,40);assert.equal(m.elapsedMs,50);assert.equal(m.waitingMs,10)}],
 ['testing and active time',()=>{const m=get([['start',110],['begin_test',130]],160);assert.equal(m.testingMs,30);assert.equal(m.activeMs,50)}],
 ['pause excluded from active',()=>{const m=get([['start',110],['pause',130]],160);assert.equal(m.pausedMs,30);assert.equal(m.activeMs,20)}],
 ['resume counts correct phase',()=>{const m=get([['start',110],['begin_test',120],['pause',130],['resume',150]],170);assert.equal(m.testingMs,30);assert.equal(m.pausedMs,20)}],
 ['blocked recovery recorded',()=>{const m=get([['start',110],['block',120],['recover',150]],170);assert.equal(m.blockedMs,30);assert.equal(m.recoveryCount,1);assert.equal(m.recoveryMs,null)}],
 ['terminal timer freezes',()=>{const m=get([['start',110],['stop',150]],1000);assert.equal(m.elapsedMs,50);assert.equal(m.endedAt,150)}],
 ['milestone progress based on completions',()=>{const m=get([['start',110],['begin_test',120],['test_pass',130]],140);assert.equal(m.progressPercent,50);assert.equal(m.milestones[0].completedAt,130);assert.equal(m.currentMilestoneId,'b')}],
 ['all completed',()=>{const m=get([['start',110],['begin_test',120],['test_pass',130],['begin_test',140],['test_pass',150]],999);assert.equal(m.progressPercent,100);assert.equal(m.currentMilestoneId,null);assert.equal(m.elapsedMs,50)}],
 ['retry does not advance progress',()=>{const m=get([['start',110],['begin_test',120],['test_fail',130]],140);assert.equal(m.progressPercent,0);assert.equal(m.testFailureEvents,1)}],
 ['failed freezes time',()=>{const m=get([['start',110],['begin_test',120],['test_fail',130],['begin_test',140],['test_fail',150]],999);assert.equal(m.status,'failed');assert.equal(m.elapsedMs,50)}],
 ['no invented ETA',()=>{const m=get([],150);assert.equal(m.expectedFinishAt,null);assert.equal(m.remainingMs,null)}],
 ['all time accounted for',()=>{const m=get([['start',110],['pause',120],['resume',130],['block',140],['recover',150],['begin_test',160]],180);assert.equal(m.elapsedMs,m.waitingMs+m.activeMs+m.pausedMs+m.blockedMs)}],
 ['timeline matches source',()=>{const m=get([['start',110]],120);assert.deepEqual(m.timeline[1],{status:'running',milestoneId:'a',from:110,to:120,durationMs:10})}],
 ['reject future event',()=>assert.throws(()=>get([['start',110]],109))],
 ['reject duplicate persisted event',()=>{const e=build([['start',110]]).events;assert.throws(()=>deriveMonitoring(cfg,[...e,...e],120))}],
 ['reject tampered status',()=>{const e=build([['start',110]]).events;e[0].to='completed';assert.throws(()=>deriveMonitoring(cfg,e,120))}],
 ['reject missing server timestamp',()=>assert.throws(()=>deriveMonitoring(cfg,[],undefined))],
 ['reject time before creation',()=>assert.throws(()=>deriveMonitoring(cfg,[],99))],
 ['millisecond format',()=>assert.equal(formatLap(5232679),'01:27:12.679')],
 ['long mission format',()=>assert.equal(formatLap(90000000),'25:00:00.000')],
 ['missing format',()=>assert.equal(formatLap(null),'--:--:--.---')]
];for(const [name,fn] of fixtures)test(name,fn);
