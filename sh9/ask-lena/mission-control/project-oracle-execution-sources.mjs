// Real Oracle source bindings, never infer provider funding from local flags.
import {spawn} from 'node:child_process';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {lstatSync,readFileSync,existsSync} from 'node:fs';
import {createPublicKey,verify} from 'node:crypto';
import {generateProjectSource} from './project-codex-adapter.mjs';
import {sha256} from './project-dispatcher.mjs';
import {createCandidateObservationQueue} from './project-candidate-observation-queue.mjs';
import {createProviderCircuit} from './project-provider-circuit.mjs';
import {readOwnerPlanAuthorization} from './project-plan-authorization.mjs';
const guard=(ok,code)=>{if(!ok)throw Error(code)},hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),git=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const ids=['MC-002','MC-003'];
function privateFile(p,max){const s=lstatSync(p);guard(s.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size<=max,'SOURCE_FILE_UNSAFE');return readFileSync(p)}
export function loadSourcePublicKey(path){
 const key=createPublicKey(privateFile(path,4096));guard(key.asymmetricKeyType==='ed25519','SOURCE_KEY_INVALID');return key;
}
function signed(path,key,domain){
 if(!existsSync(path))return null;
 const x=JSON.parse(privateFile(path,2000000).toString('utf8'));
 guard(typeof x.payload==='string'&&typeof x.signature==='string'&&/^[A-Za-z0-9_-]{86}$/.test(x.signature)&&verify(null,Buffer.from(domain+'\n'+x.payload),key,Buffer.from(x.signature,'base64url')),'SOURCE_SIGNATURE_INVALID');
 return {record:JSON.parse(x.payload),digest:sha256(x.payload)};
}
export function createOracleExecutionSources({home=homedir(),fundingKey,qaKey,readCurrentBinding,now=Date.now,generator=generateProjectSource,runWallet=null,developmentOnly=false}){
 guard([readCurrentBinding,now,generator].every(f=>typeof f==='function')&&(developmentOnly===true||fundingKey?.asymmetricKeyType==='ed25519'&&qaKey?.asymmetricKeyType==='ed25519'&&!fundingKey.export({type:'spki',format:'der'}).equals(qaKey.export({type:'spki',format:'der'}))),'TRUSTED_SOURCE_BINDINGS_REQUIRED');
 const root=join(home,'.local/state/sho-mc-independent-sources');
 const circuit=createProviderCircuit({directory:join(home,'.local/state/sho-mc-provider-circuit'),now});
 async function readRawFunding(id){
  guard(ids.includes(id),'UNAPPROVED_PROJECT_REQUEST');
  const b=await readCurrentBinding(id);
  if(developmentOnly)return readOwnerPlanAuthorization(home);
  const x=signed(join(root,id+'-funding.json'),fundingKey,'SHO-FUNDING-V1');
  if(!x)return {verified:false,planOnly:false,extraSpendHuf:null,reason:'FUNDING_EVIDENCE_MISSING'};
  const r=x.record,t=now();
  guard(r.version===1&&r.requestId===id&&r.registryDigest===b.registryDigest&&r.executionDigest===b.executionDigest&&r.baseCommit===b.baseCommit&&r.provider==='openai_chatgpt_plan'&&r.planOnly===true&&r.appCreditsDisabled===true&&r.paidFallback===false&&r.extraSpendHuf===0&&r.source==='provider-billing-verification'&&hash(r.reportSha256)&&Number.isSafeInteger(r.checkedAt)&&Number.isSafeInteger(r.expiresAt)&&r.checkedAt<=t&&r.expiresAt>r.checkedAt&&r.expiresAt-r.checkedAt<=3600000,'FUNDING_EVIDENCE_INVALID');
  if(t>=r.expiresAt)return {verified:false,planOnly:false,extraSpendHuf:null,reason:'FUNDING_EVIDENCE_EXPIRED'};
  return {verified:true,planOnly:true,extraSpendHuf:0,evidenceSha256:x.digest};
 }
 async function readFunding(id){
  const state=circuit.status();
  if(state.state!=='READY')return {verified:false,planOnly:false,extraSpendHuf:null,reason:'PROVIDER_CIRCUIT_HOLD'};
  return readRawFunding(id);
 }
 async function generateSource(prompt,id){
  guard(ids.includes(id)&&typeof prompt==='string'&&prompt.trim(),'PROVIDER_PROJECT_BINDING_REQUIRED');
  return circuit.run(id,{checkFunding:()=>readRawFunding(id),generate:()=>generator(prompt)});
 }
 const observations=createCandidateObservationQueue({directory:join(home,'.local/state/sho-mc-candidate-observations')});
 async function readIndependentQa(b,inputs){
  guard(ids.includes(b?.requestId)&&['M2','M3','M4'].includes(b.phase)&&git(b.baseCommit)&&hash(b.executionDigest)&&hash(b.candidateSha256),'QA_SOURCE_BINDING_INVALID');
  const x=developmentOnly?null:signed(join(root,b.requestId+'-'+b.phase+'-'+b.candidateSha256+'.json'),qaKey,'SHO-INDEPENDENT-CANDIDATE-QA-V1');
  if(inputs)observations.enqueue(b,inputs);
  const observation=observations.readVerifiedReport(b);
  if(observation?.record.status==='FAIL')throw Error('CANDIDATE_OFFLINE_OBSERVATION_FAILED');
  if(developmentOnly){
   // Measured offline worker result is a development milestone, NOT final acceptance.
   if(!observation)return null;
   guard(observation.record.measurementVersion===2,'QA_MEASUREMENT_VERSION_REQUIRED');
   return {...b,status:observation.record.status,independent:true,evidenceSha256:observation.digest,developmentOnly:true,fullAcceptance:false};
  }
  if(!x)return null;
  const r=x.record;
  guard(r.version===1&&Object.keys(b).every(k=>r[k]===b[k])&&r.independent===true&&['PASS','FAIL'].includes(r.status)&&hash(r.reportSha256),'QA_SOURCE_EVIDENCE_INVALID');
  if(r.status==='PASS'){
   guard(observation?.record.status==='PASS'&&observation.record.measurementVersion===2&&r.observationSha256===observation.digest,'QA_MEASURED_OBSERVATION_REQUIRED');
   guard(r.offlineBrowserVerified===true&&r.scopeVerified===true&&r.securityVerified===true&&r.designVerified===true,'QA_SOURCE_EVIDENCE_INVALID');
   const report=privateFile(join(root,b.requestId+'-'+b.phase+'-'+b.candidateSha256+'-review.json'),8000000);
   guard(sha256(report)===r.reportSha256,'QA_REVIEW_REPORT_HASH_INVALID');
   const review=JSON.parse(report.toString('utf8'));
   guard(review.version===1&&Object.keys(b).every(k=>review.binding?.[k]===b[k])&&review.observationSha256===observation.digest&&review.status==='PASS'&&review.securityAuditComplete===true&&review.designAcceptanceComplete===true&&Array.isArray(review.checks)&&review.checks.length>0&&review.checks.every(v=>v.status==='PASS'&&typeof v.name==='string'&&hash(v.evidenceSha256)),'QA_REVIEW_REPORT_INCOMPLETE');
  }
  return {...b,status:r.status,independent:true,evidenceSha256:x.digest};
 }
 async function readHero(id,p){
  guard(id==='MC-002'&&p.requestId===id,'HERO_SOURCE_INVALID');
  guard(!developmentOnly,'APPROVED_HERO_INPUT_REQUIRED');
  const a=p.assetTargets[0],x=signed(join(root,id+'-M3-hero.json'),qaKey,'SHO-HERO-SOURCE-V1');
  guard(x,'HERO_GENERATION_EVIDENCE_MISSING');
  const r=x.record;guard(r.requestId===id&&r.baseCommit===p.targetBaseCommit&&r.executionDigest===p.executionDigest&&r.registryDigest===p.registryDigest&&r.path===a.path&&r.dimensions===a.dimensions&&r.generatedNew===true&&r.approvedPalette===true&&r.noTextOrLogos===true&&r.extraSpendHuf===0&&hash(r.sha256),'HERO_SOURCE_EVIDENCE_INVALID');
  const content=privateFile(join(root,id+'-M3-hero.png'),4000000);guard(sha256(content)===r.sha256,'HERO_SOURCE_BYTES_CHANGED');
  return {path:a.path,originalSha256:null,sha256:r.sha256,content};
 }
 async function runWalletBrowserQa({phase,binding}){
  guard(binding?.requestId==='MC-003'&&['M2','M3'].includes(phase)&&git(binding.baseCommit)&&hash(binding.executionDigest),'WALLET_BROWSER_BINDING_INVALID');
  if(runWallet)return runWallet({phase,binding});
  await new Promise((ok,no)=>{
   const child=spawn(process.execPath,[fileURLToPath(new URL('./project-wallet-aggregate-browser-qa.cjs',import.meta.url)),'--revalidate-'+phase.toLowerCase(),binding.baseCommit,binding.executionDigest],{stdio:['ignore','inherit','inherit'],shell:false,env:{...process.env,NODE_PATH:process.env.NODE_PATH||join(home,'.local/node/lib/node_modules')}});
   const timer=setTimeout(()=>{child.kill('SIGTERM');no(Error('WALLET_BROWSER_TIMEOUT'))},1200000);
   child.once('error',()=>{clearTimeout(timer);no(Error('WALLET_BROWSER_UNAVAILABLE'))});
   child.once('exit',code=>{clearTimeout(timer);code===0?ok():no(Error('WALLET_BROWSER_QA_FAILED'))});
  });
 }
 return {readFunding,generateSource,providerStatus:circuit.status,readIndependentM2Qa:readIndependentQa,readIndependentContinuationQa:readIndependentQa,readHero,runWalletBrowserQa};
}
