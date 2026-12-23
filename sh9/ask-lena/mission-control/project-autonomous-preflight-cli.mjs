// Read-only live integration smoke test. Never arms, generates, or publishes.
import {createOracleAutonomousRuntime} from './project-autonomous-runtime.mjs';
try{
 const reconcile=process.argv.length===3&&process.argv[2]==='--reconcile-baseline';
 if(process.platform!=='linux'||process.getuid()===0||(!reconcile&&process.argv.length!==2))throw Error('OWNER_LOCAL_LINUX_REQUIRED');
 process.umask(0o077);
 const r=createOracleAutonomousRuntime(),states=r.status();
 if(states.some(s=>s.state!=='not-armed'&&s.state!=='paused'))throw Error('PROJECT_NOT_SUSPENDED');
 let held=0;
 for(const id of ['MC-002','MC-003']){
  try{const x=await r.check(id);console.log('ORACLE_PROJECT_PREFLIGHT='+JSON.stringify(x));if(reconcile){const receipt=await r.reconcileBaseline(id);console.log('BASELINE_RECONCILIATION='+JSON.stringify({requestId:id,status:'PASS',baseCommit:receipt.record.currentBase,receiptSha256:receipt.digest,candidateRebind:receipt.record.candidateRebind,releaseAuthorized:false}))}}
  catch(e){held++;console.log('ORACLE_PROJECT_PREFLIGHT='+JSON.stringify({requestId:id,status:'HOLD',reason:/^[A-Z_]{1,100}$/.test(e?.message??'')?e.message:'ORACLE_PREFLIGHT_UNAVAILABLE'}))}
 }
 const idle=await r.cycle();if(idle.status!=='IDLE')throw Error('SCHEDULER_NOT_IDLE');
 console.log('AUTONOMOUS_SCHEDULER=IDLE PROJECTS_ARMED=0 AI_CALLS=NOT_STARTED PRODUCTION_WRITES=NO');
 console.log('LIVE_PREFLIGHT='+ (held?'HOLD':'PASS')+' HELD_PROJECTS='+held+' EXECUTION_ADAPTERS=NOT_READY');
 if(held)process.exitCode=1;
}catch(e){console.error('ORACLE_AUTONOMY_HOLD='+(/^[A-Z_]{1,100}$/.test(e?.message??'')?e.message:'RUNTIME_UNAVAILABLE'));process.exitCode=1}
