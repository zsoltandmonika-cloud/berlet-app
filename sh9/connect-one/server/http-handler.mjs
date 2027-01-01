import {validMailSearchQuery,validMailPageToken,projectMailSearchRow,MAIL_PAGE_SIZE} from '../mail-search-model.mjs';
import {accountKey} from '../account-model.mjs';
import {validSenderDomain,validSenderBrandHint} from '../mail-sender-domain.mjs';
import {validateFolderTreeAction,projectFolderTreeResult} from '../outlook-folder-tree-model.mjs';
import {projectCalendarCollections,validCalendarCollectionId} from '../calendar-collection-id.mjs';
import {projectContacts} from './recipient-contacts.mjs';
import {validateDraftAction} from './mail-existing-draft.mjs';
import {buildMailDraft,validDraftId} from './mail-draft-write.mjs';
import {MAIL_BODY_MAX} from './mail-outbound-files.mjs';
import {validateDepartureAction} from './departure-runtime.mjs';
import {buildCalendarReminderAction} from './calendar-reminder-write.mjs';
import {buildCalendarEditAction} from './calendar-edit-write.mjs';
import {validateCalendarAttachment,projectCalendarAttachmentResult,BODY_MAX} from './calendar-file-attachment.mjs';
import {projectRecipientHistory} from './calendar-recipient-history.mjs';
import {calendarDraftInterval} from '../calendar-edit-time.mjs';
import {projectCalendarReminders} from '../calendar-reminders.mjs';
import {validWidgetSecret} from './widget-device.mjs';
import {projectWidgetRequest} from '../widget-live.mjs';
import {projectSmartFolders} from '../smart-folders.mjs';
import {projectAccountPreferences} from '../account-preferences.mjs';
import {validGmailLabel,projectGmailLabels} from '../gmail-folders.mjs';
import {buildGmailRelated} from './gmail-related.mjs';
import {buildGmailSend,buildGmailMarkRead,buildGmailDelete} from './gmail-write.mjs';
import {validSender} from './mail-identity.mjs';
import {validGmailMessageId,validGmailPartId} from '../gmail-detail.mjs';
import {buildMailAction} from './mail-write.mjs';
import {validMailFolder,validReadableMailFolder,isProviderMailFolder,projectFolderUnread} from '../mail-folders.mjs';
import {validAttachmentId,projectAttachmentList,projectAttachmentFile} from '../mail-attachments.mjs';
import {validGraphMessageId,projectMessageDetail} from '../mail-detail.mjs';
// Framework-independent authenticated API boundary. Mount only on the private
// HTTPS runtime; enforce request and rate limits at the gateway as well.
const ROOT='/connect-one/v1/';
import {projectBudyPreferences} from './budy-mail-preferences.mjs';
const operations=new Set(['begin','complete','snapshot','connections','calendar-attachment','mail-full-send','mail-full-draft','mail-notification-event','budy-mail-settings','budy-mail-indicator','budy-native-pair','budy-native-redeem','budy-native-authorize','budy-native-test-ack']);
const providerSet=new Set(['gmail','outlook','m365']);
const profileSet=new Set(['z','m']);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const maxBody=24576;
const errorMap=Object.freeze({
 invalid_mail_search:400,mail_page_expired:409,unauthorized_profile:403,connection_not_found:404,reauthentication_required:401,
 invalid_or_expired_state:400,invalid_callback:400,registration_changed:409,
 insufficient_granted_scopes:403,provider_permission_denied:403,provider_rate_limited:429,
 token_endpoint_unavailable:503,oauth_not_configured:503,unverified_provider_identity:403,
 invalid_departure_action:400,departure_unavailable:403,departure_time_outside_window:422,departure_event_changed:409,
 contacts_consent_required:403,invalid_recipient_history:400,recipient_history_unavailable:503,
 mail_draft_outcome_unknown:502,mail_draft_not_editable:422,mail_draft_changed:409,invalid_mail_attachment:400,invalid_calendar_attachment:400,calendar_binary_attachment_unsupported:422,
 invalid_calendar_recurrence:400,calendar_recurrence_unsupported:422,invalid_calendar_edit_action:400,calendar_edit_confirmation_required:400,calendar_guest_confirmation_required:400,calendar_dst_gap:422,calendar_dst_ambiguous:422,calendar_provider_time_ambiguous:422,
 invalid_calendar_reminder_action:400,calendar_reminder_confirmation_required:400,calendar_write_disabled:403,calendar_write_consent_required:403,calendar_event_not_editable:422,calendar_event_unavailable:422,calendar_event_changed:409,calendar_write_rejected:422,calendar_write_outcome_unknown:502,
 invalid_calendar_collection:400,calendar_collection_unavailable:422,calendar_secondary_meeting_unsupported:422,invalid_calendar_window:400,invalid_timestamp:400,invalid_snapshot:400,invalid_message_id:400,unsupported_message_provider:400,message_too_large:413,message_text_unavailable:422,invalid_attachment_id:400,attachment_too_large:413,unsupported_attachment:422,invalid_mail_folder:400,invalid_folder_tree_action:400,invalid_folder_tree_response:502,folder_create_outcome_unknown:502,invalid_account_preferences:400,invalid_widget_request:400,widget_device_unavailable:503,widget_device_denied:401,invalid_notification_binding:400,notification_unavailable:503,notification_device_unavailable:409,notification_preferences_disabled:409,invalid_mail_notifications:400,invalid_smart_folders:400,invalid_mail_action:400,invalid_mail_recipient:400,mail_action_confirmation_required:400,mail_write_disabled:403,mail_write_consent_required:403,mail_action_rejected:422,mail_action_outcome_unknown:502,mail_identity_unavailable:422,mail_sender_changed:409,mail_reply_target_unavailable:422,mail_reply_target_changed:409
});
async function parseBody(req,limit=maxBody){
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')??''))throw Error('invalid_body');
 const len=req.headers.get('content-length');if(len!==null&&(!/^\d+$/.test(len)||Number(len)>limit))throw Error('invalid_body');
 const reader=req.body?.getReader();if(!reader)throw Error('invalid_body');
 const chunks=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>limit){await reader.cancel();throw Error('invalid_body')}chunks.push(Buffer.from(value))}}finally{reader.releaseLock()}
 try{const value=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!value||typeof value!=='object'||Array.isArray(value))throw Error();return value}catch{throw Error('invalid_body')}
}
function fields(body,allowed){if(Object.keys(body).some(k=>!allowed.includes(k)))throw Error('invalid_body')}
export function createConnectOneHttp({service,allowedOrigin,rateLimit}){
 const origin=new URL(allowedOrigin);
 if(origin.protocol!=='https:'||origin.origin!==allowedOrigin||typeof rateLimit!=='function'||!['begin','complete','snapshot','connections'].every(k=>typeof service?.[k]==='function'))throw Error('invalid_http_config');
 return async function handle(request){
  const supplied=request.headers.get('origin'),allowed=supplied===allowedOrigin;
  const headers={'Cache-Control':'no-store, private','Pragma':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Vary':'Origin'};
  if(allowed)Object.assign(headers,{'Access-Control-Allow-Origin':allowedOrigin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type'});
  const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers:{...headers,'Content-Type':'application/json; charset=utf-8'}});
  const u=new URL(request.url),op=u.pathname.startsWith(ROOT)?u.pathname.slice(ROOT.length):'';
  if(!operations.has(op)||u.search)return reply(404,{error:'not_found'});
  if(!allowed)return reply(403,{error:'origin_denied'});
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(request.method!=='POST')return reply(405,{error:'method_not_allowed'});
  const auth=request.headers.get('authorization')??'';
  if(!/^Bearer [A-Za-z0-9_.-]{1,16384}$/.test(auth))return reply(401,{error:'authentication_required'});
  const session={accessToken:auth.slice(7)};
  try{
   if(await rateLimit({session,operation:op})!==true)return reply(429,{error:'rate_limited'});
   const b=await parseBody(request,['mail-full-send','mail-full-draft'].includes(op)?MAIL_BODY_MAX:op==='calendar-attachment'?BODY_MAX:maxBody);
   if(!profileSet.has(b.profile)||!['connections','mail-notification-event','budy-mail-settings','budy-mail-indicator','budy-native-pair','budy-native-redeem','budy-native-authorize','budy-native-test-ack'].includes(op)&&!providerSet.has(b.provider))throw Error('invalid_body');
   if(op==='budy-native-pair'){
    const autoStatus=b.action==='auto-status',autoIssue=b.action==='auto-issue',autoPrepare=b.action==='auto-prepare',autoClaim=b.action==='auto-claim';
    fields(b,['profile','action',...(!autoClaim?['endpoint']:[]),...(autoStatus||autoIssue||autoClaim?['keyHash']:[]),...(autoIssue||autoClaim?['proofHash']:[]),...(autoPrepare||autoClaim?['requestId']:[]),...(autoClaim?['existingKeyHash']:[])]);
    if(!['issue','revoke','test','activate','auto-status','auto-issue','auto-prepare','auto-claim'].includes(b.action)||!autoClaim&&(typeof b.endpoint!=='string'||b.endpoint.length<60||b.endpoint.length>1800))throw Error('invalid_body');
    const validHash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
    if((autoStatus||autoIssue||autoClaim)&&!validHash(b.keyHash)||(autoIssue||autoClaim)&&(!validHash(b.proofHash)||b.keyHash===b.proofHash)||
       (autoPrepare||autoClaim)&&(typeof b.requestId!=='string'||!uuid.test(b.requestId))||autoClaim&&b.existingKeyHash!==null&&!validHash(b.existingKeyHash))throw Error('invalid_body');
    if(typeof service.budyNativePair!=='function')throw Error('notification_unavailable');
    const r=await service.budyNativePair({session,profile:b.profile,action:b.action,...(!autoClaim?{endpoint:b.endpoint}:{}),...(autoStatus||autoIssue||autoClaim?{keyHash:b.keyHash}:{}),...(autoIssue||autoClaim?{proofHash:b.proofHash}:{}),...(autoPrepare||autoClaim?{requestId:b.requestId.toLowerCase()}:{}),...(autoClaim?{existingKeyHash:b.existingKeyHash}:{}),signal:request.signal});
    if(autoPrepare){if(r?.prepared!==true)throw Error('invalid_snapshot');return reply(200,{prepared:true})}
    if(autoClaim){
     if(r?.state==='paired'||r?.state==='pending')return reply(200,{state:r.state});
     if(r?.state==='grant'&&validWidgetSecret(r.code)&&r.expiresIn===120)return reply(200,{state:'grant',code:r.code,expiresIn:120});
     throw Error('invalid_snapshot');
    }
    if(autoStatus){if(typeof r?.paired!=='boolean')throw Error('invalid_snapshot');return reply(200,{paired:r.paired})}
    if(autoIssue){if(!validWidgetSecret(r?.code)||r.expiresIn!==120)throw Error('invalid_snapshot');return reply(200,{code:r.code,expiresIn:120})}
    if(b.action==='issue'){if(!validWidgetSecret(r?.code)||r.expiresIn!==600)throw Error('invalid_snapshot');return reply(200,{code:r.code,expiresIn:600})}
    if(b.action==='test'){if(typeof r?.testSent!=='boolean')throw Error('invalid_snapshot');return reply(200,{testSent:r.testSent})}
    if(b.action==='activate'){if(r?.paired!==true||r.enabled!==true)throw Error('invalid_snapshot');return reply(200,{paired:true,enabled:true})}
    if(r?.paired!==false||r.enabled!==false)throw Error('invalid_snapshot');return reply(200,{paired:false,enabled:false});
   }
   if(op==='budy-native-redeem'){
    fields(b,['profile','keyHash','fcmToken','proof']);
    if(!validWidgetSecret(session.accessToken)||typeof b.keyHash!=='string'||!(/^[a-f0-9]{64}$/.test(b.keyHash))||typeof b.fcmToken!=='string'||b.fcmToken.length<32||b.fcmToken.length>4096||b.proof!==undefined&&(typeof b.proof!=='string'||!validWidgetSecret(b.proof)))throw Error('invalid_body');
    if(typeof service.budyNativeRedeem!=='function')throw Error('notification_unavailable');
    const r=await service.budyNativeRedeem({profile:b.profile,code:session.accessToken,keyHash:b.keyHash,fcmToken:b.fcmToken,...(b.proof===undefined?{}:{proof:b.proof}),signal:request.signal});
    if(r?.paired!==true||r.enabled!==false)throw Error('invalid_snapshot');return reply(200,{paired:true,enabled:false});
   }
   if(op==='budy-native-test-ack'){
    fields(b,['profile','testId']);
    if(!validWidgetSecret(session.accessToken)||typeof b.testId!=='string'||!uuid.test(b.testId))throw Error('invalid_body');
    if(typeof service.budyNativeTestAck!=='function')throw Error('notification_unavailable');
    const r=await service.budyNativeTestAck({profile:b.profile,deviceSecret:session.accessToken,testId:b.testId.toLowerCase(),signal:request.signal});
    if(typeof r?.tested!=='boolean')throw Error('invalid_snapshot');return reply(200,{tested:r.tested});
   }
   if(op==='budy-native-authorize'){
    fields(b,['profile','eventId']);
    if(!validWidgetSecret(session.accessToken)||typeof b.eventId!=='string'||!uuid.test(b.eventId))throw Error('invalid_body');
    if(typeof service.budyNativeAuthorize!=='function')throw Error('notification_unavailable');
    const r=await service.budyNativeAuthorize({profile:b.profile,deviceSecret:session.accessToken,eventId:b.eventId.toLowerCase(),signal:request.signal});
    if(r?.authorized!==true)return reply(200,{authorized:false});
    if(typeof r.sound!=='boolean')throw Error('invalid_snapshot');return reply(200,{authorized:true,sound:r.sound});
   }
   if(op==='budy-mail-settings'){
    fields(b,['profile','preferences']);
    const preferences=b.preferences===undefined?undefined:projectBudyPreferences(b.preferences);
    if(typeof service.budySettings!=='function')throw Error('notification_unavailable');
    const result=projectBudyPreferences(await service.budySettings({session,profile:b.profile,preferences,signal:request.signal}));
    return reply(200,{profile:b.profile,preferences:result});
   }
   if(op==='budy-mail-indicator'){
    fields(b,['profile','eventId']);
    if(typeof b.eventId!=='string'||!uuid.test(b.eventId))throw Error('invalid_body');
    if(typeof service.budyIndicator!=='function')throw Error('notification_unavailable');
    const r=await service.budyIndicator({session,profile:b.profile,eventId:b.eventId.toLowerCase(),signal:request.signal});
    if(typeof r?.enabled!=='boolean'||typeof r.sound!=='boolean'||r.sound&&!r.enabled)throw Error('invalid_snapshot');
    return reply(200,{profile:b.profile,eventId:b.eventId.toLowerCase(),enabled:r.enabled,sound:r.sound});
   }
   if(op==='mail-notification-event'){
    fields(b,['profile','eventId']);
    if(typeof b.eventId!=='string'||!uuid.test(b.eventId))throw Error('invalid_body');
    if(typeof service.resolveBudyEvent!=='function')throw Error('notification_unavailable');
    const r=await service.resolveBudyEvent({session,profile:b.profile,eventId:b.eventId.toLowerCase(),signal:request.signal});
    if(r?.kind!=='mail'||r.profile!==b.profile||r.eventId!==b.eventId.toLowerCase()||!providerSet.has(r.provider)||!uuid.test(r.connectionId??'')||(r.provider==='gmail'?!validGmailMessageId(r.itemId):!validGraphMessageId(r.itemId)))throw Error('invalid_snapshot');
    return reply(200,{kind:'mail',eventId:r.eventId,profile:r.profile,provider:r.provider,connectionId:r.connectionId,itemId:r.itemId});
   }
   const input={session,profile:b.profile,provider:b.provider};
   if(b.folder!==undefined&&(op!=='snapshot'||!['outlook','m365'].includes(b.provider)||!validReadableMailFolder(b.folder)||b.kind==='calendar'||isProviderMailFolder(b.folder)&&!['mail','folder-count','mail-detail','attachment-list','attachment-file'].includes(b.kind)))throw Error('invalid_body');
   if(b.gmailLabel!==undefined&&(op!=='snapshot'||b.provider!=='gmail'||!['mail','gmail-label-count'].includes(b.kind)||!validGmailLabel(b.gmailLabel)))throw Error('invalid_body');
   if(op==='mail-full-draft'){
    fields(b,['profile','provider','connectionId','mailAction']);
    if(!uuid.test(b.connectionId??''))throw Error('invalid_body');
    if(b.mailAction?.action==='draft-create')buildMailDraft(b.provider,b.mailAction);else validateDraftAction(b.mailAction);
    const r=await service.snapshot({...input,connectionId:b.connectionId,kind:'mail-full-draft',mailAction:b.mailAction,signal:request.signal});
    if(r.profile!==b.profile||r.kind!=='mail-full-draft'||r.result?.action!==b.mailAction.action||r.result?.accepted!==true)throw Error('mail_draft_outcome_unknown');
    if(b.mailAction.action==='draft-read'){
     const d=r.result.draft;
     if(!validDraftId(d?.draftId)||!/^[a-f0-9]{64}$/.test(d.revision??'')||!['to','cc','bcc'].every(k=>Array.isArray(d[k])&&d[k].length<=50&&d[k].every(validSender))||typeof d.subject!=='string'||d.subject.length>998||typeof d.body!=='string'||d.body.length>16000)throw Error('mail_draft_not_editable');
     return reply(200,{accountKey:r.accountKey,profile:r.profile,kind:r.kind,result:{action:'draft-read',accepted:true,draft:d}});
    }
    if(!validDraftId(r.result.draftId))throw Error('mail_draft_outcome_unknown');
    return reply(200,{accountKey:r.accountKey,profile:r.profile,kind:r.kind,result:{action:r.result.action,accepted:true,draftId:r.result.draftId}});
   }
   if(op==='mail-full-send'){
    fields(b,['profile','provider','connectionId','mailAction']);
    if(!uuid.test(b.connectionId??'')||!['send','reply','forward'].includes(b.mailAction?.action))throw Error('invalid_body');
    const action=b.provider==='gmail'?(b.mailAction.action==='send'?buildGmailSend(b.mailAction,{fullCompose:true}):buildGmailRelated(b.mailAction,{fullCompose:true})):buildMailAction(b.mailAction,{fullCompose:true});
    const r=await service.snapshot({...input,connectionId:b.connectionId,kind:'mail-full-send',mailAction:b.mailAction,signal:request.signal});
    if(r.profile!==b.profile||r.kind!=='mail-full-send'||r.result?.action!==action.action||r.result?.accepted!==true)throw Error('mail_action_outcome_unknown');
    return reply(200,{accountKey:r.accountKey,profile:r.profile,kind:r.kind,result:{action:action.action,accepted:true}});
   }
   if(op==='calendar-attachment'){
    fields(b,['profile','provider','connectionId','calendarAttachmentAction']);
    if(!uuid.test(b.connectionId??''))throw Error('invalid_body');
    const action=validateCalendarAttachment(b.provider,b.calendarAttachmentAction);
    const r=await service.snapshot({...input,connectionId:b.connectionId,kind:'calendar-file-attachment',calendarAttachmentAction:action,signal:request.signal});
    if(r.profile!==b.profile||r.kind!=='calendar-file-attachment')throw Error('invalid_snapshot');
    return reply(200,{accountKey:r.accountKey,profile:r.profile,kind:r.kind,data:projectCalendarAttachmentResult(action,r.data)});
   }
   if(op==='begin'){
    fields(b,['profile','provider']);
    const r=await service.begin(input);return reply(200,{authorizationUrl:r.authorizationUrl});
   }
   if(op==='complete'){
    fields(b,['profile','provider','state','code']);
    if(typeof b.state!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(b.state)||typeof b.code!=='string'||!b.code||b.code.length>8192)throw Error('invalid_body');
    const r=await service.complete({...input,state:b.state,code:b.code});return reply(200,{connectionId:r.connectionId,provider:r.provider,profile:r.profile});
   }
   if(op==='connections'){
    if(b.nativeWidgetRequest!==undefined){
     fields(b,['profile','nativeWidgetRequest']);
     if(!validWidgetSecret(session.accessToken)||typeof service.nativeWidgetSnapshot!=='function')throw Error('widget_device_denied');
     const widgetRequest=projectWidgetRequest(b.nativeWidgetRequest);
     const data=await service.nativeWidgetSnapshot({secret:session.accessToken,profile:b.profile,request:widgetRequest,signal:request.signal});
     if(data?.profile!==b.profile||data.version!==(widgetRequest.version??1)||data.type!==widgetRequest.type)throw Error('invalid_provider_response');
     return reply(200,{widget:data});
    }
    if(b.widgetPairAction!==undefined){
     const pair=b.widgetPairAction==='pair';if(!pair&&b.widgetPairAction!=='revoke')throw Error('invalid_body');
     fields(b,['profile','widgetPairAction',...(pair?['keyHash','showTitles']:[])]);
     if(pair&&(!/^[a-f0-9]{64}$/.test(b.keyHash??'')||typeof b.showTitles!=='boolean')||typeof service.widgetPair!=='function')throw Error('invalid_body');
     const data=await service.widgetPair({session,profile:b.profile,action:b.widgetPairAction,keyHash:b.keyHash,showTitles:b.showTitles,signal:request.signal});
     if(typeof data?.paired!=='boolean')throw Error('invalid_provider_response');
     return reply(200,{profile:b.profile,paired:data.paired});
    }
    if(b.widgetRequest!==undefined){
     fields(b,['profile','widgetRequest']);
     if(typeof service.widgetSnapshot!=='function')throw Error('invalid_body');
     const widgetRequest=projectWidgetRequest(b.widgetRequest);
     const data=await service.widgetSnapshot({session,profile:b.profile,request:widgetRequest,signal:request.signal});
     if(data?.profile!==b.profile||data.version!==(widgetRequest.version??1)||data.type!==widgetRequest.type)throw Error('invalid_provider_response');
     return reply(200,{widget:data});
    }
    if(b.smartFolderAction!==undefined){
     if(!['list','save'].includes(b.smartFolderAction)||typeof service.smartFolders!=='function')throw Error('invalid_body');
     const save=b.smartFolderAction==='save';
     fields(b,['profile','smartFolderAction',...(save?['rules']:[])]);
     if(save&&!Array.isArray(b.rules))throw Error('invalid_body');
     const rules=await service.smartFolders({session,profile:b.profile,rules:save?projectSmartFolders(b.rules):undefined,signal:request.signal});
     return reply(200,{profile:b.profile,smartFolders:projectSmartFolders(rules)});
    }
    fields(b,['profile']);
    const rows=await service.connections({session,profile:b.profile});
    return reply(200,{connections:rows.map(r=>({connectionId:r.connectionId,provider:r.provider,profile:r.profile,status:r.status,...(r.preferences===undefined?{}:{preferences:projectAccountPreferences(r.preferences)})}))});
   }
   if(b.kind==='outlook-folder-tree'){
    fields(b,['profile','provider','connectionId','kind','folderTreeAction']);
    if(!uuid.test(b.connectionId??'')||!['outlook','m365'].includes(b.provider))throw Error('invalid_body');
    const a=validateFolderTreeAction(b.folderTreeAction);
    const r=await service.snapshot({...input,connectionId:b.connectionId,kind:b.kind,folderTreeAction:a,signal:request.signal});
    if(r.profile!==b.profile||r.kind!==b.kind)throw Error(a.action==='create'?'folder_create_outcome_unknown':'invalid_snapshot');
    return reply(200,{accountKey:r.accountKey,profile:r.profile,kind:r.kind,data:projectFolderTreeResult(a,r.data)});
   }
   if(b.kind==='folder-count'){
    fields(b,['profile','provider','connectionId','kind','folder']);
    if(!uuid.test(b.connectionId??'')||!['outlook','m365'].includes(b.provider)||!validReadableMailFolder(b.folder))throw Error('invalid_body');
    const r=await service.snapshot({...input,connectionId:b.connectionId,kind:b.kind,folder:b.folder,signal:request.signal});
    if(r.profile!==b.profile||r.kind!==b.kind||r.folder!==b.folder)throw Error('invalid_provider_response');
    return reply(200,{accountKey:r.accountKey,profile:r.profile,kind:r.kind,folder:r.folder,data:projectFolderUnread(r.data)});
   }
   if(b.kind==='notification-device'){
    fields(b,['profile','provider','connectionId','kind','action','endpoint']);
    if(!uuid.test(b.connectionId??'')||!['status','enable','disable'].includes(b.action)||typeof b.endpoint!=='string'||b.endpoint.length<60||b.endpoint.length>1800)throw Error('invalid_body');
    const r=await service.snapshot({...input,connectionId:b.connectionId,kind:b.kind,preferences:{action:b.action,endpoint:b.endpoint},signal:request.signal});
    if(r.profile!==b.profile||r.kind!==b.kind||typeof r.data?.registered!=='boolean'||typeof r.data.active!=='boolean'||r.data.active&&!r.data.registered)throw Error('invalid_provider_response');
    return reply(200,{accountKey:r.accountKey,profile:r.profile,kind:r.kind,data:{registered:r.data.registered,active:r.data.active}});
   }
   if(b.kind==='account-preferences'){
    fields(b,['profile','provider','connectionId','kind','preferences']);
    if(!uuid.test(b.connectionId??'')||!Object.hasOwn(b,'preferences')||b.preferences===undefined)throw Error('invalid_body');
    const preferences=projectAccountPreferences(b.preferences);
    const r=await service.snapshot({...input,connectionId:b.connectionId,kind:b.kind,preferences,signal:request.signal});
    if(r.profile!==b.profile||r.kind!==b.kind||r.data===undefined)throw Error('invalid_provider_response');
    return reply(200,{accountKey:r.accountKey,profile:r.profile,kind:r.kind,data:projectAccountPreferences(r.data)});
   }
   if(b.kind==='mail-search'){
    fields(b,['profile','provider','connectionId','kind','mailQuery','mailPageToken']);
    if(!uuid.test(b.connectionId??'')||!validMailSearchQuery(b.mailQuery)||b.mailPageToken!==undefined&&!validMailPageToken(b.mailPageToken))throw Error('invalid_body');
    const r=await service.snapshot({...input,connectionId:b.connectionId,kind:b.kind,mailQuery:b.mailQuery,mailPageToken:b.mailPageToken,signal:request.signal});
    const key=accountKey(b.profile,b.provider,b.connectionId),account={profile:b.profile,provider:b.provider,id:b.connectionId,key};
    if(r?.accountKey!==key||r.profile!==b.profile||r.kind!=='mail-search'||!Array.isArray(r.rows)||r.rows.length>MAIL_PAGE_SIZE||!Array.isArray(r.warnings)||r.nextPageToken!==null&&!validMailPageToken(r.nextPageToken))throw Error('invalid_snapshot');
    return reply(200,{accountKey:key,profile:b.profile,kind:'mail-search',rows:r.rows.map(x=>projectMailSearchRow(account,x)),warnings:r.warnings.map(x=>({code:x.code})),nextPageToken:r.nextPageToken});
   }
   if(b.kind==='gmail-labels'||b.kind==='gmail-label-count'){
    const count=b.kind==='gmail-label-count';fields(b,['profile','provider','connectionId','kind',...(count?['gmailLabel']:[])]);
    if(b.provider!=='gmail'||!uuid.test(b.connectionId??'')||count&&!validGmailLabel(b.gmailLabel))throw Error('invalid_body');
    const r=await service.snapshot({...input,connectionId:b.connectionId,kind:b.kind,gmailLabel:b.gmailLabel,signal:request.signal});
    if(r.profile!==b.profile||r.kind!==b.kind||r.gmailLabel!==b.gmailLabel||count&&r.data!==null&&(!Number.isSafeInteger(r.data)||r.data<0))throw Error('invalid_provider_response');
    return reply(200,{accountKey:r.accountKey,profile:r.profile,kind:r.kind,data:count?r.data:projectGmailLabels(r.data),...(count?{gmailLabel:r.gmailLabel}:{})});
   }
   if(b.kind==='mail-identity'){
    fields(b,['profile','provider','connectionId','kind']);
    if(!uuid.test(b.connectionId??''))throw Error('invalid_body');
    const r=await service.snapshot({...input,connectionId:b.connectionId,kind:b.kind,signal:request.signal});
    if(r.profile!==b.profile||r.kind!==b.kind||!validSender(r.address)||typeof r.capabilities?.send!=='boolean'||typeof r.capabilities?.markRead!=='boolean'||typeof r.capabilities?.delete!=='boolean')throw Error('mail_identity_unavailable');
    return reply(200,{accountKey:r.accountKey,profile:r.profile,kind:r.kind,address:r.address,capabilities:{send:r.capabilities.send,markRead:r.capabilities.markRead,delete:r.capabilities.delete}});
   }
   if(b.kind==='reply-target'){
    fields(b,['profile','provider','connectionId','kind','messageId','folder']);
    if(!uuid.test(b.connectionId??'')||(b.provider==='gmail'?b.folder!==undefined||!validGmailMessageId(b.messageId):!validGraphMessageId(b.messageId)||!validMailFolder(b.folder)||b.folder==='drafts'))throw Error('invalid_body');
    const r=await service.snapshot({...input,connectionId:b.connectionId,kind:b.kind,messageId:b.messageId,folder:b.folder,signal:request.signal});
    if(r.profile!==b.profile||r.kind!==b.kind||r.messageId!==b.messageId||r.folder!==b.folder||!Array.isArray(r.targets)||!r.targets.length||r.targets.length>50||!r.targets.every(validSender))throw Error('mail_reply_target_unavailable');
    return reply(200,{accountKey:r.accountKey,profile:r.profile,kind:r.kind,messageId:r.messageId,folder:r.folder,targets:r.targets});
   }
   if(b.kind==='departure-action'){
    fields(b,['profile','provider','connectionId','kind','departureAction']);
    if(!uuid.test(b.connectionId??''))throw Error('invalid_body');
    const action=validateDepartureAction(b.departureAction);
    const r=await service.snapshot({...input,connectionId:b.connectionId,kind:b.kind,departureAction:action,signal:request.signal});
    const d=r.data;
    if(r.profile!==b.profile||r.kind!==b.kind||typeof d?.registered!=='boolean'||!['none','pending','claimed','cancelled','expired'].includes(d.state)||d.dueAt!==null&&!Number.isSafeInteger(d.dueAt))throw Error('invalid_snapshot');
    return reply(200,{accountKey:r.accountKey,profile:r.profile,kind:r.kind,data:{registered:d.registered,state:d.state,dueAt:d.dueAt}});
   }
   if(['calendar-recipient-history','mail-recipient-history','recipient-contacts'].includes(b.kind)){
    fields(b,['profile','provider','connectionId','kind']);
    if(!uuid.test(b.connectionId??''))throw Error('invalid_body');
    const r=await service.snapshot({...input,connectionId:b.connectionId,kind:b.kind,signal:request.signal});
    if(r.profile!==b.profile||r.kind!==b.kind)throw Error('invalid_snapshot');
    return reply(200,{accountKey:r.accountKey,profile:r.profile,kind:r.kind,data:b.kind==='recipient-contacts'?projectContacts(r.data):projectRecipientHistory(r.data)});
   }
   if(b.kind==='calendar-collections'){
    fields(b,['profile','provider','connectionId','kind']);
    if(!uuid.test(b.connectionId??''))throw Error('invalid_body');
    const r=await service.snapshot({...input,connectionId:b.connectionId,kind:b.kind,signal:request.signal});
    if(r.profile!==b.profile||r.kind!==b.kind)throw Error('invalid_snapshot');
    return reply(200,{accountKey:r.accountKey,profile:r.profile,kind:r.kind,data:projectCalendarCollections(b.provider,r.data)});
   }
   if(b.kind==='calendar-edit-capabilities'){
    fields(b,['profile','provider','connectionId','kind']);
    if(!uuid.test(b.connectionId??''))throw Error('invalid_body');
    const r=await service.snapshot({...input,connectionId:b.connectionId,kind:b.kind,signal:request.signal});
    if(r.profile!==b.profile||r.kind!==b.kind||typeof r.write!=='boolean')throw Error('invalid_snapshot');
    return reply(200,{accountKey:r.accountKey,profile:r.profile,kind:r.kind,write:r.write});
   }
   if(b.kind==='calendar-edit-action'){
    fields(b,['profile','provider','connectionId','kind','calendarEditAction','calendarId']);
    if(b.calendarId!==undefined&&!validCalendarCollectionId(b.provider,b.calendarId))throw Error('invalid_body');
    if(!uuid.test(b.connectionId??''))throw Error('invalid_body');
    const action=buildCalendarEditAction(b.provider,b.calendarEditAction);
    const r=await service.snapshot({...input,connectionId:b.connectionId,kind:b.kind,calendarId:b.calendarId,calendarEditAction:b.calendarEditAction,signal:request.signal});
    if(r.profile!==b.profile||r.kind!==b.kind||r.calendarId!==b.calendarId||r.result?.action!==action.action)throw Error('invalid_snapshot');
    if(action.action==='read'){
     const e=r.result.event;
     if(!e||e.eventId!==action.eventId||typeof e.revision!=='string'||!Array.isArray(e.attendees)||e.attendees.length>50||typeof e.title!=='string'||typeof e.location!=='string'||typeof e.allDay!=='boolean'||e.description!==null&&typeof e.description!=='string'||typeof e.descriptionEditable!=='boolean'||typeof e.onlineMeeting!=='boolean')throw Error('invalid_snapshot');
     let interval=null;
     if(e.interval!==null){
      try{calendarDraftInterval(e.interval);const {startDate,startTime,endDate,endTime,zone,allDay,startChoice,endChoice}=e.interval;interval={startDate,startTime,endDate,endTime,zone,allDay,startChoice,endChoice}}catch{throw Error('invalid_snapshot')}
     }
     return reply(200,{accountKey:r.accountKey,profile:r.profile,kind:r.kind,...(b.calendarId===undefined?{}:{calendarId:r.calendarId}),result:{action:'read',event:{eventId:e.eventId,revision:e.revision,organizer:e.organizer,canRespond:e.canRespond,response:e.response,editScope:e.editScope,seriesId:e.seriesId,recurrence:e.recurrence?{frequency:e.recurrence.frequency,interval:e.recurrence.interval,count:e.recurrence.count}:null,recurrenceEditable:e.recurrenceEditable,title:e.title,location:e.location,allDay:e.allDay,interval,description:e.description,descriptionEditable:e.descriptionEditable,onlineMeeting:e.onlineMeeting,attendees:e.attendees.map(x=>({email:x.email,optional:x.optional,status:x.status,...(x.self===true?{self:true}:{}),...(x.organizer===true?{organizer:true}:{})}))}}});
    }
    const id=r.result.eventId;
    if(r.result.accepted!==true||typeof id!=='string'||!id||id.length>512||!(/^[A-Za-z0-9_+=-]+$/).test(id)||action.eventId&&id!==action.eventId)throw Error('calendar_write_outcome_unknown');
    return reply(200,{accountKey:r.accountKey,profile:r.profile,kind:r.kind,...(b.calendarId===undefined?{}:{calendarId:r.calendarId}),result:{action:action.action,eventId:id,accepted:true,...(['invalidated','unavailable'].includes(r.result.departurePlanStatus)?{departurePlanStatus:r.result.departurePlanStatus}:{})}});
   }
   if(b.kind==='calendar-reminder-capabilities'){
    fields(b,['profile','provider','connectionId','kind']);
    if(!uuid.test(b.connectionId??''))throw Error('invalid_body');
    const r=await service.snapshot({...input,connectionId:b.connectionId,kind:b.kind,signal:request.signal});
    if(r.profile!==b.profile||r.kind!==b.kind||typeof r.write!=='boolean')throw Error('invalid_snapshot');
    return reply(200,{accountKey:r.accountKey,profile:r.profile,kind:r.kind,write:r.write});
   }
   if(b.kind==='calendar-reminder-action'){
    fields(b,['profile','provider','connectionId','kind','calendarReminderAction']);
    if(!uuid.test(b.connectionId??''))throw Error('invalid_body');
    const action=buildCalendarReminderAction(b.provider,b.calendarReminderAction);
    const r=await service.snapshot({...input,connectionId:b.connectionId,kind:b.kind,calendarReminderAction:b.calendarReminderAction,signal:request.signal});
    if(r.profile!==b.profile||r.kind!==b.kind||r.result?.eventId!==action.eventId||r.result.accepted!==true)throw Error('calendar_write_outcome_unknown');
    return reply(200,{accountKey:r.accountKey,profile:r.profile,kind:r.kind,result:{eventId:action.eventId,accepted:true}});
   }
   if(b.kind==='mail-action'){
    fields(b,['profile','provider','connectionId','kind','mailAction']);
    if(!uuid.test(b.connectionId??''))throw Error('invalid_body');
    const action=b.provider==='gmail'?(b.mailAction?.action==='send'?buildGmailSend(b.mailAction):b.mailAction?.action==='mark-read'?buildGmailMarkRead(b.mailAction):b.mailAction?.action==='delete'?buildGmailDelete(b.mailAction):buildGmailRelated(b.mailAction)):buildMailAction(b.mailAction);
    const r=await service.snapshot({...input,connectionId:b.connectionId,kind:b.kind,mailAction:b.mailAction,signal:request.signal});
    if(r.profile!==b.profile||r.kind!==b.kind||r.result?.action!==action.action||r.result.accepted!==true)throw Error('mail_action_outcome_unknown');
    return reply(200,{accountKey:r.accountKey,profile:r.profile,kind:r.kind,result:{action:r.result.action,accepted:true}});
   }
   if(b.kind==='attachment-list'||b.kind==='attachment-file'){
    const file=b.kind==='attachment-file';fields(b,['profile','provider','connectionId','kind','messageId','folder',...(file?['attachmentId']:[])]);
    if(!uuid.test(b.connectionId??'')||!(b.provider==='gmail'?validGmailMessageId(b.messageId):validGraphMessageId(b.messageId))||file&&!(b.provider==='gmail'?validGmailPartId(b.attachmentId):validAttachmentId(b.attachmentId)))throw Error('invalid_body');
    const r=await service.snapshot({...input,connectionId:b.connectionId,kind:b.kind,messageId:b.messageId,attachmentId:b.attachmentId,folder:b.folder,signal:request.signal});
    if(r.profile!==b.profile||r.kind!==b.kind||r.messageId!==b.messageId||b.folder!==undefined&&r.folder!==b.folder)throw Error('invalid_attachment_response');
    return reply(200,{accountKey:r.accountKey,profile:r.profile,kind:r.kind,messageId:r.messageId,...(b.folder===undefined?{}:{folder:r.folder}),data:file?projectAttachmentFile(r.data,b.attachmentId):projectAttachmentList(r.data)});
   }
   if(b.kind==='mail-detail'){
    fields(b,['profile','provider','connectionId','kind','messageId','folder']);
    if(!uuid.test(b.connectionId??'')||!(b.provider==='gmail'?validGmailMessageId(b.messageId):validGraphMessageId(b.messageId)))throw Error('invalid_body');
    const r=await service.snapshot({...input,connectionId:b.connectionId,kind:b.kind,messageId:b.messageId,folder:b.folder,signal:request.signal});
    if(r.profile!==b.profile||r.kind!=='mail-detail'||r.detail?.id!==b.messageId||b.folder!==undefined&&r.folder!==b.folder)throw Error('invalid_message_response');
    return reply(200,{accountKey:r.accountKey,profile:r.profile,kind:r.kind,...(b.folder===undefined?{}:{folder:r.folder}),detail:projectMessageDetail(r.detail)});
   }
   fields(b,['profile','provider','connectionId','kind','window','maxPages','folder','gmailLabel','includeAllDay','calendarId','mailRecent','mailPageToken']);
   if(b.calendarId!==undefined&&(b.kind!=='calendar'||!validCalendarCollectionId(b.provider,b.calendarId)))throw Error('invalid_body');
   if(b.includeAllDay!==undefined&&(b.kind!=='calendar'||typeof b.includeAllDay!=='boolean'))throw Error('invalid_body');
   if(!uuid.test(b.connectionId??'')||!['mail','calendar'].includes(b.kind)||b.maxPages!==undefined&&(!Number.isInteger(b.maxPages)||b.maxPages<1||b.maxPages>10))throw Error('invalid_body');
   if(b.kind==='calendar'&&(!b.window||typeof b.window.start!=='string'||typeof b.window.end!=='string'))throw Error('invalid_body');
   if(b.kind==='mail'&&b.window!==undefined)throw Error('invalid_body');
   if(b.mailRecent!==undefined&&(b.kind!=='mail'||typeof b.mailRecent!=='boolean'))throw Error('invalid_body');
   if(b.mailRecent===true&&b.maxPages!==undefined&&b.maxPages!==1||b.mailPageToken!==undefined&&(b.mailRecent!==true||!validMailPageToken(b.mailPageToken)))throw Error('invalid_body');
   const r=await service.snapshot({...input,connectionId:b.connectionId,kind:b.kind,calendarId:b.calendarId,window:b.kind==='calendar'?{start:b.window.start,end:b.window.end}:undefined,maxPages:b.mailRecent===true?1:b.maxPages??5,folder:b.folder,gmailLabel:b.gmailLabel,includeCalendarReminders:b.kind==='calendar',includeAllDay:b.kind==='calendar'&&b.includeAllDay===true,widgetMetadata:b.kind==='calendar',mailListMetadata:b.kind==='mail',...(b.mailRecent===undefined?{}:{mailRecent:b.mailRecent}),...(b.mailPageToken===undefined?{}:{mailPageToken:b.mailPageToken}),signal:request.signal});
   // Explicit allowlist prevents accidental serialization of internal grants.
   if(r.calendarId!==b.calendarId||b.mailRecent===true&&r.nextPageToken!==null&&!validMailPageToken(r.nextPageToken))throw Error('invalid_snapshot');
   return reply(200,{accountKey:r.accountKey,kind:r.kind,...(b.mailRecent===true?{nextPageToken:r.nextPageToken}:{}),...(b.calendarId===undefined?{}:{calendarId:r.calendarId}),...(b.folder===undefined?{}:{folder:r.folder}),...(b.gmailLabel===undefined?{}:{gmailLabel:r.gmailLabel}),rows:r.rows.map(x=>({key:x.key,accountKey:x.accountKey,profile:x.profile,kind:x.kind,id:x.id,title:x.title,...(x.kind==='mail'?{at:x.at,unread:x.unread,...(typeof x.sender==='string'?{sender:x.sender.slice(0,160)}:{}),...(b.kind==='mail'&&validSenderDomain(x.senderDomain)?{senderDomain:validSenderDomain(x.senderDomain)}:{}),...(b.kind==='mail'&&validSenderBrandHint(x.senderBrandHint,x.senderDomain)?{senderBrandHint:'adopraxis'}:{}),...(typeof x.preview==='string'?{preview:x.preview.slice(0,240)}:{}),...(typeof x.starred==='boolean'?{starred:x.starred}:{}),...(typeof x.important==='boolean'?{important:x.important}:{}),...(typeof x.hasAttachments==='boolean'?{hasAttachments:x.hasAttachments}:{})}:{start:x.start,end:x.end,...(x.allDay===true?{allDay:true,startDate:x.startDate,endDate:x.endDate}:{}),...(typeof x.location==='string'&&x.location.trim()&&x.location.length<=240?{location:x.location}:{}),...(projectCalendarReminders(x.reminders)?{reminders:projectCalendarReminders(x.reminders)}:{})})})),warnings:r.warnings.map(x=>({code:x.code})),pages:r.pages,complete:r.complete,paginationComplete:r.paginationComplete});
  }catch(e){const code=e?.message;
   if(op==='complete'){
    const known=['token_endpoint_unavailable','token_endpoint_invalid_response','token_exchange_rejected','invalid_exchange_binding','incomplete_token_grant','missing_granted_scopes','insufficient_granted_scopes','unverified_provider_identity','connection_storage_failed','invalid_vault_binding','invalid_vault_grant','invalid_vault_key','vault_key_unavailable','reauthentication_required','invalid_or_expired_state','registration_changed','unauthorized_profile','invalid_body','invalid_callback','oauth_not_configured'];
    const safe=known.includes(code)?code:'unexpected_error';
    const sql=['42501','23502','23503','23505','23514','22001','22P02','42P01','42703','57014','53300','08006','08003','08001','40001','40P01'].includes(e?.code)?e.code:'none';
    console.warn('CONNECT_ONE_OAUTH_DIAG stage=complete category='+safe+' sqlstate='+sql);
   }
   if(op==='snapshot'){
    const known=['unsafe_graph_nextlink','unsafe_provider_url','invalid_provider_response','invalid_provider_id','invalid_timestamp','invalid_read_status','provider_request_failed','provider_permission_denied','provider_rate_limited','reauthentication_required','pagination_cycle','invalid_snapshot_page','request_aborted','unauthorized_profile','connection_not_found','invalid_vault_grant','vault_authentication_failed','invalid_snapshot','invalid_time','invalid_text','invalid_id','invalid_unread','token_endpoint_unavailable','invalid_message_response','invalid_message_id','message_too_large','message_text_unavailable','unsupported_message_provider','invalid_attachment_id','invalid_attachment_response','attachment_too_large','unsupported_attachment'];
    const safe=known.includes(code)?code:'unexpected_error';
    const upstream=Number.isInteger(e?.providerStatus)&&e.providerStatus>=400&&e.providerStatus<=599?e.providerStatus:'none';
    console.warn('CONNECT_ONE_SNAPSHOT_DIAG category='+safe+' provider_status='+upstream);
   }
   if(code==='invalid_body')return reply(400,{error:code});const status=Object.hasOwn(errorMap,code)?errorMap[code]:500;return reply(status,{error:status===500?'request_failed':code})}
 };
}
