// Independent host-side oracle; candidate runs only inside bubblewrap.
import {spawn} from 'node:child_process';
import {existsSync,realpathSync,readFileSync,writeFileSync,mkdtempSync,rmSync,lstatSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';

const sandbox='/usr/bin/bwrap';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
export async function checkDynamic(source,task){
 if(typeof source!=='string'||Buffer.byteLength(source)>12000)throw Error('SOURCE_LIMIT');
 if(!existsSync(sandbox))throw Error('BWRAP_NOT_INSTALLED');
 const dir=mkdtempSync(join(tmpdir(),'sho-code-qa-'));
 try{
  // No procfs mount: the pure function needs no process metadata. Keep all
  // namespaces and systemd protection; do not bind the host's /proc instead.
  // Read-only candidate and trusted harness, no home, secrets, credentials or network.
  writeFileSync(join(dir,'candidate.mjs'),source,{mode:0o600,flag:'wx'});
  writeFileSync(join(dir,'harness.mjs'),readFileSync(fileURLToPath(new URL('./dynamic-qa-harness.mjs',import.meta.url))),{mode:0o600,flag:'wx'});
  const args=['--unshare-all','--die-with-parent','--new-session','--cap-drop','ALL','--clearenv','--ro-bind','/usr','/usr'];
  for(const p of ['/lib','/lib64'])if(existsSync(p))args.push('--ro-bind',p,p);
  args.push('--ro-bind',realpathSync(process.execPath),'/node','--ro-bind',dir,'/work','--dev','/dev','--tmpfs','/tmp','--chdir','/work','--setenv','HOME','/tmp','--setenv','LANG','C.UTF-8','--','/node','--max-old-space-size=64','/work/harness.mjs');
  const cases=task.cases.map(c=>c.input),wanted=task.cases.map(c=>c.throws?{ok:false,unchanged:true}:{ok:true,value:c.expected,unchanged:true});
  const output=await new Promise((ok,no)=>{
   const child=spawn(sandbox,args,{shell:false,stdio:['pipe','pipe','ignore'],env:{PATH:'/usr/bin:/bin'}});
   let raw='',tooLarge=false;const timer=setTimeout(()=>child.kill('SIGKILL'),15000);
   child.stdout.on('data',c=>{raw+=c;if(raw.length>200000){tooLarge=true;child.kill('SIGKILL')}});
   child.stdin.on('error',()=>{});
   child.on('error',()=>{clearTimeout(timer);no(Error('SANDBOX_START_FAILED'))});
   child.on('close',code=>{clearTimeout(timer);if(code!==0||tooLarge)no(Error('SANDBOX_OR_CANDIDATE_FAILED'));else ok(raw)});
   child.stdin.end(JSON.stringify({exportName:task.exportName,cases}));
  });
  let actual;try{actual=JSON.parse(output)}catch{throw Error('QA_OUTPUT_INVALID')}
  if(!isDeepStrictEqual(actual,wanted))throw Error('INDEPENDENT_QA_FAILED');
  const evidence={qa:'PASS',cases:cases.length,sourceSha256:sha(source),testInputSha256:sha(JSON.stringify({exportName:task.exportName,cases})),expectedSha256:sha(JSON.stringify(wanted)),actualSha256:sha(JSON.stringify(actual))};
  return evidence;
 }finally{rmSync(dir,{recursive:true,force:true})}
}
