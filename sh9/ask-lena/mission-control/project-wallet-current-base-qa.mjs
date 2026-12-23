// Read and verify fresh browser QA on unchanged historical Wallet candidates.
// A previous-base PASS is never promoted into a current-base milestone.
import {join} from 'node:path';
import {lstatSync,readFileSync,readdirSync} from 'node:fs';
import {checkedReport} from './project-control-status.mjs';
import {sha256} from './project-dispatcher.mjs';
const guard=(ok,code)=>{if(!ok)throw Error(code)},hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),git=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
function load(p){
 const s=lstatSync(p);guard(s.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size<4000000,'UNSAFE_CURRENT_WALLET_EVIDENCE');
 const x=JSON.parse(readFileSync(p,'utf8'));guard(typeof x.payload==='string'&&sha256(x.payload)===x.sha256,'CURRENT_WALLET_EVIDENCE_CORRUPT');return {record:JSON.parse(x.payload),digest:x.sha256};
}
export function readCurrentWalletQa({directory,binding,phase}){
 guard(binding?.requestId==='MC-003'&&git(binding.baseCommit)&&hash(binding.registryDigest)&&hash(binding.executionDigest)&&hash(binding.reconciliationSha256)&&['M2','M3'].includes(phase),'CURRENT_WALLET_BINDING_INVALID');
 const a=load(join(directory,'MC-003-M2-aggregate.json')),m2=load(join(directory,'MC-003-M2-aggregate-parity-repair.json'));
 const candidate=phase==='M2'?m2:load(join(directory,'MC-003-M3-hero-candidate.json')),c=candidate.record;
 const oldKind=phase==='M2'?'M2-aggregate-parity-repair-browser-qa':'M3-hero-browser-qa';
 guard(c.requestId==='MC-003'&&c.registryDigest===binding.registryDigest&&c.baseCommit===a.record.baseCommit&&c.executionDigest===a.record.executionDigest&&c.continuationSha256===a.record.continuationSha256&&c.productionWrites===false&&c.releaseAuthorized===false,'CURRENT_WALLET_CANDIDATE_INVALID');
 const prefix='MC-003-'+phase+'-current-base-browser-qa-'+binding.baseCommit+'-';
 const names=readdirSync(directory).filter(n=>n.startsWith(prefix)&&/^\d{13}\.json$/.test(n.slice(prefix.length))).sort().reverse();
 const base={requestId:binding.requestId,phase,registryDigest:binding.registryDigest,executionDigest:binding.executionDigest,baseCommit:binding.baseCommit,candidateSha256:candidate.digest,productionWrites:false,releaseAuthorized:false};
 if(!names.length)return {...base,status:'NOT_STARTED'};
 const {record:r,digest}=load(join(directory,names[0]));
 const valid=r.kind===phase+'-current-base-browser-qa'&&r.baseCommit===binding.baseCommit&&r.executionDigest===binding.executionDigest&&r.registryDigest===binding.registryDigest&&r.reconciliationSha256===binding.reconciliationSha256&&r.historicalBase===c.baseCommit&&r.historicalExecutionDigest===c.executionDigest&&r.parentAggregateSha256===a.digest&&checkedReport({...r,kind:oldKind,baseCommit:c.baseCommit,executionDigest:c.executionDigest},c,oldKind);
 if(!valid)return {...base,status:'UNVERIFIED',reason:'CURRENT_WALLET_BROWSER_QA_FAILED'};
 if(phase==='M3'){
  const prior=readCurrentWalletQa({directory,binding,phase:'M2'});
  if(prior.status!=='PASS'||r.currentM2QaSha256!==prior.evidenceSha256||r.parentM2Sha256!==m2.digest||r.m2QaReportSha256!==c.m2QaReportSha256||JSON.stringify(r.asset)!==JSON.stringify(c.asset))return {...base,status:'UNVERIFIED',reason:'CURRENT_WALLET_M2_CHAIN_CHANGED'};
 }
 return {...base,status:'PASS',evidenceSha256:digest};
}
export function readAcceptedWalletM3({directory,binding}){
 const qa=readCurrentWalletQa({directory,binding,phase:'M3'});guard(qa.status==='PASS','CURRENT_WALLET_M3_QA_REQUIRED');
 const c=load(join(directory,'MC-003-M3-hero-candidate.json'));
 guard(c.digest===qa.candidateSha256&&Array.isArray(c.record.files)&&c.record.asset?.path==='sh9/wallet/smart-valet-hero-gs-v1.png','CURRENT_WALLET_CANDIDATE_INVALID');
 const p=join(directory,'MC-003-M3-hero-gs-v1.png'),s=lstatSync(p);
 guard(s.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size<4000000,'UNSAFE_CURRENT_WALLET_ASSET');
 const content=readFileSync(p);
 guard(sha256(content)===c.record.asset.sha256&&content.length===c.record.asset.bytes,'CURRENT_WALLET_ASSET_CHANGED');
 const files=[...c.record.files,{path:c.record.asset.path,originalSha256:null,sha256:c.record.asset.sha256,content}].sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
 return {...qa,sourceCandidateSha256:qa.candidateSha256,candidateSha256:sha256(JSON.stringify(files.map(f=>({path:f.path,originalSha256:f.originalSha256,sha256:f.sha256})))),files};
}
export function createWalletRevalidationAdapter({directory,readBinding,readStatus,runBrowserQa}){
 guard([readBinding,readStatus,runBrowserQa].every(f=>typeof f==='function'),'TRUSTED_WALLET_REVALIDATION_ADAPTERS_REQUIRED');
 async function bind(id,phase,v){
  guard(id==='MC-003'&&['M2','M3'].includes(phase),'WALLET_PHASE_INVALID');
  const b=await readBinding(id),s=readStatus(id);
  guard(b.requestId===id&&b.baseCommit===v.baseCommit&&b.executionDigest===v.executionDigest&&b.registryDigest===v.registryDigest&&s?.progress?.m2OfflineQa==='PASS'&&s?.progress?.m3OfflineQa==='PASS','WALLET_HISTORICAL_OR_CURRENT_BINDING_UNVERIFIED');
  return b;
 }
 return {async inspect(id,phase,v){const b=await bind(id,phase,v);return readCurrentWalletQa({directory,binding:b,phase})},
  async execute(id,phase,v){
   guard(v.operation?.phase===phase,'WALLET_REVALIDATION_NOT_AUTHORIZED');
   const b=await bind(id,phase,v),previous=readCurrentWalletQa({directory,binding:b,phase});
   guard(previous.status==='NOT_STARTED','WALLET_EXISTING_REVALIDATION_REVIEW_REQUIRED');
   if(phase==='M3')guard(readCurrentWalletQa({directory,binding:b,phase:'M2'}).status==='PASS','CURRENT_WALLET_M2_QA_REQUIRED');
   await runBrowserQa({phase,binding:b});
   const fresh=await bind(id,phase,v);
   guard(JSON.stringify(fresh)===JSON.stringify(b)&&readCurrentWalletQa({directory,binding:fresh,phase}).status==='PASS','CURRENT_WALLET_BROWSER_QA_FAILED');
  }};
}
