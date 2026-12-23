// MC-003 continuation: preserve the old plan and W5 evidence. Generate only W1-W4.
// Candidate-only, owner-local; no staging, deployment, registry writes or auto-replay.
import {mkdirSync,lstatSync,readFileSync,openSync,writeFileSync,closeSync,fsyncSync,renameSync,unlinkSync,existsSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {verifyProjectRegistryRow,resolveProjectRecipe,createBatchScope,sha256} from './project-dispatcher.mjs';
import {planWalletChunks} from './project-wallet-chunk-plan.mjs';
import {verifyW5BrowserEvidence} from './project-control-status.mjs';
import {generateProjectCandidate} from './project-workspace.mjs';
import {buildWalletAggregate} from './project-wallet-aggregate.mjs';
const id='MC-003',guard=(ok,code)=>{if(!ok)throw Error(code)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function safeDir(d){mkdirSync(d,{recursive:true,mode:0o700});const s=lstatSync(d);guard(s.isDirectory()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o077)===0,'PRIVATE_DIRECTORY_REQUIRED')}
function read(p,key='sha256'){
 if(!existsSync(p))return null;
 const s=lstatSync(p);guard(s.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size<4000000,'UNSAFE_CONTINUATION_EVIDENCE');
 const x=JSON.parse(readFileSync(p,'utf8'));guard(typeof x.payload==='string'&&sha256(x.payload)===x[key],'CONTINUATION_EVIDENCE_CORRUPT');return JSON.parse(x.payload)
}
function sync(d){const f=openSync(d,'r');try{fsyncSync(f)}finally{closeSync(f)}}
function put(d,p,x){const payload=JSON.stringify(x),tmp=join(d,randomUUID()+'.tmp');try{const f=openSync(tmp,'wx',0o600);try{writeFileSync(f,JSON.stringify({payload,sha256:sha256(payload)}));fsyncSync(f)}finally{closeSync(f)}renameSync(tmp,p);sync(d)}finally{if(existsSync(tmp))unlinkSync(tmp)}}
// Only the already identified automated BKK feed files can drift during
// isolated Wallet candidate generation. The whole-project release gate remains exact.
const allowedFeedPaths=new Set(['bkk-family-46-manifest-v1.json','bkk-family-46-v1.json','bkk-feed-manifest-v1106.json','bkk-selected-routes-v1106.json'].map(n=>'sh9/smart-travel/lena-native/bkk/data/'+n));
export function isCompatibleWalletMain(base,head,diff){
 return base===head||!!(diff&&diff.status==='ahead'&&diff.behind_by===0&&diff.merge_base_commit?.sha===base&&diff.base_commit?.sha===base&&Number.isInteger(diff.ahead_by)&&diff.ahead_by>0&&diff.ahead_by<100&&diff.total_commits===diff.ahead_by&&Array.isArray(diff.commits)&&diff.commits.length===diff.ahead_by&&diff.commits.at(-1)?.sha===head&&Array.isArray(diff.files)&&diff.files.length>0&&diff.files.length<300&&diff.files.every(f=>f.status==='modified'&&!f.previous_filename&&allowedFeedPaths.has(f.filename)));
}
const knownAbsentRegression='sh9/tests/sho-smart-valet-identity-v11.test.cjs';
const textDependencyHash=readSource=>async(ref,path)=>{const s=await readSource(ref,path);return s===null?null:sha256(s)};
export async function reconcileWalletPlan({record,row,targetCommit,readSource,readDependencyHash=textDependencyHash(readSource)}){
 const old=record?.plan,v=verifyProjectRegistryRow(row);
 guard(record?.requestId===id&&record.status==='plan-verified'&&record.executionStarted===false&&record.productionWrites===false&&old?.requestId===id&&v.registryDigest===record.registryDigest&&row.revision===record.registryRevision&&record.targetCommit===old.targetBaseCommit&&old.registryDigest===record.registryDigest&&old.sourceBaseCommit===v.sourceBaseCommit,'WALLET_PRIOR_PLAN_NOT_VERIFIED');
 const fresh=await resolveProjectRecipe({row,targetCommit,readSource});
 for(const key of ['editablePaths','readOnlyPaths','routes','fileHashes','assetTargets','milestones','routeGroups'])guard(same(old[key],fresh[key]),'WALLET_RECONCILIATION_SCOPE_DRIFT');
 // Byte-exact comparison also covers the existing binary hero. A pre-existing
 // missing regression reference is not a new base change, and is never QA PASS.
 // Only this independently identified, registry-listed absence may permit M2
 // candidate generation. All other missing/changed dependencies remain blocked.
 const missingRegressionTests=[];
 for(const p of old.readOnlyPaths){
  const [a,b]=await Promise.all([readDependencyHash(old.targetBaseCommit,p),readDependencyHash(targetCommit,p)]);
  if(a===null&&b===null&&p===knownAbsentRegression&&v.scope.references.walletRegressionTests?.includes(p)){
   missingRegressionTests.push(p);continue;
  }
  guard(typeof a==='string'&&/^[a-f0-9]{64}$/.test(a)&&a===b,'WALLET_READONLY_DEPENDENCY_DRIFT');
 }
 const next={...record,targetCommit,plan:fresh};
 const chunks=await planWalletChunks({record:next,readSource});
 return {priorBase:old.targetBaseCommit,priorExecutionDigest:old.executionDigest,targetCommit,record:next,plan:fresh,chunks:chunks.chunks,missingRegressionTests};
}
export function createWalletContinuation({stateRoot,readRegistry,readTargetCommit,readSource,readDependencyHash=textDependencyHash(readSource),readMainComparison=null,verifyMainCompatibility=null,generate,assertZeroCost,now=Date.now}){
 guard([readRegistry,readTargetCommit,readSource,readDependencyHash,generate,assertZeroCost,now].every(f=>typeof f==='function'),'TRUSTED_CONTINUATION_ADAPTERS_REQUIRED');
 const d=join(stateRoot,'sho-mc-project-execution'),plans=join(stateRoot,'sho-mc-project-plans');safeDir(d);safeDir(plans);
 const statePath=join(d,id+'-W1-W4-continuation.json'),lock=join(d,id+'.lock'),path=n=>join(d,id+'-'+n+'.json');
 async function inputs(pinnedTarget=null){
  const record=read(join(plans,id+'.json'),'digest'),pilot=read(path('W5-pilot')),w5=read(path('W5-M2')),supp=read(path('W5-token-supplement')),scoped=read(path('W5-theme-scoped'));
  const names=readdirSync(d).filter(n=>/^MC-003-W5-theme-scoped-browser-qa-\d{13}\.json$/.test(n)).sort().reverse();
  const report=names.length?read(join(d,names[0])):null;
  guard(verifyW5BrowserEvidence({plan:record?.plan,pilot,w5,supp,scoped,report}),'W5_BROWSER_QA_EVIDENCE_REQUIRED');
  const row=await readRegistry(id),targetCommit=pinnedTarget??await readTargetCommit();
  const reconciled=await reconcileWalletPlan({record,row,targetCommit,readSource,readDependencyHash});
  const checked=new Set([targetCommit]);
  const fresh=async()=>{
   const r=await readRegistry(id),v=verifyProjectRegistryRow(r);
   guard(r.revision===record.registryRevision&&v.registryDigest===record.registryDigest,'CONTINUATION_REGISTRY_CHANGED');
   const head=await readTargetCommit();
   if(!checked.has(head)){
    const compatible=typeof verifyMainCompatibility==='function'?await verifyMainCompatibility(targetCommit,head):typeof readMainComparison==='function'&&isCompatibleWalletMain(targetCommit,head,await readMainComparison(targetCommit,head));
    guard(compatible===true,'CONTINUATION_MAIN_CHANGED');
    checked.add(head);
   }
  };
  await fresh();
  return {record,row,reconciled,scoped,report,fresh};
 }
 async function preview(){const x=await inputs();return {requestId:id,priorBase:x.reconciled.priorBase,targetCommit:x.reconciled.targetCommit,priorExecutionDigest:x.reconciled.priorExecutionDigest,executionDigest:x.reconciled.plan.executionDigest,remaining:x.reconciled.chunks.filter(c=>c.id!=='W5').map(({id,sourceBytes})=>({id,sourceBytes})),w5Qa:'PASS',missingRegressionTests:x.reconciled.missingRegressionTests,productionWrites:false,releaseAuthorized:false}}
 function continuationPlan(x){
  const {plan:basePlan,chunks}=x.reconciled;
  const batches=chunks.filter(c=>c.id!=='W5').map(({id,paths})=>({id,paths}));
  guard(same(batches.map(b=>b.id),['W1','W2','W3','W4']),'CONTINUATION_CHUNK_INVENTORY_INVALID');
  return {...basePlan,batches,executionDigest:sha256(JSON.stringify({parent:basePlan.executionDigest,prior:x.reconciled.priorExecutionDigest,w5:sha256(JSON.stringify(x.scoped)),batches}))};
 }
 function verifyBinding(state,x,plan){
  guard(state?.requestId===id&&state.milestone==='M2'&&state.productionWrites===false&&state.releaseAuthorized===false&&state.registryDigest===plan.registryDigest&&state.baseCommit===plan.targetBaseCommit&&state.priorBase===x.reconciled.priorBase&&state.priorExecutionDigest===x.reconciled.priorExecutionDigest&&state.executionDigest===plan.executionDigest&&state.w5ScopedSha256===sha256(JSON.stringify(x.scoped))&&state.w5QaReportSha256===sha256(JSON.stringify(x.report))&&same(state.missingRegressionTests,x.reconciled.missingRegressionTests)&&!existsSync(path('M2-aggregate')),'CONTINUATION_CHECKPOINT_BINDING_INVALID');
 }
 function verifySavedBatch(plan,batch){
  const a=read(path(batch.id+'-continuation-M2')),{approvedDigest}=createBatchScope(plan,batch,'M2');
  guard(a?.scopeDigest===approvedDigest&&a.baseCommit===plan.targetBaseCommit&&Array.isArray(a.files)&&a.files.length>0&&new Set(a.files.map(f=>f.path)).size===a.files.length&&a.manifestSha256===sha256(JSON.stringify(a.files.map(({content,...f})=>f))),'CONTINUATION_CHECKPOINT_ARTIFACT_INVALID');
  for(const f of a.files){
   guard(batch.paths.includes(f.path)&&f.path.endsWith('.css')&&f.originalSha256===plan.fileHashes[f.path]&&typeof f.content==='string'&&!f.content.includes('\0')&&sha256(f.content)===f.sha256,'CONTINUATION_CHECKPOINT_FILE_INVALID');
  }
  return {batchId:batch.id,scopeDigest:approvedDigest,manifestSha256:a.manifestSha256,files:a.files.map(f=>({path:f.path,sha256:f.sha256})),qa:'NOT_RUN'};
 }
 function verifyW1W2Checkpoint(state,x,plan){
  verifyBinding(state,x,plan);
  const receipts=plan.batches.slice(0,2).map(b=>verifySavedBatch(plan,b));
  for(const b of plan.batches.slice(2))guard(!existsSync(path(b.id+'-continuation-M2')),'CONTINUATION_ARTIFACT_EXISTS');
  return receipts;
 }
 async function reconcileCheckpoint(){
  let fd;try{fd=openSync(lock,'wx',0o600)}catch(e){if(e.code==='EEXIST')throw Error('EXECUTION_LOCKED_REVIEW_REQUIRED');throw e}
  try{
   const state=read(statePath);
   guard(state?.attempt===2&&((state.status==='blocked'&&state.reason==='CONTINUATION_MAIN_CHANGED'&&state.operation?.batchId==='W2'&&state.receipts?.length===1)||(state.status==='checkpoint-ready'&&state.operation===null&&state.receipts?.length===2)),'CONTINUATION_CHECKPOINT_NOT_ELIGIBLE');
   const x=await inputs(state.baseCommit),plan=continuationPlan(x),receipts=verifyW1W2Checkpoint(state,x,plan);
   guard(same(state.receipts,receipts.slice(0,state.receipts.length)),'CONTINUATION_CHECKPOINT_RECEIPT_INVALID');
   const archive=path('W1-W4-main-changed-checkpoint'),saved=read(archive);
   if(state.status==='checkpoint-ready'){
    guard(saved?.status==='blocked'&&saved.reason==='CONTINUATION_MAIN_CHANGED'&&saved.operation?.batchId==='W2'&&saved.operation.scopeDigest===receipts[1].scopeDigest&&same(saved.receipts,[receipts[0]])&&state.checkpointArchiveSha256===sha256(JSON.stringify(saved)),'CONTINUATION_CHECKPOINT_ARCHIVE_INVALID');
    verifyBinding(saved,x,plan);return state;
   }
   guard(state.operation.scopeDigest===receipts[1].scopeDigest,'CONTINUATION_CHECKPOINT_OPERATION_INVALID');
   await x.fresh();
   if(saved)guard(same(saved,state),'CONTINUATION_CHECKPOINT_ARCHIVE_INVALID');else put(d,archive,state);
   const next={...state,status:'checkpoint-ready',reason:null,operation:null,receipts,checkpointArchiveSha256:sha256(JSON.stringify(state)),updatedAt:now()};
   put(d,statePath,next);return next;
  }finally{closeSync(fd);unlinkSync(lock);sync(d)}
 }
 // A diagnostic never generates, updates checkpoints, or prints source/credential data.
 async function diagnoseW3({preflight=async()=>true,log=()=>{}}={}){
  let stage='LOCK',fd;
  try{
   fd=openSync(lock,'wx',0o600);
   stage='CHECKPOINT';const state=read(statePath);
   guard(state?.status==='blocked'&&state.reason==='CONTINUATION_UNCERTAIN'&&state.attempt===2&&state.operation?.batchId==='W3'&&state.receipts?.length===2,'W3_DIAGNOSTIC_STATE_INVALID');
   stage='PINNED_INPUTS';const x=await inputs(state.baseCommit),plan=continuationPlan(x);
   stage='SAVED_BATCHES';const receipts=verifyW1W2Checkpoint(state,x,plan),saved=read(path('W1-W4-main-changed-checkpoint'));
   guard(same(state.receipts,receipts)&&saved?.status==='blocked'&&saved.reason==='CONTINUATION_MAIN_CHANGED'&&saved.operation?.batchId==='W2'&&state.checkpointArchiveSha256===sha256(JSON.stringify(saved)),'CONTINUATION_CHECKPOINT_ARCHIVE_INVALID');
   verifyBinding(saved,x,plan);
   const {scope,approvedDigest}=createBatchScope(plan,plan.batches[2],'M2');
   guard(state.operation.scopeDigest===approvedDigest,'W3_DIAGNOSTIC_SCOPE_INVALID');
   stage='REFERENCES';const v=verifyProjectRegistryRow(x.row),refs=v.scope.references,docs=[];
   for(const p of [refs.goldenStandard,refs.screenGroup,refs.unifiedDock]){
    const ref=p===refs.goldenStandard?v.sourceBaseCommit:refs.goldenStandardReferenceCommit,source=await readSource(ref,p);
    guard(typeof source==='string'&&source.trim(),'GOLDEN_STANDARD_REFERENCE_MISSING');docs.push({path:p,commit:ref,source});
   }
   guard(Buffer.byteLength(JSON.stringify(docs))<=180000,'GOLDEN_STANDARD_CONTEXT_LIMIT');
   stage='W3_SOURCE';
   const stop=Error('W3_DIAGNOSTIC_STOP');
   try{
    await generateProjectCandidate({scope,approvedDigest,readOriginal:async(ref,p)=>{
     const source=await readSource(ref,p);guard(typeof source==='string'&&sha256(source)===plan.fileHashes[p],'CONTINUATION_SOURCE_DRIFT');log({stage:'W3_SOURCE',path:p,result:'PASS'});return source;
    },generate:async()=>{
     stage='FRESH_REGISTRY_MAIN';await x.fresh();log({stage,result:'PASS'});
     stage='CODEX_PREFLIGHT_ONLY';guard(await preflight()===true,'CODEX_PREFLIGHT_FAILED');log({stage,result:'PASS'});throw stop;
    }});
    throw Error('W3_DIAGNOSTIC_UNEXPECTED_RETURN');
   }catch(e){if(e!==stop)throw e}
   return {status:'PASS',stage:'BEFORE_INFERENCE',aiCalls:'NOT_STARTED',productionWrites:false};
  }catch(e){
   const safe=(v)=>typeof v==='string'&&/^[A-Za-z0-9_]{1,80}$/.test(v)?v:null;
   log({stage,result:'HOLD',errorType:safe(e?.name),errorCode:safe(e?.code),causeCode:safe(e?.cause?.code),messageCode:/^[A-Z_]{1,100}$/.test(e?.message??'')?e.message:null});
   throw Error('W3_DIAGNOSTIC_HOLD');
  }finally{if(fd!==undefined){closeSync(fd);unlinkSync(lock);sync(d)}}
 }
 async function run({retryW1InputChanged=false,resumeCheckpoint=false,retryW3=false,recoverW4=false,verifyInterruptedLock=async()=>false,log=()=>{}}={}){
  guard(await assertZeroCost()===true,'ZERO_COST_NOT_VERIFIED');
  let fd,claimFd,owned=false;const claim=join(d,id+'.W4-recovery.lock');
  try{
   if(recoverW4){
    claimFd=openSync(claim,'wx',0o600);
    const st=lstatSync(lock);
    guard(st.isFile()&&!st.isSymbolicLink()&&st.uid===process.getuid()&&(st.mode&0o077)===0&&st.size===0,'W4_INTERRUPTED_LOCK_INVALID');
    guard(await verifyInterruptedLock(lock)===true,'W4_INTERRUPTED_LOCK_NOT_VERIFIED');
   }else{try{fd=openSync(lock,'wx',0o600);owned=true}catch(e){if(e.code==='EEXIST')throw Error('EXECUTION_LOCKED_REVIEW_REQUIRED');throw e}}
   const previous=read(statePath),archive=path('W1-W4-input-changed-attempt-1');
   guard([retryW1InputChanged,resumeCheckpoint,retryW3,recoverW4].filter(Boolean).length<=1,'INVALID_CONTINUATION_COMMAND');
   const w3Archive=path('W3-uncertain-attempt-2'),w3Retry=retryW3===true&&previous?.status==='blocked'&&previous.reason==='CONTINUATION_UNCERTAIN'&&previous.attempt===2&&previous.operation?.batchId==='W3'&&previous.receipts?.length===2&&!existsSync(w3Archive);
   if(retryW3&&!w3Retry)throw Error('CONTINUATION_W3_RETRY_NOT_AUTHORIZED');
   const w4Archive=path('W4-interrupted-attempt-3'),w4Recovery=recoverW4===true&&previous?.status==='running'&&previous.reason===null&&previous.attempt===3&&previous.operation?.batchId==='W4'&&previous.receipts?.length===3&&!existsSync(w4Archive);
   if(recoverW4&&!w4Recovery)throw Error('CONTINUATION_W4_RECOVERY_NOT_AUTHORIZED');
   const resume=w4Recovery||w3Retry||(resumeCheckpoint===true&&previous?.status==='checkpoint-ready'&&previous.attempt===2&&previous.operation===null&&previous.receipts?.length===2);
   if(resumeCheckpoint&&!resume)throw Error('CONTINUATION_CHECKPOINT_NOT_READY');
   const retry=retryW1InputChanged===true&&previous?.requestId===id&&previous.status==='blocked'&&previous.reason==='CONTINUATION_INPUT_CHANGED'&&previous.milestone==='M2'&&previous.operation?.batchId==='W1'&&previous.receipts?.length===0&&previous.productionWrites===false&&previous.releaseAuthorized===false&&!existsSync(archive);
   if(retryW1InputChanged&&!retry)throw Error('CONTINUATION_W1_RETRY_NOT_AUTHORIZED');
   if(previous&&!retry&&!resume){guard(previous.status==='candidate-ready'&&previous.productionWrites===false&&previous.releaseAuthorized===false,'CONTINUATION_RECONCILIATION_REQUIRED');return previous}
   const x=await inputs(retry||resume?previous.baseCommit:null),plan=continuationPlan(x),batches=plan.batches;
   const v=verifyProjectRegistryRow(x.row),refs=v.scope.references,docs=[];
   for(const p of [refs.goldenStandard,refs.screenGroup,refs.unifiedDock]){
    const ref=p===refs.goldenStandard?v.sourceBaseCommit:refs.goldenStandardReferenceCommit,source=await readSource(ref,p);
    guard(typeof source==='string'&&source.trim(),'GOLDEN_STANDARD_REFERENCE_MISSING');
    if(p===refs.goldenStandard){const m=JSON.parse(source);guard(m.reference?.commit===refs.goldenStandardReferenceCommit&&m.reference?.mainPageRevision===23,'GOLDEN_STANDARD_MANIFEST_MISMATCH')}
    docs.push({path:p,commit:ref,source});
   }
   const referenceText=JSON.stringify(docs);guard(Buffer.byteLength(referenceText)<=180000,'GOLDEN_STANDARD_CONTEXT_LIMIT');
   const pending=w4Recovery?batches.slice(3):resume?batches.slice(2):batches;
   for(const b of pending)guard(!existsSync(path(b.id+'-continuation-M2')),'CONTINUATION_ARTIFACT_EXISTS');
   if(resume){
    if(w4Recovery)verifyBinding(previous,x,plan);
    const receipts=w4Recovery?batches.slice(0,3).map(b=>verifySavedBatch(plan,b)):verifyW1W2Checkpoint(previous,x,plan),saved=read(path('W1-W4-main-changed-checkpoint'));
    guard(same(previous.receipts,receipts)&&saved?.status==='blocked'&&saved.reason==='CONTINUATION_MAIN_CHANGED'&&saved.operation?.batchId==='W2'&&saved.operation.scopeDigest===receipts[1].scopeDigest&&same(saved.receipts,[receipts[0]])&&previous.checkpointArchiveSha256===sha256(JSON.stringify(saved)),'CONTINUATION_CHECKPOINT_ARCHIVE_INVALID');
    verifyBinding(saved,x,plan);await x.fresh();
    if(w4Recovery){
     const prior=read(w3Archive);
     guard(prior?.status==='blocked'&&prior.reason==='CONTINUATION_UNCERTAIN'&&prior.attempt===2&&prior.operation?.batchId==='W3'&&same(prior.receipts,receipts.slice(0,2))&&prior.checkpointArchiveSha256===previous.checkpointArchiveSha256,'W4_RECOVERY_HISTORY_INVALID');
     verifyBinding(prior,x,plan);
     guard(previous.operation.scopeDigest===createBatchScope(plan,batches[3],'M2').approvedDigest,'W4_RECOVERY_SCOPE_INVALID');
     guard(await assertZeroCost()===true&&await verifyInterruptedLock(lock)===true,'W4_INTERRUPTED_LOCK_NOT_VERIFIED');
     fd=openSync(lock,'r');put(d,w4Archive,previous);owned=true;
     log({batch:'W4',stage:'INTERRUPTED_CHECKPOINT',result:'RECOVERED'});
    }
    if(w3Retry){
     guard(previous.operation.scopeDigest===createBatchScope(plan,batches[2],'M2').approvedDigest,'W3_DIAGNOSTIC_SCOPE_INVALID');
     guard(await assertZeroCost()===true,'ZERO_COST_NOT_VERIFIED');
     put(d,w3Archive,previous);
    }
   }
   if(retry){
    const first=createBatchScope(plan,batches[0],'M2');
    guard(previous.registryDigest===plan.registryDigest&&previous.baseCommit===plan.targetBaseCommit&&previous.priorBase===x.reconciled.priorBase&&previous.priorExecutionDigest===x.reconciled.priorExecutionDigest&&previous.executionDigest===plan.executionDigest&&previous.w5ScopedSha256===sha256(JSON.stringify(x.scoped))&&previous.w5QaReportSha256===sha256(JSON.stringify(x.report))&&same(previous.missingRegressionTests,x.reconciled.missingRegressionTests)&&previous.operation.scopeDigest===first.approvedDigest&&!existsSync(path('M2-aggregate')),'CONTINUATION_W1_RETRY_SCOPE_CHANGED');
    await x.fresh();guard(await assertZeroCost()===true,'ZERO_COST_NOT_VERIFIED');
    put(d,archive,previous);
   }
   const state=resume?{...previous,attempt:w4Recovery?4:w3Retry?3:previous.attempt,status:'running',reason:null,operation:null,updatedAt:now()}:{version:1,attempt:retry?2:1,requestId:id,status:'running',milestone:'M2',registryDigest:plan.registryDigest,priorBase:x.reconciled.priorBase,baseCommit:plan.targetBaseCommit,priorExecutionDigest:x.reconciled.priorExecutionDigest,executionDigest:plan.executionDigest,w5ScopedSha256:sha256(JSON.stringify(x.scoped)),w5QaReportSha256:sha256(JSON.stringify(x.report)),missingRegressionTests:x.reconciled.missingRegressionTests,receipts:[],operation:null,updatedAt:now(),productionWrites:false,releaseAuthorized:false};
   put(d,statePath,state);
   let stage='BEFORE_BATCH';
   try{
    for(const batch of pending){
     stage='BEFORE_BATCH';await x.fresh();guard(await assertZeroCost()===true,'ZERO_COST_NOT_VERIFIED');
     const {scope,approvedDigest}=createBatchScope(plan,batch,'M2');
     state.operation={batchId:batch.id,scopeDigest:approvedDigest,startedAt:now()};state.updatedAt=now();put(d,statePath,state);
     stage='PINNED_SOURCE';
     const candidate=await generateProjectCandidate({scope,approvedDigest,readOriginal:async(ref,p)=>{const s=await readSource(ref,p);guard(typeof s==='string'&&sha256(s)===plan.fileHashes[p],'CONTINUATION_SOURCE_DRIFT');return s},generate:async prompt=>{
      stage='PRE_GENERATION_GATE';await x.fresh();guard(await assertZeroCost()===true,'ZERO_COST_NOT_VERIFIED');
      stage='CODEX_GENERATION';log({batch:batch.id,stage,result:'START'});
      return generate(prompt+'\nPinned design references: '+referenceText+'\nPreserve the Original theme exactly. Quiet Luxury changes must be theme-gated. Do not edit HTML in M2; the index is read-only context for this pass. Do not edit JS, inline script, event handlers, navigation targets or live data flows. W5 is already verified; the separate V23 token supplement will be integrated with W2 by a deterministic later stage.');
     }});
     stage='SAVE_CANDIDATE';guard(!existsSync(path(batch.id+'-continuation-M2')),'CONTINUATION_ARTIFACT_EXISTS');
     // Persist the validated data-only candidate privately before checking moving main.
     // A failed freshness check leaves an unreceipted artifact for reconciliation, not release.
     put(d,path(batch.id+'-continuation-M2'),candidate);
     stage='POST_GENERATION_GATE';await x.fresh();
     state.receipts.push({batchId:batch.id,scopeDigest:approvedDigest,manifestSha256:candidate.manifestSha256,files:candidate.files.map(f=>({path:f.path,sha256:f.sha256})),qa:'NOT_RUN'});
     state.operation=null;state.updatedAt=now();put(d,statePath,state);
     log({batch:batch.id,stage:'CHECKPOINT',result:'PASS'});
    }
    state.status='candidate-ready';state.updatedAt=now();put(d,statePath,state);return state;
   }catch(e){const safe=v=>typeof v==='string'&&/^[A-Za-z0-9_]{1,80}$/.test(v)?v:null;state.status='blocked';state.reason=/^[A-Z_]{1,100}$/.test(e?.message??'')?e.message:'CONTINUATION_UNCERTAIN';state.failure={stage,errorType:safe(e?.name),errorCode:safe(e?.code),causeCode:safe(e?.cause?.code)};state.updatedAt=now();put(d,statePath,state);log({batch:state.operation?.batchId??null,...state.failure,result:'HOLD',reason:state.reason});throw e}
  }finally{
   if(fd!==undefined)closeSync(fd);
   if(owned)unlinkSync(lock);
   if(claimFd!==undefined){closeSync(claimFd);unlinkSync(claim)}
   sync(d);
  }
 }
 async function assemble(){
  let fd;try{fd=openSync(lock,'wx',0o600)}catch(e){if(e.code==='EEXIST')throw Error('EXECUTION_LOCKED_REVIEW_REQUIRED');throw e}
  try{
   const state=read(statePath);
   guard(state?.status==='candidate-ready','CONTINUATION_NOT_READY');
   const x=await inputs(state.baseCommit);
   const artifacts=['W1','W2','W3','W4'].map(id=>read(path(id+'-continuation-M2')));
   const aggregate=await buildWalletAggregate({reconciled:x.reconciled,scoped:x.scoped,report:x.report,state,artifacts,readSource});
   await x.fresh();
   const output=path('M2-aggregate'),prior=read(output);
   if(prior)guard(same(prior,aggregate),'AGGREGATE_ALREADY_EXISTS_REVIEW');
   else put(d,output,aggregate);
   return aggregate;
  }finally{closeSync(fd);unlinkSync(lock);sync(d)}
 }
 function inspect(){
  const s=read(statePath);
  const artifacts=['W1','W2','W3','W4'].filter(b=>existsSync(path(b+'-continuation-M2')));
  return {status:s?.status??'not-started',reason:s?.reason??null,batch:s?.operation?.batchId??null,receipts:s?.receipts?.map(r=>r.batchId)??[],artifacts,locked:existsSync(lock)};
 }
 return {preview,run,assemble,inspect,reconcileCheckpoint,diagnoseW3,get:()=>read(statePath)}
}
