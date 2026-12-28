// Private Oracle store candidate; never expose to a public or browser API.
// Enrollment requires independent authenticated event/device verification by caller.
import {normalizeDeparturePlan,departureProbeDue,departureReceiptKey} from './departure-worker.mjs';
const P='sho_connect_one_private.departure_plans',R='sho_connect_one_private.departure_receipts',B='sho_connect_one_private.departure_probe_budget',C='sho_connect_one_private.connections';
export function createDepartureStore({pool,clock=Date.now,dailyProbeLimit=8}){
 if(typeof pool?.query!=='function'||typeof pool?.connect!=='function'||!Number.isInteger(dailyProbeLimit)||dailyProbeLimit<0||dailyProbeLimit>24)throw Error('invalid_departure_store');
 const clean=p=>{const v=normalizeDeparturePlan(p,clock());if(!v)throw Error('invalid_departure_plan');return v};
 async function transaction(fn){
  const c=await pool.connect();let destroy=false;
  try{
   await c.query('BEGIN');await c.query("SET LOCAL lock_timeout='5s'");await c.query("SET LOCAL statement_timeout='15s'");
   const result=await fn(c);
   try{await c.query('COMMIT')}catch(e){destroy=true;throw e}
   return result;
  }catch(e){try{await c.query('ROLLBACK')}catch{destroy=true}throw e}
  finally{c.release(destroy)}
 }
 async function lock(c,input){
  const p=clean(input);
  const r=await c.query('SELECT plan FROM '+P+' WHERE plan_id=$1 AND owner_id=$2 AND session_id=$3 AND profile=$4 AND provider=$5 AND connection_id=$6 AND device_id=$7 AND revision=$8 AND state=\'pending\' FOR UPDATE',[p.planId,p.ownerId,p.sessionId,p.profile,p.provider,p.connectionId,p.deviceId,p.revision]);
  const stored=normalizeDeparturePlan(r.rows[0]?.plan,clock());
  return stored&&JSON.stringify(stored)===JSON.stringify(p)?stored:null;
 }
 async function update(c,p,patch){
  const n=clean({...p,...patch,revision:p.revision+1});
  const r=await c.query('UPDATE '+P+' SET plan=$2::jsonb,revision=$3,state=$4,updated_at=clock_timestamp() WHERE plan_id=$1 AND revision=$5 RETURNING plan',[p.planId,JSON.stringify(n),n.revision,n.state,p.revision]);
  if(r.rowCount!==1)throw Error('departure_concurrent');
  return n;
 }
 return Object.freeze({
  async enrollVerified(input){
   const p=clean(input);
   if(p.state!=='pending'||p.revision!==0||p.probes!==0||p.lastProbeAt!==0||p.eventStart<=clock())throw Error('invalid_departure_enrollment');
   const key=departureReceiptKey(p);
   const r=await pool.query('INSERT INTO '+P+'(plan_id,owner_id,profile,provider,connection_id,device_id,session_id,event_key,event_start,plan,revision,state) SELECT $1,c.owner_id,c.profile,c.provider,c.connection_id,$6,$7,$8,$9,$10::jsonb,0,\'pending\' FROM '+C+' c WHERE c.owner_id=$2 AND c.profile=$3 AND c.provider=$4 AND c.connection_id=$5 AND c.status=\'active\' AND NOT EXISTS(SELECT 1 FROM '+R+' WHERE event_key=$8) ON CONFLICT DO NOTHING RETURNING plan',[p.planId,p.ownerId,p.profile,p.provider,p.connectionId,p.deviceId,p.sessionId,key,p.eventStart,JSON.stringify(p)]);
   return r.rowCount===1?p:null;
  },
  async eventStatus(binding){
   const key=departureReceiptKey(binding);
   const r=await pool.query('SELECT state,plan FROM '+P+' WHERE owner_id=$1 AND profile=$2 AND provider=$3 AND connection_id=$4 AND device_id=$5 AND session_id=$6 AND event_key=$7',[binding.ownerId,binding.profile,binding.provider,binding.connectionId,binding.deviceId,binding.sessionId,key]);
   const row=r.rows[0];
   return row?{state:row.state,dueAt:row.plan.mode==='timetable'?row.plan.timetableDeparture:row.plan.eventStart-(row.plan.travelMinutes+10)*60000}:null;
  },
  async cancelEvent(binding){
   const key=departureReceiptKey(binding);
   const r=await pool.query("UPDATE "+P+" SET state='cancelled',revision=revision+1,plan=jsonb_set(jsonb_set(plan,'{state}',to_jsonb('cancelled'::text)),'{revision}',to_jsonb(revision+1)),updated_at=clock_timestamp() WHERE owner_id=$1 AND profile=$2 AND provider=$3 AND connection_id=$4 AND device_id=$5 AND session_id=$6 AND event_key=$7 AND state='pending'",[binding.ownerId,binding.profile,binding.provider,binding.connectionId,binding.deviceId,binding.sessionId,key]);
   return r.rowCount===1;
  },
  // A confirmed calendar write invalidates only this exact authorized
  // account/event, across its devices. Never cancel unrelated plans.
  async invalidateCalendarEvent(binding){
   const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
   if(!binding||!uuid.test(binding.ownerId??'')||!uuid.test(binding.connectionId??'')||!['z','m'].includes(binding.profile)||!['gmail','outlook','m365'].includes(binding.provider)||!/^[A-Za-z0-9_+=-]{1,512}$/.test(binding.eventId??''))throw Error('invalid_departure_action');
   const r=await pool.query("UPDATE "+P+" SET state='cancelled',revision=revision+1,plan=jsonb_set(jsonb_set(plan,'{state}',to_jsonb('cancelled'::text)),'{revision}',to_jsonb(revision+1)),updated_at=clock_timestamp() WHERE owner_id=$1 AND profile=$2 AND provider=$3 AND connection_id=$4 AND plan->>'eventId'=$5 AND state='pending'",[binding.ownerId,binding.profile,binding.provider,binding.connectionId,binding.eventId]);
   return r.rowCount;
  },
  async listPending(limit=10){
   if(!Number.isInteger(limit)||limit<1||limit>20)throw Error('invalid_departure_limit');
   const r=await pool.query('SELECT p.plan FROM '+P+' p JOIN '+C+' c ON c.connection_id=p.connection_id AND c.owner_id=p.owner_id AND c.profile=p.profile AND c.provider=p.provider WHERE p.state=\'pending\' AND c.status=\'active\' AND p.event_start>$1 ORDER BY p.updated_at,p.event_start LIMIT $2',[clock()-300000,limit]);
   return r.rows.map(x=>normalizeDeparturePlan(x.plan,clock())).filter(Boolean);
  },
  async touch(plan){await pool.query('UPDATE '+P+' SET updated_at=clock_timestamp() WHERE plan_id=$1 AND owner_id=$2 AND session_id=$3 AND state=\'pending\'',[plan.planId,plan.ownerId,plan.sessionId])},
  async reserveProbe({plan,at,signal}){
   if(signal?.aborted||!dailyProbeLimit)return null;
   return transaction(async c=>{
    const p=await lock(c,plan),instant=clock();
    if(!p||signal?.aborted||!departureProbeDue(p,instant)||Math.abs(instant-at)>5000)return null;
    // UTC day and capped atomic increment shared by every worker.
    const day=new Date(instant).toISOString().slice(0,10);
    const r=await c.query('INSERT INTO '+B+' AS b(utc_day,used) VALUES($1::date,1) ON CONFLICT(utc_day) DO UPDATE SET used=b.used+1 WHERE b.used<$2 RETURNING used',[day,dailyProbeLimit]);
    if(r.rowCount!==1)return null;
    return update(c,p,{probes:p.probes+1,lastProbeAt:instant});
   });
  },
  async saveEstimate({plan,travelMinutes,signal}){
   if(signal?.aborted||!Number.isInteger(travelMinutes)||travelMinutes<1||travelMinutes>300)return null;
   return transaction(async c=>{const p=await lock(c,plan);return p&&!signal?.aborted?update(c,p,{travelMinutes}):null});
  },
  async claim({plan,receiptKey,signal}){
   if(signal?.aborted||receiptKey!==departureReceiptKey(plan))return false;
   return transaction(async c=>{
    const p=await lock(c,plan);if(!p||signal?.aborted)return false;
    const r=await c.query('INSERT INTO '+R+'(event_key) VALUES($1) ON CONFLICT DO NOTHING',[receiptKey]);
    await update(c,p,{state:'claimed'});return r.rowCount===1;
   });
  },
  async finish({plan,state,signal}){
   if(signal?.aborted||!['cancelled','expired'].includes(state))return false;
   return transaction(async c=>{const p=await lock(c,plan);if(!p||signal?.aborted)return false;await update(c,p,{state});return true});
  },
  async prune(){
   // Delete retained coordinates/event text promptly after the event. Receipts outlive plans.
   await pool.query('DELETE FROM '+P+' WHERE event_start<$1',[clock()-86400000]);
   await pool.query("DELETE FROM "+R+" WHERE created_at<clock_timestamp()-interval '7 days'");
   await pool.query("DELETE FROM "+B+" WHERE utc_day<(clock_timestamp() AT TIME ZONE 'UTC')::date-7");
  }
 });
}
