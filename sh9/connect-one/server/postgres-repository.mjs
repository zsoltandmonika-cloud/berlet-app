import {projectSmartFolders} from '../smart-folders.mjs';
import {projectAccountPreferences} from '../account-preferences.mjs';
// Server-only repository; inject a PostgreSQL Pool connected as dedicated broker role.
// Do not use the Supabase Data API or a privileged database owner.
import {randomUUID} from 'node:crypto';
const T='sho_connect_one_private.oauth_transactions', C='sho_connect_one_private.connections';
const filterSql='owner_id=$1 AND profile=$2 AND provider=$3 AND connection_id=$4';
const filterArgs=f=>[f.ownerId,f.profile,f.provider,f.connectionId];
const txProjection='owner_id AS "ownerId",session_id AS "sessionId",profile,provider,verifier,nonce,redirect_uri AS "redirectUri",client_id AS "clientId",expires_at_ms AS "expiresAt"';
const connProjection='owner_id AS "ownerId",profile,provider,connection_id AS "connectionId",issuer,subject,status,envelope';
function expectOne(result){if(result.rowCount!==1)throw Error('connection_storage_failed')}
export function createPostgresRepository({pool,envelope}){
 if(typeof pool?.query!=='function'||typeof pool?.connect!=='function'||typeof envelope?.seal!=='function')throw Error('invalid_repository_dependencies');
 const transactions=Object.freeze({
  async put(hash,tx){
   await pool.query('INSERT INTO '+T+' (state_hash,owner_id,session_id,profile,provider,verifier,nonce,redirect_uri,client_id,expires_at_ms) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[hash,tx.ownerId,tx.sessionId,tx.profile,tx.provider,tx.verifier,tx.nonce,tx.redirectUri,tx.clientId,tx.expiresAt]);
  },
  async take(hash,b){
   const r=await pool.query('DELETE FROM '+T+' WHERE state_hash=$1 AND owner_id=$2 AND session_id=$3 AND profile=$4 AND provider=$5 AND expires_at_ms>$6 AND expires_at_ms>extract(epoch FROM clock_timestamp())*1000 RETURNING '+txProjection,[hash,b.ownerId,b.sessionId,b.profile,b.provider,b.now]);
   if(!r.rows.length)return null;
   const row=r.rows[0];return {...row,expiresAt:Number(row.expiresAt)};
  },
  async purgeExpired(){
   const r=await pool.query('DELETE FROM '+T+' WHERE expires_at_ms<=extract(epoch FROM clock_timestamp())*1000');
   return r.rowCount;
  }
 });
 const vault=Object.freeze({
  async save(data){
   const context={ownerId:data.ownerId,profile:data.profile,provider:data.provider,issuer:data.issuer,subject:data.subject};
   const sealed=envelope.seal(context,data);
   const r=await pool.query('INSERT INTO '+C+' (connection_id,owner_id,profile,provider,issuer,subject,envelope) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb) ON CONFLICT (owner_id,profile,provider,issuer,subject) DO UPDATE SET envelope=EXCLUDED.envelope,status=\'active\',updated_at=clock_timestamp() RETURNING connection_id AS "connectionId"',[randomUUID(),context.ownerId,context.profile,context.provider,context.issuer,context.subject,JSON.stringify(sealed)]);
   expectOne(r);return {connectionId:r.rows[0].connectionId};
  }
 });
 const repository=Object.freeze({
  async listSmartFolders({ownerId,profile}){
   const r=await pool.query('SELECT rules FROM sho_connect_one_private.smart_folders WHERE owner_id=$1 AND profile=$2',[ownerId,profile]);
   return projectSmartFolders(r.rows[0]?.rules??[]);
  },
  async saveSmartFolders({ownerId,profile,rules}){
   const value=projectSmartFolders(rules);
   const r=await pool.query('INSERT INTO sho_connect_one_private.smart_folders(owner_id,profile,rules) VALUES ($1,$2,$3::jsonb) ON CONFLICT(owner_id,profile) DO UPDATE SET rules=EXCLUDED.rules RETURNING rules',[ownerId,profile,JSON.stringify(value)]);
   expectOne(r);return projectSmartFolders(r.rows[0].rules);
  },
  async listConnections({ownerId,profile}){
   const r=await pool.query('SELECT connection_id AS "connectionId",provider,profile,status,display_name AS name,display_color AS color,mail_signature AS signature,mail_notification AS notifications FROM '+C+' WHERE owner_id=$1 AND profile=$2 ORDER BY connection_id',[ownerId,profile]);
   return r.rows.map(({connectionId,provider,profile,status,name,color,signature,notifications})=>({connectionId,provider,profile,status,preferences:projectAccountPreferences({name,color,signature,...(notifications===null?{}:{notifications})})}));
  },
  async withConnectionLock(filter,fn){
   const args=filterArgs(filter),client=await pool.connect();
   let done=false,commitStarted=false,active=false,destroy=false;
   try{
    await client.query('BEGIN');
    await client.query("SET LOCAL lock_timeout='5s'");
    await client.query("SET LOCAL statement_timeout='20s'");
    await client.query("SET LOCAL idle_in_transaction_session_timeout='35s'");
    const r=await client.query('SELECT '+connProjection+' FROM '+C+' WHERE '+filterSql+' FOR UPDATE',args);
    let row=r.rows[0]??null;
    active=true;
    function check(){if(!active||!row)throw Error('connection_not_found')}
    const result=await fn(Object.freeze({
     async read(){if(!active)throw Error('lock_closed');return row},
     async savePreferences(input){
      check();const p=projectAccountPreferences(input);
      const result=await client.query('UPDATE '+C+' SET display_name=$5,display_color=$6,mail_signature=$7,mail_notification=COALESCE($8::jsonb,mail_notification) WHERE '+filterSql,[...args,p.name,p.color,p.signature,p.notifications===undefined?null:JSON.stringify(p.notifications)]);expectOne(result);
      if(p.notifications?.enabled===false)await client.query('UPDATE sho_connect_one_private.mail_notification_state SET enabled=false,cursor=NULL,updated_at=clock_timestamp() WHERE '+filterSql,args);
      return p;
     },
     async saveEnvelope(sealed){check();const result=await client.query('UPDATE '+C+' SET envelope=$5::jsonb,updated_at=clock_timestamp() WHERE '+filterSql,[...args,JSON.stringify(sealed)]);expectOne(result);row={...row,envelope:sealed}},
     async markReauthenticationRequired(){check();const result=await client.query('UPDATE '+C+" SET status='reauthentication_required',updated_at=clock_timestamp() WHERE "+filterSql,args);expectOne(result);row={...row,status:'reauthentication_required'}}
    }));
    active=false;
    commitStarted=true;await client.query('COMMIT');done=true;return result;
   }catch(error){
    if(!done)try{await client.query('ROLLBACK')}catch{destroy=true}
    if(commitStarted)destroy=true;
    throw error;
   }finally{active=false;client.release(destroy)}
  }
 });
 return Object.freeze({transactions,vault,repository});
}
