// Review-only adapter for the v50 streaming handler, not deployed.
import {createSharedTaskCoordinator} from './controller.mjs';
import {createTaskActivity} from './stream-lifecycle.mjs';
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export async function admitSearchTask({rpc,ownerId,profile,requestId,signal,authorize}){
 const no=code=>Object.freeze({ok:false,code});
 if(typeof ownerId!=='string'||typeof requestId!=='string'||!uuid.test(ownerId)||!uuid.test(requestId)||!['zsolt','monika'].includes(profile)||
    !(signal instanceof AbortSignal)||typeof authorize!=='function'||typeof rpc!=='function')return no('denied');
 if(signal.aborted)return no('cancelled');
 const c=createSharedTaskCoordinator(rpc),scope=Object.freeze({ownerId,profile,requestId,kind:'ask'});
 let g;try{g=await c.acquire(scope)}catch{return no('coordinator_unknown')}
 if(g?.ok!==true||typeof g.fence!=='string'||!uuid.test(g.fence))return no(g?.code==='busy'?'busy':'coordinator_unknown');
 const release=async()=>{try{return (await c.release(scope,g.fence))?.ok===true}catch{return false}};
 let allowed=false;try{allowed=await authorize()===true}catch{}
 if(!allowed||signal.aborted)return no(await release()?(signal.aborted?'cancelled':'denied'):'coordinator_unknown');
 const activity=createTaskActivity();let finished=false;
 return Object.freeze({ok:true,activity,imageChildFence:g.fence,async finish(){
  if(finished)return no('already_finished');finished=true;
  if(!activity.seal().quiescent)return no('terminal_unverified');
  return await release()?Object.freeze({ok:true}):no('coordinator_unknown');
 }});
}
