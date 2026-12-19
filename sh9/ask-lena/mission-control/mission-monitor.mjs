// M5: derive monitoring from trusted, persisted workflow events and server observation time.
// Never substitute browser time, generated progress, or example events for real telemetry.
// Call only after authenticating the mission and authorizing the reader.
import {createWorkflow,transition} from './workflow-state.mjs';
const terminal=new Set(['completed','failed','stopped']);
const bucket={queued:'waiting',running:'development',testing:'testing',paused:'paused',blocked:'blocked'};
export function formatLap(ms){
 if(!Number.isSafeInteger(ms)||ms<0)return '--:--:--.---';
 const pad=(v,n=2)=>String(v).padStart(n,'0');
 return pad(Math.floor(ms/3600000))+':'+pad(Math.floor(ms/60000)%60)+':'+pad(Math.floor(ms/1000)%60)+'.'+pad(ms%1000,3);
}
export function deriveMonitoring(config,events,observedAt){
 if(!Number.isSafeInteger(observedAt)||observedAt<0||!Array.isArray(events)||events.length>5000)throw Error('INVALID_OBSERVATION');
 let state=createWorkflow(config);
 if(observedAt<state.createdAt)throw Error('TIME_REGRESSION');
 const totals={waiting:0,development:0,testing:0,paused:0,blocked:0};
 const timeline=[],milestones=state.milestoneIds.map(id=>({id,completedAt:null,durationMs:0}));
 const seen=new Set();
 let startAt=null,recoveries=0,failures=0;
 function addInterval(end){
  const duration=end-state.updatedAt;
  if(duration<0)throw Error('TIME_REGRESSION');
  const key=bucket[state.status];
  if(!key||duration===0)return;
  totals[key]+=duration;
  if(state.status!=='queued')milestones[state.index].durationMs+=duration;
  timeline.push({status:state.status,milestoneId:state.status==='queued'?null:state.milestoneIds[state.index],from:state.updatedAt,to:end,durationMs:duration});
 }
 for(const event of events){
  if(!event||event.at>observedAt||seen.has(event.id))throw Error('INVALID_EVENT_HISTORY');
  const next=transition(state,event);
  // A stored event must match the reducer's authoritative transition metadata.
  const recorded=next.events[next.events.length-1];
  for(const field of ['from','to','milestoneIndex'])if(event[field]!==recorded[field])throw Error('EVENT_HISTORY_MISMATCH');
  addInterval(event.at);
  if(event.type==='start')startAt=event.at;
  if(event.type==='test_pass')milestones[state.index].completedAt=event.at;
  if(event.type==='recover')recoveries++;
  if(event.type==='test_fail')failures++;
  seen.add(event.id);state=next;
 }
 const endAt=terminal.has(state.status)?state.updatedAt:observedAt;
 addInterval(endAt);
 const elapsedMs=endAt-state.createdAt;
 const activeMs=totals.development+totals.testing;
 const completed=state.index;
 return {missionId:state.id,status:state.status,observedAt,version:state.version,startedAt:startAt,endedAt:terminal.has(state.status)?endAt:null,
  elapsedMs,activeMs,waitingMs:totals.waiting,developmentMs:totals.development,testingMs:totals.testing,pausedMs:totals.paused,blockedMs:totals.blocked,
  // Recovery is an instantaneous transition in M3; no duration is recorded.
  recoveryMs:null,recoveryCount:recoveries,testFailureEvents:failures,completedMilestones:completed,totalMilestones:milestones.length,
  progressPercent:Math.floor(completed*100/milestones.length),currentMilestoneId:terminal.has(state.status)?null:state.milestoneIds[completed],
  expectedFinishAt:null,remainingMs:null,milestones,timeline,events:state.events};
}
