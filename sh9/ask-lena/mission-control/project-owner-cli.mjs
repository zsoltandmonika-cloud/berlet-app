// Owner-only local diagnostics and planning; no inference entry point in this CLI.
import {createOwnerProjectRuntime} from './project-owner-runtime.mjs';
try{
 if(process.platform!=='linux'||process.getuid()===0)throw Error('OWNER_LOCAL_LINUX_REQUIRED');
 process.umask(0o077);
 const [action,id,...extra]=process.argv.slice(2);
 if(extra.length||!['status','prepare'].includes(action)||(action==='status'&&id!==undefined)||(action==='prepare'&&!['MC-002','MC-003'].includes(id)))throw Error('INVALID_PROJECT_COMMAND');
 const runtime=createOwnerProjectRuntime();
 const output=action==='status'?runtime.list():[await runtime.prepare(id)];
 for(const x of output)console.log(x.requestId+' PLAN='+(x.plan?.status??'NOT_FOUND')+' FILES='+(x.plan?.files??0)+' BATCHES='+(x.plan?.batches??0)+' EXECUTION='+(x.execution?.status??'NOT_STARTED'));
 console.log('PRODUCTION_WRITES=NO AI_CALLS=NOT_STARTED');
}catch(e){
 console.error('PROJECT_RUNTIME_HOLD='+(/^[A-Z_]{1,100}$/.test(e?.message??'')?e.message:'RUNTIME_UNAVAILABLE'));
 process.exitCode=1;
}
