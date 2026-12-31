// Trusted worker storage. Enrollment must follow a verified user gesture, live
// owner/session/profile authorization and exact device subscription verification.
// This module is NOT an HTTP API and does not authenticate a device by UUID alone.
const S='sho_connect_one_private.mail_notification_state',R='sho_connect_one_private.mail_notification_receipts',C='sho_connect_one_private.connections';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const validCursor=c=>c===null||typeof c==='string'&&c.length>0&&c.length<=16000&&!/[\x00-\x1f\x7f]/.test(c);
const where='owner_id=$1 AND profile=$2 AND provider=$3 AND connection_id=$4 AND device_id=$5';
function args(b){
 if(!b||!['z','m'].includes(b.profile)||!['gmail','outlook','m365'].includes(b.provider)||!['ownerId','sessionId','connectionId','deviceId'].every(k=>uuid.test(b[k]??'')))throw Error('invalid_notification_binding');
 return [b.ownerId,b.profile,b.provider,b.connectionId,b.deviceId,b.sessionId];
}
export function createMailNotificationStore({pool}){
 if(typeof pool?.query!=='function'||typeof pool?.connect!=='function')throw Error('invalid_notification_store');
 return Object.freeze({
  async enrollVerified(binding){
   const a=args(binding);
   const r=await pool.query('INSERT INTO '+S+' AS s(owner_id,profile,provider,connection_id,device_id,session_id) SELECT owner_id,profile,provider,connection_id,$5::uuid,$6::uuid FROM '+C+' WHERE owner_id=$1 AND profile=$2 AND provider=$3 AND connection_id=$4 AND status=\'active\' ON CONFLICT(owner_id,profile,provider,connection_id,device_id) DO UPDATE SET cursor=CASE WHEN s.session_id=EXCLUDED.session_id AND s.enabled THEN s.cursor ELSE NULL END,session_id=EXCLUDED.session_id,enabled=true,updated_at=clock_timestamp() RETURNING cursor',a);
   if(r.rowCount!==1)throw Error('connection_not_found');
   return {cursor:r.rows[0].cursor};
  },
  async disable(binding){
   const r=await pool.query('UPDATE '+S+' SET enabled=false,cursor=NULL,updated_at=clock_timestamp() WHERE '+where+' AND session_id=$6',args(binding));
   return r.rowCount===1;
  },
  async read(binding){
   const r=await pool.query('SELECT cursor FROM '+S+' WHERE '+where+' AND session_id=$6 AND enabled',args(binding));
   return r.rowCount===1?{cursor:r.rows[0].cursor}:null;
  },
  async commitBatch({binding,expectedCursor,nextCursor,eventKeys,signal,includeClaimedKeys=false}){
   const a=args(binding);
   if(!validCursor(expectedCursor)||!validCursor(nextCursor)||nextCursor===null||!Array.isArray(eventKeys)||eventKeys.length>100||new Set(eventKeys).size!==eventKeys.length||eventKeys.some(k=>typeof k!=='string'||!/^[0-9a-f]{64}$/.test(k))||expectedCursor===null&&eventKeys.length)throw Error('invalid_notification_commit');
   if(signal?.aborted)return {committed:false};
   const client=await pool.connect();let committed=false,destroy=false;
   try{
    await client.query('BEGIN');await client.query("SET LOCAL lock_timeout='5s'");await client.query("SET LOCAL statement_timeout='15s'");
    const row=await client.query('SELECT cursor FROM '+S+' WHERE '+where+' AND session_id=$6 AND enabled FOR UPDATE',a);
    if(row.rowCount!==1||row.rows[0].cursor!==expectedCursor||signal?.aborted){await client.query('ROLLBACK');return {committed:false}}
    let claimed=0;const claimedKeys=[];
    for(const key of eventKeys){
     const result=await client.query('INSERT INTO '+R+'(owner_id,profile,provider,connection_id,device_id,event_key) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING',[...a.slice(0,5),key]);claimed+=result.rowCount;if(result.rowCount===1&&includeClaimedKeys)claimedKeys.push(key);
    }
    await client.query('UPDATE '+S+' SET cursor=$7,updated_at=clock_timestamp() WHERE '+where+' AND session_id=$6',[...a,nextCursor]);
    if(signal?.aborted){await client.query('ROLLBACK');return {committed:false}}
    try{await client.query('COMMIT');committed=true}catch(e){destroy=true;throw e}
    return {committed:true,claimed,...(includeClaimedKeys?{claimedKeys}:{})};
   }catch(e){if(!committed)try{await client.query('ROLLBACK')}catch{destroy=true}throw e}
   finally{client.release(destroy)}
  },
  async listEnabled(limit=4){
   if(!Number.isInteger(limit)||limit<1||limit>20)throw Error('invalid_notification_limit');
   const r=await pool.query('SELECT s.owner_id AS "ownerId",s.profile,s.provider,s.connection_id AS "connectionId",s.device_id AS "deviceId",s.session_id AS "sessionId",s.cursor FROM '+S+' s JOIN '+C+' c ON c.connection_id=s.connection_id AND c.owner_id=s.owner_id AND c.profile=s.profile AND c.provider=s.provider WHERE s.enabled AND c.status=\'active\' AND c.mail_notification->\'enabled\'=\'true\'::jsonb ORDER BY s.updated_at,s.connection_id,s.device_id LIMIT $1',[limit]);return r.rows;
  },
  async preference(binding){
   const r=await pool.query('SELECT c.mail_notification AS preference FROM '+S+' s JOIN '+C+' c ON c.connection_id=s.connection_id AND c.owner_id=s.owner_id AND c.profile=s.profile AND c.provider=s.provider WHERE s.owner_id=$1 AND s.profile=$2 AND s.provider=$3 AND s.connection_id=$4 AND s.device_id=$5 AND s.session_id=$6 AND s.enabled AND c.status=\'active\'',args(binding));
   return r.rows[0]?.preference??null;
  },
  async touch(binding){
   await pool.query('UPDATE '+S+' SET updated_at=clock_timestamp() WHERE '+where+' AND session_id=$6 AND enabled',args(binding));
  },
  async pruneReceipts(){
   // Worker only accepts arrivals less than 24h old. Keep receipts 7 days.
   const r=await pool.query("DELETE FROM "+R+" WHERE created_at<clock_timestamp()-interval '7 days'");return r.rowCount;
  }
 });
}
