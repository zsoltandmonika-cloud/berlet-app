// Durable M2 candidate generation only. No publishing or production writes.
// A trusted caller supplies the approved registry and zero-cost inference adapter.
import {mkdirSync,lstatSync,readFileSync,openSync,writeFileSync,fsyncSync,closeSync,renameSync,unlinkSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {verifyProjectRegistryRow,createBatchScope,sha256} from './project-dispatcher.mjs';
import {generateProjectCandidate} from './project-workspace.mjs';
import {planWalletChunks} from './project-wallet-chunk-plan.mjs';
function privateDir(dir){
 mkdirSync(dir,{recursive:true,mode:0o700});
 const s=lstatSync(dir);
 if(!s.isDirectory()||s.isSymbolicLink()||s.uid!==process.getuid()||(s.mode&0o077)!==0)throw Error('PRIVATE_DIRECTORY_REQUIRED');
}
function syncDir(dir){const fd=openSync(dir,'r');try{fsyncSync(fd)}finally{closeSync(fd)}}
function put(dir,path,record){
 const tmp=join(dir,randomUUID()+'.tmp'),payload=JSON.stringify(record);
 const fd=openSync(tmp,'wx',0o600);
 try{writeFileSync(fd,JSON.stringify({payload,sha256:sha256(payload)}));fsyncSync(fd)}finally{closeSync(fd)}
 try{renameSync(tmp,path);syncDir(dir)}finally{if(existsSync(tmp))unlinkSync(tmp)}
}
function get(path){
 if(!existsSync(path))return null;
 const st=lstatSync(path);
 if(!st.isFile()||st.isSymbolicLink()||st.uid!==process.getuid()||(st.mode&0o077)!==0||st.size>4000000)throw Error('UNSAFE_EXECUTOR_STATE');
 const x=JSON.parse(readFileSync(path,'utf8'));
 if(typeof x.payload!=='string'||sha256(x.payload)!==x.sha256)throw Error('EXECUTOR_STATE_CORRUPT');
 return JSON.parse(x.payload);
}
export function createProjectExecutor({directory,preparePlan,readRegistry,readTargetCommit,readSource,generate,assertZeroCost,now=Date.now}){
 if([preparePlan,readRegistry,readTargetCommit,readSource,generate,assertZeroCost,now].some(x=>typeof x!=='function'))throw Error('TRUSTED_EXECUTOR_ADAPTERS_REQUIRED');
 privateDir(directory);
 const pathFor=id=>{if(!['MC-002','MC-003'].includes(id))throw Error('UNAPPROVED_PROJECT_REQUEST');return join(directory,id+'.json')};
 return {
  get(id){return get(pathFor(id))},
  getWalletPilot(){return get(join(directory,'MC-003-W5-pilot.json'))},
  async run(id,{retryTimeout=false,walletPilot=false}={}){
   if(walletPilot&&(id!=='MC-003'||retryTimeout))throw Error('INVALID_WALLET_PILOT');
   const legacyPath=pathFor(id),path=walletPilot?join(directory,'MC-003-W5-pilot.json'):legacyPath,lock=join(directory,id+'.lock');
   let fd;try{fd=openSync(lock,'wx',0o600)}catch(e){if(e.code==='EEXIST')throw Error('EXECUTION_LOCKED_REVIEW_REQUIRED');throw e}
   try{
    // Never automatically replay an ambiguous inference after a crash.
    const previous=get(path);
    const archive=join(directory,id+'-timeout-attempt-1.json');
    const retry=retryTimeout===true&&id==='MC-003'&&previous?.requestId===id&&previous.status==='blocked'&&previous.reason==='CODEX_TIMEOUT_TURN'&&previous.milestone==='M2'&&previous.receipts?.length===0&&previous.operation&&previous.productionWrites===false&&previous.releaseAuthorized===false&&!existsSync(archive);
    if(previous&&previous.status!=='candidate-ready'&&!retry)throw Error('EXECUTION_RECONCILIATION_REQUIRED');
    if(retryTimeout&&!retry)throw Error('TIMEOUT_RETRY_NOT_AUTHORIZED');
    if(previous?.status==='candidate-ready')return previous;
    const record=await preparePlan(id);let plan=record.plan;
    if(record.status!=='plan-verified'||record.requestId!==id||record.executionStarted!==false||record.productionWrites!==false||plan.requestId!==id)throw Error('VERIFIED_PLAN_REQUIRED');
    if(walletPilot){
     const legacy=get(legacyPath),first=plan.batches[0],{approvedDigest}=createBatchScope(plan,first,'M2'),prior=get(archive);
     if(legacy?.requestId!==id||legacy.status!=='blocked'||legacy.reason!=='CODEX_PROTOCOL_LIMIT'||legacy.attempt!==2||legacy.milestone!=='M2'||legacy.receipts?.length!==0||legacy.productionWrites!==false||legacy.releaseAuthorized!==false||legacy.registryDigest!==plan.registryDigest||legacy.executionDigest!==plan.executionDigest||legacy.baseCommit!==plan.targetBaseCommit||legacy.operation?.batchId!==first.id||legacy.operation?.scopeDigest!==approvedDigest||existsSync(join(directory,id+'-'+first.id+'-M2.json'))||prior?.status!=='blocked'||prior.reason!=='CODEX_TIMEOUT_TURN'||prior.requestId!==id||prior.executionDigest!==plan.executionDigest)throw Error('WALLET_PILOT_HISTORY_NOT_VERIFIED');
     const chunks=await planWalletChunks({record,readSource});
     const batch=chunks.chunks.find(x=>x.id==='W5');
     const pilotDigest=sha256(JSON.stringify({parent:plan.executionDigest,pilot:batch.id,paths:batch.paths}));
     plan={...plan,executionDigest:pilotDigest,batches:[{id:batch.id,paths:batch.paths}]};
    }
    const fresh=async()=>{
     const row=await readRegistry(id),v=verifyProjectRegistryRow(row);
     if(v.requestId!==id||row.revision!==record.registryRevision||row.scope_sha256!==record.registryDigest||v.registryDigest!==plan.registryDigest||await readTargetCommit()!==plan.targetBaseCommit)throw Error('EXECUTION_INPUT_CHANGED');
     return v;
    };
    const v=await fresh(),refs=v.scope.references;
    const referencePaths=[refs.goldenStandard,refs.screenGroup,refs.unifiedDock];
    const referenceDocs=[];
    for(const p of referencePaths){
     // The V23 manifest was authored after the historical design reference.
     // Read that manifest from the approved project base, not moving main.
     // The two historical markdown references remain pinned to the design commit.
     const commit=p===refs.goldenStandard?v.sourceBaseCommit:refs.goldenStandardReferenceCommit;
     const source=await readSource(commit,p);
     if(typeof source!=='string'||!source.trim())throw Error('GOLDEN_STANDARD_REFERENCE_MISSING');
     if(p===refs.goldenStandard){
      let manifest;try{manifest=JSON.parse(source)}catch{throw Error('GOLDEN_STANDARD_MANIFEST_INVALID')}
      if(manifest?.reference?.commit!==refs.goldenStandardReferenceCommit||manifest?.reference?.mainPageRevision!==23)throw Error('GOLDEN_STANDARD_MANIFEST_MISMATCH');
     }
     referenceDocs.push({path:p,commit,source});
    }
    const referenceText=JSON.stringify(referenceDocs);
    if(Buffer.byteLength(referenceText)>180000)throw Error('GOLDEN_STANDARD_CONTEXT_LIMIT');
    if(retry){
     const first=plan.batches[0],{approvedDigest}=createBatchScope(plan,first,'M2');
     if(previous.registryDigest!==plan.registryDigest||previous.executionDigest!==plan.executionDigest||previous.baseCommit!==plan.targetBaseCommit||previous.operation.batchId!==first.id||previous.operation.scopeDigest!==approvedDigest||existsSync(join(directory,id+'-'+first.id+'-M2.json')))throw Error('TIMEOUT_RETRY_SCOPE_CHANGED');
     // Preserve the prior failed attempt under the same exclusive project lock.
     put(directory,archive,previous);
    }
    const state={version:1,requestId:id,milestone:'M2',registryDigest:plan.registryDigest,executionDigest:plan.executionDigest,baseCommit:plan.targetBaseCommit,status:'running',attempt:retry?2:1,operation:null,receipts:[],productionWrites:false,releaseAuthorized:false,updatedAt:now()};
    put(directory,path,state);
    try{
     for(const batch of plan.batches){
      await fresh();
      const {scope,approvedDigest}=createBatchScope(plan,batch,'M2');
      if(await assertZeroCost()!==true)throw Error('ZERO_COST_NOT_VERIFIED');
      const originals=async(ref,p)=>{
       const s=await readSource(ref,p);
       if(typeof s!=='string'||sha256(s)!==plan.fileHashes[p])throw Error('EXECUTION_SOURCE_DRIFT');
       return s;
      };
      state.operation={batchId:batch.id,startedAt:now(),scopeDigest:approvedDigest};
      state.updatedAt=now();put(directory,path,state);
      const candidate=await generateProjectCandidate({scope,approvedDigest,readOriginal:originals,generate:async prompt=>{
       await fresh();
       if(await assertZeroCost()!==true)throw Error('ZERO_COST_NOT_VERIFIED');
       return generate(prompt+'\nPinned design references: '+referenceText);
      }});
      await fresh();
      // Candidates remain private data. Do not execute, merge or deploy them.
      const artifact=join(directory,id+'-'+batch.id+'-M2.json');
      if(existsSync(artifact))throw Error('CANDIDATE_ARTIFACT_EXISTS');
      put(directory,artifact,candidate);
      state.receipts.push({batchId:batch.id,scopeDigest:approvedDigest,manifestSha256:candidate.manifestSha256,files:candidate.files.map(f=>({path:f.path,sha256:f.sha256})),qa:'NOT_RUN'});
      state.operation=null;state.updatedAt=now();put(directory,path,state);
     }
     state.status='candidate-ready';state.updatedAt=now();put(directory,path,state);return state;
    }catch(e){state.status='blocked';state.reason=/^[A-Z_]{1,100}$/.test(e?.message??'')?e.message:'EXECUTION_UNCERTAIN';state.updatedAt=now();put(directory,path,state);throw e}
   }finally{closeSync(fd);unlinkSync(lock);syncDir(directory)}
  }
 };
}
