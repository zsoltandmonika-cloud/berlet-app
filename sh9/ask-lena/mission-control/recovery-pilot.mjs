// Recovery R1/R2 candidate. No runtime, credential or production side effects here.
// Only a trusted server adapter may supply authorization, execution, independent verification
// and an exclusive durable lease. Never call from the browser or a model-controlled tool.
import {engineEligibility} from './engine-policy.mjs';
import {transition} from './workflow-state.mjs';
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const pilotBranch='feature/sho-mc002-travel-redesign';
const safeBoundary=s=>s.status==='queued'||(s.status==='running'&&s.events.at(-1)?.type==='test_pass');
const checkResult=(r,commit)=>r?.independent===true&&r?.scopeVerified===true&&r?.commit===commit&&['pass','fail'].includes(r?.result)&&sha(r?.evidence);
export async function runRecoveryPilot({store,adapter,clock=Date.now,maxCycles=3}={}){
 if(!store||!adapter||!Number.isInteger(maxCycles)||maxCycles<1||maxCycles>3)throw Error('INVALID_PILOT');
 // The lease must be durable across processes and fence every write and dispatch.
 // The adapter must independently enforce repository, branch, path and no-spend boundaries.
 return store.withLease('MC-002',async lease=>{
  let s=await store.load('MC-002',lease);
  if(s?.id!=='MC-002'||!Array.isArray(s.events)||!Array.isArray(s.milestoneIds))throw Error('INVALID_PILOT_STATE');
  const auth=await adapter.authorize({mission:'MC-002',branch:pilotBranch,lease});
  const eligible=engineEligibility(auth?.engine,auth?.evidence);
  if(auth?.scopeLocked!==true||auth?.branch!==pilotBranch||auth?.extraBudgetHuf!==0||!eligible.allowed)
   return {outcome:'ENGINE_OR_SCOPE_UNVERIFIED',cycles:0,version:s.version};
  const save=async(type,proof=null)=>{
   const at=clock();
   const event={id:'recovery-'+(s.version+1),type,at,expectedVersion:s.version};
   const next=transition(s,event);
   // CAS writes event, proof, and state together; a failed write throws, never dispatches again.
   await store.compareAndSwap({mission:'MC-002',lease,expectedVersion:s.version,next,proof});
   s=next;
  };
  if(!safeBoundary(s)){
   if(['running','testing'].includes(s.status))await save('block',{code:'UNCERTAIN_PRIOR_EXECUTION'});
   return {outcome:'NOT_SAFE_TO_DISPATCH',cycles:0,version:s.version};
  }
  if(s.status==='queued')await save('start');
  let cycles=0;
  while(cycles<maxCycles&&s.status==='running'){
   const permission=await adapter.authorize({mission:'MC-002',branch:pilotBranch,lease});
   if(permission?.scopeLocked!==true||permission?.branch!==pilotBranch||permission?.extraBudgetHuf!==0||!engineEligibility(permission?.engine,permission?.evidence).allowed){
    await save('block',{code:'AUTHORIZATION_LOST'});break;
   }
   const key='MC-002:'+s.version+':'+s.milestoneIds[s.index];
   let candidate;
   try{candidate=await adapter.execute({mission:'MC-002',branch:pilotBranch,milestone:s.milestoneIds[s.index],idempotencyKey:key,lease})}
   catch{await save('block',{code:'EXECUTION_UNCERTAIN'});break}
   if(candidate?.branch!==pilotBranch||!sha(candidate?.commit)||candidate?.scopeVerified!==true||candidate?.changed!==true){
    await save('block',{code:'CANDIDATE_UNVERIFIED'});break;
   }
   await save('begin_test',{commit:candidate.commit});
   let result;
   try{result=await adapter.verify({mission:'MC-002',branch:pilotBranch,commit:candidate.commit,lease})}
   catch{await save('block',{code:'VERIFICATION_UNCERTAIN'});break}
   if(!checkResult(result,candidate.commit)){await save('block',{code:'QA_UNVERIFIED'});break}
   await save(result.result==='pass'?'test_pass':'test_fail',{commit:candidate.commit,evidence:result.evidence});
   cycles++;
   // Stop on a failed test rather than blindly retrying without an independently
   // authorized repair plan. Existing reducer retains the actual failure event.
   if(result.result==='fail'){
    if(s.status==='running')await save('block',{code:'REPAIR_REVIEW_REQUIRED'});
    break;
   }
  }
  return {outcome:s.status,cycles,version:s.version};
 });
}
