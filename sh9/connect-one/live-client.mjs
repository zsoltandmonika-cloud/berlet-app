import {canonicalComposeRequest,checkComposeResponse,COMPOSE_CONSENT} from './mail-smart-compose.mjs';
import {projectBudySettings} from './budy-mail-settings-v1.mjs';
import {validateFolderTreeAction,projectFolderTreeResult} from './outlook-folder-tree-model.mjs?v=20261228-bootfix-2';
import {validCalendarCollectionId,projectCalendarCollections} from './calendar-collection-id.mjs';
import {projectWidgetRequest} from './widget-live.mjs';
import {projectSmartFolders} from './smart-folders.mjs';
import {projectAccountPreferences} from './account-preferences.mjs';
import {validGmailLabel,projectGmailLabels} from './gmail-folders.mjs';
import {validGmailMessageId,validGmailPartId} from './gmail-detail.mjs';
import {validMailFolder,validReadableMailFolder,projectFolderUnread} from './mail-folders.mjs?v=20261228-bootfix-2';
import {validAttachmentId,projectAttachmentList,projectAttachmentFile} from './mail-attachments.mjs';
// Authenticated live Connect One client. Instantiate only with trusted deployment configuration.
// Never persist provider tokens, SHO session tokens, or mailbox/calendar data here.
import {accountKey,normalizeRecord} from './account-model.mjs?v=20261231-praxis-hint';
import {validGraphMessageId,projectMessageDetail} from './mail-detail.mjs';
import {validMailPageToken,validMailSearchQuery,projectMailSearchRow,MAIL_PAGE_SIZE} from './mail-search-model.mjs?v=20270101-mail-window-search';
const providers=new Set(['gmail','outlook','m365']), profiles=new Set(['z','m']);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const statePattern=/^[A-Za-z0-9_-]{43}$/;
const knownErrors=new Set(['invalid_mail_search','mail_page_expired','invalid_folder_tree_action','invalid_folder_tree_response','folder_create_outcome_unknown','invalid_calendar_collection','calendar_collection_unavailable','calendar_secondary_meeting_unsupported','contacts_consent_required','invalid_calendar_attachment','calendar_binary_attachment_unsupported','invalid_calendar_recurrence','calendar_recurrence_unsupported','invalid_recipient_history','recipient_history_unavailable','invalid_calendar_edit_action','calendar_edit_confirmation_required','calendar_guest_confirmation_required','calendar_dst_gap','calendar_dst_ambiguous','calendar_provider_time_ambiguous','departure_unavailable','invalid_departure_action','departure_time_outside_window','departure_event_changed','invalid_calendar_reminder_action','calendar_reminder_confirmation_required','calendar_write_disabled','calendar_write_consent_required','calendar_event_not_editable','calendar_event_unavailable','calendar_event_changed','calendar_write_rejected','calendar_write_outcome_unknown','authentication_required','unauthorized_profile','connection_not_found','reauthentication_required','oauth_not_configured','invalid_or_expired_state','insufficient_granted_scopes','provider_permission_denied','provider_rate_limited','rate_limited','token_endpoint_unavailable','unverified_provider_identity','message_too_large','message_text_unavailable','unsupported_message_provider','attachment_too_large','unsupported_attachment','mail_write_disabled','mail_write_consent_required','mail_action_rejected','mail_action_outcome_unknown','invalid_mail_action','invalid_mail_recipient','invalid_account_preferences','invalid_mail_notifications','notification_unavailable','notification_device_unavailable','notification_preferences_disabled','invalid_notification_binding','invalid_smart_folders','mail_identity_unavailable','mail_sender_changed','mail_reply_target_unavailable','mail_reply_target_changed','mail_draft_not_editable','mail_draft_changed','mail_draft_outcome_unknown','invalid_mail_attachment','request_too_large']);
const authority={gmail:['https://accounts.google.com','/o/oauth2/v2/auth'],outlook:['https://login.microsoftonline.com','/consumers/oauth2/v2.0/authorize'],m365:['https://login.microsoftonline.com','/organizations/oauth2/v2.0/authorize']};
function checkedHttps(value){const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)throw Error('invalid_live_configuration');return u}
function validAccountOrderKey(value,profile){
 if(typeof value!=='string'||value.length>512)return false;
 try{const parts=JSON.parse(value);return Array.isArray(parts)&&parts.length===3&&parts[0]===profile&&providers.has(parts[1])&&uuid.test(parts[2]??'')}catch{return false}
}
function validateConnection(r,profile){
 if(!r||r.profile!==profile||!providers.has(r.provider)||!uuid.test(r.connectionId??'')||!['active','reauthentication_required'].includes(r.status))throw Error('invalid_live_response');
 return Object.freeze({connectionId:r.connectionId,provider:r.provider,profile,status:r.status,...(r.preferences===undefined?{}:{preferences:projectAccountPreferences(r.preferences)})});
}
export function createConnectOneClient({apiOrigin,callbackUrl,getSession,fetcher=globalThis.fetch,mailWriteEnabled=false,mailDeleteEnabled=false,calendarFullEditEnabled=false,mailFullComposeEnabled=false,mailAssistedReplyEnabled=false,mailAssistedReplyServerTransport=false,mailAssistedReplyPrivacyMode='zero_data_retention',mailAssistedReplyZsoltAccepted=false,mailAssistedReplyMonikaOptIn=false,mailSmartComposeEnabled=false,mailSmartComposeZsoltOptIn=false,mailSmartComposeMonikaOptIn=false,removeConnection:removeConnectionRpc=null,getAccountOrder:getAccountOrderRpc=null,saveAccountOrder:saveAccountOrderRpc=null}){
 const endpoint=checkedHttps(apiOrigin), callback=checkedHttps(callbackUrl);
 if(endpoint.href!==endpoint.origin+'/'||callback.origin!==endpoint.origin||typeof getSession!=='function'||typeof fetcher!=='function')throw Error('invalid_live_configuration');
 async function request(profile,op,payload,signal,expectedSession=null){
  if(!profiles.has(profile))throw Error('unauthorized_profile');
  const first=await getSession(profile);
  if(!first||typeof first.accessToken!=='string'||!/^[-A-Za-z0-9_.]{1,16384}$/.test(first.accessToken)||typeof first.ownerId!=='string'||!first.ownerId||typeof first.sessionId!=='string'||!first.sessionId)throw Error('authentication_required');
  if(expectedSession&&(first.ownerId!==expectedSession.ownerId||first.sessionId!==expectedSession.sessionId))throw Error('session_changed');
  if(signal?.aborted)throw Error('request_aborted');
  const res=await fetcher(endpoint.origin+'/connect-one/v1/'+op,{method:'POST',headers:{Authorization:'Bearer '+first.accessToken,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({profile,...payload}),credentials:'omit',cache:'no-store',redirect:'error',signal});
  let data,invalidJson=false;
  try{data=await res.json()}catch{invalidJson=true}
  const last=await getSession(profile);
  if(!last||last.ownerId!==first.ownerId||last.sessionId!==first.sessionId||signal?.aborted)throw Error('session_changed');
  if(invalidJson){
   // A proxy 4xx is a definite rejection; a 5xx or malformed success may
   // follow provider acceptance, so preserve SEND-UNKNOWN and never retry.
   if(op==='mail-full-send'){
    if(res.ok)throw Error('mail_action_outcome_unknown');
    if(res.status>=500)throw Error('mail_action_outcome_unknown');
    if(res.status===401)throw Error('reauthentication_required');
    if(res.status===429)throw Error('rate_limited');
    throw Error('mail_action_rejected');
   }
   if(op==='mail-full-draft'){
    if(res.ok)throw Error('mail_draft_outcome_unknown');
    if(res.status>=500)throw Error('mail_draft_outcome_unknown');
    if(res.status===401)throw Error('reauthentication_required');
    if(res.status===429)throw Error('rate_limited');
    throw Error('mail_action_rejected');
   }
   if(op==='smart-compose')throw Error('terminal_unverified');
   if(op==='smart-answer')throw Error('unavailable');
   if(!res.ok)throw Error('request_failed');
   throw Error('invalid_live_response');
  }
  if(!res.ok){
   if(op==='smart-compose')throw Error(['busy','denied','unavailable','cancelled','invalid_request','invalid_response','terminal_unverified','coordinator_unknown'].includes(data?.code)?data.code:'terminal_unverified');
   if(op==='smart-answer')throw Error(['busy','denied','unavailable','cancelled','invalid_request','invalid_response','terminal_unverified','coordinator_unknown'].includes(data?.code)?data.code:'unavailable');
   throw Error(knownErrors.has(data?.error)?data.error:'request_failed');
  }
  return data;
 }
 return Object.freeze({
  async smartCompose(scope,requestValue,signal,privacyConsent){
   const p=scope?.profile;
   if(mailWriteEnabled!==true||mailSmartComposeEnabled!==true||!(p==='z'&&mailSmartComposeZsoltOptIn===true||p==='m'&&mailSmartComposeMonikaOptIn===true))throw Error('unavailable');
   if(!uuid.test(scope.ownerId??'')||!uuid.test(scope.sessionId??'')||!uuid.test(scope.connectionId??'')||!providers.has(scope.provider)||privacyConsent!==COMPOSE_CONSENT||!(signal instanceof AbortSignal)||signal.aborted)throw Error('invalid_request');
   const normalized=canonicalComposeRequest(requestValue),deadline=Date.now()+15000;
   const bounded=AbortSignal.any([signal,AbortSignal.timeout(15000)]);
   let data;
   try{data=await request(p,'smart-compose',{selection:{profile:p,provider:scope.provider,connectionId:scope.connectionId},request:normalized,deadline,privacyConsent},bounded,scope)}catch(e){if(signal.aborted||e?.message==='session_changed')throw Error('cancelled');throw Error(['busy','denied','unavailable','cancelled','invalid_request','invalid_response','terminal_unverified','coordinator_unknown','authentication_required'].includes(e?.message)?e.message:'terminal_unverified')}
   if(bounded.aborted||Date.now()>=deadline)throw Error('timeout');
   if(data?.ok!==true||Object.keys(data).length!==2||!Object.hasOwn(data,'response'))throw Error('terminal_unverified');
   checkComposeResponse(data.response,normalized);return data.response;
  },
  async smartAnswer(scope,requestValue,deadline,signal,privacyConsent){
   const p=scope?.profile;
   if(mailWriteEnabled!==true||mailAssistedReplyEnabled!==true||mailAssistedReplyServerTransport!==true||!(p==='z'||p==='m'&&mailAssistedReplyZsoltAccepted===true&&mailAssistedReplyMonikaOptIn===true))throw Error('unavailable');
   if(!uuid.test(scope.ownerId??'')||!uuid.test(scope.sessionId??'')||!Number.isSafeInteger(deadline)||deadline<=Date.now()||deadline>Date.now()+15000||!(signal instanceof AbortSignal)||signal.aborted)throw Error('invalid_request');
   const {profile,provider,connectionId,messageId,folder,sender,targets}=scope;
   const selection={profile,provider,connectionId,messageId,...(folder===undefined?{}:{folder}),sender,targets};
   if(mailAssistedReplyPrivacyMode==='reviewed_standard'&&privacyConsent!=='reviewed_standard_v1'||mailAssistedReplyPrivacyMode!=='reviewed_standard'&&privacyConsent!==undefined)throw Error('invalid_request');
   const payload={selection,request:requestValue,deadline,...(privacyConsent===undefined?{}:{privacyConsent})};
   if(new TextEncoder().encode(JSON.stringify(payload)).length>65536)throw Error('request_too_large');
   const data=await request(p,'smart-answer',payload,signal,scope);
   if(data?.ok!==true||Object.keys(data).length!==2||!Object.hasOwn(data,'response'))throw Error('unavailable');
   return data.response;
  },
  // Proposed authenticated resolver contract. Production caller stays gated
  // until the private Connect One runtime implements and verifies this endpoint.
  async budySettings(profile,{preferences,signal}={}){
   const data=await request(profile,'budy-mail-settings',preferences===undefined?{}:{preferences:projectBudySettings(preferences)},signal);
   if(data?.profile!==profile)throw Error('invalid_live_response');return projectBudySettings(data.preferences);
  },
  async budyNativePair(profile,{action,endpoint,signal}={}){
   if(!['issue','test','activate','revoke'].includes(action)||typeof endpoint!=='string'||endpoint.length<60||endpoint.length>1800)throw Error('invalid_notification_binding');
   const r=await request(profile,'budy-native-pair',{action,endpoint},signal);
   if(action==='issue'){if(typeof r?.code!=='string'||!(/^[A-Za-z0-9_-]{43}$/.test(r.code))||r.expiresIn!==600)throw Error('invalid_live_response');return {code:r.code,expiresIn:600}}
   if(action==='test'){if(typeof r?.testSent!=='boolean')throw Error('invalid_live_response');return {testSent:r.testSent}}
   const active=action==='activate';if(r?.paired!==active||r.enabled!==active)throw Error('invalid_live_response');return {paired:active,enabled:active};
  },
  async budyIndicator(profile,{eventId,signal}={}){
   if(typeof eventId!=='string'||!uuid.test(eventId))throw Error('invalid_notification_binding');
   const d=await request(profile,'budy-mail-indicator',{eventId:eventId.toLowerCase()},signal);
   if(d?.profile!==profile||d.eventId!==eventId.toLowerCase()||typeof d.enabled!=='boolean'||typeof d.sound!=='boolean'||d.sound&&!d.enabled)throw Error('invalid_live_response');
   return {enabled:d.enabled,sound:d.sound};
  },
  async resolveBudyEvent(profile,{eventId,signal}={}){
   if(typeof eventId!=='string'||!uuid.test(eventId))throw Error('invalid_notification_binding');
   const d=await request(profile,'mail-notification-event',{eventId:eventId.toLowerCase()},signal);
   if(!d||Object.keys(d).sort().join(',')!=='connectionId,eventId,itemId,kind,profile,provider'||d.kind!=='mail'||d.profile!==profile||d.eventId!==eventId.toLowerCase()||!providers.has(d.provider)||typeof d.connectionId!=='string'||!uuid.test(d.connectionId)||(d.provider==='gmail'?!validGmailMessageId(d.itemId):!validGraphMessageId(d.itemId)))throw Error('invalid_live_response');
   return d;
  },
  async notificationDevice(profile,connection,{action,endpoint,signal}={}){
   const c=validateConnection(connection,profile);if(!['status','enable','disable'].includes(action)||typeof endpoint!=='string'||endpoint.length<60||endpoint.length>1800)throw Error('invalid_notification_binding');
   const d=await request(profile,'snapshot',{provider:c.provider,connectionId:c.connectionId,kind:'notification-device',action,endpoint},signal);
   if(d?.accountKey!==accountKey(profile,c.provider,c.connectionId)||d.profile!==profile||d.kind!=='notification-device'||typeof d.data?.registered!=='boolean'||typeof d.data.active!=='boolean'||d.data.active&&!d.data.registered)throw Error('invalid_live_response');
   return {registered:d.data.registered,active:d.data.active};
  },
  async widgetPair(profile,{action,keyHash,showTitles=false,signal}={}){
   if(!['pair','revoke'].includes(action)||action==='pair'&&(!/^[a-f0-9]{64}$/.test(keyHash??'')||typeof showTitles!=='boolean'))throw Error('invalid_widget_request');
   const d=await request(profile,'connections',{widgetPairAction:action,...(action==='pair'?{keyHash,showTitles}:{})},signal);
   if(d?.profile!==profile||typeof d.paired!=='boolean')throw Error('invalid_live_response');return d.paired;
  },
  async widgetSnapshot(profile,{widgetRequest,signal}={}){
   const requestValue=projectWidgetRequest(widgetRequest);const result=await request(profile,'connections',{widgetRequest:requestValue},signal);
   if(result?.widget?.profile!==profile||result.widget.version!==1||result.widget.type!==requestValue.type)throw Error('invalid_live_response');
   return result.widget;
  },
  async outlookFolderTree(profile,connection,{folderTreeAction,signal}={}){
   const c=validateConnection(connection,profile);if(c.status!=='active'||!['outlook','m365'].includes(c.provider))throw Error('invalid_folder_tree_action');
   const a=validateFolderTreeAction(folderTreeAction);
   if(a.action==='create'&&mailWriteEnabled!==true)throw Error('mail_write_disabled');
   const data=await request(profile,'snapshot',{provider:c.provider,connectionId:c.connectionId,kind:'outlook-folder-tree',folderTreeAction:a},signal);
   if(data?.accountKey!==accountKey(profile,c.provider,c.connectionId)||data.profile!==profile||data.kind!=='outlook-folder-tree')throw Error(a.action==='create'?'folder_create_outcome_unknown':'invalid_live_response');
   return projectFolderTreeResult(a,data.data);
  },
  async folderCount(profile,connection,{folder,signal}={}){
   const c=validateConnection(connection,profile);if(c.status!=='active'||!['outlook','m365'].includes(c.provider)||!validReadableMailFolder(folder))throw Error('invalid_mail_folder');
   const data=await request(profile,'snapshot',{provider:c.provider,connectionId:c.connectionId,kind:'folder-count',folder},signal);
   if(data?.accountKey!==accountKey(profile,c.provider,c.connectionId)||data.profile!==profile||data.kind!=='folder-count'||data.folder!==folder)throw Error('invalid_live_response');
   return projectFolderUnread(data.data);
  },
  async saveAccountPreferences(profile,connection,{preferences,signal}={}){
   const c=validateConnection(connection,profile);
   if(preferences===undefined)throw Error('invalid_account_preferences');
   const data=await request(profile,'snapshot',{provider:c.provider,connectionId:c.connectionId,kind:'account-preferences',preferences:projectAccountPreferences(preferences)},signal);
   if(data?.accountKey!==accountKey(profile,c.provider,c.connectionId)||data.profile!==profile||data.kind!=='account-preferences'||data.data===undefined)throw Error('invalid_live_response');
   return projectAccountPreferences(data.data);
  },
  async removeConnection(profile,connection,{signal}={}){
   const c=validateConnection(connection,profile);
   if(typeof removeConnectionRpc!=='function')throw Error('connection_remove_failed');
   if(signal?.aborted)throw Error('request_aborted');
   const data=await removeConnectionRpc({profile,provider:c.provider,connectionId:c.connectionId,signal});
   if(signal?.aborted)throw Error('request_aborted');
   if(data?.ok!==true||data.profile!==profile||data.provider!==c.provider||typeof data.preserved_other_profile!=='boolean')
    throw Error(data?.error==='connection_not_found'?'connection_not_found':'connection_remove_failed');
   return {preservedOtherProfile:data.preserved_other_profile};
  },
  async accountOrder(profile,{signal}={}){
   if(!profiles.has(profile)||typeof getAccountOrderRpc!=='function')throw Error('account_order_unavailable');
   if(signal?.aborted)throw Error('request_aborted');
   const data=await getAccountOrderRpc({profile,signal});
   if(signal?.aborted)throw Error('request_aborted');
   if(!Array.isArray(data)||data.length>50||!data.every(key=>validAccountOrderKey(key,profile))||new Set(data).size!==data.length)throw Error('invalid_live_response');
   return data;
  },
  async saveAccountOrder(profile,order,{signal}={}){
   if(!profiles.has(profile)||typeof saveAccountOrderRpc!=='function'||!Array.isArray(order)||order.length>50||!order.every(key=>validAccountOrderKey(key,profile))||new Set(order).size!==order.length)throw Error('invalid_account_order');
   if(signal?.aborted)throw Error('request_aborted');
   const data=await saveAccountOrderRpc({profile,order,signal});
   if(signal?.aborted)throw Error('request_aborted');
   if(data?.ok!==true||data.profile!==profile||!Array.isArray(data.order)||!data.order.every(key=>validAccountOrderKey(key,profile))||new Set(data.order).size!==data.order.length)throw Error('account_order_save_failed');
   return data.order;
  },
  async gmailLabels(profile,connection,{signal}={}){
   const c=validateConnection(connection,profile);if(c.provider!=='gmail'||c.status!=='active')throw Error('invalid_mail_folder');
   const data=await request(profile,'snapshot',{provider:c.provider,connectionId:c.connectionId,kind:'gmail-labels'},signal);
   if(data?.accountKey!==accountKey(profile,c.provider,c.connectionId)||data.profile!==profile||data.kind!=='gmail-labels')throw Error('invalid_live_response');
   return projectGmailLabels(data.data);
  },
  async gmailLabelCount(profile,connection,{gmailLabel,signal}={}){
   const c=validateConnection(connection,profile);if(c.provider!=='gmail'||c.status!=='active'||!validGmailLabel(gmailLabel))throw Error('invalid_mail_folder');
   const data=await request(profile,'snapshot',{provider:c.provider,connectionId:c.connectionId,kind:'gmail-label-count',gmailLabel},signal);
   if(data?.accountKey!==accountKey(profile,c.provider,c.connectionId)||data.profile!==profile||data.kind!=='gmail-label-count'||data.gmailLabel!==gmailLabel||data.data!==null&&(!Number.isSafeInteger(data.data)||data.data<0))throw Error('invalid_live_response');
   return data.data;
  },
  async departureAction(profile,connection,{departureAction,signal}={}){
   const c=validateConnection(connection,profile);if(c.status!=='active')throw Error('reauthentication_required');
   const key=accountKey(profile,c.provider,c.connectionId);
   const r=await request(profile,'snapshot',{provider:c.provider,connectionId:c.connectionId,kind:'departure-action',departureAction},signal);
   const d=r?.data;
   if(r?.accountKey!==key||r.profile!==profile||r.kind!=='departure-action'||typeof d?.registered!=='boolean'||!['none','pending','claimed','cancelled','expired'].includes(d.state)||d.dueAt!==null&&!Number.isSafeInteger(d.dueAt))throw Error('invalid_live_response');
   return d;
  },
  async recipientContacts(profile,connection,{signal}={}){
   const c=validateConnection(connection,profile);if(c.status!=='active')throw Error('reauthentication_required');
   const d=await request(profile,'snapshot',{provider:c.provider,connectionId:c.connectionId,kind:'recipient-contacts'},signal);
   if(d?.accountKey!==accountKey(profile,c.provider,c.connectionId)||d.profile!==profile||d.kind!=='recipient-contacts'||typeof d.data?.complete!=='boolean'||!Array.isArray(d.data.rows)||d.data.rows.length>250||d.data.rows.some(r=>typeof r.email!=='string'||r.email.length>254||typeof r.name!=='string'||r.name.length>120))throw Error('invalid_recipient_history');
   return d.data;
  },
  async calendarRecipientHistory(profile,connection,{signal}={}){
   const c=validateConnection(connection,profile);if(c.status!=='active')throw Error('reauthentication_required');
   const data=await request(profile,'snapshot',{provider:c.provider,connectionId:c.connectionId,kind:'calendar-recipient-history'},signal);
   const v=data?.data;
   if(data?.accountKey!==accountKey(profile,c.provider,c.connectionId)||data.profile!==profile||data.kind!=='calendar-recipient-history'||typeof v?.complete!=='boolean'||!Array.isArray(v.rows)||v.rows.length>150||!Array.isArray(v.groups)||v.groups.length>15)throw Error('invalid_live_response');
   const member=x=>{
    if(typeof x?.email!=='string'||x.email.length>254||typeof x.name!=='string'||x.name.length>120)throw Error('invalid_live_response');
    return {email:x.email,name:x.name};
   };
   const usage=x=>{
    if(!Number.isSafeInteger(x?.lastUsedAt)||x.lastUsedAt<=0||!Number.isSafeInteger(x.count)||x.count<1||x.count>250)throw Error('invalid_live_response');
    return {lastUsedAt:x.lastUsedAt,count:x.count};
   };
   return {complete:v.complete,rows:v.rows.map(x=>({...member(x),...usage(x)})),groups:v.groups.map(x=>{
    if(!Array.isArray(x.members)||x.members.length<2||x.members.length>50)throw Error('invalid_live_response');
    return {members:x.members.map(member),...usage(x)};
   })};
  },
  async calendarAttachment(profile,connection,{calendarAttachmentAction,signal}={}){
   const c=validateConnection(connection,profile);if(c.status!=='active')throw Error('reauthentication_required');
   const a=calendarAttachmentAction;
   if(c.provider==='gmail')throw Error('calendar_binary_attachment_unsupported');
   if(!a||!['list','download','add','detach'].includes(a.action)||!(/^[A-Za-z0-9_+=-]{1,512}$/).test(a.eventId??'')||['add','detach'].includes(a.action)&&a.confirmed!==true)throw Error('invalid_calendar_attachment');
   const payload={provider:c.provider,connectionId:c.connectionId,calendarAttachmentAction:a};
   if(new TextEncoder().encode(JSON.stringify({profile,...payload})).length>3*1024*1024)throw Error('attachment_too_large');
   const r=await request(profile,'calendar-attachment',payload,signal);
   if(r?.accountKey!==accountKey(profile,c.provider,c.connectionId)||r.profile!==profile||r.kind!=='calendar-file-attachment')throw Error('calendar_write_outcome_unknown');
   if(a.action==='list'){if(typeof r.data?.revision!=='string'||typeof r.data.mutable!=='boolean')throw Error('invalid_live_response');return {...projectAttachmentList(r.data),revision:r.data.revision,mutable:r.data.mutable}}
   if(a.action==='download')return projectAttachmentFile(r.data,a.attachmentId);
   if(r.data?.accepted!==true)throw Error('calendar_write_outcome_unknown');return {accepted:true};
  },
  async calendarEditCapabilities(profile,connection,{signal}={}){
   const c=validateConnection(connection,profile);if(c.status!=='active')throw Error('reauthentication_required');
   const data=await request(profile,'snapshot',{provider:c.provider,connectionId:c.connectionId,kind:'calendar-edit-capabilities'},signal);
   if(data?.accountKey!==accountKey(profile,c.provider,c.connectionId)||data.profile!==profile||data.kind!=='calendar-edit-capabilities'||typeof data.write!=='boolean')throw Error('invalid_live_response');
   return data.write;
  },
  async calendarCollections(profile,connection,{signal}={}){
   if(calendarFullEditEnabled!==true)throw Error('calendar_write_disabled');
   const c=validateConnection(connection,profile);if(c.status!=='active')throw Error('reauthentication_required');
   const d=await request(profile,'snapshot',{provider:c.provider,connectionId:c.connectionId,kind:'calendar-collections'},signal);
   if(d?.accountKey!==accountKey(profile,c.provider,c.connectionId)||d.profile!==profile||d.kind!=='calendar-collections')throw Error('invalid_live_response');
   return projectCalendarCollections(c.provider,d.data);
  },
  async calendarEditAction(profile,connection,{calendarEditAction,calendarId,signal}={}){
   const c=validateConnection(connection,profile);if(c.status!=='active')throw Error('reauthentication_required');
   const a=calendarEditAction?.action;
   if(calendarId!==undefined&&(calendarFullEditEnabled!==true||!validCalendarCollectionId(c.provider,calendarId)))throw Error('invalid_calendar_collection');
   if(!['read','create','edit','remove','rsvp'].includes(a)||a!=='read'&&calendarEditAction.confirmed!==true)throw Error('calendar_edit_confirmation_required');
   const data=await request(profile,'snapshot',{provider:c.provider,connectionId:c.connectionId,kind:'calendar-edit-action',calendarEditAction,...(calendarId===undefined?{}:{calendarId})},signal);
   const r=data?.result;
   if(data?.accountKey!==accountKey(profile,c.provider,c.connectionId)||data.profile!==profile||data.kind!=='calendar-edit-action'||data.calendarId!==calendarId||r?.action!==a)throw Error('invalid_live_response');
   if(a==='read'){
    const e=r.event;
    if(!e||e.eventId!==calendarEditAction.eventId||typeof e.revision!=='string'||!Array.isArray(e.attendees)||e.attendees.length>50||typeof e.title!=='string'||typeof e.location!=='string'||typeof e.descriptionEditable!=='boolean'||typeof e.onlineMeeting!=='boolean'||typeof e.organizer!=='boolean'||typeof e.canRespond!=='boolean'||!['event','occurrence','series'].includes(e.editScope)||e.seriesId!==null&&(!/^[A-Za-z0-9_+=-]{1,512}$/.test(e.seriesId??'')||e.editScope!=='occurrence')||typeof e.recurrenceEditable!=='boolean'||e.interval!==null&&(!e.interval||typeof e.interval.zone!=='string'))throw Error('invalid_live_response');
    return e;
   }
   if(r.accepted!==true||typeof r.eventId!=='string'||!/^[A-Za-z0-9_+=-]{1,512}$/.test(r.eventId)||a!=='create'&&r.eventId!==calendarEditAction.eventId)throw Error('calendar_write_outcome_unknown');
   return {accepted:true,eventId:r.eventId,action:a,...(['invalidated','unavailable'].includes(r.departurePlanStatus)?{departurePlanStatus:r.departurePlanStatus}:{})};
  },
  async calendarReminderCapabilities(profile,connection,{signal}={}){
   const c=validateConnection(connection,profile);if(c.status!=='active')throw Error('reauthentication_required');
   const key=accountKey(profile,c.provider,c.connectionId);
   const data=await request(profile,'snapshot',{provider:c.provider,connectionId:c.connectionId,kind:'calendar-reminder-capabilities'},signal);
   if(data?.accountKey!==key||data.profile!==profile||data.kind!=='calendar-reminder-capabilities'||typeof data.write!=='boolean')throw Error('invalid_live_response');
   return data.write;
  },
  async calendarReminderAction(profile,connection,{calendarReminderAction,signal}={}){
   const c=validateConnection(connection,profile);if(c.status!=='active')throw Error('reauthentication_required');
   if(calendarReminderAction?.confirmed!==true)throw Error('calendar_reminder_confirmation_required');
   const key=accountKey(profile,c.provider,c.connectionId);
   const data=await request(profile,'snapshot',{provider:c.provider,connectionId:c.connectionId,kind:'calendar-reminder-action',calendarReminderAction},signal);
   if(data?.accountKey!==key||data.profile!==profile||data.kind!=='calendar-reminder-action'||data.result?.eventId!==calendarReminderAction.eventId||data.result.accepted!==true)throw Error('calendar_write_outcome_unknown');
   return true;
  },
  async mailIdentity(profile,connection,{signal}={}){
   if(mailWriteEnabled!==true&&mailDeleteEnabled!==true)throw Error('mail_write_disabled');
   const c=validateConnection(connection,profile);if(c.status!=='active')throw Error('reauthentication_required');
   if(!providers.has(c.provider))throw Error('invalid_provider');
   const data=await request(profile,'snapshot',{provider:c.provider,connectionId:c.connectionId,kind:'mail-identity'},signal);
   if(data?.accountKey!==accountKey(profile,c.provider,c.connectionId)||data.profile!==profile||data.kind!=='mail-identity'||typeof data.address!=='string'||data.address.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.address)||typeof data.capabilities?.send!=='boolean'||typeof data.capabilities?.markRead!=='boolean'||typeof data.capabilities?.delete!=='boolean')throw Error('mail_identity_unavailable');
   return {address:data.address,capabilities:{send:data.capabilities.send,markRead:data.capabilities.markRead,delete:data.capabilities.delete}};
  },
  async replyTargets(profile,connection,{messageId,folder,signal}){
   if(mailWriteEnabled!==true)throw Error('mail_write_disabled');
   const c=validateConnection(connection,profile);if(c.status!=='active')throw Error('reauthentication_required');
   if(c.provider==='gmail'?folder!==undefined||!validGmailMessageId(messageId):!validGraphMessageId(messageId)||!validMailFolder(folder)||folder==='drafts')throw Error('invalid_mail_action');
   const data=await request(profile,'snapshot',{provider:c.provider,connectionId:c.connectionId,kind:'reply-target',messageId,folder},signal);
   if(data?.accountKey!==accountKey(profile,c.provider,c.connectionId)||data.profile!==profile||data.kind!=='reply-target'||data.messageId!==messageId||data.folder!==folder||!Array.isArray(data.targets)||!data.targets.length||data.targets.length>50||!data.targets.every(x=>typeof x==='string'&&x.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x)))throw Error('mail_reply_target_unavailable');
   return data.targets;
  },
  async mailRecipientHistory(profile,connection,{signal}={}){
   if(mailFullComposeEnabled!==true)throw Error('mail_write_disabled');
   const c=validateConnection(connection,profile);if(c.status!=='active')throw Error('reauthentication_required');
   const d=await request(profile,'snapshot',{provider:c.provider,connectionId:c.connectionId,kind:'mail-recipient-history'},signal);
   if(d?.accountKey!==accountKey(profile,c.provider,c.connectionId)||d.profile!==profile||d.kind!=='mail-recipient-history'||typeof d.data?.complete!=='boolean'||!Array.isArray(d.data.rows)||d.data.rows.length>150||!Array.isArray(d.data.groups)||d.data.groups.length>15)throw Error('invalid_recipient_history');
   return d.data;
  },
  async mailExistingDraft(profile,connection,{mailAction,signal}){
   if(mailWriteEnabled!==true||mailFullComposeEnabled!==true)throw Error('mail_write_disabled');
   const c=validateConnection(connection,profile);if(c.status!=='active')throw Error('reauthentication_required');
   const action=mailAction?.action;
   if(!['draft-read','draft-update','draft-send'].includes(action)||action!=='draft-read'&&mailAction.confirmed!==true)throw Error('invalid_mail_action');
   const d=await request(profile,'mail-full-draft',{provider:c.provider,connectionId:c.connectionId,mailAction},signal);
   if(d?.accountKey!==accountKey(profile,c.provider,c.connectionId)||d.profile!==profile||d.kind!=='mail-full-draft'||d.result?.action!==action||d.result.accepted!==true)throw Error(action==='draft-read'?'invalid_live_response':'mail_draft_outcome_unknown');
   if(action==='draft-read'){
    const v=d.result.draft;if(!v||!(/^[A-Za-z0-9_+=-]{1,512}$/).test(v.draftId??'')||!(/^[a-f0-9]{64}$/).test(v.revision??'')||!['to','cc','bcc'].every(k=>Array.isArray(v[k])&&v[k].length<=50&&v[k].every(x=>typeof x==='string'&&x.length<=254))||typeof v.subject!=='string'||v.subject.length>998||typeof v.body!=='string'||v.body.length>16000)throw Error('invalid_live_response');
    return v;
   }
   if(d.result.draftId!==mailAction.draftId)throw Error('mail_draft_outcome_unknown');
   return {action,accepted:true,draftId:d.result.draftId};
  },
  async mailSaveDraft(profile,connection,{mailAction,signal}){
   if(mailWriteEnabled!==true||mailFullComposeEnabled!==true)throw Error('mail_write_disabled');
   const c=validateConnection(connection,profile);if(c.status!=='active')throw Error('reauthentication_required');
   if(mailAction?.action!=='draft-create'||mailAction.confirmed!==true)throw Error('invalid_mail_action');
   const payload={provider:c.provider,connectionId:c.connectionId,mailAction};
   if(new TextEncoder().encode(JSON.stringify({profile,...payload})).length>3*1024*1024)throw Error('request_too_large');
   const d=await request(profile,'mail-full-draft',payload,signal);
   if(d?.accountKey!==accountKey(profile,c.provider,c.connectionId)||d.profile!==profile||d.kind!=='mail-full-draft'||d.result?.action!=='draft-create'||d.result.accepted!==true||!(/^[A-Za-z0-9_+=-]{1,512}$/).test(d.result.draftId??''))throw Error('mail_draft_outcome_unknown');
   return {action:'draft-create',accepted:true,draftId:d.result.draftId};
  },
  async mailFullSend(profile,connection,{mailAction,signal}){
   if(mailWriteEnabled!==true||mailFullComposeEnabled!==true)throw Error('mail_write_disabled');
   const c=validateConnection(connection,profile);if(c.status!=='active')throw Error('reauthentication_required');
   if(!['send','reply','forward'].includes(mailAction?.action)||mailAction.confirmed!==true)throw Error('invalid_mail_action');
   const payload={provider:c.provider,connectionId:c.connectionId,mailAction};
   if(new TextEncoder().encode(JSON.stringify({profile,...payload})).length>3*1024*1024)throw Error('request_too_large');
   const d=await request(profile,'mail-full-send',payload,signal);
   if(d?.accountKey!==accountKey(profile,c.provider,c.connectionId)||d.profile!==profile||d.kind!=='mail-full-send'||d.result?.action!==mailAction.action||d.result.accepted!==true)throw Error('mail_action_outcome_unknown');
   return {action:mailAction.action,accepted:true};
  },
  async mailAction(profile,connection,{mailAction,signal}){
   if(mailAction?.action==='delete'?mailDeleteEnabled!==true:mailWriteEnabled!==true)throw Error('mail_write_disabled');
   const c=validateConnection(connection,profile);if(c.status!=='active')throw Error('reauthentication_required');
   if(!['send','reply','forward','mark-read','delete'].includes(mailAction?.action)||mailAction.confirmed!==true)throw Error('invalid_mail_action');
   if(mailAction.action==='delete'){
    const sender=mailAction.expectedSender;
    if(typeof sender!=='string'||sender.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sender))throw Error('invalid_mail_action');
    if(c.provider==='gmail'){
     if(!validGmailMessageId(mailAction.messageId)||mailAction.folder!==undefined)throw Error('invalid_mail_action');
    }else if(!validGraphMessageId(mailAction.messageId)||!validMailFolder(mailAction.folder)||mailAction.folder==='deleteditems')throw Error('invalid_mail_action');
   }
   const payload={provider:c.provider,connectionId:c.connectionId,kind:'mail-action',mailAction};
   if(new TextEncoder().encode(JSON.stringify({profile,...payload})).length>24576)throw Error('request_too_large');
   const key=accountKey(profile,c.provider,c.connectionId);
   const data=await request(profile,'snapshot',payload,signal);
   if(data?.accountKey!==key||data.profile!==profile||data.kind!=='mail-action'||data.result?.action!==mailAction.action||data.result.accepted!==true)throw Error('mail_action_outcome_unknown');
   return {action:mailAction.action,accepted:true};
  },
  async smartFolders(profile,{rules,signal}={}){
   const data=await request(profile,'connections',rules===undefined?{smartFolderAction:'list'}:{smartFolderAction:'save',rules:projectSmartFolders(rules)},signal);
   if(data?.profile!==profile)throw Error('invalid_live_response');
   return projectSmartFolders(data.smartFolders);
  },
  async connections(profile,{signal}={}){
   const data=await request(profile,'connections',{},signal);
   if(!Array.isArray(data?.connections)||data.connections.length>100)throw Error('invalid_live_response');
   return data.connections.map(r=>validateConnection(r,profile));
  },
  async begin(profile,provider,{signal}={}){
   if(!providers.has(provider))throw Error('invalid_provider');
   const data=await request(profile,'begin',{provider},signal),u=new URL(data.authorizationUrl);
   const [origin,path]=authority[provider];
   if(u.origin!==origin||u.pathname!==path||u.username||u.password||u.hash||u.searchParams.get('redirect_uri')!==callback.href||u.searchParams.get('response_type')!=='code'||u.searchParams.get('code_challenge_method')!=='S256'||!statePattern.test(u.searchParams.get('state')??'')||!statePattern.test(u.searchParams.get('code_challenge')??''))throw Error('unsafe_authorization_url');
   return {authorizationUrl:u.href,state:u.searchParams.get('state')};
  },
  async complete(profile,provider,{state,code,signal}){
   if(!providers.has(provider)||!statePattern.test(state??'')||typeof code!=='string'||!code||code.length>8192)throw Error('invalid_callback');
   const data=await request(profile,'complete',{provider,state,code},signal);
   if(data?.provider!==provider||data?.profile!==profile||!uuid.test(data?.connectionId??''))throw Error('invalid_live_response');
   return {connectionId:data.connectionId,provider,profile};
  },
  async attachments(profile,connection,{messageId,attachmentId,signal,folder}){
   const c=validateConnection(connection,profile);if(c.status!=='active')throw Error('reauthentication_required');
   if(!(c.provider==='gmail'?validGmailMessageId(messageId):validGraphMessageId(messageId))||attachmentId!==undefined&&!(c.provider==='gmail'?validGmailPartId(attachmentId):validAttachmentId(attachmentId)))throw Error('invalid_attachment_id');
   if(folder!==undefined&&!validReadableMailFolder(folder))throw Error('invalid_mail_folder');
   const kind=attachmentId===undefined?'attachment-list':'attachment-file',key=accountKey(profile,c.provider,c.connectionId);
   const data=await request(profile,'snapshot',{provider:c.provider,connectionId:c.connectionId,kind,messageId,...(folder===undefined?{}:{folder}),...(attachmentId===undefined?{}:{attachmentId})},signal);
   if(data?.accountKey!==key||data.profile!==profile||data.kind!==kind||data.messageId!==messageId||folder!==undefined&&data.folder!==folder)throw Error('invalid_live_response');
   return attachmentId===undefined?projectAttachmentList(data.data):projectAttachmentFile(data.data,attachmentId);
  },
  async readMessage(profile,connection,{messageId,signal,folder}){
   const c=validateConnection(connection,profile);if(c.status!=='active')throw Error('reauthentication_required');
   if(!(c.provider==='gmail'?validGmailMessageId(messageId):validGraphMessageId(messageId)))throw Error('invalid_message_id');
   const key=accountKey(profile,c.provider,c.connectionId);
   if(folder!==undefined&&!validReadableMailFolder(folder))throw Error('invalid_mail_folder');
   const data=await request(profile,'snapshot',{provider:c.provider,connectionId:c.connectionId,kind:'mail-detail',messageId,...(folder===undefined?{}:{folder})},signal);
   if(data?.accountKey!==key||data.profile!==profile||data.kind!=='mail-detail'||data.detail?.id!==messageId||folder!==undefined&&data.folder!==folder)throw Error('invalid_live_response');
   try{return projectMessageDetail(data.detail)}catch{throw Error('invalid_live_response')}
  },
  async searchMailbox(profile,connection,{query,mailPageToken,signal}={}){
   const c=validateConnection(connection,profile);
   if(c.status!=='active')throw Error('reauthentication_required');
   if(!validMailSearchQuery(query)||mailPageToken!==undefined&&!validMailPageToken(mailPageToken))throw Error('invalid_mail_search');
   const key=accountKey(profile,c.provider,c.connectionId),account={profile,provider:c.provider,id:c.connectionId,key};
   const data=await request(profile,'snapshot',{provider:c.provider,connectionId:c.connectionId,kind:'mail-search',mailQuery:query,...(mailPageToken===undefined?{}:{mailPageToken})},signal);
   if(data?.accountKey!==key||data.profile!==profile||data.kind!=='mail-search'||!Array.isArray(data.rows)||data.rows.length>MAIL_PAGE_SIZE||!Array.isArray(data.warnings)||data.nextPageToken!==null&&!validMailPageToken(data.nextPageToken))throw Error('invalid_live_response');
   return {rows:data.rows.map(r=>projectMailSearchRow(account,r)),nextPageToken:data.nextPageToken,warnings:data.warnings.map(x=>({code:typeof x?.code==='string'?x.code.slice(0,100):'provider_warning'}))};
  },
  async snapshot(profile,connection,{kind,window,maxPages=5,signal,folder,gmailLabel,calendarId,mailRecent=false,mailPageToken}){
   const c=validateConnection(connection,profile);
   if(c.status!=='active')throw Error('reauthentication_required');
   if(!['mail','calendar'].includes(kind)||!Number.isInteger(maxPages)||maxPages<1||maxPages>10)throw Error('invalid_snapshot');
   if(mailRecent===true&&(kind!=='mail'||maxPages!==1)||mailPageToken!==undefined&&(mailRecent!==true||!validMailPageToken(mailPageToken)))throw Error('invalid_snapshot');
   if(calendarId!==undefined&&(kind!=='calendar'||calendarFullEditEnabled!==true||!validCalendarCollectionId(c.provider,calendarId)))throw Error('invalid_calendar_collection');
   if(kind==='calendar'&&(!window||typeof window.start!=='string'||typeof window.end!=='string'))throw Error('invalid_snapshot');
   if(folder!==undefined&&(!validReadableMailFolder(folder)||kind!=='mail'||c.provider==='gmail'))throw Error('invalid_mail_folder');
   if(gmailLabel!==undefined&&(c.provider!=='gmail'||kind!=='mail'||!validGmailLabel(gmailLabel)))throw Error('invalid_mail_folder');
   const key=accountKey(profile,c.provider,c.connectionId);
   const data=await request(profile,'snapshot',{provider:c.provider,connectionId:c.connectionId,kind,maxPages,...(mailRecent===true?{mailRecent:true,...(mailPageToken===undefined?{}:{mailPageToken})}:{}),...(calendarId===undefined?{}:{calendarId}),...(gmailLabel===undefined?{}:{gmailLabel}),...(folder===undefined?{}:{folder}),...(kind==='calendar'?{window:{start:window.start,end:window.end},...(calendarFullEditEnabled===true?{includeAllDay:true}:{})}:{})},signal);
   if(data?.accountKey!==key||data.kind!==kind||data.calendarId!==calendarId||folder!==undefined&&data.folder!==folder||gmailLabel!==undefined&&data.gmailLabel!==gmailLabel||!Array.isArray(data.rows)||data.rows.length>(mailRecent===true?MAIL_PAGE_SIZE:1000)||mailRecent===true&&data.nextPageToken!==null&&!validMailPageToken(data.nextPageToken)||!Array.isArray(data.warnings)||typeof data.complete!=='boolean'||typeof data.paginationComplete!=='boolean')throw Error('invalid_live_response');
   const account={profile,provider:c.provider,id:c.connectionId,key};
   const rows=data.rows.map(r=>{if(r.profile!==profile||r.accountKey!==key||r.kind!==kind)throw Error('invalid_live_response');return normalizeRecord(account,kind,r)});
   return {accountKey:key,kind,rows,...(mailRecent===true?{nextPageToken:data.nextPageToken}:{}),complete:data.complete&&data.paginationComplete&&data.warnings.length===0,warnings:data.warnings.map(x=>({code:typeof x?.code==='string'?x.code.slice(0,100):'provider_warning'}))};
  }
 });
}
