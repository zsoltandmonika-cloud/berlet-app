// Owner-only local project diagnostics, planning and isolated M2 candidate generation.
import {createOwnerProjectRuntime} from './project-owner-runtime.mjs';
try{
 if(process.platform!=='linux'||process.getuid()===0)throw Error('OWNER_LOCAL_LINUX_REQUIRED');
 process.umask(0o077);
 const [action,id,...extra]=process.argv.slice(2);
 const approved=['MC-002','MC-003'];
 const planning=action==='prepare'&&approved.includes(id)&&extra.length===0;
 const status=action==='status'&&id===undefined;
 const preflight=action==='codex-preflight'&&id===undefined;
 const retry=action==='retry-m2-timeout'&&id==='MC-003'&&extra.length===2&&extra[0]==='--app-credits-disabled'&&extra[1]==='--accept-additional-plan-usage';
 const pilot=action==='wallet-pilot-w5'&&id==='MC-003'&&extra.length===2&&extra[0]==='--app-credits-disabled'&&extra[1]==='--accept-additional-plan-usage';
 const run=action==='run-m2'&&approved.includes(id)&&extra.length===1&&extra[0]==='--app-credits-disabled';
 if(!planning&&!status&&!preflight&&!run&&!retry&&!pilot)throw Error('INVALID_PROJECT_COMMAND');
 if(preflight||run||retry||pilot){
  const {generateProjectSource}=await import('./project-codex-adapter.mjs');
  if(await generateProjectSource('',{preflightOnly:true})!=='PREFLIGHT_OK')throw Error('CODEX_PREFLIGHT_FAILED');
  console.log('CODEX_MAX_PREFLIGHT=PASS AI_CALLS=NOT_STARTED');
  if(run||retry||pilot){
   // Explicit owner attestation, not a remote read of the account's billing settings.
   // The adapter uses only the authorized plan provider, with no paid API fallback.
   const runtime=createOwnerProjectRuntime({generateSource:generateProjectSource,verifyFunding:async()=>true});
   if(pilot){
    const p=await runtime.runWalletPilot();
    console.log('MC-003 W5_PILOT='+p.status+' BATCHES='+p.receipts.length+' QA=NOT_RUN RELEASE=NOT_AUTHORIZED');
   }else{
   const x=await runtime.run(id,{retryTimeout:retry});
   console.log(x.requestId+' M2='+x.execution.status+' BATCHES='+x.execution.receipts.length+' QA=NOT_RUN RELEASE=NOT_AUTHORIZED');
   }
   console.log('PRODUCTION_WRITES=NO');
  }
 }else{
  const runtime=createOwnerProjectRuntime();
  const output=planning?[await runtime.prepare(id)]:runtime.list();
  for(const x of output)console.log(x.requestId+' PLAN='+(x.plan?.status??'NOT_FOUND')+' FILES='+(x.plan?.files??0)+' BATCHES='+(x.plan?.batches??0)+' EXECUTION='+(x.execution?.status??'NOT_STARTED'));
  const p=runtime.getWalletPilot();
  if(p)console.log('MC-003 W5_PILOT='+p.status+' REASON='+(p.reason??'NONE'));
  console.log('PRODUCTION_WRITES=NO AI_CALLS=NOT_STARTED');
 }
}catch(e){
 console.error('PROJECT_RUNTIME_HOLD='+(/^[A-Z_]{1,100}$/.test(e?.message??'')?e.message:'RUNTIME_UNAVAILABLE'));
 process.exitCode=1;
}
