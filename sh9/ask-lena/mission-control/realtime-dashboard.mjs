// Opt-in adapter; no stored credentials, no public owner identifier, no implicit activation.
// Host must supply an authenticated SDK instance and an independently approved cost gate.
// RLS remains authoritative for all data access.
import {createRealtimeSync,createSupabaseRealtimeTransport} from './realtime-sync.mjs';
import {createRealtimeDashboardSink} from './worker-status.mjs?v=20261221-reset1';
export async function connectRealtimeDashboard({client,ownerId,costGate,makeSink=createRealtimeDashboardSink,createTransport=createSupabaseRealtimeTransport}={}){
 if(typeof costGate!=='function'||await costGate()!==true)throw Error('COST_GATE_CLOSED');
 if(typeof client?.auth?.getUser!=='function'||typeof client?.auth?.onAuthStateChange!=='function')throw Error('AUTH_CLIENT_REQUIRED');
 const {data,error}=await client.auth.getUser();
 if(error||!data?.user?.id||data.user.id!==ownerId||data.user.is_anonymous===true)throw Error('OWNER_IDENTITY_UNVERIFIED');
 const transport=createTransport(client,ownerId),sink=makeSink();
 const sync=createRealtimeSync({ownerId,missionIds:['MC-001','MC-002','MC-003'],...transport,onSnapshot:sink.onSnapshot,onState:sink.onState});
 let closed=false,authSub=null;
 function stop(){
  if(closed)return;closed=true;sync.stop();sink.close();authSub?.unsubscribe();
 }
 try{
  authSub=client.auth.onAuthStateChange((event,session)=>{
   if(event==='SIGNED_OUT'||!session?.user||session.user.id!==ownerId)queueMicrotask(stop);
  }).data.subscription;
  sync.start();
  return {stop};
 }catch(e){stop();throw e}
}
