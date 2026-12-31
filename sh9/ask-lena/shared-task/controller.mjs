// Server-only integration candidate. Not imported by the production Edge Function.
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const validId = x => typeof x === 'string' && uuid.test(x);
const blocked = code => Object.freeze({ok:false,code});
const zeroCredit = Object.freeze({mailConsent:true,generationEntitled:true,zeroIncrementalCost:true,
  creditUse:false,paidFallback:false,autoPurchase:false,autoReset:false,retries:0,
  tools:false,externalContext:false,retention:false,training:false,contentLogging:false,draftOnly:true});
function validPolicy(policy) {
  return !!policy && Object.entries(zeroCredit).every(([k,v])=>Object.hasOwn(policy,k)&&policy[k]===v);
}
function scopeOf(value) {
  if(!value||!validId(value.ownerId)||!validId(value.requestId)||
    !['zsolt','monika'].includes(value.profile)||!['ask','smart_reply'].includes(value.kind))
    throw Error('invalid_scope');
  return Object.freeze({ownerId:value.ownerId,requestId:value.requestId,profile:value.profile,kind:value.kind});
}
// All dependencies are server-owned. authorize checks the authenticated session
// and scope; for smart_reply it also verifies the RC3 message binding/consent.
// The coordinator must be durable and global across Edge isolates, not a local mutex.
// execute must return terminal:true ONLY on authoritative quiescence of all
// provider/worker activity. A browser abort or HTTP timeout is not that evidence.
export async function runSharedTask({scope:raw,signal,authorize,coordinator,execute}) {
  let scope;
  try { scope=scopeOf(raw); } catch { return blocked('invalid_scope'); }
  if(!(signal instanceof AbortSignal)||typeof authorize!=='function'||
    typeof coordinator?.acquire!=='function'||typeof coordinator?.release!=='function'||
    typeof execute!=='function')return blocked('unavailable');
  if(signal.aborted)return blocked('cancelled');
  let auth;
  try { auth=await authorize(scope); } catch { return blocked('unavailable'); }
  if(!auth||!Object.hasOwn(auth,'allowed')||auth.allowed!==true||
    (scope.kind==='smart_reply'&&!validPolicy(auth.policy)))return blocked('denied');
  if(signal.aborted)return blocked('cancelled');
  let grant;
  try { grant=await coordinator.acquire(scope); } catch { return blocked('coordinator_unknown'); }
  if(grant?.ok===false&&grant.code==='busy')return blocked('busy');
  if(grant?.ok!==true||!validId(grant.fence))return blocked('coordinator_unknown');
  const fence=grant.fence;
  async function release(){
    try { return (await coordinator.release(scope,fence))?.ok===true; } catch { return false; }
  }
  // The slot belongs to this task; no dispatch happened yet.
  if(signal.aborted)return blocked(await release()?'cancelled':'coordinator_unknown');
  // Permission could change while waiting for the global lock.
  try { auth=await authorize(scope); } catch { auth=null; }
  if(!auth||!Object.hasOwn(auth,'allowed')||auth.allowed!==true||
    (scope.kind==='smart_reply'&&!validPolicy(auth.policy))||signal.aborted)
    return blocked(await release()?(signal.aborted?'cancelled':'denied'):'coordinator_unknown');
  let result;
  try { result=await execute(Object.freeze({scope,signal})); }
  catch { return blocked('terminal_unverified'); }
  // Deliberately retain the slot if remote quiescence cannot be verified.
  if(result?.terminal!==true)return blocked('terminal_unverified');
  if(!await release())return blocked('coordinator_unknown');
  if(signal.aborted)return blocked('cancelled');
  return Object.freeze({ok:true,value:result.value});
}
// An authenticated server RPC client, never a browser client. No content or
// provider keys are included in lock RPCs. The DB owns the global slot.
export function createSharedTaskCoordinator(rpc){
  if(typeof rpc!=='function')throw Error('invalid_rpc');
  const call=(op,s,fence=null)=>rpc('sho_lena_shared_task_v1',{
    p_op:op,p_uid:s.ownerId,p_profile:s.profile,p_kind:s.kind,
    p_request:s.requestId,p_fence:fence
  });
  return Object.freeze({acquire:s=>call('acquire',s),release:(s,f)=>call('release',s,f)});
}
