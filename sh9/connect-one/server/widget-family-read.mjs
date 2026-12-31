import {createHash} from 'node:crypto';
import {validWidgetSecret} from './widget-device.mjs';

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
// Only the internal, already-authorized native device lease can request this.
// RLS independently checks lease, owner, title consent, expiry and both profile grants.
export async function readWidgetFamilyDates({pool,secret,profile,ownerId,signal}){
 if(!validWidgetSecret(secret)||!['z','m'].includes(profile)||!uuid.test(ownerId??'')||signal?.aborted)throw Error('unauthorized_profile');
 const hash=createHash('sha256').update(secret).digest('hex');
 const client=await pool.connect();
 try{
  await client.query('BEGIN READ ONLY');
  await client.query("SELECT set_config('sho.widget_key_hash',$1,true),set_config('sho.widget_profile',$2,true)",[hash,profile]);
  const result=await client.query('SELECT kind,label,month_day AS "monthDay" FROM public.sho_connect_one_family_dates_v1 WHERE owner_user_id=$1 ORDER BY month_day,kind,label LIMIT 201',[ownerId]);
  if(!Array.isArray(result.rows)||result.rows.length>200)throw Error('family_dates_unavailable');
  const rows=result.rows.map(r=>{
   if(!['birthday','nameday'].includes(r.kind)||typeof r.label!=='string'||!r.label.trim()||r.label.length>100||/[\x00-\x1f\x7f]/.test(r.label)||typeof r.monthDay!=='string'||!/^\d{2}-\d{2}$/.test(r.monthDay))throw Error('family_dates_unavailable');
   const d=new Date('2000-'+r.monthDay+'T00:00:00Z');
   if(!Number.isFinite(d.getTime())||d.toISOString().slice(5,10)!==r.monthDay)throw Error('family_dates_unavailable');
   return {kind:r.kind,label:r.label.trim(),monthDay:r.monthDay};
  });
  if(signal?.aborted)throw Error('request_aborted');
  await client.query('COMMIT');
  return rows;
 }catch(e){try{await client.query('ROLLBACK')}catch{}throw e}
 finally{client.release()}
}
