// Candidate scheduler composition. Not wired to hosted-start until the verified
// background event reader, traffic adapter, user enrollment and push receiver exist.
import {runDepartureTick} from './departure-worker.mjs';
export function createDepartureScheduler({store,authorize,readEvent,estimateRoad,send,clock=Date.now,enabled=false}){
 if(!store||!['listPending','reserveProbe','saveEstimate','claim','finish','touch','prune'].every(k=>typeof store[k]==='function')||![authorize,readEvent,estimateRoad,send,clock].every(x=>typeof x==='function'))throw Error('invalid_departure_scheduler');
 let active=null,timer=null,controller=null,stopped=false;
 async function tick(){
  if(!enabled||stopped)return {processed:0,failed:0};
  if(active)return active;
  controller=new AbortController();const signal=controller.signal;
  active=(async()=>{
   let processed=0,failed=0;
   for(const plan of await store.listPending()){
    if(signal.aborted)break;
    try{
     await runDepartureTick({plan,authorize,readEvent,estimateRoad,send,reserveProbe:store.reserveProbe,saveEstimate:store.saveEstimate,claim:store.claim,finish:store.finish,clock,signal:AbortSignal.any([signal,AbortSignal.timeout(45000)])});
     processed++;
    }catch{failed++}
    finally{await store.touch(plan)}
   }
   await store.prune();
   return {processed,failed};
  })();
  try{return await active}finally{active=null;controller=null}
 }
 return Object.freeze({
  tick,
  start(){if(!enabled||stopped||timer)return false;timer=setInterval(()=>tick().catch(()=>console.error('CONNECT_ONE_DEPARTURE_TICK_FAILED')),60000);timer.unref?.();return true},
  async stop(){stopped=true;if(timer)clearInterval(timer);timer=null;controller?.abort();try{await active}catch{}}
 });
}
