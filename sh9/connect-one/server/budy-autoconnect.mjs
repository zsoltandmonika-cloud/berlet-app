// BUDY AutoConnect: the browser sees only a short-lived grant and public hashes.
// A separate native-only, single-use proof prevents redeeming a captured grant.
// The existing device schema and test/activation gates are unchanged.
import {createHash,randomBytes} from 'node:crypto';
const P='sho_connect_one_private.budy_native_pairings',D='sho_connect_one_private.budy_native_devices';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const secret=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(v);
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const profileOk=p=>p==='z'||p==='m';
const hash=v=>createHash('sha256').update(v).digest('hex');
const digest=(code,keyHash,proofHash)=>hash(['sho-budy-autoconnect-v1',code,keyHash,proofHash].join(':'));
const endpointOk=v=>typeof v==='string'&&v.length>=60&&v.length<=1800;
const tokenOk=v=>typeof v==='string'&&v.length>=32&&v.length<=4096&&/^[A-Za-z0-9_:\-]+$/.test(v);
const scopeArgs=b=>[b.ownerId,b.sessionId,b.profile,b.deviceId];
export function createBudyAutoConnect({pool,authorizeProfile,random=()=>randomBytes(32).toString('base64url')}){
 if(typeof pool?.query!=='function'||typeof authorizeProfile!=='function')throw Error('invalid_notification_store');
 async function scope(session,profile,signal){
  if(!profileOk(profile)||signal?.aborted)throw Error('unauthorized_profile');
  const a=await authorizeProfile(session,profile);
  if(signal?.aborted||!uuid.test(a?.id??'')||!uuid.test(a?.sessionId??''))throw Error('unauthorized_profile');
  return {ownerId:a.id,sessionId:a.sessionId,profile};
 }
 async function same(session,b,signal){
  const a=await scope(session,b.profile,signal);
  if(a.ownerId!==b.ownerId||a.sessionId!==b.sessionId)throw Error('unauthorized_profile');
 }
 async function device({session,profile,endpoint,signal}){
  if(!endpointOk(endpoint))throw Error('invalid_notification_binding');
  const b=await scope(session,profile,signal);
  const r=await pool.query('SELECT sho_connect_one_private.resolve_mail_push_device($1::uuid,$2::uuid,$3,$4,NULL::uuid) AS id',[b.ownerId,b.sessionId,profile,endpoint]);
  const deviceId=r.rows[0]?.id;
  if(!uuid.test(deviceId??''))throw Error('notification_device_unavailable');
  await same(session,b,signal);
  return {...b,deviceId};
 }
 return Object.freeze({
  async status(input){
   if(!hex(input.keyHash))throw Error('invalid_notification_binding');
   const b=await device(input);
   const r=await pool.query('SELECT 1 FROM '+D+' d WHERE owner_id=$1 AND session_id=$2 AND profile=$3 AND device_id=$4 AND key_hash=$5 AND expires_at>clock_timestamp() AND sho_connect_one_private.resolve_mail_push_device(d.owner_id,d.session_id,d.profile,NULL,d.device_id)=d.device_id',[...scopeArgs(b),input.keyHash]);
   await same(input.session,b,input.signal);
   return {paired:r.rowCount===1};
  },
  async issue(input){
   if(!hex(input.keyHash)||!hex(input.proofHash)||input.keyHash===input.proofHash)throw Error('invalid_notification_binding');
   const b=await device(input),code=random();
   if(!secret(code))throw Error('invalid_notification_binding');
   // A valid existing lease is never replaced by AutoConnect; explicit revoke is
   // the separate recovery path if the device has lost its local credential.
   const r=await pool.query('INSERT INTO '+P+'(code_hash,owner_id,session_id,profile,device_id,expires_at) SELECT $1::text,$2::uuid,$3::uuid,$4::text,$5::uuid,clock_timestamp()+interval \'120 seconds\' WHERE sho_connect_one_private.resolve_mail_push_device($2::uuid,$3::uuid,$4::text,NULL,$5::uuid)=$5::uuid AND NOT EXISTS (SELECT 1 FROM '+D+' WHERE owner_id=$2::uuid AND profile=$4::text AND device_id=$5::uuid AND expires_at>clock_timestamp()) ON CONFLICT(owner_id,profile,device_id) DO UPDATE SET code_hash=EXCLUDED.code_hash,session_id=EXCLUDED.session_id,expires_at=EXCLUDED.expires_at',[digest(code,input.keyHash,input.proofHash),...scopeArgs(b)]);
   if(r.rowCount!==1)throw Error('notification_device_unavailable');
   await same(input.session,b,input.signal);
   return {code,expiresIn:120};
  },
  async redeem({profile,code,keyHash,proof,fcmToken,signal}){
   if(!profileOk(profile)||!secret(code)||!hex(keyHash)||!secret(proof)||!tokenOk(fcmToken)||signal?.aborted)throw Error('invalid_notification_binding');
   // Only the native process has the proof preimage. Bind both proof and
   // future lease hash to the one-use code; legacy hash(code) cannot redeem it.
   // The final ON CONFLICT guard also prevents concurrent grants replacing a
   // valid existing lease. Any new/expired registration remains disabled.
   const r=await pool.query('WITH consumed AS (DELETE FROM '+P+' p WHERE code_hash=$1 AND profile=$2 AND expires_at>clock_timestamp() AND sho_connect_one_private.resolve_mail_push_device(p.owner_id,p.session_id,p.profile,NULL,p.device_id)=p.device_id RETURNING owner_id,session_id,profile,device_id) INSERT INTO '+D+' AS d(owner_id,session_id,profile,device_id,key_hash,fcm_token,expires_at,enabled,tested_at) SELECT owner_id,session_id,profile,device_id,$3,$4,clock_timestamp()+interval \'30 days\',false,NULL FROM consumed ON CONFLICT(owner_id,profile,device_id) DO UPDATE SET session_id=EXCLUDED.session_id,key_hash=EXCLUDED.key_hash,fcm_token=EXCLUDED.fcm_token,expires_at=EXCLUDED.expires_at,enabled=false,tested_at=NULL,test_id=NULL,test_expires_at=NULL WHERE d.expires_at<=clock_timestamp() RETURNING device_id',[digest(code,keyHash,hash(proof)),profile,keyHash,fcmToken]);
   if(r.rowCount!==1)throw Error('notification_device_unavailable');
   return {paired:true,enabled:false};
  }
 });
}
