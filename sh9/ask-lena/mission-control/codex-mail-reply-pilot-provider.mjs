// Real provider transport for the one fixed worker pilot. Not activated on import.
import {spawn,spawnSync} from 'node:child_process';
import {homedir,tmpdir} from 'node:os';
import {join} from 'node:path';
import {mkdtemp,rm} from 'node:fs/promises';
import {smokeArgs,readOwner,verifyConfig} from './oracle-live-codex-smoke.mjs';
import {runPlanProtocol} from './codex-plan-source-adapter.mjs';
import {pilotDraft} from './codex-mail-reply-pilot.mjs';
import {promptFor} from './dynamic-missions.mjs';
const approvedPrompt=promptFor(pilotDraft(),pilotDraft().tasks[0],null);
const need=(ok,code)=>{if(!ok)throw Error(code)};
export async function inspectPilotProvider(){
 need(process.platform==='linux'&&process.getuid()!==0,'OWNER_LOCAL_LINUX_REQUIRED');
 const expectedEmail=readOwner();verifyConfig();
 const home=homedir(),bin=join(home,'.local/node/bin'),binary=join(bin,'codex');
 const env={HOME:home,CODEX_HOME:join(home,'.codex'),PATH:bin+':/usr/bin:/bin',LANG:'C.UTF-8'};
 const version=spawnSync(binary,['--version'],{env,encoding:'utf8',timeout:10000});
 need(version.status===0&&/\b0\.179\.0\b/.test(version.stdout),'CODEX_VERSION_CHANGED');
 return {expectedEmail,env,binary};
}
async function invoke({prompt,authorize,dryRun}){
 need(dryRun===true||(prompt===approvedPrompt&&typeof authorize==='function'),'PILOT_SCOPE_ONLY');
 const {expectedEmail,env,binary}=await inspectPilotProvider();
 const cwd=await mkdtemp(join(tmpdir(),'sho-mc-engine-pilot-'));
 try{
  const child=spawn(binary,smokeArgs(cwd),{cwd,shell:false,stdio:['pipe','pipe','pipe'],env});
  return await runPlanProtocol(child,{cwd,expectedEmail,taskPrompt:prompt,authorize,dryRun,timeoutMs:150000});
 }finally{await rm(cwd,{recursive:true,force:true})}
}
export const dryRunPilotProvider=()=>invoke({dryRun:true});
export const executePilotProvider=({prompt,authorize}={})=>invoke({prompt,authorize,dryRun:false});
