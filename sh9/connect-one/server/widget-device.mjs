// Hash-only device enrollment; native bearer is usable solely at widget snapshot route.
import {createHash} from 'node:crypto';
const T='sho_connect_one_private.widget_devices';
const hex=/^[a-f0-9]{64}$/;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export const validWidgetSecret=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{43}$/.test(s);
export function createWidgetDeviceStore({pool}){
 if(typeof pool?.query!=='function')throw Error('invalid_widget_store');
 const profileOk=p=>['z','m'].includes(p);
 async function allowed(owner,session,profile){
  const r=await pool.query('SELECT sho_connect_one_private.widget_session_allowed($1::uuid,$2::uuid,$3) AS allowed',[owner,session,profile]);return r.rows[0]?.allowed===true;
 }
 return Object.freeze({
  async enroll({ownerId,sessionId,profile,keyHash,showTitles}){
   if(!uuid.test(ownerId??'')||!uuid.test(sessionId??'')||!profileOk(profile)||!hex.test(keyHash??'')||typeof showTitles!=='boolean')throw Error('invalid_widget_request');
   if(!await allowed(ownerId,sessionId,profile))throw Error('unauthorized_profile');
   const r=await pool.query('INSERT INTO '+T+'(owner_id,session_id,profile,key_hash,show_titles,expires_at) VALUES($1,$2,$3,$4,$5,clock_timestamp()+interval \'30 days\') ON CONFLICT(owner_id,profile) DO UPDATE SET session_id=EXCLUDED.session_id,key_hash=EXCLUDED.key_hash,show_titles=EXCLUDED.show_titles,expires_at=EXCLUDED.expires_at RETURNING expires_at AS "expiresAt"',[ownerId,sessionId,profile,keyHash,showTitles]);
   return {paired:r.rowCount===1};
  },
  async revoke({ownerId,profile}){
   await pool.query('DELETE FROM '+T+' WHERE owner_id=$1 AND profile=$2',[ownerId,profile]);return {paired:false};
  },
  async authorize(secret,profile){
   if(!validWidgetSecret(secret)||!profileOk(profile))return null;
   const hash=createHash('sha256').update(secret).digest('hex');
   const r=await pool.query('SELECT owner_id AS "id",session_id AS "sessionId",show_titles AS "showTitles" FROM '+T+' WHERE key_hash=$1 AND profile=$2 AND expires_at>clock_timestamp()',[hash,profile]);
   const a=r.rows[0];if(!a||!await allowed(a.id,a.sessionId,profile))return null;
   return {id:a.id,sessionId:a.sessionId,showTitles:a.showTitles===true};
  }
 });
}
