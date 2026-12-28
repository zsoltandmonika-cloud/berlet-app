import {G_CONTACT_SCOPE,MS_CONTACT_SCOPE} from './recipient-contacts.mjs';
import {G_CALENDAR_WRITE_SCOPE,MS_CALENDAR_WRITE_SCOPE} from './calendar-reminder-write.mjs';
import {GMAIL_SEND_SCOPE,GMAIL_MODIFY_SCOPE} from './gmail-write.mjs';
// Server-only connection broker. The repository must provide an exclusive
// cross-process lock, ownership-filtered reads and atomic durable updates.
// Never return grants through an HTTP endpoint; inject into server transport.
import {accountKey} from '../account-model.mjs';
function validId(v){return typeof v==='string'&&v.length>0&&v.length<=512}
export function createConnectionBroker({authorizeProfile,repository,envelope,tokenClient,now=Date.now}){
 if(typeof authorizeProfile!=='function'||typeof repository?.withConnectionLock!=='function'||typeof envelope?.open!=='function'||typeof envelope?.seal!=='function'||typeof tokenClient?.refresh!=='function')throw Error('invalid_broker_dependencies');
 return Object.freeze({
  async grant({session,profile,provider,connectionId,requiredScope,includeMailCapabilities=false,includeCalendarCapabilities=false}){
   if(!['z','m'].includes(profile)||!['gmail','outlook','m365'].includes(provider)||!validId(connectionId))throw Error('invalid_connection');
   const owner=await authorizeProfile(session,profile);
   if(!validId(owner?.id))throw Error('unauthorized_profile');
   const filter={ownerId:owner.id,profile,provider,connectionId};
   const result=await repository.withConnectionLock(filter,async locked=>{
    // Recheck the authenticated owner after acquiring the lock.
    const current=await authorizeProfile(session,profile);
    if(current?.id!==owner.id)throw Error('unauthorized_profile');
    const row=await locked.read();
    if(!row||row.ownerId!==owner.id||row.profile!==profile||row.provider!==provider||row.connectionId!==connectionId)throw Error('connection_not_found');
    if(row.status!=='active')throw Error('reauthentication_required');
    const context={ownerId:row.ownerId,profile:row.profile,provider:row.provider,issuer:row.issuer,subject:row.subject};
    let grant=envelope.open(context,row.envelope);
    if(grant.expiresAt<=now()+120000){
     try{grant=await tokenClient.refresh({provider,grant})}
     catch(err){
      if(err?.message==='reauthentication_required'){
       await locked.markReauthenticationRequired();
       return {denied:'reauthentication_required'};
      }
      throw err;
     }
     if(!Number.isFinite(grant.expiresAt)||grant.expiresAt<=now()+30000)throw Error('invalid_refresh_grant');
     // A failed save must never expose an uncommitted rotated token.
     await locked.saveEnvelope(envelope.seal(context,grant));
    }
    // Preserve a successfully rotated token even if final authorization fails.
    let finalOwner;try{finalOwner=await authorizeProfile(session,profile)}catch{return {denied:'unauthorized_profile'}}
    if(finalOwner?.id!==owner.id)return {denied:'unauthorized_profile'};
    const calendarScope=provider==='gmail'?G_CALENDAR_WRITE_SCOPE:MS_CALENDAR_WRITE_SCOPE;
    if(requiredScope===calendarScope&&!grant.scopes.includes(calendarScope))return {denied:'calendar_write_consent_required'};
    const contactScope=provider==='gmail'?G_CONTACT_SCOPE:MS_CONTACT_SCOPE;
    if(requiredScope===contactScope&&!grant.scopes.includes(contactScope))return {denied:'contacts_consent_required'};
    if(requiredScope!==undefined&&requiredScope!==calendarScope&&requiredScope!==contactScope&&(!(provider==='gmail'?[GMAIL_SEND_SCOPE,GMAIL_MODIFY_SCOPE]:['mail.send','mail.readwrite']).includes(requiredScope)||!grant.scopes.includes(requiredScope)&&!(provider==='gmail'&&requiredScope===GMAIL_SEND_SCOPE&&grant.scopes.includes(GMAIL_MODIFY_SCOPE))))return {denied:'mail_write_consent_required'};
    return {accountKey:accountKey(profile,provider,connectionId),accessToken:grant.accessToken,expiresAt:grant.expiresAt,...(requiredScope===undefined?{}:{scopes:[requiredScope]}),...(includeCalendarCapabilities?{calendarCapabilities:{write:grant.scopes.includes(calendarScope)}}:{}),...(includeMailCapabilities?{mailCapabilities:{send:grant.scopes.includes(provider==='gmail'?GMAIL_SEND_SCOPE:'mail.send')||provider==='gmail'&&grant.scopes.includes(GMAIL_MODIFY_SCOPE),markRead:grant.scopes.includes(provider==='gmail'?GMAIL_MODIFY_SCOPE:'mail.readwrite'),delete:grant.scopes.includes(provider==='gmail'?GMAIL_MODIFY_SCOPE:'mail.readwrite')}}:{})};
   });
   // Denial is raised only after the durable transaction commits.
   if(result.denied)throw Error(result.denied);
   return result;
  }
 });
}
