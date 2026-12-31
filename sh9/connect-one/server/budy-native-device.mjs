import {createHash,randomBytes,randomUUID} from 'node:crypto';
const P='sho_connect_one_private.budy_native_pairings',D='sho_connect_one_private.budy_native_devices';
const E='sho_connect_one_private.mail_notification_events',S='sho_connect_one_private.mail_notification_state',C='sho_connect_one_private.connections',B='sho_connect_one_private.budy_mail_preferences';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const secret=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{43}$/.test(s);
const hash=s=>createHash('sha256').update(s).digest('hex');
const hex=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const token=s=>typeof s==='string'&&s.length>=32&&s.length<=4096&&/^[A-Za-z0-9_:\-]+$/.test(s);
const profileOk=p=>p==='z'||p==='m';
const validEndpoint=s=>typeof s==='string'&&s.length>=60&&s.length<=1800;
const bindingArgs=b=>[b.ownerId,b.sessionId,b.profile,b.deviceId];
const deviceValid=b=>b&&[b.ownerId,b.sessionId,b.deviceId].every(v=>typeof v==='string'&&uuid.test(v))&&profileOk(b.profile);
// Native registration is a separate explicit permission, not an extension of widget auth.
// One-time pairing code and native bearer are hashed; FCM token is broker-only routing data.
// A newly paired phone is DISABLED until a real device test and explicit confirmation.
export function createBudyNativeDevices({pool,authorizeProfile,random=()=>randomBytes(32).toString('base64url')}){
 if(typeof pool?.query!=='function'||typeof authorizeProfile!=='function')throw Error('invalid_notification_store');
 async function scope(session,profile,signal){
  if(!profileOk(profile))throw Error('unauthorized_profile');
  const a=await authorizeProfile(session,profile);
  if(signal?.aborted||!uuid.test(a?.id??'')||!uuid.test(a?.sessionId??''))throw Error('unauthorized_profile');
  return {ownerId:a.id,sessionId:a.sessionId,profile};
 }
 async function same(session,b,signal){
  const a=await scope(session,b.profile,signal);
  if(a.ownerId!==b.ownerId||a.sessionId!==b.sessionId)throw Error('unauthorized_profile');
 }
 async function resolveDevice(b,endpoint=null,deviceId=null){
  const r=await pool.query('SELECT sho_connect_one_private.resolve_mail_push_device($1::uuid,$2::uuid,$3,$4,$5::uuid) AS id',[b.ownerId,b.sessionId,b.profile,endpoint,deviceId]);return r.rows[0]?.id??null;
 }
 return Object.freeze({
  async issue({session,profile,endpoint,signal}){
   if(!validEndpoint(endpoint))throw Error('invalid_notification_binding');
   const b=await scope(session,profile,signal),deviceId=await resolveDevice(b,endpoint);
   if(!uuid.test(deviceId??''))throw Error('notification_device_unavailable');
   await same(session,b,signal);
   const code=random();if(!secret(code))throw Error('invalid_notification_binding');
   await pool.query('INSERT INTO '+P+"(code_hash,owner_id,session_id,profile,device_id,expires_at) VALUES($1,$2,$3,$4,$5,clock_timestamp()+interval '10 minutes') ON CONFLICT(owner_id,profile,device_id) DO UPDATE SET code_hash=EXCLUDED.code_hash,session_id=EXCLUDED.session_id,expires_at=EXCLUDED.expires_at",[hash(code),b.ownerId,b.sessionId,profile,deviceId]);
   await same(session,b,signal);
   return {code,expiresIn:600};
  },
  async redeem({profile,code,keyHash,fcmToken,signal}){
   if(!profileOk(profile)||!secret(code)||!hex(keyHash)||!token(fcmToken)||signal?.aborted)throw Error('invalid_notification_binding');
   // One statement consumes the ticket and installs a disabled candidate.
   // An expired or revoked web subscription can never be used for enrollment.
   const r=await pool.query('WITH consumed AS (DELETE FROM '+P+" p WHERE code_hash=$1 AND profile=$2 AND expires_at>clock_timestamp() AND sho_connect_one_private.resolve_mail_push_device(p.owner_id,p.session_id,p.profile,NULL,p.device_id)=p.device_id RETURNING owner_id,session_id,profile,device_id) INSERT INTO "+D+" AS d(owner_id,session_id,profile,device_id,key_hash,fcm_token,expires_at,enabled,tested_at) SELECT owner_id,session_id,profile,device_id,$3,$4,clock_timestamp()+interval '30 days',false,NULL FROM consumed ON CONFLICT(owner_id,profile,device_id) DO UPDATE SET session_id=EXCLUDED.session_id,key_hash=EXCLUDED.key_hash,fcm_token=EXCLUDED.fcm_token,expires_at=EXCLUDED.expires_at,enabled=false,tested_at=NULL,test_id=NULL,test_expires_at=NULL RETURNING device_id",[hash(code),profile,keyHash,fcmToken]);
   if(r.rowCount!==1)throw Error('notification_device_unavailable');
   return {paired:true,enabled:false};
  },
  async revoke({session,profile,endpoint,signal}){
   if(!validEndpoint(endpoint))throw Error('invalid_notification_binding');
   const b=await scope(session,profile,signal),deviceId=await resolveDevice(b,endpoint);
   if(!uuid.test(deviceId??''))throw Error('notification_device_unavailable');
   await same(session,b,signal);
   // Remove outstanding pairing ticket as well as native route. Ordinary mail push remains.
   await pool.query('WITH dropped AS (DELETE FROM '+P+' WHERE owner_id=$1 AND profile=$2 AND device_id=$3) DELETE FROM '+D+' WHERE owner_id=$1 AND profile=$2 AND device_id=$3',[b.ownerId,profile,deviceId]);
   await same(session,b,signal);
   return {paired:false,enabled:false};
  },
  async beginTest({session,profile,endpoint,signal}){
   if(!validEndpoint(endpoint))throw Error('invalid_notification_binding');
   const b=await scope(session,profile,signal),deviceId=await resolveDevice(b,endpoint);
   if(!uuid.test(deviceId??''))throw Error('notification_device_unavailable');
   await same(session,b,signal);
   const id=randomUUID();
   const r=await pool.query('UPDATE '+D+" SET enabled=false,tested_at=NULL,test_id=$5,test_expires_at=clock_timestamp()+interval '60 seconds' WHERE owner_id=$1 AND session_id=$2 AND profile=$3 AND device_id=$4 AND expires_at>clock_timestamp() RETURNING fcm_token AS token",[...bindingArgs({...b,deviceId}),id]);
   if(r.rowCount!==1||!token(r.rows[0]?.token))throw Error('notification_device_unavailable');
   await same(session,b,signal);
   return {testId:id,token:r.rows[0].token};
  },
  async acknowledgeTest({profile,deviceSecret,testId,signal}){
   if(!profileOk(profile)||!secret(deviceSecret)||!uuid.test(testId??'')||signal?.aborted)throw Error('invalid_notification_binding');
   const r=await pool.query('UPDATE '+D+" d SET tested_at=clock_timestamp(),test_id=NULL,test_expires_at=NULL WHERE d.key_hash=$1 AND d.profile=$2 AND d.test_id=$3 AND d.test_expires_at>clock_timestamp() AND d.expires_at>clock_timestamp() AND NOT d.enabled AND sho_connect_one_private.resolve_mail_push_device(d.owner_id,d.session_id,d.profile,NULL,d.device_id)=d.device_id",[hash(deviceSecret),profile,testId]);
   return {tested:r.rowCount===1};
  },
  async activate({session,profile,endpoint,signal}){
   if(!validEndpoint(endpoint))throw Error('invalid_notification_binding');
   const b=await scope(session,profile,signal),deviceId=await resolveDevice(b,endpoint);
   if(!uuid.test(deviceId??''))throw Error('notification_device_unavailable');
   await same(session,b,signal);
   const r=await pool.query('UPDATE '+D+" SET enabled=true WHERE owner_id=$1 AND session_id=$2 AND profile=$3 AND device_id=$4 AND expires_at>clock_timestamp() AND tested_at>clock_timestamp()-interval '10 minutes' AND test_id IS NULL",[...bindingArgs({...b,deviceId})]);
   if(r.rowCount!==1)throw Error('notification_device_unavailable');
   await same(session,b,signal);
   return {paired:true,enabled:true};
  },
  async readRoute({binding:b,eventId,signal}){
   if(!deviceValid(b)||!uuid.test(b.connectionId??'')||!uuid.test(eventId??'')||signal?.aborted)return null;
   // The existing event-to-message mapping is required, not just a device ID.
   const r=await pool.query('SELECT d.fcm_token AS token,d.key_hash AS key_hash,p.sound FROM '+D+' d JOIN '+B+' p ON p.owner_id=d.owner_id::text AND p.profile=d.profile JOIN '+E+" e ON e.owner_id=d.owner_id::text AND e.session_id=d.session_id AND e.profile=d.profile AND e.device_id=d.device_id JOIN "+S+" s ON s.owner_id=e.owner_id AND s.session_id=e.session_id AND s.profile=e.profile AND s.device_id=e.device_id AND s.connection_id=e.connection_id AND s.provider=e.provider JOIN "+C+" c ON c.owner_id=e.owner_id AND c.profile=e.profile AND c.connection_id=e.connection_id AND c.provider=e.provider WHERE d.owner_id=$1 AND d.session_id=$2 AND d.profile=$3 AND d.device_id=$4 AND e.connection_id=$5 AND e.event_id=$6 AND e.created_at>clock_timestamp()-interval '60 seconds' AND d.enabled AND d.tested_at IS NOT NULL AND d.expires_at>clock_timestamp() AND p.enabled AND e.connection_id=ANY(p.account_ids) AND s.enabled AND c.status='active' AND c.mail_notification->'enabled'='true'::jsonb AND sho_connect_one_private.resolve_mail_push_device(d.owner_id,d.session_id,d.profile,NULL,d.device_id)=d.device_id",[...bindingArgs(b),b.connectionId,eventId]);
   const v=r.rows[0];if(signal?.aborted||r.rowCount!==1||!token(v?.token)||!hex(v.key_hash)||typeof v.sound!=='boolean')return null;
   return {...b,eventId,token:v.token,keyHash:v.key_hash,sound:v.sound,authorized:true,exclusive:true};
  },
  // A definite FCM UNREGISTERED response must restore ordinary delivery.
  // Compare both the token and the current lease hash: a late response from
  // a retired route cannot invalidate a concurrent replacement registration.
  // Internal only; not exposed by the HTTP handler or returned to a browser.
  async disableRejectedRoute({route}){
   if(!deviceValid(route)||!token(route.token)||!hex(route.keyHash))return false;
   const r=await pool.query('UPDATE '+D+' SET enabled=false,tested_at=NULL,test_id=NULL,test_expires_at=NULL WHERE owner_id=$1 AND session_id=$2 AND profile=$3 AND device_id=$4 AND fcm_token=$5 AND key_hash=$6 AND enabled',[...bindingArgs(route),route.token,route.keyHash]);
   return r.rowCount===1;
  },
  async authorizeEvent({profile,deviceSecret,eventId,signal}){
   if(!profileOk(profile)||!secret(deviceSecret)||!uuid.test(eventId??'')||signal?.aborted)return {authorized:false};
   // A native bearer can authorize a generic notification only, never read mail.
   const r=await pool.query('SELECT p.sound FROM '+D+' d JOIN '+B+' p ON p.owner_id=d.owner_id::text AND p.profile=d.profile JOIN '+E+" e ON e.owner_id=d.owner_id::text AND e.session_id=d.session_id AND e.profile=d.profile AND e.device_id=d.device_id JOIN "+S+" s ON s.owner_id=e.owner_id AND s.session_id=e.session_id AND s.profile=e.profile AND s.device_id=e.device_id AND s.connection_id=e.connection_id AND s.provider=e.provider JOIN "+C+" c ON c.owner_id=e.owner_id AND c.profile=e.profile AND c.connection_id=e.connection_id AND c.provider=e.provider WHERE d.key_hash=$1 AND d.profile=$2 AND e.event_id=$3 AND e.created_at>clock_timestamp()-interval '60 seconds' AND d.enabled AND d.tested_at IS NOT NULL AND d.expires_at>clock_timestamp() AND p.enabled AND e.connection_id=ANY(p.account_ids) AND s.enabled AND c.status='active' AND c.mail_notification->'enabled'='true'::jsonb AND sho_connect_one_private.resolve_mail_push_device(d.owner_id,d.session_id,d.profile,NULL,d.device_id)=d.device_id",[hash(deviceSecret),profile,eventId]);
   if(signal?.aborted||r.rowCount!==1||typeof r.rows[0]?.sound!=='boolean')return {authorized:false};
   return {authorized:true,sound:r.rows[0].sound};
  }
 });
}
