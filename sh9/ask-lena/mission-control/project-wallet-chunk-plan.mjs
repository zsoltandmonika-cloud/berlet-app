// Read-only replacement work breakdown for MC-003 after two failed large turns.
// This is NOT a dispatch approval or an instruction to replay a failed operation.
import {sha256} from './project-dispatcher.mjs';
const groups=[
 ['index.html','smart-valet-optical-v16.css'],
 ['smart-valet-v1.css','smart-valet-sho-theme-v2.css'],
 ['smart-valet-identity-v11.css','smart-valet-private-v7.css'],
 ['smart-valet-extra-v15.css','smart-valet-bkk-fullscreen-v17.css'],
 ['smart-valet-smart-access-v13.css','smart-valet-budapestgo-v21.css','smart-valet-cloud-status-v22.css']
].map(g=>g.map(p=>'sh9/wallet/'+p));
export async function planWalletChunks({record,readSource}){
 const plan=record?.plan;
 if(record?.requestId!=='MC-003'||record.status!=='plan-verified'||record.executionStarted!==false||record.productionWrites!==false||plan?.requestId!=='MC-003'||!Array.isArray(plan.editablePaths)||typeof readSource!=='function')throw Error('VERIFIED_WALLET_PLAN_REQUIRED');
 const expected=groups.flat().sort();
 if(JSON.stringify([...plan.editablePaths].sort())!==JSON.stringify(expected)||record.targetCommit!==plan.targetBaseCommit||record.registryDigest!==plan.registryDigest)throw Error('WALLET_CHUNK_SCOPE_MISMATCH');
 const chunks=[];
 for(const [i,paths] of groups.entries()){
  const sources=[];
  for(const path of paths){
   const source=await readSource(plan.targetBaseCommit,path);
   if(typeof source!=='string'||sha256(source)!==plan.fileHashes[path])throw Error('WALLET_CHUNK_SOURCE_DRIFT');
   sources.push({path,source});
  }
  const bytes=Buffer.byteLength(JSON.stringify(sources));
  if(bytes>40000)throw Error('WALLET_CHUNK_CONTEXT_LIMIT');
  chunks.push({id:'W'+(i+1),paths:[...paths],sourceBytes:bytes});
 }
 return {requestId:'MC-003',status:'proposed-chunks',registryDigest:plan.registryDigest,priorExecutionDigest:plan.executionDigest,baseCommit:plan.targetBaseCommit,chunks,executionStarted:false,productionWrites:false,releaseAuthorized:false};
}
