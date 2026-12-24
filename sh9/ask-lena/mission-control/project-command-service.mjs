// Owner-only control surface. Browser input is a command, never QA/funding
// evidence. All execution authority comes from the server composition.
const ids=['MC-002','MC-003'],guard=(ok,code)=>{if(!ok)throw Error(code)};
const states=['not-armed','queued','awaiting-qa','paused','blocked','release-review'];
export function createProjectCommandService({runtime,release=null,activationEnabled=false,developmentOnly=false}){
 guard(typeof runtime?.status==='function'&&['arm','pause','resume'].every(k=>typeof runtime[k]==='function'),'TRUSTED_RUNTIME_REQUIRED');
 function list(){
  const rows=runtime.status();guard(Array.isArray(rows)&&rows.length===2&&rows.every((r,i)=>r.requestId===ids[i]&&states.includes(r.state)),'AUTONOMOUS_STATUS_INVALID');
  return rows.map(r=>{
   const canRun=activationEnabled===true&&r.adaptersReady===true&&(!!release||developmentOnly===true);
   const commands=r.operationActive||!canRun?[]:r.state==='not-armed'&&canRun?['start']:r.state==='paused'&&canRun?['resume']:['queued','awaiting-qa'].includes(r.state)?['pause']:[];
   const tx=release?.get(r.requestId);
   return {requestId:r.requestId,state:r.state,revision:r.revision,completedMilestones:r.completedMilestones,operationActive:r.operationActive,adaptersReady:canRun,commands,releaseStage:tx?.stage??'not-started',...(typeof r.reason==='string'&&/^[A-Z_]{1,100}$/.test(r.reason)?{reason:r.reason}:{})};
  });
 }
 async function command(id,b){
  guard(ids.includes(id)&&b&&typeof b==='object'&&!Array.isArray(b)&&Object.keys(b).sort().join(',')==='action,revision'&&['start','pause','resume'].includes(b.action),'INVALID_PROJECT_COMMAND');
  const current=list().find(r=>r.requestId===id);
  guard(b.revision===current.revision,'PROJECT_REVISION_CHANGED');
  guard(current.commands.includes(b.action),'PROJECT_COMMAND_NOT_AVAILABLE');
  if(b.action==='start')await runtime.arm(id);
  else if(b.action==='pause')await runtime.pause(id,b.revision);
  else await runtime.resume(id,b.revision);
  return list().find(r=>r.requestId===id);
 }
 return {list,command};
}
