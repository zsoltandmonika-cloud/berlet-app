// R3a candidate: a validated full snapshot at each durable revision.
// No browser tokens or SDK initialization here. Caller must supply a verified
// existing authenticated client and separately authorized MC owner identity.
import {validateStatus} from './worker-status.mjs?v=20261220-7';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const kinds=new Set(['worker-start','worker-end','commit','qa-queued','qa-running','qa-pass','qa-fail','deploy-queued','deployed','production-verified','blocked','waiting','snapshot']);
export function validateRealtimeRow(row,ownerId,ids){
 if(!row||row.owner_id!==ownerId||!ids.includes(row.mission_id)||!Number.isSafeInteger(row.revision)||row.revision<1||!uuid(row.event_key)||!kinds.has(row.kind)||typeof row.recorded_at!=='string'||!Number.isFinite(Date.parse(row.recorded_at)))return null;
 const s=row.snapshot;
 if(!s||s.id!==row.mission_id||s.evidence!==row.evidence_sha||!validateStatus({schema:1,missions:[s]}))return null;
 return {revision:row.revision,kind:row.kind,recordedAt:row.recorded_at,eventKey:row.event_key,snapshot:s};
}
export function createRealtimeSync({ownerId,missionIds,loadLatest,subscribe,onSnapshot,onState}){
 if(!uuid(ownerId)||!Array.isArray(missionIds)||!missionIds.length||!missionIds.every(x=>/^MC-\d{3,6}$/.test(x))||new Set(missionIds).size!==missionIds.length||![loadLatest,subscribe,onSnapshot,onState].every(x=>typeof x==='function'))throw Error('INVALID_REALTIME_ADAPTER');
 const revisions=new Map(), latest=new Map();let closed=false,unsubscribe=null,generation=0,connected=false;
 function accept(row,restore=false){
  const value=validateRealtimeRow(row,ownerId,missionIds);
  if(!value)return false;
  const id=value.snapshot.id,prior=latest.get(id);
  if(value.revision<=(revisions.get(id)??0)){
   if(restore&&prior&&value.revision===prior.revision&&value.eventKey===prior.eventKey)onSnapshot(prior);
   return true;
  }
  if(prior&&Date.parse(value.snapshot.observedAt)<Date.parse(prior.snapshot.observedAt))return false;
  revisions.set(id,value.revision);latest.set(id,value);onSnapshot(value);return true;
 }
 function receive(row){
  if(closed||!connected)return;
  if(!accept(row)){connected=false;generation++;onState('invalid');}
 }
 async function status(state){
  if(closed)return;
  const n=++generation;
  connected=state==='SUBSCRIBED';
  if(!connected){onState('offline');return}
  onState('catching-up');
  try{
   const rows=await loadLatest(missionIds);
   if(closed||n!==generation)return;
   if(!Array.isArray(rows)||rows.some(row=>!accept(row,true)))throw Error('INVALID_SNAPSHOT');
   // A concurrent push may already have supplied a newer full snapshot.
   onState('subscribed');
  }catch{if(!closed&&n===generation){connected=false;onState('offline')}}
 }
 return {
  start(){if(closed||unsubscribe)return;onState('connecting');unsubscribe=subscribe(receive,status);},
  stop(){if(closed)return;closed=true;connected=false;generation++;unsubscribe?.();onState('offline')}
 };
}
export function createSupabaseRealtimeTransport(client,ownerId){
 if(!uuid(ownerId)||typeof client?.channel!=='function'||typeof client?.from!=='function'||typeof client?.removeChannel!=='function')throw Error('AUTHENTICATED_CLIENT_REQUIRED');
 return {
  async loadLatest(ids){
   const rows=await Promise.all(ids.map(async id=>{
    const {data,error}=await client.from('sho_mc_realtime_events').select('owner_id,mission_id,revision,event_key,kind,recorded_at,evidence_sha,snapshot').eq('owner_id',ownerId).eq('mission_id',id).order('revision',{ascending:false}).limit(1);
    if(error||!Array.isArray(data))throw Error('SNAPSHOT_UNAVAILABLE');return data[0];
   }));
   return rows.filter(Boolean);
  },
  subscribe(receive,status){
   const channel=client.channel('sho-mc-owner-events').on('postgres_changes',{event:'INSERT',schema:'public',table:'sho_mc_realtime_events',filter:'owner_id=eq.'+ownerId},p=>receive(p.new)).subscribe(status);
   return ()=>{void client.removeChannel(channel)};
  }
 };
}
