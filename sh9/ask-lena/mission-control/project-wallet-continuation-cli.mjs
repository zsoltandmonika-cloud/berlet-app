// Owner-only command: preview never invokes inference, run requires explicit plan-usage attestation.
import {homedir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {lstatSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
// Root scans all process descriptors separately. The unprivileged worker
// accepts only a fresh, root-owned proof bound to this exact inode and state.
function verifyInterruptedW4(lock){
 const status=execFileSync('/usr/bin/systemctl',['show','run-u1018.service','-p','ActiveState','-p','SubState','-p','MainPID'],{encoding:'utf8',timeout:5000});
 const fields=Object.fromEntries(status.trim().split('\n').map(l=>l.split('=')));
 if(fields.ActiveState!=='inactive'||fields.SubState!=='dead'||fields.MainPID!=='0')throw Error('W4_OLD_UNIT_NOT_DEAD');
 const proofPath='/run/sho-mc-w4-lock-proof.json',ps=lstatSync(proofPath);
 if(!ps.isFile()||ps.isSymbolicLink()||ps.uid!==0||(ps.mode&0o022)!==0||ps.size>4096)throw Error('W4_ROOT_PROOF_UNSAFE');
 const p=JSON.parse(readFileSync(proofPath,'utf8')),s=lstatSync(lock,{bigint:true});
 const statePath=join(homedir(),'.local/state/sho-mc-project-execution/MC-003-W1-W4-continuation.json');
 const hash=createHash('sha256').update(readFileSync(statePath)).digest('hex');
 if(p.version!==1||p.lock!==lock||p.dev!==String(s.dev)||p.ino!==String(s.ino)||p.stateSha256!==hash||p.bootId!==readFileSync('/proc/sys/kernel/random/boot_id','utf8').trim()||p.holders!==0||!Number.isSafeInteger(p.at)||Date.now()-p.at<0||Date.now()-p.at>300000)throw Error('W4_ROOT_PROOF_MISMATCH_OR_EXPIRED');
 console.log('W4_INTERRUPTED_LOCK=VERIFIED_ROOT_PROOF');
 return true;
}
import {createRegistryReader,createPublicRepositoryReader,loadMachineKey} from './project-registry-reader.mjs';
import {createWalletContinuation} from './project-wallet-continuation.mjs';
import {createLocalWalletMainVerifier} from './project-wallet-local-drift.mjs';
try{
 if(process.platform!=='linux'||process.getuid()===0)throw Error('OWNER_LOCAL_LINUX_REQUIRED');process.umask(0o077);
 const args=process.argv.slice(2),preview=args.length===1&&args[0]==='preview',run=JSON.stringify(args)===JSON.stringify(['run','--app-credits-disabled','--accept-additional-plan-usage']);
 const retry=JSON.stringify(args)===JSON.stringify(['retry-w1-input-changed','--app-credits-disabled','--accept-additional-plan-usage']);
 const assemble=args.length===1&&args[0]==='assemble';
 const inspect=args.length===1&&args[0]==='inspect';
 const diagnose=args.length===1&&args[0]==='diagnose-w3';
 const reconcile=args.length===1&&args[0]==='reconcile-checkpoint';
 const resume=JSON.stringify(args)===JSON.stringify(['resume-checkpoint','--app-credits-disabled','--accept-additional-plan-usage']);
 const retryW3=JSON.stringify(args)===JSON.stringify(['retry-w3-checkpoint','--app-credits-disabled','--accept-additional-plan-usage']);
 const recoverW4=JSON.stringify(args)===JSON.stringify(['recover-interrupted-w4','--app-credits-disabled','--accept-additional-plan-usage']);
 if(!preview&&!run&&!retry&&!assemble&&!inspect&&!reconcile&&!resume&&!diagnose&&!retryW3&&!recoverW4)throw Error('INVALID_CONTINUATION_COMMAND');
 const home=homedir(),key=loadMachineKey(join(home,'.config/sho-mc-project-reader/identity.pem'));
 let generate=async()=>{throw Error('AI_CALL_NOT_AUTHORIZED')};
 if(run||retry||resume||retryW3||recoverW4){const {generateProjectSource}=await import('./project-codex-adapter.mjs');if(await generateProjectSource('',{preflightOnly:true})!=='PREFLIGHT_OK')throw Error('CODEX_PREFLIGHT_FAILED');console.log('CODEX_MAX_PREFLIGHT=PASS AI_CALLS=NOT_STARTED');generate=generateProjectSource}
 const runtime=createWalletContinuation({stateRoot:join(home,'.local/state'),readRegistry:createRegistryReader({key}),...createPublicRepositoryReader(),verifyMainCompatibility:createLocalWalletMainVerifier({repositoryDirectory:process.env.SHO_MC_PROJECT_REPO||process.cwd()}),generate,assertZeroCost:async()=>run||retry||resume||retryW3||recoverW4});
 if(inspect){console.log('CONTINUATION_STATE='+JSON.stringify(runtime.inspect()));console.log('AI_CALLS=NOT_STARTED')}
 else if(diagnose){
  const x=await runtime.diagnoseW3({log:d=>console.log('W3_DIAGNOSTIC='+JSON.stringify(d)),preflight:async()=>{
   const {generateProjectSource}=await import('./project-codex-adapter.mjs');
   return await generateProjectSource('',{preflightOnly:true})==='PREFLIGHT_OK';
  }});
  console.log('W3_DIAGNOSTIC='+JSON.stringify(x));
 }
 else if(reconcile){console.log('CONTINUATION_STATE='+JSON.stringify(runtime.inspect()));const x=await runtime.reconcileCheckpoint();console.log('MC-003 CHECKPOINT=READY RECEIPTS='+x.receipts.map(r=>r.batchId).join(',')+' AI_CALLS=NOT_STARTED');}
 else if(preview){const x=await runtime.preview();console.log('MC-003 RECONCILIATION=PASS W5_QA='+x.w5Qa+' REMAINING='+x.remaining.map(b=>b.id).join(',')+' AI_CALLS=NOT_STARTED');console.log('PRIOR_BASE='+x.priorBase+' CURRENT_BASE='+x.targetCommit);if(x.missingRegressionTests.length)console.log('RELEASE_BLOCKER=MISSING_APPROVED_REGRESSION_TEST '+x.missingRegressionTests.join(','))}
 else{if(run||retry||resume||retryW3||recoverW4){const x=await runtime.run({retryW1InputChanged:retry,resumeCheckpoint:resume,retryW3,recoverW4,verifyInterruptedLock:verifyInterruptedW4,log:d=>console.log('WALLET_EXECUTION='+JSON.stringify(d))});console.log('MC-003 W1_W4='+x.status+' BATCHES='+x.receipts.length+' QA=NOT_RUN')}
  const a=await runtime.assemble();console.log('MC-003 M2_AGGREGATE='+a.status+' FILES='+a.files.length+' OFFLINE_QA=NOT_RUN');if(a.missingRegressionTests.length)console.log('RELEASE_BLOCKER=MISSING_APPROVED_REGRESSION_TEST '+a.missingRegressionTests.join(','));
 }
 console.log('PRODUCTION_WRITES=NO RELEASE=NOT_AUTHORIZED');
}catch(e){const safe=v=>typeof v==='string'&&/^[A-Za-z0-9_]{1,80}$/.test(v)?v:null;console.error('WALLET_ERROR_DIAGNOSTIC='+JSON.stringify({errorType:safe(e?.name),errorCode:safe(e?.code),causeCode:safe(e?.cause?.code)}));console.error('WALLET_CONTINUATION_HOLD='+(/^[A-Z_]{1,100}$/.test(e?.message??'')?e.message:'CONTINUATION_UNAVAILABLE'));process.exitCode=1}
