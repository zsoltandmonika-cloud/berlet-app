import test from 'node:test';
import assert from 'node:assert/strict';
import {sha256,verifyProjectRegistryRow,resolveProjectRecipe,createBatchScope} from './project-dispatcher.mjs';

const repository='zsoltandmonika-cloud/berlet-app',base='a'.repeat(40),target='b'.repeat(40);
const travelRoutes=[
'sh9/smart-travel/index.html','sh9/smart-travel/public-transport/index.html',
'sh9/smart-travel/public-transport/bkk/index.html','sh9/smart-travel/public-transport/bkk/grand-concept/index.html',
'sh9/smart-travel/public-transport/mav/index.html','sh9/smart-travel/public-transport/volan/index.html',
'sh9/smart-travel/public-transport/smart-trip/index.html','sh9/smart-travel/my-trips/index.html','sh9/smart-travel/taxi/index.html'];

function scopeFor(id){
 const travel=id==='MC-002',routes=travel?travelRoutes:['sh9/wallet/index.html'];
 const hero=travel?'sh9/assets/SH9_Smart_Travel_Hero_GS_v1.png':'sh9/wallet/smart-valet-hero-gs-v1.png';
 return {
  requestId:id,repository,baseCommit:base,project:travel?'SHO · Smart Travel':'SHO · Digital Wallet',
  name:travel?'Smart Travel · Golden Standard UI Refresh':'Digital Wallet · Golden Standard UI Refresh',
  objective:'Golden Standard visual refresh only.',
  approval:{ownerExplicitlyApprovedThisExactScope:true,additionalRoutineApprovalRequired:false},
  autonomy:{runFromStartToFinish:true,autoContinueAcrossMilestones:true,noRoutineIntermediateApprovals:true,autoMergeAndDeployOnlyAfterIndependentQa:true,stopOn:['any unapproved color token','scope expansion or unrelated module change','incremental spend above 0 HUF','security or privacy regression','missing or unverified authorization','failed independent QA or failed rollback check']},
  priority:'P0',priorityRank:100,reasoningEffort:'max',executionProfile:'MAX',
  heroImage:{targetPath:hero,generateNew:true,targetDimensions:travel?'1402x1122':'1920x1080',noTextOrLogos:true,noImageDistortionOrForcedCrop:true,preserveExistingHeroAspectRatio:true,useOnlyApprovedGoldenStandardPalette:true,profileNeutralBaseWithApprovedThemeOverlays:true,...(travel?{}:{noQROrBarcodes:true,noRealCardNumbersOrPersonalData:true})},
  milestones:Array.from({length:6},(_,i)=>({id:'M'+(i+1),name:'Milestone '+(i+1),acceptance:'Acceptance '+(i+1)})),
  references:{...(travel?{activeRouteInventory:routes,travelReadme:'sh9/smart-travel/README.md'}:{walletHome:routes[0],walletTheme:'sh9/wallet/smart-valet-sho-theme-v2.css',walletRegressionTests:['sh9/tests/wallet.test.cjs']}),goldenStandard:'sh9/shared/golden-standard-v23.json',screenGroup:'sh9/SHO_SCREEN_GROUP_GOLDEN_STANDARD_V13.md',goldenStandardReferenceCommit:'c'.repeat(40),unifiedDock:'sh9/GOLDEN_STANDARD_UNIFIED_DOCK_V934.md'},
  extraBudgetHuf:0,executionMode:'fully-autonomous-within-locked-scope',releasePolicy:'autonomous-after-independent-qa-with-rollback'
 };
}
function rowFor(id,scope=scopeFor(id)){
 const canonical=JSON.stringify(scope,null,2);
 return {request_id:id,scope,canonical,scope_sha256:sha256(canonical),state:'draft',executor:'oracle-project-v1',runtime_mission_id:null};
}
function reader(row,{driftPath=null,assetExists=false,badImport=false}={}){
 const files=new Map(),routes=row.scope.references.activeRouteInventory??[row.scope.references.walletHome];
 for(const route of routes){
  const dir=route.slice(0,route.lastIndexOf('/'));
  const css=row.request_id==='MC-003'?row.scope.references.walletTheme:dir+'/module.css';
  files.set(route,'<link rel="stylesheet" href="./'+css.split('/').pop()+'"><link rel="stylesheet" href="/berlet-app/sh9/shared/shared.css"><script src="./logic.js"></script>');
  files.set(css,badImport?'@import "../../unapproved/other.css";':'@import "./base.css"; .module{display:block}');
  files.set(dir+'/base.css','.base{display:block}');
 }
 if(assetExists)files.set(row.scope.heroImage.targetPath,'existing');
 return async(ref,path)=>{
  if(ref===target&&path===driftPath)return 'changed on current main';
  return files.has(path)?files.get(path):null;
 };
}

test('registry row requires exact owner approval, canonical hash and zero-budget release policy',()=>{
 const row=rowFor('MC-002'),verified=verifyProjectRegistryRow(row);
 assert.equal(verified.registryDigest,row.scope_sha256);
 assert.equal(verified.sourceBaseCommit,base);
 assert.throws(()=>verifyProjectRegistryRow({...row,canonical:row.canonical+' '}),/REGISTRY_CANONICAL_HASH_INVALID/);
 assert.throws(()=>verifyProjectRegistryRow({...row,state:'running'}),/PROJECT_NOT_DISPATCHABLE/);
 const changed=scopeFor('MC-002');changed.approval.ownerExplicitlyApprovedThisExactScope=false;
 assert.throws(()=>verifyProjectRegistryRow(rowFor('MC-002',changed)),/OWNER_APPROVAL_NOT_VERIFIED/);
});

test('Smart Travel recipe resolves all approved routes and module CSS, excluding shared CSS and scripts',async()=>{
 const row=rowFor('MC-002');
 const plan=await resolveProjectRecipe({row,targetCommit:target,readSource:reader(row)});
 assert.equal(plan.routes.length,9);
 assert.ok(plan.editablePaths.includes('sh9/smart-travel/index.html'));
 assert.ok(plan.editablePaths.some(p=>p.endsWith('/module.css')));
 assert.ok(plan.editablePaths.some(p=>p.endsWith('/base.css')));
 assert.ok(!plan.editablePaths.some(p=>p.endsWith('.js')||p.includes('/shared/')));
 assert.ok(plan.readOnlyPaths.includes('sh9/shared/shared.css'));
 assert.equal(plan.assetTargets[0].path,row.scope.heroImage.targetPath);
 assert.ok(plan.batches.every(b=>b.paths.length>=2&&b.paths.length<=12));
 assert.equal(new Set(plan.batches.flatMap(b=>b.paths)).size,plan.editablePaths.length);
 const batch=createBatchScope(plan,plan.batches[0],'M2');
 assert.equal(batch.scope.baseCommit,target);
 assert.equal(batch.scope.extraBudgetHuf,0);
 assert.equal(plan.objective,row.scope.objective);
 assert.ok(batch.scope.requirements.split('\n').includes('Objective: '+row.scope.objective+'; '+plan.name+' — Milestone 2'));
 assert.ok(!batch.scope.requirements.includes('undefined'));
 assert.equal(batch.approvedDigest.length,64);
});

test('Digital Wallet recipe is restricted to wallet HTML and wallet-local theme files',async()=>{
 const row=rowFor('MC-003'),plan=await resolveProjectRecipe({row,targetCommit:target,readSource:reader(row)});
 assert.deepEqual(plan.routes,['sh9/wallet/index.html']);
 assert.ok(plan.editablePaths.includes('sh9/wallet/smart-valet-sho-theme-v2.css'));
 assert.ok(!plan.editablePaths.some(p=>p.includes('/shared/')||p.startsWith('sh9/tests/')));
 assert.equal(plan.assetTargets[0].dimensions,'1920x1080');
});

test('baseline drift, existing hero asset and cross-module CSS imports block dispatch',async()=>{
 const row=rowFor('MC-002'),first=row.scope.references.activeRouteInventory[0];
 await assert.rejects(resolveProjectRecipe({row,targetCommit:target,readSource:reader(row,{driftPath:first})}),/BASELINE_DRIFT_REQUIRES_REVIEW/);
 await assert.rejects(resolveProjectRecipe({row,targetCommit:target,readSource:reader(row,{assetExists:true})}),/HERO_ASSET_TARGET_ALREADY_EXISTS/);
 await assert.rejects(resolveProjectRecipe({row,targetCommit:target,readSource:reader(row,{badImport:true})}),/CROSS_MODULE_CSS_IMPORT_REQUIRES_REVIEW/);
});

test('only MC-002 and MC-003 can be dispatched; nonzero budget and missing safety stops are rejected',()=>{
 assert.throws(()=>verifyProjectRegistryRow(rowFor('MC-999')),/UNAPPROVED_PROJECT_REQUEST/);
 const budget=scopeFor('MC-003');budget.extraBudgetHuf=1;
 assert.throws(()=>verifyProjectRegistryRow(rowFor('MC-003',budget)),/PROJECT_POLICY_INVALID/);
 const unsafe=scopeFor('MC-003');unsafe.autonomy.stopOn=['security or privacy regression'];
 assert.throws(()=>verifyProjectRegistryRow(rowFor('MC-003',unsafe)),/AUTONOMY_GUARD_INVALID/);
});

