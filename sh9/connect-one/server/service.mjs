import {recentPageSize,createGmailReadTiming} from './gmail-read-performance.mjs';
import {createMailPageSessions} from './mail-page-session.mjs';
import {readMailboxSearchPage} from './mailbox-search.mjs';
import {validMailSearchQuery,MAIL_PAGE_SIZE} from '../mail-search-model.mjs';
import {createOutlookFolderTree} from './outlook-folder-tree.mjs';
import {createCalendarCollections,requireCalendarCollection} from './calendar-collections.mjs';
import {validCalendarCollectionId} from '../calendar-collection-id.mjs';
import {createRecipientContacts} from './recipient-contacts.mjs';
import {createExistingDraftWriter} from './mail-existing-draft.mjs';
import {createMailDraftWriter} from './mail-draft-write.mjs';
import {createMailRecipientHistory} from './mail-recipient-history.mjs';
import {createDepartureRuntime} from './departure-runtime.mjs';
import {createCalendarReminderWriter} from './calendar-reminder-write.mjs';
import {createCalendarEditWriter} from './calendar-edit-write.mjs';
import {createCalendarAttachmentService} from './calendar-file-attachment.mjs';
import {createCalendarRecipientHistory} from './calendar-recipient-history.mjs';
import {createWidgetDeviceStore} from './widget-device.mjs';
import {collectLiveWidget} from '../widget-live.mjs';
import {readWidgetFamilyDates} from './widget-family-read.mjs';
import {createMailNotificationRuntime} from './mail-notification-runtime.mjs';
import {createBudyPreferences} from './budy-mail-preferences.mjs';
import {createBudyNativeDevices} from './budy-native-device.mjs';
import {createBudyAutoConnect} from './budy-autoconnect.mjs';
import {connectionKey,projectSmartFolders} from '../smart-folders.mjs';
import {projectAccountPreferences} from '../account-preferences.mjs';
import {validGmailLabel,readGmailLabels,readGmailLabelCount} from '../gmail-folders.mjs';
import {readGmailSource} from './gmail-related.mjs';
import {GMAIL_SEND_SCOPE} from './gmail-write.mjs';
import {readGmailIdentity,createGmailWriter} from './gmail-write.mjs';
import {readReplyTargets} from './reply-target.mjs';
import {readMailIdentity} from './mail-identity.mjs';
import {normalizeGmailMessage,normalizeGmailAttachments,readGmailAttachment} from '../gmail-detail.mjs';
import {createMailWriter} from './mail-write.mjs';
import {validMailFolder,validReadableMailFolder,isProviderMailFolder,createFolderReader} from '../mail-folders.mjs';

