// Shared provider circuit: persist intent before inference. An interrupted or
// failed call holds BOTH projects, including after process restart. No implicit
// retry, alternative provider, credit purchase or automatic recovery.
import {mkdirSync,lstatSync,readFileSync,openSync,writeFileSync,fsyncSync,closeSync,unlinkSync,existsSync,renameSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {sha256} from './project-dispatcher.mjs';
const guard=(ok,code)=>{if(!ok)throw Error(code)},ids=['MC-002','MC-003'];
export function createProviderCircuit({directory,now=Date.now}){
 mkdirSync(directory,{recursive:true,mode:0o700});
 const st=lstatSync(directory);guard(st.isDirectory()&&!st.isSymbolicLink()&&st.uid===process.getuid()&&(st.mode&0o077)===0,'PROVIDER_CIRCUIT_DIRECTORY_UNSAFE');
 const path=join(directory,'provider-intent.json');
 function sync(){const d=openSync(directory,'r');try{fsyncSync(d)}finally{closeSync(d)}}
 function status(){
  if(!existsSync(path))return {state:'READY'};
  const s=lstatSync(path);guard(s.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size<16000,'PROVIDER_CIRCUIT_UNSAFE');
  const e=JSON.parse(readFileSync(path,'utf8'));guard(typeof e.payload==='string'&&sha256(e.payload)===e.sha256,'PROVIDER_CIRCUIT_CORRUPT');
  const r=JSON.parse(e.payload);guard(r.version===1&&ids.includes(r.requestId)&&['IN_FLIGHT','HOLD'].includes(r.state)&&typeof r.attemptId==='string'&&Number.isSafeInteger(r.startedAt)&&r.productionWrites===false,'PROVIDER_CIRCUIT_INVALID');
  return r;
 }
 function write(fd,r){const payload=JSON.stringify(r);writeFileSync(fd,JSON.stringify({payload,sha256:sha256(payload)}));fsyncSync(fd)}
 async function run(id,{checkFunding,generate}){
  guard(ids.includes(id)&&typeof checkFunding==='function'&&typeof generate==='function','PROVIDER_CIRCUIT_INPUT_INVALID');
  guard(status().state==='READY','PROVIDER_CIRCUIT_HOLD');
  const before=await checkFunding();
  guard(before?.verified===true&&before.planOnly===true&&before.extraSpendHuf===0,'ZERO_COST_NOT_VERIFIED');
  const r={version:1,requestId:id,state:'IN_FLIGHT',attemptId:randomUUID(),startedAt:now(),productionWrites:false};
  let fd;
  try{fd=openSync(path,'wx',0o600)}catch(e){if(e.code==='EEXIST')throw Error('PROVIDER_CIRCUIT_HOLD');throw e}
  try{write(fd,r)}finally{closeSync(fd)}
  sync();
  try{
   const fresh=await checkFunding({ignoreOwnIntent:true,attemptId:r.attemptId});
   guard(fresh?.verified===true&&fresh.planOnly===true&&fresh.extraSpendHuf===0&&fresh.evidenceSha256===before.evidenceSha256,'ZERO_COST_EVIDENCE_CHANGED');
   const result=await generate();
   guard(typeof result==='string'&&result.length>0,'PROVIDER_OUTPUT_UNVERIFIED');
   const current=status();guard(current.state==='IN_FLIGHT'&&current.attemptId===r.attemptId,'PROVIDER_CIRCUIT_CHANGED');
   unlinkSync(path);sync();return result;
  }catch(e){
   // A crash before this atomic replacement leaves IN_FLIGHT, also a hold.
   const reason=/^[A-Z_]{1,100}$/.test(e?.message??'')?e.message:'PROVIDER_OUTCOME_UNCERTAIN';
   const tmp=join(directory,randomUUID()+'.tmp'),f=openSync(tmp,'wx',0o600);
   try{try{write(f,{...r,state:'HOLD',reason,heldAt:now()})}finally{closeSync(f)}
    renameSync(tmp,path);sync()
   }finally{if(existsSync(tmp))unlinkSync(tmp)}
   throw Error(reason);
  }
 }
 return {status,run};
}
