// Server-only candidate. Tracks all provider branches within ONE admitted job.
// A stream closing, a UI disconnect, or a cancelled fetch is NOT terminal proof.
import {runSharedTask} from './controller.mjs';

export function createTaskActivity(){
  let sealed=false,pending=0,terminal=0,unknown=0;
  function snapshot(){
    return Object.freeze({sealed,pending,terminal,unknown,
      quiescent:sealed&&pending===0&&unknown===0});
  }
  function begin(){
    if(sealed)throw Error('task_activity_sealed');
    pending++;
    let settled=false;
    // The trusted transport calls this only after checking its own provider
    // response and all downstream work. Never pass a browser-supplied flag.
    return Object.freeze({finish(evidence){
      if(settled)throw Error('activity_already_settled');
      settled=true;pending--;
      if(evidence&&Object.hasOwn(evidence,'terminal')&&evidence.terminal===true)terminal++;
      else unknown++;
    }});
  }
  function seal(){sealed=true;return snapshot()}
  return Object.freeze({begin,seal,snapshot});
}

// Adapter for an entire search or draft operation, including asynchronous
// branches that outlive the first answer. A positive operation-level proof
// AND a sealed, fully settled activity ledger are required to release.
export function runTrackedTask({execute,...options}){
  if(typeof execute!=='function')return Promise.resolve(Object.freeze({ok:false,code:'unavailable'}));
  return runSharedTask({...options,execute:async context=>{
    const activity=createTaskActivity();
    try{
      const result=await execute(Object.freeze({...context,activity}));
      const state=activity.seal();
      return Object.freeze({
        terminal:!!result&&Object.hasOwn(result,'terminal')&&result.terminal===true&&state.quiescent,
        value:result?.value
      });
    }catch{
      activity.seal();
      return Object.freeze({terminal:false});
    }
  }});
}
