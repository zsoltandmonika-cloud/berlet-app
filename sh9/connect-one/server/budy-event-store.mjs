import {validGmailMessageId} from '../gmail-detail.mjs';
import {validGraphMessageId} from '../mail-detail.mjs';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const E='sho_connect_one_private.mail_notification_events', S='sho_connect_one_private.mail_notification_state', C='sho_connect_one_private.connections';
const validItem=(p,id)=>p==='gmail'?validGmailMessageId(id):['outlook','m365'].includes(p)&&validGraphMessageId(id);
export function createBudyEventStore({pool}){
 if(typeof pool?.query!=='function')throw Error('invalid_notification_store');
 return Object.freeze({
  async record({binding:b,eventId,itemId}){
   if(!b||!['z','m'].includes(b.profile)||![b.ownerId,b.sessionId,b.connectionId,b.deviceId,eventId].every(v=>typeof v==='string'&&uuid.test(v))||!validItem(b.provider,itemId))throw Error('invalid_notification_binding');
   const r=await pool.query('INSERT INTO '+E+'(event_id,owner_id,profile,provider,connection_id,device_id,session_id,item_id) SELECT $1,s.owner_id,s.profile,s.provider,s.connection_id,s.device_id,s.session_id,$8 FROM '+S+' s JOIN '+C+" c ON c.owner_id=s.owner_id AND c.profile=s.profile AND c.provider=s.provider AND c.connection_id=s.connection_id WHERE s.owner_id=$2 AND s.profile=$3 AND s.provider=$4 AND s.connection_id=$5 AND s.device_id=$6 AND s.session_id=$7 AND s.enabled AND c.status='active' AND c.mail_notification->'enabled'='true'::jsonb ON CONFLICT DO NOTHING",[eventId,b.ownerId,b.profile,b.provider,b.connectionId,b.deviceId,b.sessionId,itemId]);
   return r.rowCount===1;
  },
  async resolve({ownerId,sessionId,profile,eventId}){
   if(![ownerId,sessionId,eventId].every(v=>typeof v==='string'&&uuid.test(v))||!['z','m'].includes(profile))throw Error('invalid_notification_binding');
   const r=await pool.query('SELECT e.provider,e.connection_id AS "connectionId",e.device_id AS "deviceId",e.item_id AS "itemId" FROM '+E+' e JOIN '+S+' s USING(owner_id,profile,provider,connection_id,device_id,session_id) JOIN '+C+" c ON c.owner_id=e.owner_id AND c.profile=e.profile AND c.provider=e.provider AND c.connection_id=e.connection_id WHERE e.event_id=$1 AND e.owner_id=$2 AND e.session_id=$3 AND e.profile=$4 AND e.created_at>clock_timestamp()-interval '24 hours' AND s.enabled AND c.status='active' AND c.mail_notification->'enabled'='true'::jsonb",[eventId,ownerId,sessionId,profile]);
   const v=r.rows[0];return r.rowCount===1&&v&&uuid.test(v.connectionId??'')&&uuid.test(v.deviceId??'')&&validItem(v.provider,v.itemId)?v:null;
  },
  async prune(){await pool.query("DELETE FROM "+E+" WHERE created_at<=clock_timestamp()-interval '24 hours'")}
 });
}