export function projectMailCapabilities({grant,registrations,provider}){
 const writeEnabled=registrations?.[provider]?.mailWrite===true;
 const deleteEnabled=registrations?.[provider]?.mailDelete===true;
 const granted=grant?.mailCapabilities??{};
 return {
  send:granted.send===true&&writeEnabled,
  markRead:granted.markRead===true&&writeEnabled&&(provider!=='gmail'||registrations?.gmail?.markRead===true),
  delete:granted.delete===true&&deleteEnabled
 };
}
// Composition root. Server runtime supplies a dedicated PostgreSQL pool,
// configured secrets, verified SHO owner/profile authorization and OIDC verifier.
// No HTTP endpoint or public token-returning API is created here.
import {createOAuthCore} from './oauth-core.mjs';
import {createOidcVerifier} from './oidc-verifier.mjs';
import {createTokenEnvelope} from './token-envelope.mjs';
import {createProviderTokenClient} from './provider-token-client.mjs';
import {createConnectionBroker} from './connection-broker.mjs';
import {createPostgresRepository} from './postgres-repository.mjs';
import {createAccountTransport} from '../account-transport.mjs';
import {createReadAdapter} from '../provider-read.mjs';
import {collectSnapshot} from '../snapshot-sync.mjs';
import {accountKey} from '../account-model.mjs';
import {normalizeGraphMessage} from '../mail-detail.mjs';
import {normalizeAttachmentList,projectAttachmentFile} from '../mail-attachments.mjs';
export function createConnectOneService({pool,registrations,keys,activeKeyId,authorizeProfile,verifyIdentity,allowedM365Tenants=[],fetcher=globalThis.fetch,now=Date.now,mailPushSend=null,nativeWidgets=false,departurePushSend=null,departureTrafficKey=null,departureDailyProbeLimit=8,budyEnabled=false,nativePairingEnabled=false,budyNativeSender=null,budyNativeTestSender=null,nativeAutoConnectEnabled=false}){
 const browserAuthorize=authorizeProfile,widgetSessions=new WeakMap(),mailPages=createMailPageSessions({now});
 const widgetDevices=nativeWidgets?createWidgetDeviceStore({pool}):null;
 authorizeProfile=async(session,profile)=>{
  if(session&&widgetSessions.has(session))return widgetDevices.authorize(widgetSessions.get(session),profile);
  return browserAuthorize(session,profile);
 };
 const envelope=createTokenEnvelope({keys,activeKeyId});
 const stores=createPostgresRepository({pool,envelope});
 const tokenClient=createProviderTokenClient({registrations,fetcher,now});
 const oauth=createOAuthCore({registrations,transactions:stores.transactions,authorizeProfile,verifyIdentity:verifyIdentity??createOidcVerifier({fetcher,now,allowedM365Tenants}),exchange:tokenClient.exchange,vault:stores.vault,now});
 const broker=createConnectionBroker({authorizeProfile,repository:stores.repository,envelope,tokenClient,now});
 const budyDevices=budyEnabled===true&&nativePairingEnabled===true?createBudyNativeDevices({pool,authorizeProfile:browserAuthorize}):null;
 const nativeDelivery=budyDevices&&typeof budyNativeSender==='function'?{sendNative:budyNativeSender,readRoute:budyDevices.readRoute,disableRejectedRoute:budyDevices.disableRejectedRoute}:null;
 // AutoConnect is an opt-in test-only replacement for manual enrollment.
 const autoConnect=budyDevices&&nativeAutoConnectEnabled===true&&!nativeDelivery?createBudyAutoConnect({pool,authorizeProfile:browserAuthorize}):null;
 const notifications=mailPushSend?createMailNotificationRuntime({pool,repository:stores.repository,envelope,tokenClient,authorizeProfile:browserAuthorize,send:mailPushSend,fetcher,now,budyEnabled,nativeDelivery}):null;
 const departure=departurePushSend?createDepartureRuntime({pool,repository:stores.repository,envelope,tokenClient,authorizeProfile:browserAuthorize,send:departurePushSend,clock:now,fetcher,enabled:true,trafficEnabled:!!departureTrafficKey,trafficKey:departureTrafficKey,dailyProbeLimit:departureDailyProbeLimit}):null;
 const budyPrefs=budyEnabled===true?createBudyPreferences({pool,authorizeProfile:browserAuthorize}):null;
 return Object.freeze({
  notifications,departure,
  async budyNativePair(input){
   if(!budyDevices||!notifications)throw Error('notification_unavailable');
   if(['auto-status','auto-issue','auto-prepare','auto-claim'].includes(input.action)){
    if(!autoConnect)throw Error('notification_unavailable');
    if(input.action==='auto-prepare')return autoConnect.prepare(input);
    if(input.action==='auto-claim')return autoConnect.claim(input);
    return input.action==='auto-status'?autoConnect.status(input):autoConnect.issue(input);
   }
   if(input.action==='issue'){if(autoConnect)throw Error('notification_unavailable');return budyDevices.issue(input)}
   if(input.action==='revoke')return budyDevices.revoke(input);
   if(input.action==='activate'){if(!nativeDelivery)throw Error('notification_unavailable');return budyDevices.activate(input)}
   if(input.action==='test'){
    if(typeof budyNativeTestSender!=='function')throw Error('notification_unavailable');
    const t=await budyDevices.beginTest(input);
    const outcome=await budyNativeTestSender({token:t.token,payload:{kind:'sho-budy-pair-test-v1',testId:t.testId,expiresAt:now()+60000},signal:input.signal});
    return {testSent:outcome?.status==='accepted'};
   }
   throw Error('invalid_notification_binding');
  },
  async budyNativeTestAck(input){if(!budyDevices||!notifications)throw Error('notification_unavailable');return budyDevices.acknowledgeTest(input)},
  async budyNativeRedeem(input){
   if(!budyDevices||!notifications)throw Error('notification_unavailable');
   if(autoConnect){if(input.proof===undefined)throw Error('notification_unavailable');return autoConnect.redeem(input)}
   if(input.proof!==undefined)throw Error('notification_unavailable');
   return budyDevices.redeem(input);
  },
  async budyNativeAuthorize(input){if(!budyDevices||!notifications||!nativeDelivery)throw Error('notification_unavailable');return budyDevices.authorizeEvent(input)},
  async budySettings(input){if(!budyPrefs||!notifications||autoConnect&&input.preferences!==undefined)throw Error('notification_unavailable');return budyPrefs.settings(input)},
  async budyIndicator(input){if(!budyPrefs||!notifications)throw Error('notification_unavailable');return budyPrefs.indicator({...input,resolveEvent:notifications.resolveEvent})},
  async resolveBudyEvent(input){if(!notifications||budyEnabled!==true)throw Error('notification_unavailable');return notifications.resolveEvent(input)},
  begin:oauth.begin,
  complete:oauth.complete,
  async widgetPair({session,profile,action,keyHash,showTitles,signal}){
   if(!widgetDevices)throw Error('widget_device_unavailable');
   const a=await browserAuthorize(session,profile);
   if(!a?.id||!a.sessionId||signal?.aborted)throw Error('unauthorized_profile');
   const result=action==='revoke'?await widgetDevices.revoke({ownerId:a.id,profile}):await widgetDevices.enroll({ownerId:a.id,sessionId:a.sessionId,profile,keyHash,showTitles});
   const last=await browserAuthorize(session,profile);
   if(last?.id!==a.id||last?.sessionId!==a.sessionId||signal?.aborted)throw Error('unauthorized_profile');
   return result;
  },
  async nativeWidgetSnapshot({secret,profile,request,signal}){
   if(!widgetDevices)throw Error('widget_device_unavailable');
   const a=await widgetDevices.authorize(secret,profile);
   if(!a)throw Error('widget_device_denied');
   const session={};widgetSessions.set(session,secret);
   try{return await this.widgetSnapshot({session,profile,request:{...request,showTitles:request.showTitles&&a.showTitles},signal})}
   finally{widgetSessions.delete(session)}
  },
  async widgetSnapshot({session,profile,request,signal}){
   const initial=await authorizeProfile(session,profile);
   if(!initial?.id||!initial.sessionId)throw Error('unauthorized_profile');
   const authorize=async()=>{const a=await authorizeProfile(session,profile);if(a?.id!==initial.id||a?.sessionId!==initial.sessionId)throw Error('unauthorized_profile')};
   const connections=await stores.repository.listConnections({ownerId:initial.id,profile});
   let familyDates=[],familyDatesComplete=true;
   const widgetSecret=widgetSessions.get(session);
   if(widgetSecret&&request.version===2&&request.showCalendarDecorations===true&&request.showTitles===true&&initial.showTitles===true){
    try{familyDates=await readWidgetFamilyDates({pool,secret:widgetSecret,profile,ownerId:initial.id,signal})}
    catch(e){if(signal?.aborted||e?.message==='unauthorized_profile'||e?.message==='request_aborted')throw e;familyDatesComplete=false}
    await authorize();
   }
   return collectLiveWidget({profile,request,connections,authorize,now,signal,familyDates,familyDatesComplete,read:async(c,kind,window,signal)=>{
    const params={session,profile,provider:c.provider,connectionId:c.connectionId,signal,maxPages:kind==='calendar'?5:1};
    if(kind==='calendar')return this.snapshot({...params,kind,window,widgetMetadata:request.version===2&&request.showTitles&&request.showDetails});
    if(kind==='count')return this.snapshot({...params,kind:c.provider==='gmail'?'gmail-label-count':'folder-count',...(c.provider==='gmail'?{gmailLabel:'INBOX'}:{folder:'inbox'})});
    return this.snapshot({...params,kind:'mail',...(c.provider==='gmail'?{gmailLabel:'INBOX'}:request.version===2?{}:{folder:'inbox'}),widgetMetadata:request.version===2&&request.showTitles&&request.showDetails,widgetPreview:request.version===2&&request.showTitles&&request.showDetails&&request.showPreview,widgetBrandMetadata:request.version===2&&request.showTitles&&request.showDetails&&request.showBrands===true});
   }});
  },
  async smartFolders({session,profile,rules,signal}){
   if(!['z','m'].includes(profile))throw Error('unauthorized_profile');
   const first=await authorizeProfile(session,profile);
   if(!first?.id||!first.sessionId)throw Error('unauthorized_profile');
   const ensure=async()=>{const a=await authorizeProfile(session,profile);if(a?.id!==first.id||a?.sessionId!==first.sessionId)throw Error('unauthorized_profile');if(signal?.aborted)throw Error('request_aborted')};
   const filter={ownerId:first.id,profile};
   const allowedKeys=(await stores.repository.listConnections(filter)).map(connectionKey);
   await ensure();
   const data=rules===undefined?projectSmartFolders(await stores.repository.listSmartFolders(filter),{allowedKeys,dropMissing:true}):await stores.repository.saveSmartFolders({...filter,rules:projectSmartFolders(rules,{allowedKeys})});
   await ensure();return data;
  },
  async connections({session,profile}){
   if(!['z','m'].includes(profile))throw Error('unauthorized_profile');
   const first=await authorizeProfile(session,profile);
   if(!first?.id||!first.sessionId)throw Error('unauthorized_profile');
   const rows=await stores.repository.listConnections({ownerId:first.id,profile});
   const last=await authorizeProfile(session,profile);
   if(last?.id!==first.id||last?.sessionId!==first.sessionId)throw Error('unauthorized_profile');
   return rows;
  },
  async snapshot({session,profile,provider,connectionId,kind,window,maxPages,signal,messageId,attachmentId,folder,gmailLabel,mailAction,preferences,widgetMetadata=false,widgetPreview=false,widgetBrandMetadata=false,mailListMetadata=false,includeCalendarReminders=false,includeAllDay=false,calendarReminderAction,departureAction,calendarEditAction,calendarAttachmentAction,calendarId,folderTreeAction,mailRecent=false,mailQuery,mailPageToken}){
   const initial=await authorizeProfile(session,profile);
   if(typeof initial?.id!=='string'||!initial.id||typeof initial.sessionId!=='string'||!initial.sessionId)throw Error('unauthorized_profile');
   const ownerId=initial.id,sessionId=initial.sessionId;
   async function ensureSameOwner(){
    const current=await authorizeProfile(session,profile);
    if(current?.id!==ownerId||current?.sessionId!==sessionId)throw Error('unauthorized_profile');
   }
   const account={profile,provider,id:connectionId,key:accountKey(profile,provider,connectionId)};
   const collectionDirectory=()=>createCalendarCollections({account,fetcher,now,authorize:async()=>{
    await ensureSameOwner();const grant=await broker.grant({session,profile,provider,connectionId});await ensureSameOwner();return grant;
   }})({signal});
   if(kind==='outlook-folder-tree'){
    if(widgetSessions.has(session))throw Error('unauthorized_profile');
    const read=createOutlookFolderTree({account,writeEnabled:registrations[provider]?.mailWrite===true,fetcher,now,beforeWrite:ensureSameOwner,authorize:async({requiredScope}={})=>{
     await ensureSameOwner();const grant=await broker.grant({session,profile,provider,connectionId,requiredScope});await ensureSameOwner();return grant;
    }});
    const data=await read(folderTreeAction,{signal});try{await ensureSameOwner()}catch{throw Error(folderTreeAction.action==='create'?'folder_create_outcome_unknown':'unauthorized_profile')}
    return {accountKey:account.key,profile,kind,data};
   }
   if(isProviderMailFolder(folder)&&(widgetSessions.has(session)||!['mail','folder-count','mail-detail','attachment-list','attachment-file'].includes(kind)))throw Error('invalid_mail_folder');
   if(kind==='calendar-collections'){
    if(widgetSessions.has(session)||registrations[provider]?.calendarFullEdit!==true)throw Error('calendar_write_disabled');
    const data=await collectionDirectory();await ensureSameOwner();return {accountKey:account.key,profile,kind,data};
   }
   if(calendarId!==undefined){
    if(widgetSessions.has(session)||registrations[provider]?.calendarFullEdit!==true||!['calendar','calendar-edit-action'].includes(kind)||!validCalendarCollectionId(provider,calendarId))throw Error('invalid_calendar_collection');
    requireCalendarCollection(await collectionDirectory(),calendarId,{write:kind==='calendar-edit-action'});
   }
   if(kind==='departure-action'){
    if(!departure)throw Error('departure_unavailable');
    const data=await departure.action({session,profile,provider,connectionId,departureAction,signal});
    await ensureSameOwner();return {accountKey:account.key,profile,kind,data};
   }
   if(kind==='notification-device'){
    if(!notifications)throw Error('notification_unavailable');
    const data=await notifications.deviceAction({session,profile,provider,connectionId,...preferences,signal});
    await ensureSameOwner();return {accountKey:account.key,profile,kind,data};
   }
   if(kind==='account-preferences'){
    const value=projectAccountPreferences(preferences);
    const data=await stores.repository.withConnectionLock({ownerId,profile,provider,connectionId},async locked=>{
     await ensureSameOwner();if(signal?.aborted)throw Error('request_aborted');
     const row=await locked.read();if(!row||row.ownerId!==ownerId||row.profile!==profile||row.provider!==provider||row.connectionId!==connectionId)throw Error('connection_not_found');
     const saved=await locked.savePreferences(value);
     await ensureSameOwner();if(signal?.aborted)throw Error('request_aborted');return saved;
    });
    await ensureSameOwner();return {accountKey:account.key,profile,kind,data};
   }
   if(kind==='mail-identity'){
    const mailWriteEnabled=registrations[provider]?.mailWrite===true;
    const mailDeleteEnabled=registrations[provider]?.mailDelete===true;
    if(!mailWriteEnabled&&!mailDeleteEnabled)throw Error('mail_write_disabled');
    const grant=await broker.grant({session,profile,provider,connectionId,includeMailCapabilities:true});
    const address=await (provider==='gmail'?readGmailIdentity:readMailIdentity)({grant,fetcher,signal});
    await ensureSameOwner();if(signal?.aborted)throw Error('request_aborted');
    return {accountKey:account.key,profile,kind,address,capabilities:projectMailCapabilities({grant,registrations,provider})};
   }
   if(kind==='reply-target'){
    if(registrations[provider]?.mailWrite!==true)throw Error('mail_write_disabled');
    const grant=await broker.grant({session,profile,provider,connectionId,requiredScope:provider==='gmail'?GMAIL_SEND_SCOPE:'mail.send'});
    const targets=provider==='gmail'?(await readGmailSource({grant,fetcher,signal,messageId})).targets:await readReplyTargets({grant,fetcher,signal,messageId,folder});
    await ensureSameOwner();if(signal?.aborted)throw Error('request_aborted');
    return {accountKey:account.key,profile,kind,messageId,folder,targets};
   }
   if(kind==='recipient-contacts'){
    if(widgetSessions.has(session))throw Error('unauthorized_profile');
    const read=createRecipientContacts({account,enabled:registrations[provider]?.contactsRead===true,fetcher,now,authorize:async({requiredScope})=>{
     await ensureSameOwner();const grant=await broker.grant({session,profile,provider,connectionId,requiredScope});await ensureSameOwner();return grant;
    }});
    const data=await read({signal});await ensureSameOwner();return {accountKey:account.key,profile,kind,data};
   }
   if(kind==='mail-recipient-history'){
    if(widgetSessions.has(session))throw Error('unauthorized_profile');
    const read=createMailRecipientHistory({account,enabled:registrations[provider]?.mailFullCompose===true&&registrations[provider]?.mailWrite===true,fetcher,now,authorize:async()=>{
     await ensureSameOwner();const grant=await broker.grant({session,profile,provider,connectionId});await ensureSameOwner();return grant;
    }});
    const data=await read({signal});await ensureSameOwner();
    if(signal?.aborted)throw Error('request_aborted');
    return {accountKey:account.key,profile,kind,data};
   }
   if(kind==='calendar-recipient-history'){
    // Browser only; widget credentials must never request recipient history.
    if(widgetSessions.has(session))throw Error('unauthorized_profile');
    const read=createCalendarRecipientHistory({account,enabled:registrations[provider]?.calendarFullEdit===true&&registrations[provider]?.calendarWrite===true,fetcher,now,authorize:async({requiredScope})=>{
     await ensureSameOwner();const grant=await broker.grant({session,profile,provider,connectionId,requiredScope});await ensureSameOwner();return grant;
    }});
    const data=await read({signal});await ensureSameOwner();
    if(signal?.aborted)throw Error('request_aborted');
    return {accountKey:account.key,profile,kind,data};
   }
   if(kind==='calendar-file-attachment'){
    if(widgetSessions.has(session))throw Error('unauthorized_profile');
    const run=createCalendarAttachmentService({account,enabled:registrations[provider]?.calendarFullEdit===true&&registrations[provider]?.calendarWrite===true,fetcher,now,beforeWrite:ensureSameOwner,authorize:async({requiredScope})=>{
     await ensureSameOwner();const grant=await broker.grant({session,profile,provider,connectionId,requiredScope});await ensureSameOwner();return grant;
    }});
    const data=await run(calendarAttachmentAction,{signal});
    try{await ensureSameOwner()}catch{throw Error(['add','detach'].includes(calendarAttachmentAction.action)?'calendar_write_outcome_unknown':'unauthorized_profile')}
    return {accountKey:account.key,profile,kind,data};
   }
   if(kind==='calendar-edit-capabilities'){
    let write=false;
    if(registrations[provider]?.calendarFullEdit===true&&registrations[provider]?.calendarWrite===true){
     const grant=await broker.grant({session,profile,provider,connectionId,includeCalendarCapabilities:true});
     write=grant.calendarCapabilities?.write===true;
    }
    await ensureSameOwner();return {accountKey:account.key,profile,kind,write};
   }
   if(kind==='calendar-edit-action'){
    const writer=createCalendarEditWriter({account,calendarId,enabled:registrations[provider]?.calendarFullEdit===true&&registrations[provider]?.calendarWrite===true,fetcher,now,beforeWrite:ensureSameOwner,authorize:async({requiredScope})=>{
     await ensureSameOwner();const grant=await broker.grant({session,profile,provider,connectionId,requiredScope});await ensureSameOwner();return grant;
    }});
    const result=await writer(calendarEditAction,{signal});
    try{await ensureSameOwner()}catch{throw Error(calendarEditAction.action==='read'?'unauthorized_profile':'calendar_write_outcome_unknown')}
    const changed=calendarId===undefined&&result.accepted===true&&(calendarEditAction.action==='remove'||calendarEditAction.action==='rsvp'&&calendarEditAction.response==='declined'||calendarEditAction.action==='edit'&&['interval','location','recurrence'].some(k=>Object.hasOwn(calendarEditAction.fields??{},k)));
    if(changed){
     let departurePlanStatus='unavailable';
     if(departure)try{await departure.invalidateCalendarEvent({session,profile,provider,connectionId,eventId:result.eventId,ownerId,sessionId});departurePlanStatus='invalidated'}catch{}
     // Preserve the actual provider acceptance even if local invalidation
     // fails. Existing worker rechecks provider state before sending.
     return {accountKey:account.key,profile,kind,result:{...result,departurePlanStatus}};
    }
    return {accountKey:account.key,profile,kind,result,...(calendarId===undefined?{}:{calendarId})};
   }
   if(kind==='calendar-reminder-capabilities'){
    let write=false;
    if(registrations[provider]?.calendarWrite===true){
     const grant=await broker.grant({session,profile,provider,connectionId,includeCalendarCapabilities:true});
     write=grant.calendarCapabilities?.write===true;
    }
    await ensureSameOwner();return {accountKey:account.key,profile,kind,write};
   }
   if(kind==='calendar-reminder-action'){
    const writer=createCalendarReminderWriter({account,enabled:registrations[provider]?.calendarWrite===true,fetcher,now,beforeWrite:ensureSameOwner,authorize:async({requiredScope})=>{
     await ensureSameOwner();const grant=await broker.grant({session,profile,provider,connectionId,requiredScope});await ensureSameOwner();return grant;
    }});
    const result=await writer(calendarReminderAction,{signal});
    try{await ensureSameOwner()}catch{throw Error('calendar_write_outcome_unknown')}
    return {accountKey:account.key,profile,kind,result};
   }
   if(kind==='mail-full-draft'){
    if(widgetSessions.has(session)||registrations[provider]?.mailFullCompose!==true||registrations[provider]?.mailWrite!==true)throw Error('mail_write_disabled');
    const writer=(mailAction?.action==='draft-create'?createMailDraftWriter:createExistingDraftWriter)({account,enabled:true,fetcher,now,beforeWrite:ensureSameOwner,authorize:async({requiredScope})=>{
     await ensureSameOwner();const grant=await broker.grant({session,profile,provider,connectionId,requiredScope});await ensureSameOwner();return grant;
    }});
    const result=await writer(mailAction,{signal});try{await ensureSameOwner()}catch{throw Error('mail_draft_outcome_unknown')}
    return {accountKey:account.key,profile,kind,result};
   }
   if(kind==='mail-action'||kind==='mail-full-send'){
    const fullCompose=kind==='mail-full-send';
    if(fullCompose&&(widgetSessions.has(session)||registrations[provider]?.mailFullCompose!==true||!['send','reply','forward'].includes(mailAction?.action)))throw Error('mail_write_disabled');
    const writer=(provider==='gmail'?createGmailWriter:createMailWriter)({account,fullCompose,enabled:registrations[provider]?.mailWrite===true,markReadEnabled:registrations[provider]?.markRead===true,deleteEnabled:registrations[provider]?.mailDelete===true,fetcher,now,beforeWrite:ensureSameOwner,authorize:async({requiredScope})=>{await ensureSameOwner();const grant=await broker.grant({session,profile,provider,connectionId,requiredScope});await ensureSameOwner();return grant}});
    const result=await writer(mailAction,{signal});
    // A confirmed provider acceptance must not be automatically retried even if the session changed.
    try{await ensureSameOwner()}catch{throw Error('mail_action_outcome_unknown')}
    return {accountKey:account.key,profile,kind,result};
   }
   const timing=createGmailReadTiming({enabled:provider==='gmail'&&kind==='mail'&&mailRecent===true,authorize:async()=>{await ensureSameOwner();const grant=await broker.grant({session,profile,provider,connectionId});await ensureSameOwner();return grant},fetcher});
   const getJson=createAccountTransport({account,calendarId,authorize:timing.authorize,fetcher:timing.fetcher,now,serializeGrants:provider==='gmail'&&(mailRecent===true||kind==='mail-search')});
   if(kind==='mail-search'){
    if(widgetSessions.has(session)||!validMailSearchQuery(mailQuery)||folder!==undefined||gmailLabel!==undefined)throw Error('invalid_mail_search');
    const binding=JSON.stringify([ownerId,sessionId,profile,provider,connectionId,'search',mailQuery]);
    const cursor=mailPageToken===undefined?null:mailPages.read(mailPageToken,binding).cursor;
    const page=await readMailboxSearchPage({account,query:mailQuery,cursor,transport:getJson,signal});
    await ensureSameOwner();if(signal?.aborted)throw Error('request_aborted');
    if(page.next!==null&&page.next===cursor)throw Error('pagination_cycle');
    return {accountKey:account.key,profile,kind,rows:page.rows,warnings:page.warnings,nextPageToken:mailPages.issue(binding,page.next,undefined)};
   }
   if(gmailLabel!==undefined&&(provider!=='gmail'||!['mail','gmail-label-count'].includes(kind)||!validGmailLabel(gmailLabel)))throw Error('invalid_mail_folder');
   if(kind==='gmail-labels'||kind==='gmail-label-count'){
    if(provider!=='gmail'||kind==='gmail-label-count'&&!validGmailLabel(gmailLabel))throw Error('invalid_mail_folder');
    const data=kind==='gmail-labels'?await readGmailLabels(getJson,{signal}):await readGmailLabelCount(getJson,gmailLabel,{signal});
    await ensureSameOwner();if(signal?.aborted)throw Error('request_aborted');
    return {accountKey:account.key,profile,kind,data,...(gmailLabel===undefined?{}:{gmailLabel})};
   }
   if(folder!==undefined&&(!validReadableMailFolder(folder)||!['outlook','m365'].includes(provider)||kind==='calendar'))throw Error('invalid_mail_folder');
   if(kind==='folder-count'){
    if(!['outlook','m365'].includes(provider)||!validReadableMailFolder(folder))throw Error('invalid_mail_folder');
    const data=await getJson.readFolderUnread(folder,{signal});
    await ensureSameOwner();if(signal?.aborted)throw Error('request_aborted');
    return {accountKey:account.key,profile,kind,folder,data};
   }
   if(kind==='attachment-list'||kind==='attachment-file'){
    let data;
    if(provider==='gmail'){
     const raw=await getJson.readGmailMessage(messageId,{signal});
     data=kind==='attachment-list'?normalizeGmailAttachments(raw,messageId):await readGmailAttachment(raw,messageId,attachmentId,token=>getJson.readGmailAttachment(messageId,token,{signal}));
    }else{
     const raw=await getJson.readInboxAttachments(messageId,kind==='attachment-file'?attachmentId:null,{signal,folder});
     data=kind==='attachment-list'?normalizeAttachmentList(raw):projectAttachmentFile(raw,attachmentId,true);
    }
    await ensureSameOwner();if(signal?.aborted)throw Error('request_aborted');
    return {accountKey:account.key,profile,kind,messageId,data,...(folder===undefined?{}:{folder})};
   }
   if(kind==='mail-detail'){
    const detail=provider==='gmail'?normalizeGmailMessage(await getJson.readGmailMessage(messageId,{signal}),messageId):normalizeGraphMessage(await getJson.readInboxMessage(messageId,{signal,folder}),messageId);
    await ensureSameOwner();if(signal?.aborted)throw Error('request_aborted');
    return {accountKey:account.key,profile,kind,detail,...(folder===undefined?{}:{folder})};
   }
   const browserMail=kind==='mail'&&mailListMetadata===true&&!widgetSessions.has(session);
   // Opt-in from a compatible browser release only. Keep the existing contract
   // unchanged until provider-wide search is available and verified.
   if(mailRecent===true&&!browserMail)throw Error('invalid_snapshot');
   const recentBinding=JSON.stringify([ownerId,sessionId,profile,provider,connectionId,'recent',folder??null,gmailLabel??null]);
   if(mailPageToken!==undefined&&mailRecent!==true)throw Error('invalid_snapshot');
   const continuation=mailRecent===true&&mailPageToken!==undefined?mailPages.read(mailPageToken,recentBinding):null;
   const mailSince=mailRecent===true?(continuation?.mailSince??new Date(now()-90*86400000).toISOString()):undefined;
   const adapter=folder!==undefined&&kind==='mail'?createFolderReader({folder,transport:getJson,mailListMetadata:browserMail,mailSince}):createReadAdapter({provider,getJson,calendarId,gmailLabel,mailSince,widgetMetadata:widgetMetadata||browserMail,widgetPreview:widgetPreview||browserMail,mailListMetadata:browserMail,widgetBrandMetadata:kind==='mail'&&widgetMetadata===true&&widgetBrandMetadata===true,includeCalendarReminders,includeAllDay:includeAllDay===true&&kind==='calendar'&&!widgetSessions.has(session),onMailPagingRejected:shape=>console.warn('CONNECT_ONE_MAIL_PAGING_DIAG '+shape),verifyMailNext:getJson.verifyInboxNext});
   let result;
   try{
    result=await collectSnapshot({account,adapter,kind,window,maxPages,signal,...(mailSince===undefined?{}:{mailPageSize:recentPageSize(provider,MAIL_PAGE_SIZE),initialMailCursor:continuation?.cursor??null,returnMailCursor:true})});
    await ensureSameOwner();timing.finish('ok');
   }catch(e){timing.finish('failed');throw e}
   const {mailCursor,...publicResult}=result;
   const nextPageToken=mailRecent===true?mailPages.issue(recentBinding,mailCursor,mailSince):undefined;
   return {...publicResult,...(mailRecent===true?{nextPageToken}:{}),...(calendarId===undefined?{}:{calendarId}),...(folder===undefined?{}:{folder}),...(gmailLabel===undefined?{}:{gmailLabel})};
  },
  purgeExpiredTransactions:stores.transactions.purgeExpired
 });
}
