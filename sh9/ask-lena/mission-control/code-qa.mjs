// Independent host-side oracle; candidate runs only inside bubblewrap.
import {spawn} from 'node:child_process';
import {existsSync,realpathSync,readFileSync,writeFileSync,mkdtempSync,rmSync,lstatSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {makeCases,expected} from './code-task-catalog.mjs';
const sandbox='/usr/bin/bwrap';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
export async function sandboxCheck(source,{trustedPreflight=false}={}){
 if(typeof source!=='string'||Buffer.byteLength(source)>12000)throw Error('SOURCE_LIMIT');
 if(!existsSync(sandbox))throw Error('BWRAP_NOT_INSTALLED');
 const dir=mkdtempSync(join(tmpdir(),'sho-code-qa-'));
 try{
  // No procfs mount: the pure function needs no process metadata. Keep all
  // namespaces and systemd protection; do not bind the host's /proc instead.
  // Read-only candidate and trusted harness, no home, secrets, credentials or network.
  writeFileSync(join(dir,'candidate.mjs'),source,{mode:0o600,flag:'wx'});
  writeFileSync(join(dir,'harness.mjs'),readFileSync(fileURLToPath(new URL('./code-qa-harness.mjs',import.meta.url))),{mode:0o600,flag:'wx'});
  const args=['--unshare-all','--die-with-parent','--new-session','--cap-drop','ALL','--clearenv','--ro-bind','/usr','/usr'];
  for(const p of ['/lib','/lib64'])if(existsSync(p))args.push('--ro-bind',p,p);
  args.push('--ro-bind',realpathSync(process.execPath),'/node','--ro-bind',dir,'/work','--dev','/dev','--tmpfs','/tmp','--chdir','/work','--setenv','HOME','/tmp','--setenv','LANG','C.UTF-8','--','/node','--max-old-space-size=64','/work/harness.mjs');
  const cases=makeCases(),wanted=expected(cases);
  const output=await new Promise((ok,no)=>{
   const child=spawn(sandbox,args,{shell:false,stdio:['pipe','pipe',trustedPreflight?'pipe':'ignore'],env:{PATH:'/usr/bin:/bin'}});
   let diagnostic='';if(trustedPreflight)child.stderr.on('data',c=>{if(diagnostic.length<2048)diagnostic+=(c.toString('utf8')).slice(0,2048-diagnostic.length)});
   let raw='',tooLarge=false;const timer=setTimeout(()=>child.kill('SIGKILL'),15000);
   child.stdout.on('data',c=>{raw+=c;if(raw.length>200000){tooLarge=true;child.kill('SIGKILL')}});
   child.stdin.on('error',()=>{});
   child.on('error',()=>{clearTimeout(timer);no(Error('SANDBOX_START_FAILED'))});
   child.on('close',code=>{clearTimeout(timer);if(code!==0||tooLarge){if(trustedPreflight&&diagnostic)console.error('TRUSTED_SANDBOX_DIAGNOSTIC='+diagnostic.replace(/[\x00-\x1f\x7f]/g,' ').slice(0,1000));no(Error('SANDBOX_OR_CANDIDATE_FAILED'))}else ok(raw)});
   child.stdin.end(JSON.stringify(cases));
  });
  let actual;try{actual=JSON.parse(output)}catch{throw Error('QA_OUTPUT_INVALID')}
  if(!isDeepStrictEqual(actual,wanted))throw Error('INDEPENDENT_QA_FAILED');
  const evidence={qa:'PASS',cases:cases.length,sourceSha256:sha(source),testInputSha256:sha(JSON.stringify(cases)),expectedSha256:sha(JSON.stringify(wanted)),actualSha256:sha(JSON.stringify(actual))};
  return evidence;
 }finally{rmSync(dir,{recursive:true,force:true})}
}
// Trusted known-good implementation for sandbox preflight ONLY; never a model result.
const knownGood=`export function summarizeReceipts(a){if(!Array.isArray(a)||a.length>24)throw Error('invalid');const ids=new Set(),completedSteps=[];let failed=0,totalMs=0;for(const x of a){if(!x||typeof x!=='object'||Array.isArray(x)||!Number.isSafeInteger(x.step)||x.step<1||x.step>24||ids.has(x.step)||!['PASS','FAIL'].includes(x.qa)||!Number.isSafeInteger(x.elapsedMs)||x.elapsedMs<0||x.elapsedMs>86400000)throw Error('invalid');ids.add(x.step);totalMs+=x.elapsedMs;if(x.qa==='PASS')completedSteps.push(x.step);else failed++}return {total:a.length,passed:completedSteps.length,failed,totalMs,completedSteps:completedSteps.sort((a,b)=>a-b)}}`;
export async function preflight(){
 const evidence=await sandboxCheck(knownGood,{trustedPreflight:true});
 let rejected=false;try{await sandboxCheck('export function summarizeReceipts(a){return {total:0}}')}catch(e){if(e.message==='INDEPENDENT_QA_FAILED')rejected=true}
 if(!rejected)throw Error('QA_NEGATIVE_CONTROL_FAILED');
 return evidence.cases;
}