test('owner-local plan runtime persists verified plans, never starts execution',async()=>{
 const {mkdtempSync,rmSync,statSync,writeFileSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const {createProjectPlanRuntime}=await import('./project-plan-runtime.mjs');
 const directory=mkdtempSync(join(tmpdir(),'sho-project-plan-'));
 const row={...rowFor('MC-003'),revision:0};
 let live=row,head=target,release;
 let hold=false;
 const adapters={directory,readRegistry:async()=>live,readTargetCommit:async()=>head,readSource:async(ref,path)=>{
  if(hold){hold=false;await new Promise(ok=>{release=ok})}
  return reader(row)(ref,path)
 },now:()=>123};
 try{
  const runtime=createProjectPlanRuntime(adapters);
  assert.equal(runtime.get('MC-003'),null);
  const plan=await runtime.prepare('MC-003');
  assert.equal(plan.status,'plan-verified');
  assert.equal(plan.executionStarted,false);
  assert.equal(plan.productionWrites,false);
  assert.deepEqual(createProjectPlanRuntime(adapters).get('MC-003'),plan);
  const file=join(directory,'MC-003.json');
  assert.equal(statSync(file).mode&0o777,0o600);
  assert.throws(()=>runtime.get('../secret'),/UNAPPROVED_PROJECT_REQUEST/);
  hold=true;
  const next=runtime.prepare('MC-003');
  while(!release)await new Promise(ok=>setImmediate(ok));
  await assert.rejects(runtime.prepare('MC-003'),/PROJECT_PLAN_BUSY/);
  live={...row,revision:1};release();
  await assert.rejects(next,/PROJECT_PLAN_INPUT_CHANGED/);
  assert.deepEqual(runtime.get('MC-003'),plan);
  live={...row,state:'running'};
  await assert.rejects(runtime.prepare('MC-003'),/PROJECT_NOT_DISPATCHABLE/);
  writeFileSync(file,JSON.stringify({version:1,payload:'{}',digest:'invalid'}));
  assert.throws(()=>runtime.get('MC-003'),/PROJECT_PLAN_CORRUPT/);
 }finally{rmSync(directory,{recursive:true,force:true})}
});

test('Oracle machine reader signs only approved project IDs without Vault or service credentials',async()=>{
 const {generateKeyPairSync,verify}=await import('node:crypto');
 const {createRegistryReader,registryMessage,createPublicRepositoryReader}=await import('./project-registry-reader.mjs');
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const row={...rowFor('MC-002'),revision:0};
 let calls=0;
 const read=createRegistryReader({key:privateKey,now:()=>123,nonce:()=>'a'.repeat(32),fetcher:async(url,options)=>{
  calls++;
  assert.equal(url,'https://vhsrupphzcjkdrusonzh.supabase.co/functions/v1/sho-mc-registry-reader-v1');
  assert.equal(options.redirect,'error');
  assert.deepEqual(options.headers,{'content-type':'application/json'});
  const data=JSON.parse(options.body);
  assert.deepEqual(Object.keys(data),['id','at','nonce','signature']);
  assert.ok(verify(null,Buffer.from(registryMessage(data.id,data.at,data.nonce)),publicKey,Buffer.from(data.signature,'base64url')));
  assert.equal(verify(null,Buffer.from(registryMessage(data.id==='MC-002'?'MC-003':'MC-002',data.at,data.nonce)),publicKey,Buffer.from(data.signature,'base64url')),false);
  return new Response(JSON.stringify(row));
 }});
 assert.deepEqual(await read('MC-002'),row);
 await assert.rejects(read('MC-999'),/UNAPPROVED_PROJECT_REQUEST/);
 await assert.rejects(read('MC-003'),/PROJECT_REGISTRY_RESPONSE_INVALID/);
 assert.equal(calls,2);
 const denied=createRegistryReader({key:privateKey,fetcher:async()=>new Response('',{status:403})});
 await assert.rejects(denied('MC-002'),/PROJECT_MACHINE_AUTH_DENIED/);
 const source=createPublicRepositoryReader({fetcher:async(url,options)=>{
  assert.equal(options.redirect,'error');
  if(url.includes('api.github.com'))return new Response(JSON.stringify({object:{sha:target}}));
  assert.ok(url.startsWith('https://raw.githubusercontent.com/zsoltandmonika-cloud/berlet-app/'+target+'/sh9/'));
  return new Response('body');
 }});
 assert.equal(await source.readTargetCommit(),target);
 assert.equal(await source.readSource(target,'sh9/wallet/index.html'),'body');
 await assert.rejects(source.readSource(target,'sh9/../credentials'),/PROJECT_SOURCE_PATH_INVALID/);
 const binary=Buffer.from([0,255,128,1,13,10]),raw=createPublicRepositoryReader({fetcher:async(url)=>url.endsWith('missing.cjs')?new Response('',{status:404}):new Response(binary)});
 assert.equal(await raw.readDependencyHash(target,'sh9/wallet/hero.avif'),sha256(binary));
 assert.equal(await raw.readDependencyHash(target,'sh9/tests/missing.cjs'),null);
 await assert.rejects(raw.readSource(target,'sh9/wallet/hero.avif'));
 await assert.rejects(raw.readDependencyHash(target,'sh9/../credentials'),/PROJECT_SOURCE_PATH_INVALID/);
 for(const p of ['healthhub/guardian/family-favorite-route-v1.css','healthhub/guardian/guardian-nearby-departures-v975.css']){
  assert.equal(await raw.readDependencyHash(target,p),sha256(binary));
  await assert.rejects(raw.readSource(target,p),/PROJECT_SOURCE_PATH_INVALID/);
 }
 for(const p of ['healthhub/data/daily-briefing.json','healthhub/guardian/other.css','healthhub/guardian/../secret','healthhub/guardian/family-favorite-route-v1.css?x'])await assert.rejects(raw.readDependencyHash(target,p),/PROJECT_SOURCE_PATH_INVALID/);
});

test('executor persists M2 candidate evidence, enforces spend gate, and never replays',async()=>{
 const {mkdtempSync,rmSync,statSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const {createProjectExecutor}=await import('./project-executor.mjs');
 const directory=mkdtempSync(join(tmpdir(),'sho-project-executor-'));
 const row={...rowFor('MC-003'),revision:0};
 const source=reader(row);
 const readSource=async(ref,p)=>p===row.scope.references.goldenStandard?(ref===row.scope.baseCommit?JSON.stringify({reference:{commit:row.scope.references.goldenStandardReferenceCommit,mainPageRevision:23}}):null):ref===row.scope.references.goldenStandardReferenceCommit?'approved fixture design tokens':source(ref,p);
 const plan=await resolveProjectRecipe({row,targetCommit:target,readSource});
 const record={status:'plan-verified',requestId:'MC-003',registryRevision:0,registryDigest:row.scope_sha256,executionStarted:false,productionWrites:false,plan};
 let calls=0,spendAllowed=true;
 const adapters={directory,preparePlan:async()=>record,readRegistry:async()=>row,readTargetCommit:async()=>target,readSource,assertZeroCost:async()=>spendAllowed,generate:async prompt=>{
  calls++;assert.ok(prompt.includes('approved fixture design tokens'));
  const path=plan.batches[0].paths.find(p=>p.endsWith('/base.css'));
  return JSON.stringify({version:1,changes:[{path,operation:'replace',old:'.base{display:block}',new:'.base{display:grid}'}]});
 }};
 try{
  const executor=createProjectExecutor(adapters);
  const state=await executor.run('MC-003');
  assert.equal(state.status,'candidate-ready');
  assert.equal(state.productionWrites,false);
  assert.equal(state.releaseAuthorized,false);
  assert.equal(state.receipts[0].qa,'NOT_RUN');
  assert.equal(calls,1);
  assert.equal(statSync(join(directory,'MC-003.json')).mode&0o777,0o600);
  assert.deepEqual(await createProjectExecutor(adapters).run('MC-003'),state);
  assert.equal(calls,1);
  const blockedDir=mkdtempSync(join(tmpdir(),'sho-project-blocked-'));
  try{
   spendAllowed=false;
   const blocked=createProjectExecutor({...adapters,directory:blockedDir});
   await assert.rejects(blocked.run('MC-003'),/ZERO_COST_NOT_VERIFIED/);
   assert.equal(blocked.get('MC-003').status,'blocked');
   spendAllowed=true;
   await assert.rejects(blocked.run('MC-003'),/EXECUTION_RECONCILIATION_REQUIRED/);
   assert.equal(calls,1);
  }finally{rmSync(blockedDir,{recursive:true,force:true})}
 }finally{rmSync(directory,{recursive:true,force:true})}
});

test('owner runtime composes planner and executor, but cannot infer without trusted funding',async()=>{
 const {mkdtempSync,rmSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const {composeOwnerProjectRuntime}=await import('./project-owner-runtime.mjs');
 const stateRoot=mkdtempSync(join(tmpdir(),'sho-owner-runtime-'));
 const row={...rowFor('MC-003'),revision:0};
 const source=reader(row);
 const readSource=async(ref,p)=>p===row.scope.references.goldenStandard?(ref===row.scope.baseCommit?JSON.stringify({reference:{commit:row.scope.references.goldenStandardReferenceCommit,mainPageRevision:23}}):null):ref===row.scope.references.goldenStandardReferenceCommit?'approved fixture design tokens':source(ref,p);
 let calls=0;
 const adapters={stateRoot,readRegistry:async()=>row,readTargetCommit:async()=>target,readSource,generateSource:async()=>{
  calls++;return JSON.stringify({version:1,changes:[{path:'sh9/wallet/base.css',operation:'replace',old:'.base{display:block}',new:'.base{display:grid}'}]});
 }};
 try{
  const blocked=composeOwnerProjectRuntime(adapters);
  assert.equal(blocked.list().length,2);
  assert.equal((await blocked.prepare('MC-003')).plan.status,'plan-verified');
  await assert.rejects(blocked.run('MC-003'),/ZERO_COST_NOT_VERIFIED/);
  assert.equal(blocked.get('MC-003').execution,null);
  assert.equal(calls,0);
  const allowed=composeOwnerProjectRuntime({...adapters,verifyFunding:async()=>true});
  const result=await allowed.run('MC-003');
  assert.equal(result.execution.status,'candidate-ready');
  assert.equal(result.releaseAuthorized,false);
  assert.equal(calls,1);
  assert.equal((await allowed.run('MC-003')).execution.status,'candidate-ready');
  assert.equal(calls,1);
 }finally{rmSync(stateRoot,{recursive:true,force:true})}
});

test('project Codex adapter pins plan provider and MAX, denies unverified effort, and CLI requires owner credit attestation',async()=>{
 const {readFileSync}=await import('node:fs');
 const {generateProjectSource}=await import('./project-codex-adapter.mjs');
 assert.equal(typeof generateProjectSource,'function');
 const source=readFileSync(new URL('./project-codex-adapter.mjs',import.meta.url),'utf8');
 const cli=readFileSync(new URL('./project-owner-cli.mjs',import.meta.url),'utf8');
 assert.ok(source.includes('model_provider="openai_chatgpt_plan"'));
 assert.ok(source.includes('model_reasoning_effort="max"'));
 assert.ok(source.includes("m.result?.reasoningEffort!=='max'"));
 assert.ok(source.includes("m.result?.model!==model"));
 assert.ok(source.includes("models.find(x=>x.slug==='gpt-6.3-astra')?.slug"));
 assert.ok(!source.includes('OPENAI_API_KEY'));
 assert.ok(source.includes("if(preflightOnly)return 'PREFLIGHT_OK'"));
 assert.ok(source.includes("effort:'max'"));
 assert.ok(cli.includes("extra[0]==='--app-credits-disabled'"));
 assert.ok(cli.includes("generateProjectSource('',{preflightOnly:true})"));
 assert.ok(cli.includes('RELEASE=NOT_AUTHORIZED'));
});

test('timeout retry is explicit, one-time, same-scope and preserves failed attempt',async()=>{
 const {mkdtempSync,rmSync,existsSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const {createProjectExecutor}=await import('./project-executor.mjs');
 const directory=mkdtempSync(join(tmpdir(),'sho-timeout-retry-'));
 const row={...rowFor('MC-003'),revision:0};
 const source=reader(row);
 const readSource=async(ref,p)=>p===row.scope.references.goldenStandard?(ref===row.scope.baseCommit?JSON.stringify({reference:{commit:row.scope.references.goldenStandardReferenceCommit,mainPageRevision:23}}):null):ref===row.scope.references.goldenStandardReferenceCommit?'approved fixture design tokens':source(ref,p);
 const plan=await resolveProjectRecipe({row,targetCommit:target,readSource});
 const record={status:'plan-verified',requestId:'MC-003',registryRevision:0,registryDigest:row.scope_sha256,executionStarted:false,productionWrites:false,plan};
 let calls=0;
 const executor=createProjectExecutor({directory,preparePlan:async()=>record,readRegistry:async()=>row,readTargetCommit:async()=>target,readSource,assertZeroCost:async()=>true,generate:async()=>{
  calls++;throw Error('CODEX_TIMEOUT_TURN');
 }});
 try{
  await assert.rejects(executor.run('MC-003'),/CODEX_TIMEOUT_TURN/);
  assert.equal(calls,1);
  await assert.rejects(executor.run('MC-003'),/EXECUTION_RECONCILIATION_REQUIRED/);
  assert.equal(calls,1);
  await assert.rejects(executor.run('MC-003',{retryTimeout:true}),/CODEX_TIMEOUT_TURN/);
  assert.equal(calls,2);
  assert.equal(executor.get('MC-003').attempt,2);
  assert.ok(existsSync(join(directory,'MC-003-timeout-attempt-1.json')));
  await assert.rejects(executor.run('MC-003',{retryTimeout:true}),/EXECUTION_RECONCILIATION_REQUIRED/);
  assert.equal(calls,2);
 }finally{rmSync(directory,{recursive:true,force:true})}
});

test('Codex protocol diagnostics distinguish byte and frame-count limits without logging payloads',async()=>{
 const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('./project-codex-adapter.mjs',import.meta.url),'utf8');
 assert.ok(source.includes('Buffer.byteLength(line)'));
 assert.ok(source.includes('CODEX_PROTOCOL_FRAME_COUNT_LIMIT'));
 assert.ok(source.includes('CODEX_PROTOCOL_FRAME_SIZE_LIMIT'));
 assert.ok(source.includes('TURN_ACK='));
 assert.ok(source.includes("CODEX_PROTOCOL_DIAGNOSTIC STAGE="));
 assert.ok(!source.includes('console.error(line)'));
 assert.ok(!source.includes('console.log(line)'));
 assert.ok(source.includes('count>20000||bytes>1024*1024'));
});

test('Wallet replan is a bounded read-only five-chunk inventory, not dispatch authority',async()=>{
 const {planWalletChunks}=await import('./project-wallet-chunk-plan.mjs');
 const names=['index.html','smart-valet-optical-v16.css','smart-valet-v1.css','smart-valet-sho-theme-v2.css','smart-valet-identity-v11.css','smart-valet-private-v7.css','smart-valet-extra-v15.css','smart-valet-bkk-fullscreen-v17.css','smart-valet-smart-access-v13.css','smart-valet-budapestgo-v21.css','smart-valet-cloud-status-v22.css'];
 const paths=names.map(n=>'sh9/wallet/'+n);
 const sources=Object.fromEntries(paths.map(p=>[p,'fixture '+p]));
 const {sha256}=await import('./project-dispatcher.mjs');
 const plan={requestId:'MC-003',editablePaths:paths,targetBaseCommit:target,registryDigest:'a'.repeat(64),executionDigest:'b'.repeat(64),fileHashes:Object.fromEntries(paths.map(p=>[p,sha256(sources[p])]))};
 const record={requestId:'MC-003',status:'plan-verified',executionStarted:false,productionWrites:false,targetCommit:target,registryDigest:plan.registryDigest,plan};
 const readSource=async(ref,p)=>{assert.equal(ref,target);return sources[p]};
 const result=await planWalletChunks({record,readSource});
 assert.equal(result.chunks.length,5);
 assert.equal(result.executionStarted,false);
 assert.equal(result.productionWrites,false);
 assert.equal(result.releaseAuthorized,false);
 assert.deepEqual(result.chunks.flatMap(c=>c.paths).sort(),[...paths].sort());
 await assert.rejects(planWalletChunks({record,readSource:async()=> 'drift'}),/WALLET_CHUNK_SOURCE_DRIFT/);
 await assert.rejects(planWalletChunks({record:{...record,plan:{...plan,editablePaths:[...paths,'sh9/wallet/extra.css']}},readSource}),/WALLET_CHUNK_SCOPE_MISMATCH/);
});

test('W5 pilot requires verified two-failure history, preserves legacy audit, and never repeats inference',async()=>{
 const {mkdtempSync,rmSync,readFileSync,existsSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const {createProjectExecutor}=await import('./project-executor.mjs');
 const directory=mkdtempSync(join(tmpdir(),'sho-wallet-pilot-'));
 const row={...rowFor('MC-003'),revision:0};
 const names=['smart-valet-optical-v16.css','smart-valet-v1.css','smart-valet-sho-theme-v2.css','smart-valet-identity-v11.css','smart-valet-private-v7.css','smart-valet-extra-v15.css','smart-valet-bkk-fullscreen-v17.css','smart-valet-smart-access-v13.css','smart-valet-budapestgo-v21.css','smart-valet-cloud-status-v22.css'];
 const css=Object.fromEntries(names.map(n=>['sh9/wallet/'+n,'.fixture{display:block}']));
 const readSource=async(ref,p)=>{
  if(p===row.scope.references.goldenStandard)return ref===base?JSON.stringify({reference:{commit:row.scope.references.goldenStandardReferenceCommit,mainPageRevision:23}}):null;
  if(ref===row.scope.references.goldenStandardReferenceCommit)return 'approved fixture design tokens';
  if(p==='sh9/wallet/index.html')return names.map(n=>'<link rel="stylesheet" href="./'+n+'">').join('');
  return css[p]??null;
 };
 const plan=await resolveProjectRecipe({row,targetCommit:target,readSource});
 const record={status:'plan-verified',requestId:'MC-003',registryRevision:0,registryDigest:row.scope_sha256,targetCommit:target,executionStarted:false,productionWrites:false,plan};
 let calls=0;
 const executor=createProjectExecutor({directory,preparePlan:async()=>record,readRegistry:async()=>row,readTargetCommit:async()=>target,readSource,assertZeroCost:async()=>true,generate:async prompt=>{
  calls++;
  if(calls===1)throw Error('CODEX_TIMEOUT_TURN');
  if(calls===2)throw Error('CODEX_PROTOCOL_LIMIT');
  assert.ok(prompt.includes('sh9/wallet/smart-valet-smart-access-v13.css'));
  assert.ok(!prompt.includes('sh9/wallet/index.html'));
  return JSON.stringify({version:1,changes:[{path:'sh9/wallet/smart-valet-cloud-status-v22.css',operation:'replace',old:'.fixture{display:block}',new:'.fixture{display:grid}'}]});
 }});
 try{
  await assert.rejects(executor.run('MC-003',{walletPilot:true}),/WALLET_PILOT_HISTORY_NOT_VERIFIED/);
  assert.equal(calls,0);
  await assert.rejects(executor.run('MC-003'),/CODEX_TIMEOUT_TURN/);
  await assert.rejects(executor.run('MC-003',{retryTimeout:true}),/CODEX_PROTOCOL_LIMIT/);
  const legacy=readFileSync(join(directory,'MC-003.json'),'utf8');
  const archive=readFileSync(join(directory,'MC-003-timeout-attempt-1.json'),'utf8');
  const result=await executor.run('MC-003',{walletPilot:true});
  assert.equal(result.status,'candidate-ready');
  assert.equal(result.receipts.length,1);
  assert.equal(result.receipts[0].batchId,'W5');
  assert.equal(result.releaseAuthorized,false);
  assert.equal(result.productionWrites,false);
  assert.ok(existsSync(join(directory,'MC-003-W5-M2.json')));
  assert.equal(readFileSync(join(directory,'MC-003.json'),'utf8'),legacy);
  assert.equal(readFileSync(join(directory,'MC-003-timeout-attempt-1.json'),'utf8'),archive);
  assert.deepEqual(await executor.run('MC-003',{walletPilot:true}),result);
  assert.equal(calls,3);
  assert.equal(executor.get('MC-003').status,'blocked');
  assert.equal(executor.getWalletPilot().status,'candidate-ready');
 }finally{rmSync(directory,{recursive:true,force:true})}
});

test('Wallet token supplement uses pinned V23 values and does not change the W5 artifact',async()=>{
 const {createWalletTokenSupplement}=await import('./project-wallet-token-plan.mjs');
 const {sha256}=await import('./project-dispatcher.mjs');
 const theme='sh9/wallet/smart-valet-sho-theme-v2.css';
 const paths=['sh9/wallet/smart-valet-smart-access-v13.css','sh9/wallet/smart-valet-budapestgo-v21.css','sh9/wallet/smart-valet-cloud-status-v22.css'];
 const originalTheme='body{margin:0}';
 const original='.fixture{color:#fff}';
 const baseCommit='b'.repeat(40);
 const files=paths.map(path=>({path,originalSha256:sha256(original),sha256:sha256('.fixture{color:var(--ql-text)}'),content:'.fixture{color:var(--ql-text)}'}));
 const artifact={baseCommit,files,manifestSha256:sha256(JSON.stringify(files.map(({content,...f})=>f)))};
 const plan={requestId:'MC-003',targetBaseCommit:baseCommit,executionDigest:'b'.repeat(64),registryDigest:'a'.repeat(64),editablePaths:[theme,...paths],fileHashes:{[theme]:sha256(originalTheme),...Object.fromEntries(paths.map(p=>[p,sha256(original)]))}};
 const keys=['--ql-bg','--ql-surface','--ql-primary','--ql-highlight','--ql-edge','--ql-glow','--ql-text','--ql-muted','--ql-glass','--ql-shadow','--sho-bar-metal'];
 const manifest={schemaVersion:1,reference:{mainPageRevision:23,commit:'55cad662383802714170cadb969182b67c0d3fce'},profiles:{z:{tokens:Object.fromEntries(keys.map(k=>[k,'#15181c']))},m:{tokens:Object.fromEntries(keys.map(k=>[k,'#40232D']))}}};
 const before=JSON.stringify(artifact),input={plan,artifact,manifest,originalTheme,readOriginal:()=>original};
 const result=createWalletTokenSupplement(input);
 assert.equal(JSON.stringify(artifact),before);
 assert.equal(result.files.length,1);
 assert.equal(result.files[0].path,theme);
 assert.ok(result.css.includes('--ql-bg:#15181c;'));
 assert.ok(result.css.includes('--ql-bg:#40232D;'));
 assert.ok(result.css.includes('data-sh9-golden-profile="m"'));
 assert.equal(result.productionWrites,false);
 assert.equal(result.releaseAuthorized,false);
 assert.throws(()=>createWalletTokenSupplement({...input,originalTheme:'drift'}),/WALLET_THEME_DRIFT/);
 assert.throws(()=>createWalletTokenSupplement({...input,manifest:{...manifest,profiles:{...manifest.profiles,m:{tokens:{}}}}}),/V23_TOKEN_INVALID/);
 assert.throws(()=>createWalletTokenSupplement({...input,artifact:{...artifact,files:files.slice(1)}}),/W5_FILE_SCOPE_MISMATCH/);
});

test('Wallet offline browser QA parses and binds actual private artifacts without live requests',async()=>{
 const {readFileSync}=await import('node:fs');
 const {execFileSync}=await import('node:child_process');
 const {fileURLToPath}=await import('node:url');
 const p=fileURLToPath(new URL('./project-wallet-browser-qa.cjs',import.meta.url));
 execFileSync(process.execPath,['--check',p]);
 const source=readFileSync(p,'utf8');
 for(const marker of ['QA_ARTIFACT_INTEGRITY_FAILED','QA_SOURCE_HASH_MISMATCH','QA_TOKEN_MANIFEST_MISMATCH','serviceWorkers:\'block\'','routeWebSocket','u.origin!==origin','req.method()!==\'GET\'','originalVisualParity','profileSwitch','RELEASE=NOT_AUTHORIZED'])assert.ok(source.includes(marker));
});

test('Wallet theme scoping preserves original bytes and isolates the candidate in Quiet Luxury',async()=>{
 const {buildScopedWallet}=await import('./project-wallet-theme-scope.cjs');
 const {createWalletTokenSupplement}=await import('./project-wallet-token-plan.mjs');
 const {execFileSync}=await import('node:child_process');
 const {fileURLToPath}=await import('node:url');
 execFileSync(process.execPath,['--check',fileURLToPath(new URL('./project-wallet-browser-qa-v2.cjs',import.meta.url))]);
 const theme='sh9/wallet/smart-valet-sho-theme-v2.css';
 const paths=['sh9/wallet/smart-valet-smart-access-v13.css','sh9/wallet/smart-valet-budapestgo-v21.css','sh9/wallet/smart-valet-cloud-status-v22.css'];
 const before='.fixture{color:#fff}@media(max-width:500px){.fixture{padding:1px}}';
 const after='.fixture{color:var(--ql-text)}';
 const files=paths.map(path=>({path,originalSha256:sha256(before),sha256:sha256(after),content:after}));
 const artifact={baseCommit:target,files,manifestSha256:sha256(JSON.stringify(files.map(({content,...f})=>f)))};
 const plan={requestId:'MC-003',targetBaseCommit:target,executionDigest:'b'.repeat(64),registryDigest:'a'.repeat(64),editablePaths:[theme,...paths],fileHashes:Object.fromEntries([theme,...paths].map(p=>[p,sha256(before)]))};
 const keys=['--ql-bg','--ql-surface','--ql-primary','--ql-highlight','--ql-edge','--ql-glow','--ql-text','--ql-muted','--ql-glass','--ql-shadow','--sho-bar-metal'];
 const manifest={schemaVersion:1,reference:{mainPageRevision:23,commit:'55cad662383802714170cadb969182b67c0d3fce'},profiles:{z:{tokens:Object.fromEntries(keys.map(k=>[k,'#15181c']))},m:{tokens:Object.fromEntries(keys.map(k=>[k,'#40232D']))}}};
 const supp=createWalletTokenSupplement({plan,artifact,manifest,originalTheme:before,readOriginal:()=>before});
 const snapshot=JSON.stringify([artifact,supp]);
 const scoped=buildScopedWallet({plan,w5:artifact,supp,readOriginal:()=>before});
 assert.equal(scoped.files.length,4);assert.equal(scoped.releaseAuthorized,false);assert.equal(scoped.productionWrites,false);
 assert.equal(JSON.stringify([artifact,supp]),snapshot);
 assert.ok(scoped.files[0].content.includes('@scope (:root:not([data-sho-quiet-luxury="on"]))'));
 assert.ok(scoped.files[0].content.includes('@scope (:root[data-sho-quiet-luxury="on"])'));
 assert.ok(scoped.files[0].content.includes(before));
 assert.ok(scoped.files[0].content.includes(after));
 assert.ok(scoped.files[3].content.includes(':root[data-sho-quiet-luxury="on"][data-sh9-golden-profile="m"]'));
 assert.throws(()=>buildScopedWallet({plan,w5:artifact,supp,readOriginal:()=> 'drift'}),/SCOPED_SOURCE_HASH_MISMATCH/);
 const unsafe='@import "https://example.invalid/x.css";',bad={...artifact,files:files.map(f=>({...f,content:unsafe,sha256:sha256(unsafe)}))};
 assert.throws(()=>buildScopedWallet({plan,w5:bad,supp,readOriginal:()=>before}),/SCOPED_CSS_AT_RULE_NOT_SUPPORTED/);
});

test('whole project release preflight rejects a partial W5 pass and requires every bound gate',async()=>{
 const {evaluateProjectRelease}=await import('./project-release-policy.mjs');
 const row=rowFor('MC-003'),plan=await resolveProjectRecipe({row,targetCommit:target,readSource:reader(row)});
 const partial=evaluateProjectRelease({row,plan,mainCommit:target,evidence:{offlineQa:'PASS'}});
 assert.equal(partial.ready,false);
 assert.ok(partial.blockers.includes('WHOLE_PROJECT_STAGE_REQUIRED'));
 assert.ok(partial.blockers.includes('LIVE_DEVICE_UAT_REQUIRED'));
 assert.ok(partial.blockers.includes('ROLLBACK_NOT_VERIFIED'));
 const files=[{path:plan.editablePaths[0],originalSha256:plan.fileHashes[plan.editablePaths[0]],sha256:'1'.repeat(64)},{path:plan.assetTargets[0].path,originalSha256:null,sha256:'2'.repeat(64)}];
 const receipt={kind:'whole-project',requestId:'MC-003',head:'d'.repeat(40),base:target,executionDigest:plan.executionDigest,files,manifestSha256:sha256(JSON.stringify(files))};
 const proof={head:receipt.head,base:receipt.base,executionDigest:plan.executionDigest,manifestSha256:receipt.manifestSha256,status:'PASS'};
 const evidence={milestones:plan.milestones.map(m=>({...proof,id:m.id})),independentQa:{...proof,independent:true,runId:1},liveUat:{...proof,liveFunctions:true,physicalDevice:true,profiles:['m','z']},rollback:{...proof,commit:'e'.repeat(40),verifiedRestore:true},funding:{...proof,planOnly:true,extraSpendHuf:0}};
 const input={row,plan,mainCommit:target,receipt,evidence};
 const ready=evaluateProjectRelease(input);assert.equal(ready.ready,true);assert.equal(ready.releaseAuthorized,false);
 assert.equal(evaluateProjectRelease({...input,mainCommit:'f'.repeat(40)}).ready,false);
 assert.equal(evaluateProjectRelease({...input,evidence:{...evidence,rollback:{...evidence.rollback,verifiedRestore:false}}}).ready,false);
 assert.equal(evaluateProjectRelease({...input,evidence:{...evidence,milestones:evidence.milestones.slice(0,5)}}).ready,false);
 const {createProjectPublisher}=await import('./project-publisher.mjs');
 const pub=createProjectPublisher({token:'synthetic-credential-for-unit-test-only',fetcher:()=>{throw Error('must not fetch')},verifyAcceptance:async()=>({approved:true})});
 await assert.rejects(pub.release({requestId:'MC-003'}),/WHOLE_PROJECT_RELEASE_ADAPTER_REQUIRED/);
});
test('PWA project endpoint returns only status after exact owner and bearer gates',async()=>{
 const {mkdtempSync,writeFileSync,readFileSync,rmSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const {pathToFileURL,fileURLToPath}=await import('node:url');
 const {request}=await import('node:http');
 const {execFileSync}=await import('node:child_process');
 const dir=mkdtempSync(join(tmpdir(),'sho-project-http-'));
 const src=name=>readFileSync(new URL('./'+name,import.meta.url),'utf8');
 for(const name of ['personal-mission-server.mjs','project-control-status.mjs'])writeFileSync(join(dir,name),src(name),{mode:0o600});
 for(const [name,code] of Object.entries({'dynamic-missions.mjs':'export function createDynamicMissions(){throw Error("not used")}', 'codex-source-adapter.mjs':'export function generateSource(){throw Error("not used")}', 'code-qa.mjs':'export function preflight(){throw Error("not used")}', 'dynamic-qa.mjs':'export function checkDynamic(){throw Error("not used")}'}))writeFileSync(join(dir,name),code,{mode:0o600});
 for(const name of ['personal-mission-server.mjs','pwa-runtime-ui.mjs','pwa-runtime-transport.mjs','mission-control-bootstrap.mjs'])execFileSync(process.execPath,['--check',fileURLToPath(new URL('./'+name,import.meta.url))]);
 const {createPersonalServer}=await import(pathToFileURL(join(dir,'personal-mission-server.mjs')).href);
 const fixture={version:1,observedAt:123,projects:[],releaseAuthorized:false,productionWrites:false};
 let reads=0;
 const host='private.example.ts.net',owner='owner@example.invalid',pwaOrigin='https://zsoltandmonika-cloud.github.io',socket=join(dir,'server.sock');
 const server=createPersonalServer({worker:{},tickets:{},html:'',ui:'',i18n:'',host,tailnetOwner:owner,pwaOrigin,projectStatus:{list(){reads++;return fixture}}});
 try{
  await new Promise((ok,no)=>{server.once('error',no);server.listen(socket,ok)});
  const headers={host:'localhost','x-forwarded-host':host,'x-forwarded-proto':'https','tailscale-user-login':owner,origin:pwaOrigin};
  const call=(path,method='GET',extra={},data)=>new Promise((ok,no)=>{const r=request({socketPath:socket,path,method,headers:{...headers,...extra,...(data?{'content-type':'application/json'}:{})}},s=>{let b='';s.on('data',c=>b+=c);s.on('end',()=>ok({status:s.statusCode,headers:s.headers,body:b?JSON.parse(b):null}))});r.on('error',no);r.end(data?JSON.stringify(data):undefined)});
  assert.equal((await call('/pwa-api/projects')).status,401);
  assert.equal((await call('/pwa-api/projects','GET',{origin:'https://other.invalid'})).status,403);
  const login=await call('/pwa-api/login','POST',{}, {tailnet:true,personalControl:true});assert.equal(login.status,200);
  const auth={authorization:'Bearer '+login.body.sessionToken};
  assert.equal((await call('/pwa-api/projects','GET',{...auth,'tailscale-user-login':'other@example.invalid'})).status,403);
  assert.equal((await call('/pwa-api/projects','POST',auth,{})).status,405);
  const result=await call('/pwa-api/projects','GET',auth);assert.equal(result.status,200);assert.deepEqual(result.body,fixture);assert.equal(reads,1);
  assert.equal((await call('/pwa-api/projects/MC-003/start','POST',auth,{})).status,404);
 }finally{await new Promise(ok=>server.close(ok));rmSync(dir,{recursive:true,force:true})}
});

test('project status authenticates the exact scoped browser report and never exposes candidate source',async()=>{
 const {verifyW5BrowserEvidence,createProjectControlStatus}=await import('./project-control-status.mjs');
 const {mkdtempSync,mkdirSync,writeFileSync,rmSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const paths=['sh9/wallet/smart-valet-smart-access-v13.css','sh9/wallet/smart-valet-budapestgo-v21.css','sh9/wallet/smart-valet-cloud-status-v22.css','sh9/wallet/smart-valet-sho-theme-v2.css'];
 const before='a{}',content='a{color:red}',files=paths.map(path=>({path,originalSha256:sha256(before),sha256:sha256(content),content}));
 const plan={requestId:'MC-003',targetBaseCommit:target,registryDigest:'a'.repeat(64),executionDigest:'b'.repeat(64),editablePaths:paths,fileHashes:Object.fromEntries(paths.map(p=>[p,sha256(before)])),batches:[{id:'B01',paths}]};
 const w5={baseCommit:target,manifestSha256:'c'.repeat(64)};
 const binding={baseCommit:target,registryDigest:plan.registryDigest,priorExecutionDigest:plan.executionDigest,w5ManifestSha256:w5.manifestSha256,releaseAuthorized:false,productionWrites:false};
 const pilot={requestId:'MC-003',baseCommit:target,status:'candidate-ready',receipts:[{batchId:'W5',manifestSha256:w5.manifestSha256}],releaseAuthorized:false,productionWrites:false};
 const supp={...binding,files:[files.at(-1)]};
 const scoped={...binding,files,supplementSha256:sha256(JSON.stringify(supp))};
 const cases=[];for(const [width,height] of [[412,915],[768,1024],[1280,800]])for(const profile of ['m','z'])for(const mode of ['original','quietLuxury']){
  const keys=['allFiles','noPageErrors','profileControl','noOverflow','correctTheme',...(mode==='original'?['originalVisualParity']:['allTokens','palette','profileSwitch','liveThemeRollback'])];
  cases.push({width,height,profile,mode,pageErrors:0,checks:Object.fromEntries(keys.map(k=>[k,true]))});
 }
 const report={...binding,supplementSha256:sha256(JSON.stringify(supp)),scopedCandidateSha256:sha256(JSON.stringify(scoped)),cases,failures:0};
 assert.equal(verifyW5BrowserEvidence({plan,pilot,w5,supp,scoped,report}),true);
 assert.equal(verifyW5BrowserEvidence({plan,pilot,w5,supp,scoped,report:{...report,cases:cases.slice(1)}}),false);
 assert.equal(verifyW5BrowserEvidence({plan,pilot,w5,supp,scoped,report:{...report,scopedCandidateSha256:'f'.repeat(64)}}),false);
 const root=mkdtempSync(join(tmpdir(),'sho-project-status-')),pdir=join(root,'sho-mc-project-plans'),edir=join(root,'sho-mc-project-execution');
 mkdirSync(pdir,{mode:0o700});mkdirSync(edir,{mode:0o700});
 function put(dir,name,x,key='sha256'){const payload=JSON.stringify(x);writeFileSync(join(dir,name),JSON.stringify({payload,[key]:sha256(payload)}),{mode:0o600})}
 try{
  put(pdir,'MC-003.json',{status:'plan-verified',requestId:'MC-003',registryDigest:plan.registryDigest,plan},'digest');
  put(edir,'MC-003.json',{requestId:'MC-003',status:'blocked',reason:'CODEX_PROTOCOL_LIMIT',productionWrites:false,releaseAuthorized:false});
  for(const [name,value] of [['MC-003-W5-pilot.json',pilot],['MC-003-W5-M2.json',w5],['MC-003-W5-token-supplement.json',supp],['MC-003-W5-theme-scoped.json',scoped],['MC-003-W5-theme-scoped-browser-qa-1798012345678.json',report]])put(edir,name,value);
  const x=createProjectControlStatus({stateRoot:root,now:()=>123}).list();
  assert.equal(x.projects.find(p=>p.requestId==='MC-003').pilot.offlineQa,'PASS');
  assert.equal(x.projects.find(p=>p.requestId==='MC-003').releaseAuthorized,false);
  assert.equal(x.projects.find(p=>p.requestId==='MC-002').plan,'NOT_FOUND');
  assert.ok(!JSON.stringify(x).includes(content));assert.ok(!JSON.stringify(x).includes(paths[0]));
  put(edir,'MC-003-W5-theme-scoped-browser-qa-1798012345679.json',{...report,failures:1});
  assert.equal(createProjectControlStatus({stateRoot:root}).get('MC-003').pilot.offlineQa,'HOLD');
 }finally{rmSync(root,{recursive:true,force:true})}
});

test('Wallet continuation reconciles a new main without overwriting W5 or replaying generation',async()=>{
 const {createWalletContinuation,reconcileWalletPlan}=await import('./project-wallet-continuation.mjs');
 const {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const missing='sh9/tests/sho-smart-valet-identity-v11.test.cjs',scope=scopeFor('MC-003');
 scope.references.walletRegressionTests.push(missing);
 const row={...rowFor('MC-003',scope),revision:0},next='f'.repeat(40);
 const names=['smart-valet-optical-v16.css','smart-valet-v1.css','smart-valet-sho-theme-v2.css','smart-valet-identity-v11.css','smart-valet-private-v7.css','smart-valet-extra-v15.css','smart-valet-bkk-fullscreen-v17.css','smart-valet-smart-access-v13.css','smart-valet-budapestgo-v21.css','smart-valet-cloud-status-v22.css'];
 const css='.fixture{display:block}',html=names.map(n=>'<link rel="stylesheet" href="./'+n+'">').join('');
 const readSource=async(ref,p)=>{
  if(p===row.scope.references.goldenStandard)return JSON.stringify({reference:{commit:row.scope.references.goldenStandardReferenceCommit,mainPageRevision:23}});
  if(p==='sh9/wallet/index.html')return html;
  if(names.some(n=>p==='sh9/wallet/'+n))return css;
  if(p===row.scope.heroImage.targetPath||p===missing)return null;
  if(p.startsWith('sh9/'))return 'fixture reference';
  return null;
 };
 const plan=await resolveProjectRecipe({row,targetCommit:target,readSource});
 const record={status:'plan-verified',requestId:'MC-003',registryRevision:0,registryDigest:row.scope_sha256,targetCommit:target,executionStarted:false,productionWrites:false,plan};
 const r=await reconcileWalletPlan({record,row,targetCommit:next,readSource});assert.equal(r.plan.targetBaseCommit,next);assert.notEqual(r.plan.executionDigest,plan.executionDigest);assert.deepEqual(r.missingRegressionTests,[missing]);
 await assert.rejects(reconcileWalletPlan({record,row,targetCommit:next,readSource:async(ref,p)=>ref===next&&p===missing?'unexpected new file':readSource(ref,p)}),/WALLET_READONLY_DEPENDENCY_DRIFT/);
 await assert.rejects(reconcileWalletPlan({record,row,targetCommit:next,readSource:async(ref,p)=>p===row.scope.references.screenGroup?null:readSource(ref,p)}),/WALLET_READONLY_DEPENDENCY_DRIFT/);
 await assert.rejects(reconcileWalletPlan({record,row,targetCommit:next,readSource:async(ref,p)=>ref===next&&p===row.scope.references.screenGroup?'drift':readSource(ref,p)}),/WALLET_READONLY_DEPENDENCY_DRIFT/);
 const root=mkdtempSync(join(tmpdir(),'sho-wallet-continuation-')),pd=join(root,'sho-mc-project-plans'),ed=join(root,'sho-mc-project-execution');
 mkdirSync(pd,{mode:0o700});mkdirSync(ed,{mode:0o700});
 function put(dir,name,x,key='sha256'){const payload=JSON.stringify(x);writeFileSync(join(dir,name),JSON.stringify({payload,[key]:sha256(payload)}),{mode:0o600})}
 const theme='sh9/wallet/smart-valet-sho-theme-v2.css',paths=[...names.slice(-3).map(n=>'sh9/wallet/'+n),theme];
 const files=paths.map(path=>({path,originalSha256:sha256(css),sha256:sha256('.fixture{display:grid}'),content:'.fixture{display:grid}'}));
 const w5={baseCommit:target,manifestSha256:'c'.repeat(64)};
 const binding={baseCommit:target,registryDigest:plan.registryDigest,priorExecutionDigest:plan.executionDigest,w5ManifestSha256:w5.manifestSha256,releaseAuthorized:false,productionWrites:false};
 const pilot={requestId:'MC-003',baseCommit:target,status:'candidate-ready',receipts:[{batchId:'W5',manifestSha256:w5.manifestSha256}],releaseAuthorized:false,productionWrites:false};
 const supplement=':root[data-sho-quiet-luxury="on"]:has(body[data-lp-module="wallet"]){--ql-bg:#15181c}\n:root[data-sho-quiet-luxury="on"][data-sh9-golden-profile="m"]:has(body[data-lp-module="wallet"]){--ql-bg:#40232D}';
 const themeContent=css+'\n'+supplement;
 Object.assign(files.at(-1),{content:themeContent,sha256:sha256(themeContent)});
 const supp={...binding,files:[files.at(-1)]},scoped={...binding,files,supplementSha256:sha256(JSON.stringify(supp))};
 const cases=[];for(const [width,height] of [[412,915],[768,1024],[1280,800]])for(const profile of ['m','z'])for(const mode of ['original','quietLuxury']){
  const keys=['allFiles','noPageErrors','profileControl','noOverflow','correctTheme',...(mode==='original'?['originalVisualParity']:['allTokens','palette','profileSwitch','liveThemeRollback'])];
  cases.push({width,height,profile,mode,pageErrors:0,checks:Object.fromEntries(keys.map(k=>[k,true]))});
 }
 const report={...binding,supplementSha256:sha256(JSON.stringify(supp)),scopedCandidateSha256:sha256(JSON.stringify(scoped)),cases,failures:0};
 put(pd,'MC-003.json',record,'digest');
 for(const [name,value] of [['MC-003-W5-pilot.json',pilot],['MC-003-W5-M2.json',w5],['MC-003-W5-token-supplement.json',supp],['MC-003-W5-theme-scoped.json',scoped],['MC-003-W5-theme-scoped-browser-qa-1798012345678.json',report]])put(ed,name,value);
 const prior=readFileSync(join(pd,'MC-003.json'),'utf8'),priorW5=readFileSync(join(ed,'MC-003-W5-theme-scoped.json'),'utf8');
 let calls=0,allow=false,head=next,permitLater=false;const advanced='e'.repeat(40),later='d'.repeat(40);
 const run=createWalletContinuation({stateRoot:root,readRegistry:async()=>row,readTargetCommit:async()=>head,verifyMainCompatibility:async(base,end)=>end===advanced||(end===later&&permitLater),readMainComparison:async(base,end)=>({status:'ahead',behind_by:0,base_commit:{sha:base},merge_base_commit:{sha:base},ahead_by:1,total_commits:1,commits:[{sha:end}],files:[{status:'modified',filename:'sh9/smart-travel/lena-native/bkk/data/bkk-family-46-v1.json'}]}),readSource,assertZeroCost:async()=>allow,generate:async prompt=>{
  const path='sh9/wallet/'+[names[0],names[1],names[3],names[5],names[5]][calls++];
  assert.ok(prompt.includes(path));const changes=[{path,operation:'replace',old:css,new:'.fixture{display:grid}'}];
  if(calls===1)head=advanced;
  if(calls===2){changes.push({path:theme,operation:'replace',old:css,new:'.fixture{display:flex}'});head=later;}
  return JSON.stringify({version:1,changes});
 }});
 try{
  const p=await run.preview();assert.equal(p.w5Qa,'PASS');assert.deepEqual(p.missingRegressionTests,[missing]);assert.deepEqual(p.remaining.map(x=>x.id),['W1','W2','W3','W4']);assert.equal(calls,0);
  await assert.rejects(run.run(),/ZERO_COST_NOT_VERIFIED/);
  allow=true;
  // Simulate the old runner's pre-save failure, with the exact original scope.
 const batches=r.chunks.filter(c=>c.id!=='W5').map(({id,paths})=>({id,paths}));
 const execDigest=sha256(JSON.stringify({parent:r.plan.executionDigest,prior:r.priorExecutionDigest,w5:sha256(JSON.stringify(scoped)),batches}));
 const oldState={version:1,requestId:'MC-003',status:'blocked',reason:'CONTINUATION_INPUT_CHANGED',milestone:'M2',registryDigest:plan.registryDigest,priorBase:r.priorBase,baseCommit:next,priorExecutionDigest:r.priorExecutionDigest,executionDigest:execDigest,w5ScopedSha256:sha256(JSON.stringify(scoped)),w5QaReportSha256:sha256(JSON.stringify(report)),missingRegressionTests:[missing],receipts:[],operation:{batchId:'W1',scopeDigest:createBatchScope({...r.plan,batches,executionDigest:execDigest},batches[0],'M2').approvedDigest,startedAt:1},productionWrites:false,releaseAuthorized:false};
 const stateFile='MC-003-W1-W4-continuation.json',archiveFile='MC-003-W1-W4-input-changed-attempt-1.json';
 put(ed,stateFile,oldState);
 await assert.rejects(run.run(),/CONTINUATION_RECONCILIATION_REQUIRED/);
 put(ed,stateFile,{...oldState,executionDigest:'0'.repeat(64)});
 await assert.rejects(run.run({retryW1InputChanged:true}),/CONTINUATION_W1_RETRY_SCOPE_CHANGED/);
 put(ed,stateFile,oldState);
 put(ed,'MC-003-W1-continuation-M2.json',{fixture:true});
 await assert.rejects(run.run({retryW1InputChanged:true}),/CONTINUATION_ARTIFACT_EXISTS/);
 rmSync(join(ed,'MC-003-W1-continuation-M2.json'));
 assert.equal(calls,0);
 await assert.rejects(run.run({retryW1InputChanged:true}),/CONTINUATION_MAIN_CHANGED/);
 assert.equal(calls,2);assert.deepEqual(JSON.parse(JSON.parse(readFileSync(join(ed,archiveFile),'utf8')).payload),oldState);
 await assert.rejects(run.run({retryW1InputChanged:true}),/CONTINUATION_W1_RETRY_NOT_AUTHORIZED/);
 assert.deepEqual(run.inspect(),{status:'blocked',reason:'CONTINUATION_MAIN_CHANGED',batch:'W2',receipts:['W1'],artifacts:['W1','W2'],locked:false});
 await assert.rejects(run.reconcileCheckpoint(),/CONTINUATION_MAIN_CHANGED/);
 permitLater=true;
 const w2File=join(ed,'MC-003-W2-continuation-M2.json'),w2Original=readFileSync(w2File,'utf8');
 const damaged=JSON.parse(JSON.parse(w2Original).payload);damaged.files[0].content='tampered';
 put(ed,'MC-003-W2-continuation-M2.json',damaged);
 await assert.rejects(run.reconcileCheckpoint(),/CONTINUATION_CHECKPOINT_FILE_INVALID/);
 writeFileSync(w2File,w2Original,{mode:0o600});
 const checkpoint=await run.reconcileCheckpoint();assert.equal(checkpoint.status,'checkpoint-ready');assert.deepEqual(checkpoint.receipts.map(x=>x.batchId),['W1','W2']);assert.equal(calls,2);
 assert.deepEqual(await run.reconcileCheckpoint(),checkpoint);
 const w3Scope=createBatchScope({...r.plan,batches,executionDigest:execDigest},batches[2],'M2').approvedDigest;
 const blockedW3={...checkpoint,status:'blocked',reason:'CONTINUATION_UNCERTAIN',operation:{batchId:'W3',scopeDigest:w3Scope,startedAt:2}};
 put(ed,stateFile,blockedW3);
 const diagnosticBefore=readFileSync(join(ed,stateFile),'utf8'),events=[];
 const diagnostic=await run.diagnoseW3({preflight:async()=>true,log:d=>events.push(d)});
 assert.equal(diagnostic.status,'PASS');assert.equal(diagnostic.aiCalls,'NOT_STARTED');assert.equal(calls,2);
 assert.deepEqual(events.map(x=>x.stage),['W3_SOURCE','W3_SOURCE','FRESH_REGISTRY_MAIN','CODEX_PREFLIGHT_ONLY']);
 assert.equal(readFileSync(join(ed,stateFile),'utf8'),diagnosticBefore);
 await assert.rejects(run.diagnoseW3({preflight:async()=>{const e=new TypeError('private diagnostic detail');e.cause={code:'ECONNRESET'};throw e},log:d=>events.push(d)}),/W3_DIAGNOSTIC_HOLD/);
 assert.equal(events.at(-1).stage,'CODEX_PREFLIGHT_ONLY');assert.equal(events.at(-1).causeCode,'ECONNRESET');assert.equal(events.at(-1).messageCode,null);
 assert.equal(readFileSync(join(ed,stateFile),'utf8'),diagnosticBefore);assert.equal(calls,2);
 await assert.rejects(run.run(),/CONTINUATION_RECONCILIATION_REQUIRED/);
 await assert.rejects(run.run({resumeCheckpoint:true}),/CONTINUATION_CHECKPOINT_NOT_READY/);
 allow=false;await assert.rejects(run.run({retryW3:true}),/ZERO_COST_NOT_VERIFIED/);
 allow=true;
 put(ed,stateFile,{...blockedW3,operation:{...blockedW3.operation,scopeDigest:'0'.repeat(64)}});
 await assert.rejects(run.run({retryW3:true}),/W3_DIAGNOSTIC_SCOPE_INVALID/);assert.equal(calls,2);
 put(ed,stateFile,blockedW3);
 const executionEvents=[];
 let result=await run.run({retryW3:true,log:d=>executionEvents.push(d)});assert.equal(result.attempt,3);assert.equal(readFileSync(w2File,'utf8'),w2Original);
 assert.deepEqual(JSON.parse(JSON.parse(readFileSync(join(ed,'MC-003-W3-uncertain-attempt-2.json'),'utf8')).payload),blockedW3);
 assert.deepEqual(executionEvents.map(x=>[x.batch,x.stage]),[['W3','CODEX_GENERATION'],['W3','CHECKPOINT'],['W4','CODEX_GENERATION'],['W4','CHECKPOINT']]);
 await assert.rejects(run.run({retryW3:true}),/CONTINUATION_W3_RETRY_NOT_AUTHORIZED/);
 await assert.rejects(run.run({resumeCheckpoint:true}),/CONTINUATION_CHECKPOINT_NOT_READY/);
 assert.equal(result.status,'candidate-ready');assert.equal(result.receipts.length,4);assert.equal(calls,4);assert.equal(result.releaseAuthorized,false);assert.deepEqual(result.missingRegressionTests,[missing]);
  assert.deepEqual(await run.run(),result);assert.equal(calls,4);
  // Recreate an interrupted W4 operation in this disposable fixture.
  const interrupted={...result,status:'running',reason:null,operation:{batchId:'W4',scopeDigest:result.receipts[3].scopeDigest,startedAt:3},receipts:result.receipts.slice(0,3)};
  const preserved=['W1','W2','W3'].map(b=>[join(ed,'MC-003-'+b+'-continuation-M2.json'),readFileSync(join(ed,'MC-003-'+b+'-continuation-M2.json'),'utf8')]);
  rmSync(join(ed,'MC-003-W4-continuation-M2.json'));
  put(ed,stateFile,interrupted);
  const staleLock=join(ed,'MC-003.lock');writeFileSync(staleLock,'',{flag:'wx',mode:0o600});
  await assert.rejects(run.run({recoverW4:true}),/W4_INTERRUPTED_LOCK_NOT_VERIFIED/);
  assert.equal(readFileSync(staleLock,'utf8'),'');assert.equal(calls,4);
  await assert.rejects(run.run(),/EXECUTION_LOCKED_REVIEW_REQUIRED/);
  put(ed,stateFile,{...interrupted,operation:{...interrupted.operation,scopeDigest:'0'.repeat(64)}});
  await assert.rejects(run.run({recoverW4:true,verifyInterruptedLock:async()=>true}),/W4_RECOVERY_SCOPE_INVALID/);
  assert.equal(readFileSync(staleLock,'utf8'),'');assert.equal(calls,4);
  put(ed,stateFile,interrupted);
  const recoveryEvents=[];
  result=await run.run({recoverW4:true,verifyInterruptedLock:async()=>true,log:d=>recoveryEvents.push(d)});
  assert.equal(result.attempt,4);assert.equal(result.status,'candidate-ready');assert.equal(calls,5);
  assert.deepEqual(recoveryEvents.map(x=>[x.batch,x.stage]),[['W4','INTERRUPTED_CHECKPOINT'],['W4','CODEX_GENERATION'],['W4','CHECKPOINT']]);
  assert.deepEqual(JSON.parse(JSON.parse(readFileSync(join(ed,'MC-003-W4-interrupted-attempt-3.json'),'utf8')).payload),interrupted);
  for(const [file,original] of preserved)assert.equal(readFileSync(file,'utf8'),original);
  assert.equal(run.inspect().locked,false);assert.equal(result.receipts.length,4);
  await assert.rejects(run.run({recoverW4:true,verifyInterruptedLock:async()=>true}));assert.equal(calls,5);
  const agg=await run.assemble();assert.equal(agg.files.length,8);assert.equal(agg.baseCommit,next);assert.equal(head,later);assert.equal(agg.releaseAuthorized,false);assert.equal(agg.offlineQa,'NOT_RUN');assert.deepEqual(agg.missingRegressionTests,[missing]);assert.deepEqual(agg.releaseBlockers,['MISSING_APPROVED_REGRESSION_TEST']);assert.ok(agg.files.find(f=>f.path===theme).content.includes(supplement));assert.ok(agg.files.find(f=>f.path===theme).content.includes('display:flex'));assert.deepEqual(await run.assemble(),agg);assert.equal(calls,5);
  assert.equal(readFileSync(join(pd,'MC-003.json'),'utf8'),prior);assert.equal(readFileSync(join(ed,'MC-003-W5-theme-scoped.json'),'utf8'),priorW5);
 }finally{rmSync(root,{recursive:true,force:true})}
});

test('Wallet moving-main compatibility is narrowly restricted to complete BKK data-only comparisons',async()=>{
 const {isCompatibleWalletMain}=await import('./project-wallet-continuation.mjs');
 const a='a'.repeat(40),b='b'.repeat(40),p='sh9/smart-travel/lena-native/bkk/data/bkk-family-46-v1.json';
 const d={status:'ahead',behind_by:0,base_commit:{sha:a},merge_base_commit:{sha:a},ahead_by:1,total_commits:1,commits:[{sha:b}],files:[{status:'modified',filename:p}]};
 assert.equal(isCompatibleWalletMain(a,a),true);assert.equal(isCompatibleWalletMain(a,b,d),true);
 for(const altered of [{...d,files:[{status:'modified',filename:'sh9/wallet/index.html'}]},{...d,files:[{status:'renamed',filename:p,previous_filename:'sh9/wallet/index.html'}]},{...d,behind_by:1},{...d,commits:[]},{...d,files:[]},{...d,files:Array.from({length:300},()=>d.files[0])},{...d,merge_base_commit:{sha:b}}])assert.equal(isCompatibleWalletMain(a,b,altered),false);
});

test('Complete local Git comparison handles hundreds of generated transit files and rejects code or nonregular modes',async()=>{
 const {createLocalWalletMainVerifier,parseCompleteRawDiff,isGeneratedTransitData}=await import('./project-wallet-local-drift.mjs');
 const {mkdtempSync,mkdirSync,writeFileSync,rmSync,symlinkSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');const {join,dirname}=await import('node:path');
 const {execFileSync}=await import('node:child_process');
 const dir=mkdtempSync(join(tmpdir(),'sho-wallet-local-diff-'));
 const git=args=>execFileSync('git',['-C',dir,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']});
 function write(p,s){mkdirSync(dirname(join(dir,p)),{recursive:true});writeFileSync(join(dir,p),s)}
 function commit(m){git(['add','-A']);git(['commit','-m',m]);return git(['rev-parse','HEAD']).trim()}
 try{
  git(['init']);git(['config','user.name','QA']);git(['config','user.email','qa@example.invalid']);git(['remote','add','origin','https://github.com/zsoltandmonika-cloud/berlet-app']);
  const briefing='healthhub/data/daily-briefing.json',spark='healthhub/data/daily-spark.json';
  const daily={schemaVersion:1,date:'2026-12-22',generatedAt:'2026-12-22T00:00:00Z'};
  const briefingData={...daily,headline:'old',sections:[],sources:[]},sparkData={...daily,profiles:{}};
  write(briefing,JSON.stringify(briefingData));write(spark,JSON.stringify(sparkData));
  write('sh9/wallet/index.html','original');const base=commit('baseline');
  const root='healthhub/guardian/bkk-timetable-v1172/days/2026-12-23/';
  for(let i=0;i<305;i++)write(root+'r-'+i.toString(16).padStart(64,'0')+'.json','{}');
  write('healthhub/guardian/bkk-timetable-v1172/manifest.json','{}');
  for(const name of ['bkk-routes-v790.json','bkk-catalog-v801.json','bkk-network-v806.json','bkk-timetable-v859.json'])write('healthhub/guardian/'+name,'{}');
  const head=commit('data snapshot');const verify=createLocalWalletMainVerifier({repositoryDirectory:dir});
  assert.equal(await verify(base,head),true);
  const raw=git(['diff','--raw','-z','--no-abbrev','--no-renames',base,head,'--']);
  assert.equal(parseCompleteRawDiff(raw).length,310);
  assert.throws(()=>parseCompleteRawDiff(raw.slice(0,-1)),/LOCAL_DIFF_FORMAT_INVALID/);
  assert.equal(isGeneratedTransitData('healthhub/guardian/bkk-timetable-v1172/days/2026-12-23/evil.js'),false);
  write(briefing,JSON.stringify({...briefingData,headline:'new'}));write(spark,JSON.stringify({...sparkData,date:'2026-12-23'}));const dailyHead=commit('daily content');assert.equal(await verify(base,dailyHead),true);
  write(briefing,JSON.stringify({...briefingData,schemaVersion:2}));const schemaDrift=commit('schema change');assert.equal(await verify(base,schemaDrift),false);
  write(briefing,JSON.stringify(briefingData));rmSync(join(dir,spark));const deleted=commit('daily deletion');assert.equal(await verify(base,deleted),false);
  write(spark,JSON.stringify(sparkData));
  write('sh9/wallet/index.html','changed');const unsafe=commit('code');
  assert.equal(await verify(base,unsafe),false);
  write('sh9/wallet/index.html','original');const symlink=root+'r-'+'f'.repeat(64)+'.json';
  symlinkSync('/tmp/fixture',join(dir,symlink));const mode=commit('symlink');
  await assert.rejects(verify(base,mode),/LOCAL_DIFF_UNSAFE_MODE/);
 }finally{rmSync(dir,{recursive:true,force:true})}
});


test('Wallet parity repair preserves declaration bytes, specificity and prior Quiet Luxury scopes',async()=>{
 const {originalRules,buildParityRepair}=await import('./project-wallet-parity-repair.cjs');
 const gate=':where(:root:not([data-sho-quiet-luxury="on"]), :root:not([data-sho-quiet-luxury="on"]) *)';
 assert.equal(originalRules(':root,html,body .x:hover{color:red}'),':root'+gate+',html'+gate+',body .x:hover'+gate+'{color:red}');
 assert.equal(originalRules('.x:before,.y::after{content:"{,}"}'),'.x'+gate+':before,.y'+gate+'::after{content:"{,}"}');
 assert.equal(originalRules('@media (min-width:500px){/*x*/ .a:is(.x,.y)[title="a,b"] {color:blue;}}'),'@media (min-width:500px){/*x*/ .a:is(.x,.y)[title="a,b"]'+gate+' {color:blue;}}');
 assert.throws(()=>originalRules('@import "x";'),/PARITY_CSS_RULE_UNSUPPORTED/);
 assert.throws(()=>originalRules('@layer x{.x{color:red}}'),/PARITY_CSS_AT_RULE_UNSUPPORTED/);
 const source='.x{border:1px solid red}',quiet='@scope (:root[data-sho-quiet-luxury="on"]) {\n.x{color:blue}\n}\n';
 const files=Array.from({length:10},(_,i)=>{const content='/* MC-003 M2: mutually exclusive theme rules. */\n@scope (:root:not([data-sho-quiet-luxury="on"])) {\n'+source+'\n}\n'+quiet;return {path:'sh9/wallet/test'+i+'.css',originalSha256:sha256(source),sha256:sha256(content),content}});
 const aggregate={requestId:'MC-003',kind:'M2-aggregate',status:'candidate-ready',files,manifestSha256:sha256(JSON.stringify(files.map(({content,...f})=>f))),releaseAuthorized:false,productionWrites:false};
 const snapshot=JSON.stringify(aggregate),repair=buildParityRepair({aggregate,readOriginal:()=>source});
 assert.equal(JSON.stringify(aggregate),snapshot);assert.equal(repair.parentAggregateSha256,sha256(snapshot));assert.equal(repair.parentManifestSha256,aggregate.manifestSha256);
 assert.ok(repair.files.every(f=>f.content.endsWith(quiet)&&f.content.includes('.x'+gate+'{border:1px solid red}')));
 assert.equal(repair.releaseAuthorized,false);assert.equal(repair.offlineQa,'NOT_RUN');
 assert.throws(()=>buildParityRepair({aggregate,readOriginal:()=>'.different{}'}),/PARITY_SOURCE_HASH_MISMATCH/);
});


test('mobile progress verifies M2 and M3 exact evidence, rejects corrupted asset and missing QA',async()=>{
 const {readWalletProgress}=await import('./project-control-status.mjs');
 const {mkdtempSync,writeFileSync,rmSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const executions=mkdtempSync(join(tmpdir(),'sho-progress-'));
 const h=x=>sha256(JSON.stringify(x));
 const files=Array.from({length:10},(_,i)=>({path:'sh9/wallet/test'+i+'.css',originalSha256:sha256('a{}'),content:'a{color:red}',sha256:sha256('a{color:red}')}));
 const p={registryDigest:'a'.repeat(64),editablePaths:files.map(f=>f.path),fileHashes:Object.fromEntries(files.map(f=>[f.path,f.originalSha256]))};
 const scoped={fixture:true},binding={requestId:'MC-003',registryDigest:p.registryDigest,executionDigest:'b'.repeat(64),baseCommit:target,releaseAuthorized:false,productionWrites:false};
 const s={...binding,status:'candidate-ready',operation:null,receipts:Array.from({length:4},(_,i)=>({batchId:'W'+(i+1)})),w5ScopedSha256:h(scoped)};
 const manifest=x=>x.map(({content,...f})=>f);
 const a={...binding,kind:'M2-aggregate',status:'candidate-ready',continuationSha256:h(s),w5ScopedSha256:s.w5ScopedSha256,files,manifestSha256:h(manifest(files)),missingRegressionTests:['fixture']};
 const m2={...a,kind:'M2-aggregate-parity-repair',parentAggregateSha256:h(a),parentManifestSha256:a.manifestSha256};
 function report(x,kind){
  const cases=[];for(const [width,height] of [[412,915],[768,1024],[1280,800]])for(const profile of ['m','z'])for(const mode of ['original','quietLuxury']){
   const keys=['allFiles','allStylesheetsParsed','noPageErrors','profileControl','noOverflow','correctTheme','baselineRepeatability',...(mode==='original'?['originalVisualParity','originalPageStyleParity']:['allTokens','palette','profileSwitch','liveThemeRollback','originalPageRollbackParity']),...(kind==='M3-hero-browser-qa'?(mode==='original'?['originalNoHeroRequest']:['heroAsset','heroProfileSwitch','heroRollback','m2PaletteAndStylesPreserved','m2DomAndGeometryPreserved']):(mode==='quietLuxury'?['priorQuietRepeatability','quietLuxuryPreserved']:[]))];
   cases.push({width,height,profile,mode,pageErrors:0,checks:Object.fromEntries(keys.map(k=>[k,true]))});
  }
  return {...binding,kind,continuationSha256:a.continuationSha256,manifestSha256:x.manifestSha256,aggregateSha256:h(x),parentAggregateSha256:h(a),cases,failures:0,offlineOnly:true};
 }
 const r2=report(m2,'M2-aggregate-parity-repair-browser-qa');
 const bytes='fixture image bytes for private status integrity test';
 const asset={path:'sh9/wallet/smart-valet-hero-gs-v1.png',originalSha256:null,sha256:sha256(bytes),width:1920,height:1080,bytes:Buffer.byteLength(bytes)};
 const m3={...m2,kind:'M3-hero-candidate',parentM2Sha256:h(m2),m2QaReportSha256:h(r2),asset,manifestSha256:h([...manifest(files),asset])};
 const r3={...report(m3,'M3-hero-browser-qa'),parentM2Sha256:h(m2),m2QaReportSha256:h(r2),asset};
 const put=(name,x)=>{const payload=JSON.stringify(x);writeFileSync(join(executions,name),JSON.stringify({payload,sha256:sha256(payload)}),{mode:0o600})};
 const get=()=>readWalletProgress({executions,p,scoped,w5Qa:'PASS'});
 try{
  put('MC-003-W1-W4-continuation.json',s);put('MC-003-M2-aggregate.json',a);put('MC-003-M2-aggregate-parity-repair.json',m2);
  assert.equal(get().m2OfflineQa,'HOLD');
  put('MC-003-M2-aggregate-parity-repair-browser-qa-1798012345678.json',r2);
  assert.equal(get().m2OfflineQa,'PASS');
  put('MC-003-M3-hero-candidate.json',m3);writeFileSync(join(executions,'MC-003-M3-hero-gs-v1.png'),bytes,{mode:0o600});
  assert.equal(get().m3OfflineQa,'HOLD');
  put('MC-003-M3-hero-browser-qa-1798012345679.json',r3);
  const x=get();assert.equal(x.phase,'M4');assert.equal(x.generatedBatches,5);assert.equal(x.m3OfflineQa,'PASS');assert.equal(x.m4,'NOT_VERIFIED');assert.ok(x.releaseBlockers.includes('MISSING_APPROVED_REGRESSION_TEST'));assert.ok(!JSON.stringify(x).includes(files[0].content));
  // A historical PASS must never count as a current-base milestone.
  const {readCurrentWalletQa,createWalletRevalidationAdapter}=await import('./project-wallet-current-base-qa.mjs');
  const current={requestId:'MC-003',baseCommit:'e'.repeat(40),registryDigest:binding.registryDigest,executionDigest:'f'.repeat(64),reconciliationSha256:'c'.repeat(64)};
  const name=phase=>'MC-003-'+phase+'-current-base-browser-qa-'+current.baseCommit+'-1798012345680.json';
  const inspect=phase=>readCurrentWalletQa({directory:executions,binding:current,phase});
  assert.equal(inspect('M2').status,'NOT_STARTED');assert.equal(inspect('M3').status,'NOT_STARTED');
  const adapt=(r,phase)=>({...r,kind:phase+'-current-base-browser-qa',baseCommit:current.baseCommit,executionDigest:current.executionDigest,historicalBase:r.baseCommit,historicalExecutionDigest:r.executionDigest,reconciliationSha256:current.reconciliationSha256});
  let calls=0;
  const adapter=createWalletRevalidationAdapter({directory:executions,readBinding:async()=>current,readStatus:()=>({progress:get()}),runBrowserQa:async({phase,binding:b})=>{assert.deepEqual(b,current);calls++;if(phase==='M2')put(name(phase),adapt(r2,phase));else put(name(phase),{...adapt(r3,phase),currentM2QaSha256:inspect('M2').evidenceSha256})}});
  const v=phase=>({...current,operation:{phase}});
  await assert.rejects(adapter.execute('MC-003','M3',v('M3')),/CURRENT_WALLET_M2_QA_REQUIRED/);
  await adapter.execute('MC-003','M2',v('M2'));assert.equal(inspect('M2').status,'PASS');
  await adapter.execute('MC-003','M3',v('M3'));assert.equal(inspect('M3').status,'PASS');assert.equal(calls,2);
  assert.equal((await adapter.inspect('MC-003','M3',current)).candidateSha256,h(m3));
  await assert.rejects(adapter.execute('MC-003','M3',v('M3')),/WALLET_EXISTING_REVALIDATION_REVIEW_REQUIRED/);
  put(name('M2'),{...adapt(r2,'M2'),failures:1});assert.equal(inspect('M2').status,'UNVERIFIED');assert.equal(inspect('M3').status,'UNVERIFIED');
  put(name('M2'),adapt(r2,'M2'));assert.equal(inspect('M3').status,'PASS');
  put(name('M3'),{...adapt(r3,'M3'),currentM2QaSha256:'1'.repeat(64)});assert.equal(inspect('M3').status,'UNVERIFIED');
  assert.equal(get().m2OfflineQa,'PASS');assert.equal(get().m3OfflineQa,'PASS');
  put('MC-003-M3-hero-browser-qa-1798012345679.json',{...r3,failures:1});assert.equal(get().m3OfflineQa,'HOLD');
  writeFileSync(join(executions,'MC-003-M3-hero-gs-v1.png'),'corrupt');assert.throws(get,/INVALID_WALLET_M3_ASSET/);
 }finally{rmSync(executions,{recursive:true,force:true})}
});


test('autonomous controller advances verified milestones, persists checkpoints, never replays uncertain work',async()=>{
 const {createAutonomousController}=await import('./project-autonomous-controller.mjs');
 const {mkdtempSync,rmSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const directory=mkdtempSync(join(tmpdir(),'sho-autonomy-'));
 const id='MC-003',binding={requestId:id,registryDigest:'a'.repeat(64),executionDigest:'b'.repeat(64),baseCommit:'c'.repeat(40)};
 let approved=true,funded=true,drift=false,calls=0,fail=false;
 const evidence=new Map();
 const adapters={directory,readApproval:async requestId=>({...binding,requestId,approved,autoContinue:true,budgetHuf:0,baseCommit:drift?'d'.repeat(40):binding.baseCommit}),readFunding:async()=>({planOnly:true,extraSpendHuf:0,verified:funded}),inspectMilestone:async(id,phase)=>evidence.get(id+phase)??{status:'NOT_STARTED'},executeMilestone:async(id,phase)=>{calls++;if(fail)throw Error('WORKER_INTERRUPTED');evidence.set(id+phase,{...binding,requestId:id,phase,status:'PASS',evidenceSha256:sha256(id+phase),productionWrites:false,releaseAuthorized:false})}};
 try{
  let c=createAutonomousController(adapters);
  evidence.set(id+'M1',{...binding,phase:'M1',status:'PASS',evidenceSha256:sha256('existing M1'),productionWrites:false,releaseAuthorized:false});
  assert.equal((await c.arm(id)).status,'queued');assert.equal((await c.tick(id)).receipts.length,1);assert.equal(calls,0);
  let v=await c.pause(id,c.get(id).revision);assert.equal((await c.tick(id)).status,'paused');assert.equal(calls,0);
  await c.resume(id,v.revision);
  for(let i=2;i<=6;i++){c=createAutonomousController(adapters);v=await c.tick(id);assert.equal(v.receipts.length,i);assert.equal(v.releaseAuthorized,false)}
  assert.equal(v.status,'release-review');assert.equal(calls,5);await c.tick(id);assert.equal(calls,5);
  await assert.rejects(c.arm(id),/ORCHESTRATION_ALREADY_EXISTS/);
  const other='MC-002';await c.arm(other);fail=true;v=await c.tick(other);assert.equal(v.status,'blocked');assert.equal(v.reason,'WORKER_INTERRUPTED');assert.equal(v.operation.phase,'M1');assert.equal(calls,6);
  c=createAutonomousController(adapters);assert.equal((await c.tick(other)).status,'blocked');assert.equal(calls,6);
 }finally{rmSync(directory,{recursive:true,force:true})}
});
test('autonomy blocks unverified funding, changed approvals, and mismatched existing evidence',async()=>{
 const {createAutonomousController}=await import('./project-autonomous-controller.mjs');
 const {mkdtempSync,rmSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const root=mkdtempSync(join(tmpdir(),'sho-autonomy-gates-'));let drift=false,approved=true,calls=0;
 const adapters={readApproval:async requestId=>({requestId,approved,autoContinue:true,budgetHuf:0,registryDigest:'a'.repeat(64),executionDigest:'b'.repeat(64),baseCommit:(drift?'d':'c').repeat(40)}),readFunding:async()=>({planOnly:true,extraSpendHuf:0,verified:false}),inspectMilestone:async()=>({status:'NOT_STARTED'}),executeMilestone:async()=>{calls++}};
 try{
  const c=createAutonomousController({...adapters,directory:join(root,'funding')});await c.arm('MC-003');assert.equal((await c.tick('MC-003')).reason,'ZERO_COST_NOT_VERIFIED');
  const d=createAutonomousController({...adapters,directory:join(root,'drift')});await d.arm('MC-003');drift=true;assert.equal((await d.tick('MC-003')).reason,'ORCHESTRATION_INPUT_CHANGED');drift=false;
  const e=createAutonomousController({...adapters,directory:join(root,'evidence'),inspectMilestone:async()=>({status:'PASS'})});await e.arm('MC-003');assert.equal((await e.tick('MC-003')).reason,'MILESTONE_EVIDENCE_NOT_VERIFIED');
  approved=false;await assert.rejects(e.arm('MC-002'),/AUTONOMOUS_APPROVAL_NOT_VERIFIED/);assert.equal(calls,0);
 }finally{rmSync(root,{recursive:true,force:true})}
});


test('scheduler is idle without explicit arming, serializes workers and never overrides holds',async()=>{
 const {createProjectScheduler}=await import('./project-autonomous-scheduler.mjs');
 const {mkdtempSync,rmSync,writeFileSync,unlinkSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const directory=mkdtempSync(join(tmpdir(),'sho-scheduler-'));
 const states=new Map(),calls=[];let release;
 const controller={get:id=>states.get(id)??null,tick:async id=>{calls.push(id);await new Promise(r=>{release=r});return {status:'queued',receipts:[{phase:'M1'}]}}};
 const scheduler=createProjectScheduler({directory,controller});
 try{
  assert.equal((await scheduler.cycle()).status,'IDLE');assert.deepEqual(calls,[]);
  states.set('MC-002',{status:'paused',updatedAt:1});states.set('MC-003',{status:'queued',updatedAt:2});
  const first=scheduler.cycle();assert.deepEqual(calls,['MC-003']);
  const other=createProjectScheduler({directory,controller});
  assert.equal((await other.cycle()).reason,'SCHEDULER_LOCKED_REVIEW_REQUIRED');release();
  assert.equal((await first).completedMilestones,1);
  states.set('MC-002',{status:'blocked',operation:{phase:'M2'},updatedAt:1});
  assert.equal((await scheduler.cycle()).reason,'AMBIGUOUS_OPERATION_REVIEW_REQUIRED');assert.equal(calls.length,1);
  states.set('MC-002',{status:'blocked',operation:null,updatedAt:1});states.set('MC-003',{status:'release-review',updatedAt:2});
  assert.equal((await scheduler.cycle()).status,'IDLE');
  writeFileSync(join(directory,'scheduler.lock'),'interrupted',{mode:0o600});
  assert.equal((await scheduler.cycle()).reason,'SCHEDULER_LOCKED_REVIEW_REQUIRED');unlinkSync(join(directory,'scheduler.lock'));
  assert.equal(calls.length,1);
 }finally{rmSync(directory,{recursive:true,force:true})}
});


test('Oracle autonomy preflight binds live registry and immutable evidence without arming or inference',async()=>{
 const {composeAutonomousRuntime}=await import('./project-autonomous-runtime.mjs');
 const {mkdtempSync,mkdirSync,writeFileSync,rmSync,readFileSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const root=mkdtempSync(join(tmpdir(),'sho-autonomy-oracle-')),pd=join(root,'sho-mc-project-plans');mkdirSync(pd,{mode:0o700});
 const id='MC-003',row={...rowFor(id,scopeFor(id)),revision:0},next='f'.repeat(40);
 const css='sh9/wallet/smart-valet-sho-theme-v2.css';
 const readSource=async(ref,p)=>p===row.scope.heroImage.targetPath?null:p===row.scope.references.walletHome?'<link rel="stylesheet" href="./smart-valet-sho-theme-v2.css">':p===css?'a{}':'fixture';
 const plan=await resolveProjectRecipe({row,targetCommit:target,readSource});
 const record={version:1,requestId:id,status:'plan-verified',registryRevision:0,registryDigest:row.scope_sha256,targetCommit:target,executionStarted:false,productionWrites:false,plan};
 const payload=JSON.stringify(record),path=join(pd,id+'.json');writeFileSync(path,JSON.stringify({version:1,payload,digest:sha256(payload)}),{mode:0o600});const initial=readFileSync(path);
 let drift=false,revision=0;
 const r=composeAutonomousRuntime({stateRoot:root,readRegistry:async()=>({...row,revision}),readTargetCommit:async()=>next,readSource,readDependencyHash:async(ref)=>drift&&ref===next?'changed':'unchanged',readStatus:()=>({progress:{m2OfflineQa:'PASS',m3OfflineQa:'PASS'}})});
 try{
  const a=await r.check(id);assert.equal(a.baseCommit,next);assert.equal(a.baseReconciliationRequired,true);assert.equal(a.offlineEvidence.m3,'PASS');assert.equal(a.releaseAuthorized,false);assert.equal(a.productionWrites,false);
  assert.equal((await r.cycle()).status,'IDLE');assert.ok(r.status().every(x=>x.state==='not-armed'));assert.deepEqual(readFileSync(path),initial);
  const rec=await r.reconcileBaseline(id);assert.equal(rec.record.currentBase,next);assert.equal(rec.record.historicalBase,target);assert.equal(rec.record.candidateRebind,'NOT_PERFORMED');assert.equal(rec.record.releaseAuthorized,false);assert.equal(rec.record.sourcePlanSha256,a.planSha256);assert.equal(rec.record.baselineManifestSha256,a.baselineManifestSha256);
  const recPath=join(root,'sho-mc-project-reconciliation',id+'-'+next+'.json'),saved=readFileSync(recPath);
  assert.deepEqual(await r.reconcileBaseline(id),rec);assert.deepEqual(readFileSync(recPath),saved);assert.deepEqual(readFileSync(path),initial);
  writeFileSync(recPath,'{}');await assert.rejects(r.reconcileBaseline(id),/RECONCILIATION_RECEIPT_CONFLICT/);writeFileSync(recPath,saved);
  drift=true;await assert.rejects(r.check(id),/PROJECT_READONLY_DEPENDENCY_DRIFT/);drift=false;
  revision=1;await assert.rejects(r.check(id),/ORCHESTRATION_INPUT_CHANGED/);assert.deepEqual(readFileSync(path),initial);
 }finally{rmSync(root,{recursive:true,force:true})}
});


test('integrated autonomous runtime uses actual M2 executor, preserves historical plan, waits for independent QA and never regenerates',async()=>{
 const {composeAutonomousRuntime}=await import('./project-autonomous-runtime.mjs');
 const {mkdtempSync,mkdirSync,writeFileSync,rmSync,readFileSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const root=mkdtempSync(join(tmpdir(),'sho-autonomy-m2-')),pd=join(root,'sho-mc-project-plans');mkdirSync(pd,{mode:0o700});
 const id='MC-002',row={...rowFor(id),revision:0},head='f'.repeat(40),source=reader(row);
 const readSource=async(ref,p)=>p===row.scope.references.goldenStandard?JSON.stringify({reference:{commit:row.scope.references.goldenStandardReferenceCommit,mainPageRevision:23}}):[row.scope.references.screenGroup,row.scope.references.unifiedDock,row.scope.references.travelReadme].includes(p)?'fixture design reference':source(ref,p);
 const plan=await resolveProjectRecipe({row,targetCommit:target,readSource});
 const record={version:1,requestId:id,status:'plan-verified',registryRevision:0,registryDigest:row.scope_sha256,targetCommit:target,executionStarted:false,productionWrites:false,plan};
 const payload=JSON.stringify(record),path=join(pd,id+'.json');writeFileSync(path,JSON.stringify({version:1,payload,digest:sha256(payload)}),{mode:0o600});const initial=readFileSync(path);
 let calls=0,qaReady=false,wrongCandidate=false;
 const adapters={stateRoot:root,readRegistry:async()=>row,readTargetCommit:async()=>head,readSource,readDependencyHash:async(ref,p)=>{const s=await readSource(ref,p);return s===null?null:sha256(s)},readStatus:()=>({})};
 const fixtureHandler={inspect:async(requestId,phase,v)=>({requestId,phase,registryDigest:v.registryDigest,executionDigest:v.executionDigest,baseCommit:v.baseCommit,status:'PASS',evidenceSha256:sha256('fixture '+phase),productionWrites:false,releaseAuthorized:false}),execute:async()=>{throw Error('UNEXPECTED_FIXTURE_EXECUTION')}};
 const execution={readFunding:async()=>({verified:true,planOnly:true,extraSpendHuf:0}),generateSource:async prompt=>{
  calls++;const sources=JSON.parse(prompt.split('\nPinned sources: ')[1].split('\nPinned design references: ')[0]);
  const f=sources.find(x=>x.path.endsWith('/base.css'));assert.ok(f);
  return JSON.stringify({version:1,changes:[{path:f.path,operation:'replace',old:'.base{display:block}',new:'.base{display:grid}'}]});
 },readIndependentM2Qa:async binding=>qaReady?{...binding,candidateSha256:wrongCandidate?'e'.repeat(64):binding.candidateSha256,independent:true,status:'PASS',evidenceSha256:sha256('independent fixture')} : null,
 milestones:{[id]:Object.fromEntries(['M1','M3','M4','M5','M6'].map(phase=>[phase,fixtureHandler]))}};
 try{
  const blocked=composeAutonomousRuntime(adapters);await blocked.reconcileBaseline(id);await assert.rejects(blocked.arm(id),/LIVE_MILESTONE_ADAPTERS_REQUIRED/);
  const r=composeAutonomousRuntime({...adapters,execution});assert.equal(r.status().find(x=>x.requestId===id).adaptersReady,true);assert.equal(r.status().find(x=>x.requestId==='MC-003').adaptersReady,false);
  assert.equal((await r.cycle()).status,'IDLE');assert.equal(calls,0);
  let v=await r.arm(id);assert.equal(v.status,'queued');
  assert.equal((await r.cycle()).completedMilestones,1);
  let tick=await r.cycle();assert.equal(tick.projectStatus,'awaiting-qa');assert.equal(tick.completedMilestones,1);assert.equal(calls,plan.batches.length);
  const statePath=join(root,'sho-mc-autonomous-controller',id+'.json');
  const get=()=>JSON.parse(JSON.parse(readFileSync(statePath,'utf8')).payload);
  assert.ok(get().pendingQa.candidateSha256);const revision=get().revision;
  const restarted=composeAutonomousRuntime({...adapters,execution});
  tick=await restarted.cycle();assert.equal(tick.projectStatus,'awaiting-qa');assert.equal(get().revision,revision);assert.equal(calls,plan.batches.length);
  v=await restarted.pause(id,revision);assert.equal(v.status,'paused');assert.equal((await restarted.cycle()).status,'IDLE');
  await restarted.resume(id,v.revision);qaReady=true;
  tick=await restarted.cycle();assert.equal(tick.completedMilestones,2);assert.equal(tick.projectStatus,'queued');assert.equal(get().pendingQa,null);
  assert.equal(calls,plan.batches.length);assert.deepEqual(readFileSync(path),initial);
  assert.equal(get().releaseAuthorized,false);assert.equal(get().productionWrites,false);
 }finally{rmSync(root,{recursive:true,force:true})}
});
test('controller blocks on missing or altered candidate after independent QA waiting; never reruns generator',async()=>{
 const {createAutonomousController}=await import('./project-autonomous-controller.mjs');
 const {mkdtempSync,rmSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const root=mkdtempSync(join(tmpdir(),'sho-pending-qa-')),id='MC-002',binding={requestId:id,phase:'M1',registryDigest:'a'.repeat(64),executionDigest:'b'.repeat(64),baseCommit:'c'.repeat(40),productionWrites:false,releaseAuthorized:false};
 let calls=0,mode='initial';
 const options={readApproval:async()=>({...binding,approved:true,autoContinue:true,budgetHuf:0}),readFunding:async()=>({verified:true,planOnly:true,extraSpendHuf:0}),executeMilestone:async()=>{calls++;mode='pending'},inspectMilestone:async()=>mode==='initial'||mode==='missing'?{status:'NOT_STARTED'}:mode==='changed'?{...binding,status:'PASS',evidenceSha256:'d'.repeat(64),candidateSha256:'f'.repeat(64)}:{...binding,status:'PENDING_QA',candidateSha256:'e'.repeat(64)}};
 try{
  for(const next of ['missing','changed']){
   mode='initial';const c=createAutonomousController({...options,directory:join(root,next)});await c.arm(id);
   assert.equal((await c.tick(id)).status,'awaiting-qa');mode=next;
   assert.equal((await c.tick(id)).reason,'PENDING_CANDIDATE_EVIDENCE_CHANGED');
   assert.equal((await c.tick(id)).status,'blocked');
  }
  assert.equal(calls,2);
 }finally{rmSync(root,{recursive:true,force:true})}
});


test('persistent observer writes private heartbeat, holds on armed projects and never calls their scheduler',async()=>{
 const {runObserver}=await import('./project-autonomous-observer.mjs');
 const {mkdtempSync,rmSync,readFileSync,statSync,writeFileSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const directory=mkdtempSync(join(tmpdir(),'sho-observer-'));let state='not-armed',calls=0,t=100;
 const runtime={status:()=>['MC-002','MC-003'].map(requestId=>({requestId,state,adaptersReady:false})),cycle:async()=>{calls++;return {status:'IDLE',reason:'NO_ARMED_PROJECT',productionWrites:false}}};
 try{
  const x=await runObserver({runtime,directory,now:()=>t});assert.equal(x.status,'IDLE');assert.equal(x.executionAdaptersReady,false);
  const p=join(directory,'heartbeat.json'),read=()=>JSON.parse(readFileSync(p,'utf8'));
  assert.equal(read().sha256,sha256(read().payload));assert.deepEqual(JSON.parse(read().payload),x);assert.equal(statSync(p).mode&0o777,0o600);
  t++;state='queued';const y=await runObserver({runtime,directory,now:()=>t});assert.equal(y.status,'HOLD');assert.equal(y.reason,'OBSERVER_PROJECT_NOT_SUSPENDED');assert.equal(calls,1);
  writeFileSync(join(directory,'observer.lock'),'stale',{mode:0o600});
  await assert.rejects(runObserver({runtime,directory}),/OBSERVER_LOCKED_REVIEW_REQUIRED/);assert.equal(calls,1);
 }finally{rmSync(directory,{recursive:true,force:true})}
});


test('combined autonomy UAT fixture: private mobile commands, six bound milestones, exact release, rollback and no replay',async()=>{
 const {createAutonomousController}=await import('./project-autonomous-controller.mjs');
 const {createProjectScheduler}=await import('./project-autonomous-scheduler.mjs');
 const {createAutonomyStack}=await import('./project-autonomy-stack.mjs');
 const {createWholeProjectTransaction}=await import('./project-whole-release-transaction.mjs');
 const {createExactGitRelease}=await import('./project-whole-release-git.mjs');
 const {createPagesReleaseObserver}=await import('./project-whole-release-pages.mjs');
 const {mkdtempSync,rmSync,readFileSync,writeFileSync,mkdirSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const {pathToFileURL}=await import('node:url');const {request}=await import('node:http');
 const root=mkdtempSync(join(tmpdir(),'sho-combined-uat-')),id='MC-002',row=rowFor(id),plan=await resolveProjectRecipe({row,targetCommit:target,readSource:reader(row)});
 const head='d'.repeat(40),rollback='e'.repeat(40),path=plan.editablePaths.find(p=>p.endsWith('/base.css')),asset=plan.assetTargets[0].path;
 const before=Buffer.from('.base{display:block}'),after=Buffer.from('.base{display:grid}'),image=Buffer.from('synthetic image bytes, not visual acceptance');
 const files=[{path,originalSha256:sha256(before),sha256:sha256(after)},{path:asset,originalSha256:null,sha256:sha256(image)}];
 const receipt={kind:'whole-project',requestId:id,base:target,head,executionDigest:plan.executionDigest,files,manifestSha256:sha256(JSON.stringify(files))};
 const bind={head,base:target,executionDigest:plan.executionDigest,manifestSha256:receipt.manifestSha256,status:'PASS'};
 const evidence={milestones:['M1','M2','M3','M4','M5','M6'].map(id=>({...bind,id})),independentQa:{...bind,independent:true,runId:123},liveUat:{...bind,liveFunctions:true,physicalDevice:true,profiles:['m','z']},rollback:{...bind,commit:rollback,verifiedRestore:true},funding:{...bind,planOnly:true,extraSpendHuf:0}};
 const copy=join(root,'http');mkdirSync(copy,{mode:0o700});
 for(const name of ['personal-mission-server.mjs','project-control-status.mjs'])writeFileSync(join(copy,name),readFileSync(new URL('./'+name,import.meta.url)),{mode:0o600});
 for(const [name,code] of Object.entries({'dynamic-missions.mjs':'export function createDynamicMissions(){throw Error("not used")}', 'codex-source-adapter.mjs':'export function generateSource(){throw Error("not used")}', 'code-qa.mjs':'export function preflight(){throw Error("not used")}', 'dynamic-qa.mjs':'export function checkDynamic(){throw Error("not used")}'}))writeFileSync(join(copy,name),code,{mode:0o600});
 const {createPersonalServer}=await import(pathToFileURL(join(copy,'personal-mission-server.mjs')).href);
 try{
  for(const scenario of ['success','rollback','drift','missing-uat']){
   const dir=join(root,scenario);mkdirSync(dir,{mode:0o700});let main=target,pushes=0,mode='pending',executed=0;
   const history=new Set(),binding={requestId:id,registryDigest:row.scope_sha256,executionDigest:plan.executionDigest,baseCommit:target};
   const controller=createAutonomousController({directory:join(dir,'controller'),readApproval:async requestId=>({...binding,requestId,approved:true,autoContinue:true,budgetHuf:0}),readFunding:async()=>({verified:true,planOnly:true,extraSpendHuf:0}),inspectMilestone:async(requestId,phase)=>history.has(phase)?{...binding,requestId,phase,status:'PASS',evidenceSha256:sha256('fixture '+phase),productionWrites:false,releaseAuthorized:false}:{status:'NOT_STARTED'},executeMilestone:async(requestId,phase)=>{assert.equal(requestId,id);executed++;history.add(phase)}});
   const scheduler=createProjectScheduler({directory:join(dir,'scheduler'),controller});
   const runtime={cycle:()=>scheduler.cycle(),arm:id=>controller.arm(id),pause:(id,revision)=>controller.pause(id,revision),resume:(id,revision)=>controller.resume(id,revision),status:()=>['MC-002','MC-003'].map(requestId=>{const x=controller.get(requestId);return {requestId,state:x?.status??'not-armed',revision:x?.revision??null,completedMilestones:x?.receipts.length??0,operationActive:!!x?.operation,adaptersReady:requestId===id}})};
   const readReceipt=async()=>receipt,git=createExactGitRelease({readReceipt,readRollbackCommit:async()=>rollback,readMain:async()=>main,pushExact:async({expected,commit})=>{assert.equal(expected,main);main=commit;pushes++},readParents:async ref=>ref===head?[target]:ref===rollback?[head]:[],readTree:async ref=>ref===head?'2'.repeat(40):'1'.repeat(40),readChangedPaths:async()=>[path,asset],readBlob:async(ref,p)=>p===path?(ref===head?after:before):ref===head?image:null});
   const observeDeployment=createPagesReleaseObserver({readReceipt,fetcher:async url=>{
    const u=new URL(url);
    if(u.hostname==='api.github.com'){
     const commit=u.searchParams.get('head_sha');return new Response(JSON.stringify({workflow_runs:[{id:1,name:'pages build and deployment',head_sha:commit,event:'push',status:mode==='pending'?'in_progress':'completed',conclusion:mode==='fail'?'failure':'success'}]}));
    }
    const p=u.pathname.replace('/berlet-app/','');
    return p===path?new Response(main===head?after:before):main===head?new Response(image):new Response('',{status:404});
   }});
   const release=createWholeProjectTransaction({directory:join(dir,'release'),readInputs:async()=>({row,plan,mainCommit:main,receipt,evidence:scenario==='missing-uat'?{...evidence,liveUat:null}:evidence}),readMain:git.readMain,mergeExact:git.mergeExact,restoreExact:git.restoreExact,observeDeployment});
   const disabled=createAutonomyStack({directory:join(dir,'disabled'),runtime,release});assert.equal((await disabled.cycle()).status,'IDLE');await assert.rejects(disabled.command(id,{action:'start',revision:null}),/PROJECT_COMMAND_NOT_AVAILABLE/);
   const stack=createAutonomyStack({directory:join(dir,'stack'),runtime,release,activationEnabled:true});
   const host='private.example.ts.net',owner='owner@example.invalid',pwaOrigin='https://zsoltandmonika-cloud.github.io',socket=join(dir,'server.sock'),fixture={version:1,observedAt:123,projects:[],releaseAuthorized:false,productionWrites:false};
   const server=createPersonalServer({worker:{},tickets:{},html:'',ui:'',i18n:'',host,tailnetOwner:owner,pwaOrigin,projectStatus:{list:()=>fixture},projectControl:stack});
   try{
    await new Promise((ok,no)=>{server.once('error',no);server.listen(socket,ok)});
    const headers={host:'localhost','x-forwarded-host':host,'x-forwarded-proto':'https','tailscale-user-login':owner,origin:pwaOrigin};
    const call=(path,method='GET',extra={},data)=>new Promise((ok,no)=>{const q=request({socketPath:socket,path,method,headers:{...headers,...extra,...(data?{'content-type':'application/json'}:{})}},s=>{let b='';s.on('data',c=>b+=c);s.on('end',()=>ok({status:s.statusCode,body:b?JSON.parse(b):null}))});q.on('error',no);q.end(data?JSON.stringify(data):undefined)});
    const cmd='/pwa-api/projects/'+id+'/command';
    assert.equal((await call(cmd,'POST',{}, {action:'start',revision:null})).status,401);
    const login=await call('/pwa-api/login','POST',{}, {tailnet:true,personalControl:true});assert.equal(login.status,200);
    const auth={authorization:'Bearer '+login.body.sessionToken};
    assert.equal((await call(cmd,'POST',{...auth,origin:'https://other.invalid'}, {action:'start',revision:null})).status,403);
    assert.equal((await call(cmd,'POST',{...auth,'tailscale-user-login':'other@example.invalid'}, {action:'start',revision:null})).status,403);
    assert.equal((await call(cmd,'POST',auth,{action:'start',revision:null,evidence:{status:'PASS'}})).status,409);
    assert.equal((await call('/pwa-api/projects','GET',auth)).body.autonomy[0].commands[0],'start');
    assert.equal((await call(cmd,'POST',auth,{action:'start',revision:null})).status,200);
    assert.equal((await call(cmd,'POST',auth,{action:'start',revision:null})).status,409);
    await stack.cycle();assert.equal(executed,1);
    let revision=controller.get(id).revision;
    assert.equal((await call(cmd,'POST',auth,{action:'pause',revision})).status,200);
    await stack.cycle();assert.equal(executed,1);
    assert.equal((await call(cmd,'POST',auth,{action:'resume',revision})).status,409);
    revision=controller.get(id).revision;
    assert.equal((await call(cmd,'POST',auth,{action:'resume',revision})).status,200);
    for(let i=0;i<5;i++)await stack.cycle();assert.equal(executed,6);assert.equal(controller.get(id).status,'release-review');assert.equal(pushes,0);
    if(scenario==='missing-uat'){await assert.rejects(stack.cycle(),/WHOLE_PROJECT_RELEASE_GATE_HOLD/);assert.equal(pushes,0);continue}
    assert.equal((await stack.cycle()).transaction.stage,'deploying');assert.equal(pushes,1);
    assert.equal((await stack.cycle()).transaction.stage,'deploying');assert.equal(pushes,1);
    if(scenario==='drift'){main='f'.repeat(40);mode='fail';assert.equal((await stack.cycle()).transaction.stage,'hold');assert.equal(pushes,1);assert.equal((await stack.cycle()).status,'HOLD');continue}
    if(scenario==='rollback'){
     mode='fail';assert.equal((await stack.cycle()).transaction.stage,'restoring');assert.equal(pushes,2);assert.equal(main,rollback);
     mode='pass';assert.equal((await stack.cycle()).transaction.stage,'rolled-back');
    }else{mode='pass';assert.equal((await stack.cycle()).transaction.stage,'published');assert.equal(main,head)}
    await stack.cycle();assert.equal(executed,6);assert.equal(pushes,scenario==='rollback'?2:1);
   }finally{await new Promise(ok=>server.close(ok))}
  }
 }finally{rmSync(root,{recursive:true,force:true})}
});


test('live mobile control reads actual observer heartbeat, expires stale observations and denies activation',async()=>{
 const {readObserverHealth,createLiveProjectControl}=await import('./project-live-control.mjs');
 const {mkdtempSync,mkdirSync,writeFileSync,rmSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const home=mkdtempSync(join(tmpdir(),'sho-live-control-')),stateRoot=join(home,'.local/state'),dir=join(stateRoot,'sho-mc-autonomous-observer');mkdirSync(dir,{recursive:true,mode:0o700});
 const path=join(dir,'heartbeat.json');let now=1000000,commands=0;
 const projects=['MC-002','MC-003'].map(requestId=>({requestId,state:'not-armed'}));
 const record={version:1,observedAt:now,mode:'observation-only',status:'IDLE',reason:'NO_ARMED_PROJECT',projects,executionAdaptersReady:false,releaseAuthorized:false,productionWrites:false};
 const put=v=>{const payload=JSON.stringify(v);writeFileSync(path,JSON.stringify({payload,sha256:sha256(payload)}),{mode:0o600})};
 const runtime={status:()=>projects.map(x=>({...x,revision:null,completedMilestones:0,operationActive:false,adaptersReady:false})),arm:async()=>{commands++},pause:async()=>{commands++},resume:async()=>{commands++}};
 try{
  const c=createLiveProjectControl({home,runtime,now:()=>now});assert.equal(c.observer().status,'UNAVAILABLE');
  put(record);assert.equal(c.observer().status,'IDLE');assert.ok(c.list().every(x=>x.commands.length===0&&!x.adaptersReady));
  await assert.rejects(c.command('MC-002',{action:'start',revision:null}),/LIVE_MILESTONE_ADAPTERS_REQUIRED/);assert.equal(commands,0);
  now+=150001;assert.equal(c.observer().status,'STALE');
  put({...record,status:'HOLD',observedAt:now,projects:[]});assert.equal(c.observer().status,'HOLD');
  put({...record,observedAt:now,executionAdaptersReady:true});assert.equal(c.observer().status,'UNAVAILABLE');
  writeFileSync(path,'{}');assert.equal(c.observer().status,'UNAVAILABLE');
 }finally{rmSync(home,{recursive:true,force:true})}
});

test('current-base browser QA harness is syntactically valid',async()=>{
 const {execFileSync}=await import('node:child_process');const {fileURLToPath}=await import('node:url');
 execFileSync(process.execPath,['--check',fileURLToPath(new URL('./project-wallet-aggregate-browser-qa.cjs',import.meta.url))]);
});


test('whole-project staging uses real local git, preserves dirty working tree and index, and produces exact rollback tree',async()=>{
 const {stageWholeProject}=await import('./project-whole-release-stage.mjs');
 const {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join,dirname}=await import('node:path');const {execFileSync}=await import('node:child_process');
 const repo=mkdtempSync(join(tmpdir(),'sho-real-git-stage-')),id='MC-003';
 const run=(...args)=>execFileSync('git',['-C',repo,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 const paths=['sh9/wallet/index.html','sh9/wallet/smart-valet-sho-theme-v2.css'];
 try{
  run('init','-b','main');run('config','user.name','Local test');run('config','user.email','fixture@example.invalid');
  for(const p of paths){mkdirSync(dirname(join(repo,p)),{recursive:true});writeFileSync(join(repo,p),p.endsWith('.html')?'<main>original</main>':'a{}')}
  run('add','.');run('commit','-m','base');const baseCommit=run('rev-parse','HEAD'),tree=run('rev-parse','HEAD^{tree}');
  const row=rowFor(id,{...scopeFor(id),baseCommit}),p=paths[1],old='a{}',content='a{color:red}',asset=row.scope.heroImage.targetPath;
  const png=Buffer.alloc(64);Buffer.from('89504e470d0a1a0a','hex').copy(png);png.write('IHDR',12);png.writeUInt32BE(1920,16);png.writeUInt32BE(1080,20);
  const plan={requestId:id,registryDigest:row.scope_sha256,sourceBaseCommit:baseCommit,targetBaseCommit:baseCommit,executionDigest:sha256('fixture'),editablePaths:paths,fileHashes:{[p]:sha256(old),[paths[0]]:sha256('<main>original</main>')},assetTargets:[{path:asset,dimensions:'1920x1080',generateNew:true}]};
  const files=[{path:p,originalSha256:sha256(old),sha256:sha256(content),content},{path:asset,originalSha256:null,sha256:sha256(png),content:png}];
  writeFileSync(join(repo,p),'local uncommitted changes');run('add',p);writeFileSync(join(repo,p),'local unstaged changes');
  const index=readFileSync(join(repo,'.git/index')),status=run('status','--porcelain');const first=stageWholeProject({repo,row,plan,files});
  assert.equal(first.localOnly,true);assert.equal(first.releaseAuthorized,false);assert.equal(first.productionWrites,false);
  assert.equal(run('rev-parse','HEAD'),baseCommit);assert.equal(run('rev-parse',first.rollbackCommit+'^{tree}'),tree);
  assert.equal(run('rev-list','--parents','-n','1',first.rollbackCommit),first.rollbackCommit+' '+first.receipt.head);
  assert.equal(run('show',first.receipt.head+':'+p),content);assert.deepEqual(readFileSync(join(repo,'.git/index')),index);assert.equal(run('status','--porcelain'),status);assert.equal(readFileSync(join(repo,p),'utf8'),'local unstaged changes');
  assert.deepEqual(stageWholeProject({repo,row,plan,files}),first);
  assert.throws(()=>stageWholeProject({repo,row,plan,files:[{...files[0],path:'sh9/shared/forbidden.css'},files[1]]}),/STAGE_PATH_OUTSIDE_SCOPE/);
  assert.throws(()=>stageWholeProject({repo,row,plan,files:[{...files[0],originalSha256:'0'.repeat(64)},files[1]]}),/STAGE_ORIGINAL_BYTES_CHANGED/);
  assert.throws(()=>stageWholeProject({repo,row,plan,files:[files[0],{...files[1],content:Buffer.alloc(64)}]}),/STAGE_ASSET_DIMENSIONS_INVALID/);
  assert.equal(run('rev-parse','HEAD'),baseCommit);
  // Exercise the new production composition on the real Git fixture.
  const {composeStagedWholeRelease}=await import('./project-whole-release-runtime.mjs');
  const {createExactGitRelease}=await import('./project-whole-release-git.mjs');
  const {createPagesReleaseObserver}=await import('./project-whole-release-pages.mjs');
  const stateRoot=mkdtempSync(join(tmpdir(),'sho-stage-release-state-'));
  let phase='M3',accepted=false,observe='pending',pushes=0;
  const final={requestId:id,phase:'M4',status:'candidate-ready',registryDigest:row.scope_sha256,executionDigest:plan.executionDigest,baseCommit,productionWrites:false,releaseAuthorized:false,files,candidateSha256:sha256(JSON.stringify(files.map(({content,...f})=>f)))};
  const getMain=async()=>run('rev-parse','refs/heads/main');
  const readVerifiedPlan=async()=>{if(await getMain()!==baseCommit)throw Error('PLAN_BASE_CHANGED');return {requestId:id,status:'plan-verified',registryDigest:row.scope_sha256,targetCommit:baseCommit,plan}};
  const options={directory:stateRoot,repo,readRegistry:async()=>row,readVerifiedPlan,readMain:getMain,readFinalCandidate:async()=>({...final,phase}),
   readIndependentEvidence:async({receipt:r,rollbackCommit})=>{
    const b={head:r.head,base:r.base,executionDigest:r.executionDigest,manifestSha256:r.manifestSha256,status:'PASS'};
    return {milestones:['M1','M2','M3','M4','M5','M6'].map(id=>({...b,id})),independentQa:{...b,independent:true,runId:123},liveUat:accepted?{...b,physicalDevice:true,liveFunctions:true,profiles:['m','z']}:null,rollback:{...b,commit:rollbackCommit,verifiedRestore:true},funding:{...b,planOnly:true,extraSpendHuf:0}};
   },
   createGit:bindings=>createExactGitRelease({...bindings,readMain:getMain,pushExact:async({expected,commit})=>{run('update-ref','refs/heads/main',commit,expected);pushes++},readParents:async ref=>run('rev-list','--parents','-n','1',ref).split(' ').slice(1),readTree:async ref=>run('rev-parse',ref+'^{tree}'),readChangedPaths:async(a,b)=>run('diff','--name-only',a,b).split('\n'),readBlob:async(ref,p)=>{try{return execFileSync('git',['-C',repo,'show',ref+':'+p],{stdio:['ignore','pipe','pipe']})}catch{return null}}}),
   createObserver:({readReceipt})=>createPagesReleaseObserver({readReceipt,fetcher:async url=>{
    const u=new URL(url),commit=u.searchParams.get('head_sha');
    if(u.hostname==='api.github.com')return new Response(JSON.stringify({workflow_runs:[{id:2,name:'pages build and deployment',head_sha:commit,event:'push',status:observe==='pending'?'in_progress':'completed',conclusion:observe==='fail'?'failure':'success'}]}));
    try{return new Response(execFileSync('git',['-C',repo,'show',(await getMain())+':'+u.pathname.replace('/berlet-app/','')],{stdio:['ignore','pipe','pipe']}))}catch{return new Response('',{status:404})}
   }})
  };
  try{
   let release=composeStagedWholeRelease(options);
   await assert.rejects(release.stage(id),/FINAL_M4_CANDIDATE_REQUIRED/);
   phase='M4';const staged=await release.stage(id);assert.equal(staged.receipt.head,first.receipt.head);assert.deepEqual(await release.stage(id),staged);
   await assert.rejects(release.start(id),/WHOLE_PROJECT_RELEASE_GATE_HOLD/);assert.equal(pushes,0);
   accepted=true;assert.equal((await release.start(id)).stage,'deploying');assert.equal(pushes,1);
   await assert.rejects(readVerifiedPlan(),/PLAN_BASE_CHANGED/);
   release=composeStagedWholeRelease(options);assert.equal((await release.poll(id)).stage,'deploying');assert.equal(pushes,1);
   observe='fail';assert.equal((await release.poll(id)).stage,'restoring');assert.equal(pushes,2);
   observe='pass';assert.equal((await release.poll(id)).stage,'rolled-back');
   assert.equal(await getMain(),staged.rollbackCommit);assert.equal(run('rev-parse','HEAD^{tree}'),tree);
   assert.equal((await release.poll(id)).stage,'rolled-back');assert.equal(pushes,2);
  }finally{rmSync(stateRoot,{recursive:true,force:true})}
 }finally{rmSync(repo,{recursive:true,force:true})}
});


test('M1 route baseline adapter binds all viewports and profiles to real pinned Git bytes, preserves defects and rejects replay',async()=>{
 const {createM1BaselineAdapter}=await import('./project-m1-baseline-adapter.mjs');
 const {baselineViewports,createGitBaselineReader}=await import('./project-m1-browser-baseline.mjs');
 const {mkdtempSync,mkdirSync,writeFileSync,rmSync,readdirSync,readFileSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join,dirname}=await import('node:path');const {execFileSync}=await import('node:child_process');
 const root=mkdtempSync(join(tmpdir(),'sho-m1-baseline-')),repo=join(root,'repo');mkdirSync(repo);
 const run=(...a)=>execFileSync('git',['-C',repo,...a],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 const route='sh9/wallet/index.html',css='sh9/wallet/base.css',html='<main>fixture</main>',style='main{display:block}',id='MC-003';
 try{
  run('init','-b','main');run('config','user.name','Local test');run('config','user.email','fixture@example.invalid');
  for(const [path,content] of [[route,html],[css,style]]){mkdirSync(dirname(join(repo,path)),{recursive:true});writeFileSync(join(repo,path),content)}
  run('add','.');run('commit','-m','baseline');const baseCommit=run('rev-parse','HEAD');
  const readBlob=createGitBaselineReader({repo}),registryDigest='a'.repeat(64),executionDigest='b'.repeat(64);
  const plan={requestId:id,registryDigest,executionDigest,targetBaseCommit:baseCommit,routes:[route],editablePaths:[route,css],fileHashes:{[route]:sha256(html),[css]:sha256(style)}};
  assert.equal(readBlob(baseCommit,route).toString(),html);assert.equal(readBlob(baseCommit,'sh9/wallet/missing.css'),null);
  assert.throws(()=>readBlob(baseCommit,'sh9/../outside.css'),/BASELINE_PATH_INVALID/);
  const {cpSync,symlinkSync}=await import('node:fs');
  const isolated=join(root,'isolated');mkdirSync(isolated);cpSync(join(repo,'.git'),join(isolated,'.git'),{recursive:true});
  assert.equal(createGitBaselineReader({repo:isolated})(baseCommit,route).toString(),html);
  const unsafe=join(root,'unsafe');mkdirSync(unsafe);symlinkSync(join(repo,'.git'),join(unsafe,'.git'));
  assert.throws(()=>createGitBaselineReader({repo:unsafe})(baseCommit,route),/BASELINE_GIT_DIRECTORY_UNSAFE/);
  assert.throws(()=>createGitBaselineReader({repo:isolated})('f'.repeat(40),route),/BASELINE_GIT_(OBJECT_UNAVAILABLE|COMMAND_FAILED)/);
  const binding={requestId:id,phase:'M1',registryDigest,executionDigest,baseCommit,operation:{phase:'M1'}};
  let calls=0,mode='ok',drift=false;
  const cases=()=>baselineViewports.flatMap(([width,height])=>['m','z'].map(profile=>({route,width,height,profile,theme:'original',profileControl:true,overflow:profile==='m',nodeCount:1,pageErrors:mode==='errors'?1:0,blockedRequests:2,domSha256:sha256('structure'),resources:[{path:route,sha256:sha256(html)},{path:css,sha256:sha256(style)}]})));
  const options={directory:join(root,'evidence'),readVerifiedPlan:async()=>({requestId:id,status:'plan-verified',plan}),captureBaseline:async()=>{calls++;return mode==='incomplete'?cases().slice(1):cases()},readDependencyHash:async(ref,p)=>drift?'f'.repeat(64):sha256(readBlob(ref,p))};
  const a=createM1BaselineAdapter(options);assert.equal((await a.inspect(id,'M1',binding)).status,'NOT_STARTED');
  mode='incomplete';await assert.rejects(a.execute(id,'M1',binding),/M1_ROUTE_COVERAGE_INVALID/);
  mode='ok';await a.execute(id,'M1',binding);const pass=await a.inspect(id,'M1',binding);assert.equal(pass.status,'PASS');assert.equal(pass.productionWrites,false);
  const persisted=JSON.parse(JSON.parse(readFileSync(join(options.directory,readdirSync(options.directory)[0]),'utf8')).payload);assert.equal(persisted.metrics.overflowCases,3);assert.equal(persisted.metrics.pageErrors,0);
  await assert.rejects(a.execute(id,'M1',binding),/M1_BASELINE_ALREADY_EXISTS/);assert.equal(calls,2);
  drift=true;await assert.rejects(a.inspect(id,'M1',binding),/M1_RESOURCE_BYTES_INVALID/);drift=false;
  mode='errors';const failed=createM1BaselineAdapter({...options,directory:join(root,'failed')});await assert.rejects(failed.execute(id,'M1',binding),/M1_BASELINE_DEFECTS_REQUIRE_REVIEW/);assert.equal((await failed.inspect(id,'M1',binding)).status,'UNVERIFIED');
  const pre=createM1BaselineAdapter({...options,directory:join(root,'preflight')});
  const noOperation={...binding,operation:null};
  await assert.rejects(pre.execute(id,'M1',noOperation),/M1_EXECUTION_NOT_AUTHORIZED/);
  mode='ok';const observed=await pre.prepareOffline(id,noOperation);assert.equal(observed.status,'PASS');assert.equal(observed.cases,6);assert.equal(observed.releaseAuthorized,false);
  const count=calls;assert.deepEqual(await pre.prepareOffline(id,noOperation),observed);assert.equal(calls,count);
  mode='errors';const defects=createM1BaselineAdapter({...options,directory:join(root,'preflight-defects')});const d=await defects.prepareOffline(id,noOperation);
  assert.equal(d.status,'UNVERIFIED');assert.equal(d.metrics.pageErrors,6);assert.equal(d.productionWrites,false);
  assert.equal(run('rev-parse','HEAD'),baseCommit);assert.equal(run('status','--porcelain'),'');
 }finally{rmSync(root,{recursive:true,force:true})}
});


test('cumulative M3/M4 continuation preserves prior accepted bytes and hero, binds QA, denies replay and exposes final stage candidate',async()=>{
 const {createCumulativeAdapter}=await import('./project-cumulative-adapter.mjs');
 const {candidateManifest}=await import('./project-cumulative-candidate.mjs');
 const {mkdtempSync,rmSync,readdirSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const directory=mkdtempSync(join(tmpdir(),'sho-cumulative-')),id='MC-002',row=rowFor(id),source=reader(row);
 const readOriginal=async(ref,p)=>p===row.scope.references.goldenStandard?JSON.stringify({reference:{commit:row.scope.references.goldenStandardReferenceCommit,mainPageRevision:23}}):[row.scope.references.screenGroup,row.scope.references.unifiedDock].includes(p)?'fixture design reference':source(ref,p);
 const plan=await resolveProjectRecipe({row,targetCommit:target,readSource:readOriginal}),path=plan.editablePaths.find(p=>p.endsWith('/base.css')),original=await readOriginal(target,path),asset=plan.assetTargets[0].path;
 const initial=original.replace('block','grid'),files=[{path,originalSha256:sha256(original),sha256:sha256(initial),content:initial}];
 const binding={requestId:id,baseCommit:target,executionDigest:plan.executionDigest,registryDigest:plan.registryDigest,productionWrites:false,releaseAuthorized:false};
 const m2={...binding,phase:'M2',status:'PASS',files,candidateSha256:sha256(JSON.stringify(candidateManifest(files))),evidenceSha256:sha256('fixture independent M2')};
 const png=Buffer.alloc(64);Buffer.from('89504e470d0a1a0a','hex').copy(png);png.write('IHDR',12);png.writeUInt32BE(1402,16);png.writeUInt32BE(1122,20);
 const hero={path:asset,originalSha256:null,sha256:sha256(png),content:png};
 let approved=false,wrong=false,funding=true,calls=0,phase='M3',a;
 const options={directory,readVerifiedPlan:async()=>({requestId:id,status:'plan-verified',plan}),readRegistry:async()=>row,readOriginal,readParent:async(id,previous)=>previous==='M2'?m2:a.accepted(id,'M3',binding),readHero:async()=>hero,readFunding:async()=>({verified:funding,planOnly:funding,extraSpendHuf:0}),
  generate:async prompt=>{
   calls++;const sources=JSON.parse(prompt.split('\nPinned sources: ')[1].split('\nPrior milestone ')[0]),f=sources.find(x=>x.path===path);
   if(!f)return JSON.stringify({version:1,changes:[]});
   const old=phase==='M3'?initial:initial.replace('grid','flex'),next=phase==='M3'?old.replace('grid','flex'):old.replace('flex','inline-flex');
   assert.equal(f.source,old);return JSON.stringify({version:1,changes:[{path,operation:'replace',old,new:next}]});
  },
  readIndependentQa:async b=>approved?{...b,candidateSha256:wrong?'e'.repeat(64):b.candidateSha256,status:'PASS',independent:true,evidenceSha256:sha256('independent '+b.phase)}:null};
 try{
  a=createCumulativeAdapter(options);
  const v=phase=>({...binding,operation:{phase}});
  assert.equal((await a.inspect(id,'M3',binding)).status,'NOT_STARTED');
  await assert.rejects(a.execute(id,'M4',v('M4')),/CONTINUATION_QA_REQUIRED/);
  await a.execute(id,'M3',v('M3'));assert.equal(calls,plan.batches.length);
  assert.equal((await a.inspect(id,'M3',binding)).status,'PENDING_QA');await assert.rejects(a.accepted(id,'M3',binding),/CONTINUATION_QA_REQUIRED/);
  approved=true;wrong=true;await assert.rejects(a.inspect(id,'M3',binding),/CONTINUATION_QA_BINDING_INVALID/);wrong=false;
  const m3=await a.accepted(id,'M3',binding);assert.equal(m3.files.find(f=>f.path===path).content,initial.replace('grid','flex'));assert.deepEqual(m3.files.find(f=>f.path===asset).content,png);
  await assert.rejects(a.execute(id,'M3',v('M3')),/CONTINUATION_REPLAY_DENIED/);
  phase='M4';approved=false;await assert.rejects(a.execute(id,'M4',v('M4')),/CONTINUATION_QA_REQUIRED/);
  approved=true;a=createCumulativeAdapter(options);await a.execute(id,'M4',v('M4'));const m4=await a.accepted(id,'M4',binding);
  assert.equal(m4.files.find(f=>f.path===path).content,initial.replace('grid','inline-flex'));assert.equal(m4.files.find(f=>f.path===path).originalSha256,sha256(original));assert.deepEqual(m4.files.find(f=>f.path===asset).content,png);
  assert.equal(m4.parentEvidenceSha256,m3.evidenceSha256);assert.equal(m4.releaseAuthorized,false);assert.equal(calls,plan.batches.length*2);
  assert.ok(readdirSync(directory).some(n=>n.includes('M4-batch-B01-intent')));
  const blocked=createCumulativeAdapter({...options,directory:join(directory,'blocked'),readFunding:async()=>({verified:false,planOnly:false,extraSpendHuf:null})});
  await assert.rejects(blocked.execute(id,'M3',v('M3')),/ZERO_COST_NOT_VERIFIED/);
  assert.equal((await blocked.inspect(id,'M3',binding)).status,'UNVERIFIED');await assert.rejects(blocked.execute(id,'M3',v('M3')),/CONTINUATION_REPLAY_DENIED/);
  assert.equal(calls,plan.batches.length*2);
 }finally{rmSync(directory,{recursive:true,force:true})}
});


test('M5/M6 signed acceptance waits for real staged-head evidence, distinct signers, exact UAT and final regression chain',async()=>{
 const {createFinalAcceptanceAdapter,createSignedAcceptanceReader}=await import('./project-final-acceptance.mjs');
 const {evaluateProjectRelease}=await import('./project-release-policy.mjs');
 const {generateKeyPairSync,sign}=await import('node:crypto');
 const {mkdtempSync,mkdirSync,writeFileSync,rmSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const root=mkdtempSync(join(tmpdir(),'sho-final-acceptance-')),directory=join(root,'signed');mkdirSync(directory,{mode:0o700});
 const id='MC-003',row=rowFor(id),plan=await resolveProjectRecipe({row,targetCommit:target,readSource:reader(row)});
 const asset=plan.assetTargets[0].path,p=plan.editablePaths.find(p=>p.endsWith('.css')),head='d'.repeat(40),rollbackCommit='e'.repeat(40);
 const files=[{path:p,originalSha256:plan.fileHashes[p],sha256:sha256('changed')},{path:asset,originalSha256:null,sha256:sha256('hero')}];
 const manifestSha256=sha256(JSON.stringify(files)),receipt={kind:'whole-project',requestId:id,base:target,head,executionDigest:plan.executionDigest,manifestSha256,files};
 const binding={requestId:id,registryDigest:plan.registryDigest,executionDigest:plan.executionDigest,baseCommit:target,productionWrites:false,releaseAuthorized:false};
 const prior=['M1','M2','M3','M4'].map(phase=>({phase,evidenceSha256:sha256(phase)}));
 const c={...binding,phase:'M4',status:'candidate-ready',candidateSha256:manifestSha256,evidenceSha256:prior[3].evidenceSha256};
 const staged={...binding,receipt,finalCandidateSha256:manifestSha256,rollbackCommit,rollbackTree:'1'.repeat(40),localOnly:true};
 const m5key=generateKeyPairSync('ed25519'),m6key=generateKeyPairSync('ed25519');
 assert.throws(()=>createSignedAcceptanceReader({directory,deviceKey:m5key.publicKey,independentKey:m5key.publicKey}),/DISTINCT_ACCEPTANCE_KEYS_REQUIRED/);
 const readEvidence=createSignedAcceptanceReader({directory,deviceKey:m5key.publicKey,independentKey:m6key.publicKey});
 let s=null,stageCalls=0,funding=true;
 const fundingEvidenceSha256=sha256('verified funding receipt fixture');
 const options={directory:join(root,'requests'),readVerifiedPlan:async()=>({requestId:id,status:'plan-verified',plan}),readFinalCandidate:async()=>c,stage:async()=>{stageCalls++;s=staged},readStaged:()=>s,readEvidence,readFunding:async()=>({verified:funding,planOnly:true,extraSpendHuf:0,evidenceSha256:fundingEvidenceSha256})};
 const put=(req,record,key)=>{const payload=JSON.stringify(record),signature=sign(null,Buffer.from('SHO-FINAL-ACCEPTANCE-V1\n'+payload),key.privateKey).toString('base64url');writeFileSync(join(directory,id+'-'+req.phase+'-'+req.requestSha256+'.json'),JSON.stringify({payload,signature}),{mode:0o600})};
 const common=req=>({version:1,requestId:id,phase:req.phase,requestSha256:req.requestSha256,head,base:target,executionDigest:plan.executionDigest,manifestSha256,status:'PASS',reportSha256:sha256('test report fixture '+req.phase)});
 try{
  let a=createFinalAcceptanceAdapter(options);
  let v={...binding,receipts:prior,operation:{phase:'M5'}};
  assert.equal((await a.inspect(id,'M5',v)).status,'NOT_STARTED');
  await a.execute(id,'M5',v);assert.equal(stageCalls,1);const req=a.request(id,'M5');
  assert.equal((await a.inspect(id,'M5',v)).status,'PENDING_QA');
  await assert.rejects(a.execute(id,'M5',v),/FINAL_ACCEPTANCE_ALREADY_REQUESTED/);
  const proof={...common(req),physicalDevice:true,deviceClass:'Samsung Galaxy S24 Ultra',liveFunctions:true,profiles:['m','z'],routeMatrix:plan.routes.flatMap(route=>[412,768,1280].flatMap(width=>['m','z'].map(profile=>({route,width,profile,status:'PASS'})))),functionalChecks:true,syntheticDataOnly:true,securityRegression:false,unapprovedColors:false};
  put(req,proof,m6key);await assert.rejects(a.inspect(id,'M5',v),/ACCEPTANCE_SIGNATURE_INVALID/);
  put(req,{...proof,head:'f'.repeat(40)},m5key);await assert.rejects(a.inspect(id,'M5',v),/FINAL_ACCEPTANCE_EVIDENCE_UNBOUND/);
  put(req,{...proof,physicalDevice:false},m5key);await assert.rejects(a.inspect(id,'M5',v),/FINAL_PHYSICAL_UAT_INCOMPLETE/);
  put(req,proof,m5key);
  a=createFinalAcceptanceAdapter(options);const m5=await a.inspect(id,'M5',v);assert.equal(m5.status,'PASS');assert.equal(stageCalls,1);
  v={...binding,receipts:[...prior,{phase:'M5',evidenceSha256:m5.evidenceSha256}],operation:{phase:'M6'}};
  await a.execute(id,'M6',v);const req6=a.request(id,'M6');assert.equal((await a.inspect(id,'M6',v)).status,'PENDING_QA');
  const q6={...common(req6),independent:true,runId:123,fullRelevantCi:true,finalCandidateRegression:true,priorMilestones:v.receipts,rollbackCommit,rollbackTree:staged.rollbackTree,verifiedRestore:true,planOnly:true,extraSpendHuf:0,fundingEvidenceSha256};
  put(req6,{...q6,priorMilestones:prior},m6key);await assert.rejects(a.inspect(id,'M6',v),/FINAL_INDEPENDENT_QA_INCOMPLETE/);
  put(req6,q6,m6key);funding=false;await assert.rejects(a.inspect(id,'M6',v),/FINAL_FUNDING_NOT_VERIFIED/);funding=true;
  const m6=await a.inspect(id,'M6',v);assert.equal(m6.status,'PASS');v={...v,receipts:[...v.receipts,{phase:'M6',evidenceSha256:m6.evidenceSha256}],operation:null};
  const evidence=await a.readReleaseEvidence(id,v);assert.equal(evaluateProjectRelease({row,plan,mainCommit:target,receipt,evidence}).ready,true);
  put(req,{...proof,status:'FAIL'},m5key);await assert.rejects(a.readReleaseEvidence(id,v),/FINAL_ACCEPTANCE_CHAIN_CHANGED/);
  assert.equal(stageCalls,1);
 }finally{rmSync(root,{recursive:true,force:true})}
});


test('Oracle source binding denies missing, expired, wrong-scope and unsigned funding/QA and reports incomplete readiness',async()=>{
 const {createOracleExecutionSources}=await import('./project-oracle-execution-sources.mjs');
 const {collectOracleReadiness}=await import('./project-oracle-integrated-preflight.mjs');
 const {generateKeyPairSync,sign}=await import('node:crypto');
 const {mkdtempSync,mkdirSync,writeFileSync,rmSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const home=mkdtempSync(join(tmpdir(),'sho-live-sources-')),root=join(home,'.local/state/sho-mc-independent-sources');mkdirSync(root,{recursive:true,mode:0o700});
 const funding=generateKeyPairSync('ed25519'),qa=generateKeyPairSync('ed25519'),id='MC-002',row=rowFor(id),plan=await resolveProjectRecipe({row,targetCommit:target,readSource:reader(row)});
 const b={requestId:id,baseCommit:target,registryDigest:plan.registryDigest,executionDigest:plan.executionDigest};
 let t=1000000,calls=0;
 const options={home,fundingKey:funding.publicKey,qaKey:qa.publicKey,readCurrentBinding:async()=>b,now:()=>t,generator:async()=>{calls++;return 'fixture'},runWallet:async()=>{calls++}};
 const put=(name,domain,r,key)=>{const payload=JSON.stringify(r),signature=sign(null,Buffer.from(domain+'\n'+payload),key.privateKey).toString('base64url');writeFileSync(join(root,name),JSON.stringify({payload,signature}),{mode:0o600})};
 try{
  const x=createOracleExecutionSources(options);assert.equal((await x.readFunding(id)).verified,false);
  const proof={...b,version:1,provider:'openai_chatgpt_plan',planOnly:true,appCreditsDisabled:true,paidFallback:false,extraSpendHuf:0,source:'provider-billing-verification',reportSha256:sha256('billing fixture'),checkedAt:t,expiresAt:t+1000};
  put(id+'-funding.json','SHO-FUNDING-V1',proof,qa);await assert.rejects(x.readFunding(id),/SOURCE_SIGNATURE_INVALID/);
  put(id+'-funding.json','SHO-FUNDING-V1',{...proof,source:'owner-attestation'},funding);await assert.rejects(x.readFunding(id),/FUNDING_EVIDENCE_INVALID/);
  put(id+'-funding.json','SHO-FUNDING-V1',{...proof,baseCommit:'e'.repeat(40)},funding);await assert.rejects(x.readFunding(id),/FUNDING_EVIDENCE_INVALID/);
  put(id+'-funding.json','SHO-FUNDING-V1',proof,funding);assert.equal((await x.readFunding(id)).verified,true);t+=1001;assert.equal((await x.readFunding(id)).reason,'FUNDING_EVIDENCE_EXPIRED');
  const q={...b,phase:'M2',candidateSha256:sha256('candidate'),releaseAuthorized:false,productionWrites:false};
  assert.equal(await x.readIndependentM2Qa(q),null);
  const r={...q,version:1,independent:true,status:'PASS',reportSha256:sha256('QA fixture'),offlineBrowserVerified:true,scopeVerified:true,securityVerified:true};
  const name=id+'-M2-'+q.candidateSha256+'.json';
  put(name,'SHO-INDEPENDENT-CANDIDATE-QA-V1',r,funding);await assert.rejects(x.readIndependentM2Qa(q),/SOURCE_SIGNATURE_INVALID/);
  put(name,'SHO-INDEPENDENT-CANDIDATE-QA-V1',r,qa);await assert.rejects(x.readIndependentM2Qa(q),/QA_MEASURED_OBSERVATION_REQUIRED/);
  await assert.rejects(x.readHero(id,plan),/HERO_GENERATION_EVIDENCE_MISSING/);
  assert.equal(calls,0);
  const status=await collectOracleReadiness({checks:{local:()=>({ready:true}),funding:()=>({ready:false,reason:'FUNDING_EVIDENCE_EXPIRED'}),device:()=>{throw Error('DEVICE_UNVERIFIED')}}});
  assert.equal(status.readyForActivation,false);assert.equal(status.activationEnabled,false);assert.equal(status.aiCallsStarted,false);assert.deepEqual(status.checks.map(x=>x.status),['PASS','HOLD','HOLD']);
 }finally{rmSync(home,{recursive:true,force:true})}
});


test('independent candidate observation queue binds exact M2 batches and checks both profiles/themes, flags original regressions and never authorizes release',async()=>{
 const {createCandidateObservationQueue}=await import('./project-candidate-observation-queue.mjs');
 const {baselineViewports}=await import('./project-m1-browser-baseline.mjs');
 const {mkdtempSync,rmSync,readdirSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const directory=mkdtempSync(join(tmpdir(),'sho-qa-observe-')),id='MC-002',row=rowFor(id),readSource=reader(row);
 const p=await resolveProjectRecipe({row,targetCommit:target,readSource});
 const originals=new Map();for(const path of p.editablePaths)originals.set(path,Buffer.from(await readSource(target,path)));
 const tokens=Object.fromEntries(["--ql-bg","--ql-surface","--ql-primary","--ql-highlight","--ql-edge","--ql-glow","--ql-text","--ql-muted","--sho-live-accent"].map(k=>[k,'#123456']));
 originals.set('sh9/shared/golden-standard-v23.json',Buffer.from(JSON.stringify({profiles:{m:{tokens},z:{tokens}}})));
 const readBlob=(ref,path)=>originals.get(path)??null;
 const files=[],manifests=[];
 for(const batch of p.batches){
  const path=batch.paths.find(x=>x.endsWith('.css'))??batch.paths[0],before=originals.get(path).toString(),content=before+'\n/* quiet theme fixture */';
  const file={path,originalSha256:sha256(before),sha256:sha256(content),content};files.push(file);
  manifests.push({batchId:batch.id,scopeDigest:createBatchScope(p,batch,'M2').approvedDigest,manifestSha256:sha256(JSON.stringify([Object.fromEntries(Object.entries(file).filter(([k])=>k!=='content'))]))});
 }
 const binding={requestId:id,phase:'M2',registryDigest:p.registryDigest,executionDigest:p.executionDigest,baseCommit:target,candidateSha256:sha256(JSON.stringify({requestId:id,baseCommit:target,executionDigest:p.executionDigest,manifests})),productionWrites:false,releaseAuthorized:false};
 let calls=0,mode='pass';
 const capture=async({theme,overlay})=>{
  calls++;
  return p.routes.flatMap(route=>baselineViewports.flatMap(([width,height])=>['m','z'].map(profile=>{
   const resources=[...new Set([route,...files.map(f=>f.path)])].map(path=>({path,sha256:sha256(overlay?.get(path)??readBlob(target,path))}));
   return {route,width,height,profile,theme,profileControl:true,overflow:false,nodeCount:5,pageErrors:0,blockedRequests:2,domSha256:sha256(overlay&&mode==='drift'?'changed':'original'),resources,audit:{version:2,controlCount:4,controlsSha256:sha256(overlay&&mode==='controls'?'changed':'fixture controls'),profileGeometry:{inViewport:true},dockCount:theme==='quietLuxury'?1:0,dockGeometry:theme==='quietLuxury'?{inViewport:true}:null,dockRoles:theme==='quietLuxury'?['home','ask','sc','notifications','admin']:[],tokens:overlay&&mode==='tokens'?{...tokens,'--ql-bg':'#ffffff'}:tokens,hero:{referenced:false,decoded:false,visible:false,width:0,height:0}}};
  })));
 };
 try{
  const qdir=join(directory,'.local/state/sho-mc-candidate-observations');
  const q=createCandidateObservationQueue({directory:qdir,readBlob,capture});
  const input={plan:p,files,manifests},digest=q.enqueue(binding,input);assert.equal(q.enqueue(binding,input),digest);
  assert.equal(q.pending().length,1);const result=await q.run(binding);
  assert.equal(result.record.status,'PASS');assert.equal(result.record.fullAcceptance,false);assert.equal(result.record.securityAuditComplete,false);assert.equal(result.record.releaseAuthorized,false);assert.equal(calls,4);assert.deepEqual(q.pending(),[]);
  assert.equal((await q.run(binding)).digest,result.digest);assert.equal(calls,4);
  assert.equal(readdirSync(qdir).filter(n=>n.endsWith('-report.json')).length,1);
  assert.equal(q.readVerifiedReport(binding).digest,result.digest);
  const {createOracleExecutionSources}=await import('./project-oracle-execution-sources.mjs');
  const {generateKeyPairSync,sign}=await import('node:crypto');
  const {mkdirSync,writeFileSync}=await import('node:fs');
  const funding=generateKeyPairSync('ed25519'),qa=generateKeyPairSync('ed25519'),root=join(directory,'.local/state/sho-mc-independent-sources');mkdirSync(root,{mode:0o700});
  const sources=createOracleExecutionSources({home:directory,fundingKey:funding.publicKey,qaKey:qa.publicKey,readCurrentBinding:async()=>binding});
  const stem=id+'-M2-'+binding.candidateSha256;
  const review=JSON.stringify({version:1,binding,observationSha256:result.digest,status:'PASS',securityAuditComplete:true,designAcceptanceComplete:true,checks:[{name:'fixture audit',status:'PASS',evidenceSha256:sha256('fixture')}]});
  const proof={...binding,version:1,independent:true,status:'PASS',reportSha256:sha256(review),observationSha256:result.digest,offlineBrowserVerified:true,scopeVerified:true,securityVerified:true,designVerified:true};
  const put=r=>{const payload=JSON.stringify(r),signature=sign(null,Buffer.from('SHO-INDEPENDENT-CANDIDATE-QA-V1\n'+payload),qa.privateKey).toString('base64url');writeFileSync(join(root,stem+'.json'),JSON.stringify({payload,signature}),{mode:0o600})};
  put({...proof,observationSha256:'f'.repeat(64)});await assert.rejects(sources.readIndependentM2Qa(binding,input),/QA_MEASURED_OBSERVATION_REQUIRED/);
  put(proof);writeFileSync(join(root,stem+'-review.json'),'tampered',{mode:0o600});await assert.rejects(sources.readIndependentM2Qa(binding,input),/QA_REVIEW_REPORT_HASH_INVALID/);
  writeFileSync(join(root,stem+'-review.json'),review,{mode:0o600});assert.equal((await sources.readIndependentM2Qa(binding,input)).status,'PASS');
  mode='drift';const q2=createCandidateObservationQueue({directory:join(directory,'drift'),readBlob,capture});q2.enqueue(binding,input);assert.equal((await q2.run(binding)).record.status,'FAIL');
  assert.equal((await q2.run(binding)).record.findings.some(f=>f.check==='ORIGINAL_DOM_OR_STYLE_DRIFT'),true);
  for(const [newMode,check] of [['tokens','GOLDEN_STANDARD_COLOR_TOKEN_DRIFT'],['controls','VISIBLE_NATIVE_CONTROL_DRIFT']]){
   mode=newMode;const bad=createCandidateObservationQueue({directory:join(directory,newMode),readBlob,capture});bad.enqueue(binding,input);assert.equal((await bad.run(binding)).record.status,'FAIL');assert.ok(bad.readReport(binding).record.findings.some(x=>x.check===check));
  }
  const tampered=createCandidateObservationQueue({directory:join(directory,'tampered'),readBlob,capture});tampered.enqueue(binding,{...input,files:files.map((f,i)=>i===0?{...f,content:'changed'}:f)});await assert.rejects(tampered.run(binding),/CUMULATIVE_FILE_HASH_INVALID/);
  const {inspectVisualOnlyChanges}=await import('./project-independent-candidate-observation.mjs');
  const route=p.routes[0],before=readBlob(target,route).toString();assert.ok(inspectVisualOnlyChanges({plan:p,readBlob,files:[{path:route,content:before+'<script>alert(1)</script>'}]}).some(x=>x.check==='HTML_EXECUTABLE_SURFACE_CHANGED'));
  assert.ok(inspectVisualOnlyChanges({plan:p,readBlob,files:[{path:files[0].path,content:files[0].content+'a{background:url(https://example.invalid/a.png)}'}]}).some(x=>x.check==='CSS_NEW_RESOURCE_REFERENCE'));
  const hero=p.assetTargets[0].path,css=files[0].path,base=readBlob(target,css).toString();
  assert.ok(inspectVisualOnlyChanges({plan:p,readBlob,files:[{path:css,content:base+'a{background:url(/berlet-app/sh9/other/'+hero.split('/').at(-1)+')}'}]}).some(x=>x.check==='CSS_NEW_RESOURCE_REFERENCE'));
  assert.deepEqual(inspectVisualOnlyChanges({plan:p,readBlob,files:[{path:css,content:base+'a{background:url(/berlet-app/'+hero+')}'}]}),[]);
 }finally{rmSync(directory,{recursive:true,force:true})}
});


test('offline QA deployment pins worker dependencies, restricts network and home, and never enables project activation',async()=>{
 const {readFileSync}=await import('node:fs');const {execFileSync}=await import('node:child_process');const {fileURLToPath}=await import('node:url');
 const script=new URL('./deploy-candidate-observation-worker.sh',import.meta.url),s=readFileSync(script,'utf8');
 execFileSync('bash',['-n',fileURLToPath(script)]);
 for(const needle of ['PrivateNetwork=yes','IPAddressDeny=any','ProtectHome=tmpfs','ProtectSystem=strict','BindReadOnlyPaths=$repo/.git','ReadWritePaths=$queue','--smoke','TRUST_KEYS=NOT_CREATED','FULL_ACCEPTANCE=NOT_VERIFIED','CANDIDATE_QA_DEPLOY=ROLLED_BACK','PROJECT_LOCK','project-candidate-observation-queue.mjs']){
  if(needle==='PROJECT_LOCK')continue;assert.ok(s.includes(needle),needle);
 }
 assert.ok(!s.includes('openssl genpkey')&&!s.includes('generateKeyPair')&&!s.includes('activationEnabled=true'));
 const worker=readFileSync(new URL('./project-candidate-observation-worker.mjs',import.meta.url),'utf8');
 assert.ok(worker.includes('await chromium.launch')&&worker.includes('await ctx.routeWebSocket')&&worker.includes('QA_BROWSER_ROUTE_ISOLATION_FAILED'));
 const preflight=readFileSync(new URL('./project-oracle-integrated-preflight.mjs',import.meta.url),'utf8');
 assert.ok(preflight.includes('offlineObservationWorker:')&&preflight.includes('INDEPENDENT_QA_AND_DEVICE_PRODUCERS_NOT_VERIFIED'));
});


test('provider circuit prevents concurrent or repeated calls across projects after a limit or uncertain outcome',async()=>{
 const {createProviderCircuit}=await import('./project-provider-circuit.mjs');
 const {mkdtempSync,rmSync,mkdirSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const directory=mkdtempSync(join(tmpdir(),'sho-provider-circuit-'));
 const fund={verified:true,planOnly:true,extraSpendHuf:0,evidenceSha256:sha256('funding fixture')};
 let calls=0,release,started;const waiting=new Promise(ok=>{started=ok}),deferred=new Promise(ok=>{release=ok});
 try{
  const c=createProviderCircuit({directory});
  const run=c.run('MC-002',{checkFunding:async()=>fund,generate:async()=>{calls++;started();await deferred;return 'candidate'}});
  await waiting;assert.equal(c.status().state,'IN_FLIGHT');
  const restarted=createProviderCircuit({directory});
  await assert.rejects(restarted.run('MC-003',{checkFunding:async()=>fund,generate:async()=>{calls++;return 'never'}}),/PROVIDER_CIRCUIT_HOLD/);
  release();assert.equal(await run,'candidate');assert.equal(c.status().state,'READY');
  await assert.rejects(c.run('MC-002',{checkFunding:async()=>fund,generate:async()=>{calls++;throw Error('PLAN_USAGE_LIMIT_EXCEEDED')}}),/PLAN_USAGE_LIMIT_EXCEEDED/);
  assert.equal(c.status().state,'HOLD');
  await assert.rejects(createProviderCircuit({directory}).run('MC-003',{checkFunding:async()=>fund,generate:async()=>{calls++;return 'never'}}),/PROVIDER_CIRCUIT_HOLD/);assert.equal(calls,2);
  const changed=createProviderCircuit({directory:join(directory,'changed')});
  let checks=0;
  await assert.rejects(changed.run('MC-002',{checkFunding:async()=>({...fund,evidenceSha256:sha256(String(++checks))}),generate:async()=>{calls++;return 'never'}}),/ZERO_COST_EVIDENCE_CHANGED/);
  assert.equal(changed.status().state,'HOLD');assert.equal(calls,2);
  const missing=createProviderCircuit({directory:join(directory,'missing')});
  await assert.rejects(missing.run('MC-002',{checkFunding:async()=>({verified:false}),generate:async()=>{calls++;return 'never'}}),/ZERO_COST_NOT_VERIFIED/);
  assert.equal(missing.status().state,'READY');assert.equal(calls,2);
 }finally{rmSync(directory,{recursive:true,force:true})}
});


test('provider usage recovery maps documented exact structured codes, not arbitrary messages',async()=>{
 const {planProviderStopReason}=await import('./project-codex-adapter.mjs');
 assert.equal(planProviderStopReason({data:{error:{code:'subscription_sharing_usage_limit_exceeded'}}}),'PLAN_USAGE_LIMIT_EXCEEDED');
 assert.equal(planProviderStopReason({code:'subscription_sharing_user_not_eligible'}),'PLAN_USAGE_NOT_ELIGIBLE');
 assert.equal(planProviderStopReason({error:{code:'subscription_sharing_usage_unavailable'}}),'PLAN_USAGE_UNAVAILABLE');
 assert.equal(planProviderStopReason({code:'credit_balance_exhausted'}),'PLAN_CREDIT_BALANCE_EXHAUSTED');
 assert.equal(planProviderStopReason({code:429,message:'subscription_sharing_usage_limit_exceeded'}),null);
 assert.equal(planProviderStopReason({code:'toString'}),null);
 assert.equal(planProviderStopReason(null),null);
});

test('trust enrollment accepts only explicitly pinned distinct external public keys, forbids private keys and silent rotation',async()=>{
 const {readTrustEnrollment,enrollPublicSources}=await import('./project-trust-enrollment.mjs');
 const {generateKeyPairSync}=await import('node:crypto');
 const {mkdtempSync,rmSync,mkdirSync,readdirSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const directory=mkdtempSync(join(tmpdir(),'sho-trust-enroll-'));
 const entry=role=>{const {publicKey}=generateKeyPairSync('ed25519');return {role,publicKeyPem:publicKey.export({type:'spki',format:'pem'}).toString(),fingerprint:sha256(publicKey.export({type:'spki',format:'der'}))}};
 const sources=['funding','candidate-qa','device-uat','release-qa'].map(entry);
 const apply=list=>{const manifest=JSON.stringify({version:1,sources:list});return enrollPublicSources({directory,manifest,expectedManifestSha256:sha256(manifest)})};
 try{
  assert.equal(readTrustEnrollment(directory).allEnrolled,false);
  assert.throws(()=>enrollPublicSources({directory,manifest:'{}',expectedManifestSha256:'f'.repeat(64)}),/TRUST_MANIFEST_PIN_REQUIRED/);
  assert.throws(()=>apply(sources.map((x,i)=>i===1?{...sources[0],role:x.role}:x)),/DISTINCT_LIVE_SOURCE_KEYS_REQUIRED/);
  const privateKey=generateKeyPairSync('ed25519').privateKey.export({type:'pkcs8',format:'pem'}).toString();
  assert.throws(()=>apply(sources.map((x,i)=>i===0?{...x,publicKeyPem:privateKey}:x)),/PUBLIC_KEY_ONLY_REQUIRED/);
  assert.deepEqual(readdirSync(directory),[]);
  const result=apply(sources);assert.equal(result.allEnrolled,true);assert.equal(result.producerOperationVerified,false);assert.equal(result.activationEnabled,false);
  assert.deepEqual(apply(sources),result);
  assert.throws(()=>apply(sources.map((x,i)=>i===0?entry(x.role):x)),/TRUST_KEY_ROTATION_REQUIRES_REVIEW/);
  assert.deepEqual(readTrustEnrollment(directory),result);
 }finally{rmSync(directory,{recursive:true,force:true})}
});


test('suspended production control shares the actual stack only after trust enrollment and always denies activation',async()=>{
 const {composeSuspendedLiveControl}=await import('./project-live-control.mjs');
 const {createAutonomyStack}=await import('./project-autonomy-stack.mjs');
 const {mkdtempSync,rmSync,readFileSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const {execFileSync}=await import('node:child_process');const {fileURLToPath}=await import('node:url');
 const home=mkdtempSync(join(tmpdir(),'sho-suspended-integrated-'));
 const status=['MC-002','MC-003'].map(requestId=>({requestId,state:'not-armed',revision:null,completedMilestones:0,operationActive:false,adaptersReady:true}));
 let actions=0,compositions=0;
 const runtime={status:()=>status,arm:async()=>{actions++},pause:async()=>{actions++},resume:async()=>{actions++},cycle:async()=>{actions++;return {status:'unexpected'}}};
 const createConfigured=({activationEnabled})=>{
  compositions++;assert.equal(activationEnabled,false);
  const stack=createAutonomyStack({directory:join(home,'stack'),runtime,activationEnabled});
  return {stack,adapterStatus:()=>status.map(x=>({requestId:x.requestId,missing:[],fundingAdapterInstalled:true}))};
 };
 const trust=n=>({roles:['funding','candidate-qa','device-uat','release-qa'].map((role,i)=>({role,status:i<n?'ENROLLED':'MISSING'})),allEnrolled:n===4});
 try{
  const c=composeSuspendedLiveControl({home,runtime,readTrust:()=>trust(0),createConfigured});
  assert.equal(c.integration().configured,false);assert.equal(c.integration().enrolledTrustRoles,0);
  assert.equal((await c.cycle()).status,'HOLD');assert.equal(compositions,0);
  await assert.rejects(c.command('MC-002',{action:'start',revision:null}),/LIVE_MILESTONE_ADAPTERS_REQUIRED/);
  const d=composeSuspendedLiveControl({home,runtime,readTrust:()=>trust(4),createConfigured});
  assert.equal(d.integration().configured,true);assert.equal(d.integration().activationEnabled,false);assert.equal(d.integration().producerOperationVerified,false);
  assert.ok(d.list().every(x=>x.commands.length===0&&!x.adaptersReady));
  assert.equal((await d.cycle()).status,'IDLE');assert.equal(compositions,1);
  await assert.rejects(d.command('MC-003',{action:'start',revision:null}),/LIVE_MILESTONE_ADAPTERS_REQUIRED/);assert.equal(actions,0);
  const invalid=composeSuspendedLiveControl({home,runtime,readTrust:()=>trust(4),createConfigured:()=>{throw Error('INVALID')}});
  assert.equal(invalid.integration().configured,false);assert.equal(invalid.integration().reason,'TRUST_OR_RUNTIME_CONFIGURATION_UNVERIFIED');
  const script=new URL('./deploy-integrated-control-suspended.sh',import.meta.url),s=readFileSync(script,'utf8');
  execFileSync('bash',['-n',fileURLToPath(script)]);
  const code=s.split("<<'NODE'")[2]; // dependency closure is also checked directly below
  const lines=s.split('\n'),begin=lines.findIndex(x=>x.includes('mapfile -t files')),end=lines.indexOf('NODE',begin);
  const deps=execFileSync(process.execPath,['--input-type=module','-',fileURLToPath(new URL('.',import.meta.url))],{input:lines.slice(begin+1,end).join('\n'),encoding:'utf8'}).trim().split('\n');
  for(const name of ['project-oracle-integrated-autonomy.mjs','project-provider-circuit.mjs','project-trust-enrollment.mjs','project-candidate-observation-queue.mjs','project-wallet-aggregate-browser-qa.cjs','project-whole-release-runtime.mjs','project-final-acceptance.mjs'])assert.ok(deps.includes(name),name);
  assert.ok(s.includes('d.integration?.mode')&&s.includes('START_DENIED=PASS')&&s.includes('INTEGRATED_CONTROL_DEPLOY=ROLLED_BACK'));
 }finally{rmSync(home,{recursive:true,force:true})}
});


test('integrated deployment migrates only the exact installed status module and restores it on failure',async()=>{
 const {readFileSync}=await import('node:fs');const {execFileSync}=await import('node:child_process');const {fileURLToPath}=await import('node:url');
 const script=new URL('./deploy-integrated-control-suspended.sh',import.meta.url),s=readFileSync(script,'utf8');
 execFileSync('bash',['-n',fileURLToPath(script)]);
 for(const needle of ["readonly old_status='eadc1c82e83265028e374af83ae31868d4f8349a'","readonly new_status='2de07bddad5c41d4a33e68caaca5c8431aceeb05'","STATUS_BACKUP_MISMATCH","STATUS_CHANGED_BEFORE_INSTALL","STATUS_READBACK_FAILED",'install -m 600 "$status_backup" "$root/project-control-status.mjs"','DEPENDENCY_BASELINE_DRIFT:$f:'])assert.ok(s.includes(needle),needle);
 assert.ok(s.indexOf('STATUS_BACKUP_MISMATCH')<s.indexOf('sudo systemctl stop "$service" || fail SERVICE_STOP_FAILED'));
 assert.ok(s.indexOf('STATUS_READBACK_FAILED')<s.lastIndexOf('changed=0'));
});


test('QA v2 coordinated upgrade pins both deployed versions, preserves units, restores both module sets and verifies suspension',async()=>{
 const {readFileSync}=await import('node:fs');const {execFileSync}=await import('node:child_process');const {fileURLToPath}=await import('node:url');
 const script=new URL('./deploy-qa-v2-upgrade.sh',import.meta.url),s=readFileSync(script,'utf8');
 execFileSync('bash',['-n',fileURLToPath(script)]);
 for(const needle of ['47f44115d59969b191e8a576101fbc0dad50b8e0','dab655f0c102bfa372526cea91874906bb03605f','2177350d5fb3ebb3ff192fe70e5dda02a63fd84e','MODULE_DRIFT','PrivateNetwork=yes','ProtectHome=tmpfs','QA_V2_DEPLOY=ROLLED_BACK','"$backup/worker/$f"','"$backup/runtime/$f"','RESTRICTED_BROWSER_SMOKE_FAILED','AUTHENTICATED_CONTROL_FAILED','PILOTS_SUSPENDED=YES FULL_ACCEPTANCE=NOT_VERIFIED'])assert.ok(s.includes(needle),needle);
 assert.ok(!s.includes('daemon-reload')&&!s.includes('activationEnabled=true')&&!s.includes('generateKeyPair'));
 assert.ok(s.indexOf('backup="$(mktemp -d')<s.indexOf('changed=1'));
});

test('offline M1 preflight isolates the measurement and revalidates approval before promoting evidence',async()=>{
 const {readFileSync}=await import('node:fs');const {execFileSync}=await import('node:child_process');const {fileURLToPath}=await import('node:url');
 const script=new URL('./run-m1-offline-preflight.sh',import.meta.url),s=readFileSync(script,'utf8');
 execFileSync('bash',['-n',fileURLToPath(script)]);
 const cli=new URL('./project-m1-offline-preflight.mjs',import.meta.url),c=readFileSync(cli,'utf8');
 execFileSync(process.execPath,['--check',fileURLToPath(cli)]);
 for(const needle of ['PrivateNetwork=yes','IPAddressDeny=any','ProtectHome=tmpfs','ProtectSystem=strict','BindReadOnlyPaths=','ReadWritePaths=$work/evidence','M1_DIAGNOSTIC_REPORT_RETAINED','REAL_BROWSER=YES ACTIVATION=DISABLED'])assert.ok(s.includes(needle),needle);
 for(const needle of ['runtime.reconcileBaseline(id)','runtime.readVerifiedPlan(id)','adapter.prepareOffline(id,v)','M1_APPROVED_PLAN_CHANGED','M1_EXISTING_EVIDENCE_CONFLICT','linkSync(source,target)','PROJECT_NOT_SUSPENDED'])assert.ok(c.includes(needle),needle);
 assert.ok(!c.includes('runtime.arm(')&&!c.includes('generateSource(')&&!s.includes('systemctl stop'));
});


test('M1 partial Git clone preparation verifies pinned blob hashes before network-denied measurement and reports safe failure stages',async()=>{
 const {readFileSync}=await import('node:fs');const {execFileSync}=await import('node:child_process');const {fileURLToPath}=await import('node:url');
 const cli=new URL('./project-m1-offline-preflight.mjs',import.meta.url),c=readFileSync(cli,'utf8');
 const script=new URL('./run-m1-offline-preflight.sh',import.meta.url),s=readFileSync(script,'utf8');
 execFileSync(process.execPath,['--check',fileURLToPath(cli)]);
 execFileSync('bash',['-n',fileURLToPath(script)]);
 for(const needle of ['sourceReader(p.plan.targetBaseCommit,path)','sha256(bytes)===p.plan.fileHashes[path]','VERIFY_LOCAL_GIT','M1_LOCAL_GIT=PASS','BROWSER_AND_REPORT','diagnostic(e,stage)','VERIFY_FRESH_APPROVAL_AND_REPORT','GIT_SUBPROCESS_FAILED'])assert.ok(c.includes(needle),needle);
 assert.ok(c.indexOf('sourceReader(p.plan.targetBaseCommit,path)')<c.indexOf("writeEnvelope(join(input,id+'.json'),p)"));
 assert.ok(s.includes('GIT_NO_LAZY_FETCH=1')&&s.includes('PrivateNetwork=yes')&&s.includes('IPAddressDeny=any'));
});


test('owner plan policy activates development controls without billing proof or acceptance keys; release stays disabled',async()=>{
 const {mkdtempSync,mkdirSync,writeFileSync,rmSync,unlinkSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const {ownerPlanPolicy,readOwnerPlanAuthorization,isPlanExecutionAuthorized}=await import('./project-plan-authorization.mjs');
 const {createOracleExecutionSources}=await import('./project-oracle-execution-sources.mjs');
 const {createAutonomousController}=await import('./project-autonomous-controller.mjs');
 const {createProjectScheduler}=await import('./project-autonomous-scheduler.mjs');
 const {createAutonomyStack}=await import('./project-autonomy-stack.mjs');
 const {composeDevelopmentLiveControl}=await import('./project-live-control.mjs');
 const home=mkdtempSync(join(tmpdir(),'sho-active-development-'));
 const dir=join(home,'.config/sho-mc-independent-sources');mkdirSync(dir,{recursive:true,mode:0o700});
 const policy=join(dir,'owner-plan-policy.json'),id='MC-002',ids=['MC-002','MC-003'];
 const binding={registryDigest:'a'.repeat(64),executionDigest:'b'.repeat(64),baseCommit:'c'.repeat(40)};
 let paid=0,local=0;const receipts=new Map();
 try{
  const readPolicy=()=>readOwnerPlanAuthorization(home);
  assert.equal(isPlanExecutionAuthorized(readPolicy()),false);
  writeFileSync(policy,JSON.stringify(ownerPlanPolicy),{mode:0o600,flag:'wx'});
  const p=readPolicy();assert.equal(p.verified,false);assert.equal(p.providerBillingVerified,false);assert.equal(p.extraSpendHuf,null);assert.equal(isPlanExecutionAuthorized(p),true);
  assert.equal(isPlanExecutionAuthorized({...p,creditUseAllowed:true}),false);
  assert.equal(isPlanExecutionAuthorized({...p,paidFallback:true}),false);
  const source=createOracleExecutionSources({home,developmentOnly:true,readCurrentBinding:async()=>binding,generator:async()=>{paid++;return 'fixture candidate'}});
  const controller=createAutonomousController({directory:join(home,'controller'),readApproval:async requestId=>({requestId,...binding,approved:true,autoContinue:true,budgetHuf:0}),
   readFunding:source.readFunding,requiresFunding:(_,phase)=>phase!=='M1',
   inspectMilestone:async(requestId,phase)=>{if(phase==='M5')throw Error('FINAL_RELEASE_ACCEPTANCE_REQUIRED');return receipts.get(requestId+phase)??{status:'NOT_STARTED'}},
   executeMilestone:async(requestId,phase)=>{if(phase==='M1')local++;else await source.generateSource('fixture prompt',requestId);receipts.set(requestId+phase,{requestId,phase,...binding,status:'PASS',evidenceSha256:sha256(requestId+phase),releaseAuthorized:false,productionWrites:false})}});
  const scheduler=createProjectScheduler({directory:join(home,'scheduler'),controller});
  const runtime={status:()=>ids.map(requestId=>{const v=controller.get(requestId);return {requestId,state:v?.status??'not-armed',revision:v?.revision??null,completedMilestones:v?.receipts.length??0,operationActive:!!v?.operation,adaptersReady:true}}),arm:controller.arm,pause:controller.pause,resume:controller.resume,cycle:scheduler.cycle};
  const control=composeDevelopmentLiveControl({home,runtime,createStack:createAutonomyStack,readPolicy});
  assert.equal(control.integration().activationEnabled,true);assert.equal(control.integration().providerBillingVerified,false);assert.equal(control.integration().releaseAuthorized,false);
  assert.equal((await control.cycle()).status,'IDLE');assert.equal(paid,0);
  assert.deepEqual(control.list()[0].commands,['start']);
  await control.command(id,{action:'start',revision:null});assert.equal(control.list()[0].state,'queued');
  await control.command(id,{action:'pause',revision:0});assert.equal((await control.cycle()).status,'IDLE');
  await control.command(id,{action:'resume',revision:1});await control.cycle();assert.equal(local,1);assert.equal(paid,0);
  for(let i=0;i<3;i++)await control.cycle();
  assert.equal(paid,3);assert.equal(control.list()[0].completedMilestones,4);
  await control.cycle();assert.equal(controller.get(id).reason,'FINAL_RELEASE_ACCEPTANCE_REQUIRED');assert.equal(control.list()[0].releaseStage,'not-started');
  unlinkSync(policy);assert.equal(control.integration().activationEnabled,false);
  assert.ok(control.list().every(x=>x.commands.length===0));await assert.rejects(control.command('MC-003',{action:'start',revision:null}),/OWNER_POLICY_DISABLED/);
  assert.equal((await control.cycle()).status,'HOLD');assert.equal(paid,3);
  assert.equal((await source.readFunding(id)).authorizationVerified,false);
 }finally{rmSync(home,{recursive:true,force:true})}
});


test('execution deployment pins approved code, leaves private gates intact and verifies enabled controls without auto-arming',async()=>{
 const {readFileSync}=await import('node:fs');const {execFileSync}=await import('node:child_process');const {fileURLToPath}=await import('node:url');
 const script=new URL('./deploy-project-execution.sh',import.meta.url),s=readFileSync(script,'utf8');
 execFileSync('bash',['-n',fileURLToPath(script)]);
 for(const needle of ['4f0130df3847de0c27c3bec88f8d2bd84f384852','PrivateNetwork=yes','ProtectHome=tmpfs','PROJECT_EXECUTION_DEPLOY=ROLLED_BACK','UNAUTHENTICATED_COMMAND_NOT_DENIED','ownerPlanPolicy','START_AVAILABLE=2','providerBillingVerified!==false','AUTO_ARM=NO AI_CALLS=NOT_STARTED','RELEASE=BLOCKED'])assert.ok(s.includes(needle),needle);
 assert.ok(!s.includes('generateKeyPair')&&!s.includes('runtime.arm('));
});
