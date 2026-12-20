// Worker-side projection of existing verified public snapshots into the private ledger.
import {validateStatus} from './worker-status.mjs';
import {createHash} from 'node:crypto';
const missionKinds={'MC-001':'native-readiness','MC-002':'travel-redesign','MC-003':'wallet-redesign'};
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
function canonical(v){
 if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
 if(v&&typeof v==='object')return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
 return JSON.stringify(v);
}
export function projectSnapshot(m){
 if(!validateStatus({schema:1,missions:[m]})||missionKinds[m.id]!==m.kind)throw Error('UNVERIFIED_MISSION_SNAPSHOT');
 // Construct a strict projection rather than persisting arbitrary extra fields.
 const s={id:m.id,kind:m.kind,state:m.state,observedAt:m.observedAt,milestones:[...m.milestones],checks:{...m.checks},events:m.events.map(e=>({at:e.at,code:e.code})),blockers:[...m.blockers],pwaFailures:m.pwaFailures,elapsedMs:m.elapsedMs,activeMs:m.activeMs,testingMs:m.testingMs,waitingMs:m.waitingMs,developmentMs:m.developmentMs,evidence:m.evidence};
 const h=createHash('sha256').update(canonical(s)).digest('hex');
 const key=h.slice(0,8)+'-'+h.slice(8,12)+'-5'+h.slice(13,16)+'-8'+h.slice(17,20)+'-'+h.slice(20,32);
 return {mission:s.id,eventKey:key,kind:'snapshot',sha:s.evidence,snapshot:s};
}
export async function publishWorkerSnapshot({mission,ownerId,verifyEvidence,costGate,append}={}){
 if(!uuid(ownerId)||![verifyEvidence,costGate,append].every(x=>typeof x==='function'))throw Error('TRUSTED_WRITER_REQUIRED');
 const event=projectSnapshot(mission);
 if(await costGate()!==true)return {status:'cost-blocked'};
 if(await verifyEvidence(event.sha,event.mission,event.snapshot)!==true)return {status:'evidence-blocked'};
 // Adapter owns SQL parameterization, owner authorization and durable budget enforcement.
 const revision=await append({ownerId,...event});
 if(!Number.isSafeInteger(revision)||revision<1)throw Error('INVALID_LEDGER_RECEIPT');
 return {status:'recorded',mission:event.mission,revision};
}
