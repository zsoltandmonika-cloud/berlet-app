import {graphOutboundFiles} from './mail-outbound-files.mjs';
import {readReplyTargets} from './reply-target.mjs';
import {readMailIdentity,validSender} from './mail-identity.mjs';
// Deliberately separate from the GET-only transport. Disabled unless configured.
import {accountKey} from '../account-model.mjs';
import {validGraphMessageId} from '../mail-detail.mjs';
import {graphFolderBase,validMailFolder} from '../mail-folders.mjs';
export const MAIL_WRITE_SCOPES=Object.freeze(['Mail.ReadWrite','Mail.Send']);
const own=(o,k)=>Object.hasOwn(o,k);
function exact(o,keys){if(!o||typeof o!=='object'||Array.isArray(o)||Object.keys(o).some(k=>!keys.includes(k)))throw Error('invalid_mail_action')}
function text(v,max,empty=true){if(typeof v!=='string'||v.length>max||!empty&&!v.trim()||v.includes('\0'))throw Error('invalid_mail_action');return v}
function recipients(v,required=false){
 if(!Array.isArray(v)||v.length>50||required&&!v.length)throw Error('invalid_mail_action');
 return v.map(address=>{
  if(typeof address!=='string'||address.length>254||!/^[^\s<>(),;:"\\@]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,63}$/.test(address))throw Error('invalid_mail_recipient');
  return {emailAddress:{address}};
 });
}
export function buildMailAction(input,{fullCompose=false,draft=false}={}){
 const action=input?.action;
 if(!['mark-read','send','reply','forward','delete'].includes(action))throw Error('invalid_mail_action');
 const common=['action','confirmed','expectedSender'];
 if(input.confirmed!==true)throw Error('mail_action_confirmation_required');
 if(!validSender(input.expectedSender))throw Error('mail_identity_unavailable');
 let path,method='POST',body,scope='mail.send',expected=202;
 if(action==='send'){
  exact(input,[...common,'to','cc','subject','body',...(fullCompose?['bcc','attachments']:[])]);
  const toRecipients=recipients(input.to,!draft),ccRecipients=recipients(input.cc??[]);
  path='https://graph.microsoft.com/v1.0/me/sendMail';
  body={message:{subject:text(input.subject,998),body:{contentType:'Text',content:text(input.body,16000,draft)},toRecipients,ccRecipients,...(fullCompose?{bccRecipients:recipients(input.bcc??[]),attachments:graphOutboundFiles(input.attachments??[])}:{})},saveToSentItems:true};
 }else{
  if(!validGraphMessageId(input.messageId)||!validMailFolder(input.folder)||input.folder==='drafts'&&action!=='mark-read'||action==='delete'&&input.folder==='deleteditems')throw Error('invalid_mail_action');
  path=graphFolderBase(input.folder)+'/messages/'+encodeURIComponent(input.messageId);
  if(action==='mark-read'){
   exact(input,[...common,'messageId','folder','isRead']);if(typeof input.isRead!=='boolean')throw Error('invalid_mail_action');
   method='PATCH';body={isRead:input.isRead};scope='mail.readwrite';expected=200;
  }else if(action==='delete'){
   exact(input,[...common,'messageId','folder']);path+='/move';body={destinationId:'deleteditems'};scope='mail.readwrite';expected=201;
  }else if(action==='reply'){
   exact(input,[...common,'messageId','folder','body','expectedReplyTo',...(fullCompose?['attachments']:[])]);recipients(input.expectedReplyTo,true);path+='/reply';body={comment:text(input.body,16000,false)};
  }else{
   exact(input,[...common,'messageId','folder','body','to',...(fullCompose?['attachments']:[])]);path+='/forward';body={comment:text(input.body??'',16000),toRecipients:recipients(input.to,true)};
  }
 }
 return {action,path,method,body,scope,expected,expectedSender:input.expectedSender,...(fullCompose&&['reply','forward'].includes(action)?{relatedFiles:graphOutboundFiles(input.attachments??[])}:{})};
}
export function createMailWriter({account,authorize,enabled=false,deleteEnabled=false,fetcher=globalThis.fetch,now=Date.now,beforeWrite=async()=>{},fullCompose=false}){
 const key=accountKey(account.profile,account.provider,account.id);
 if(key!==account.key||typeof authorize!=='function'||typeof fetcher!=='function')throw Error('invalid_mail_writer');
 return async(input,{signal}={})=>{
  if(!['outlook','m365'].includes(account.provider))throw Error('mail_write_disabled');
  const op=buildMailAction(input,{fullCompose});
  if(op.action==='delete'?deleteEnabled!==true:enabled!==true)throw Error('mail_write_disabled');
  if(signal?.aborted)throw Error('request_aborted');
  const grant=await authorize({requiredScope:op.scope});
  if(grant?.accountKey!==key||typeof grant.accessToken!=='string'||!grant.accessToken||/[\r\n]/.test(grant.accessToken)||!Number.isFinite(grant.expiresAt)||grant.expiresAt<=now()+30000)throw Error('reauthentication_required');
  if(!Array.isArray(grant.scopes)||!grant.scopes.includes(op.scope))throw Error('mail_write_consent_required');
  const sender=await readMailIdentity({grant,fetcher,signal});
  if(sender.toLowerCase()!==op.expectedSender.toLowerCase())throw Error('mail_sender_changed');
  if(op.action==='reply'){
   const actual=await readReplyTargets({grant,fetcher,signal,messageId:input.messageId,folder:input.folder});
   const canon=v=>v.map(x=>x.toLowerCase()).sort().join('\n');
   if(canon(actual)!==canon(input.expectedReplyTo))throw Error('mail_reply_target_changed');
  }
  if(op.relatedFiles?.length){
   // Native related draft: preserve provider threading and original forward content.
   // Authorize both scopes BEFORE creating any draft. Never auto-send after a failed upload.
   const draftGrant=await authorize({requiredScope:'mail.readwrite'});
   if(draftGrant?.accountKey!==key||!draftGrant.scopes?.includes('mail.readwrite')||typeof draftGrant.accessToken!=='string'||!draftGrant.accessToken||/[\r\n]/.test(draftGrant.accessToken)||!Number.isFinite(draftGrant.expiresAt)||draftGrant.expiresAt<=now()+30000)throw Error('mail_write_consent_required');
   const draftSender=await readMailIdentity({grant:draftGrant,fetcher,signal});if(draftSender.toLowerCase()!==sender.toLowerCase())throw Error('mail_sender_changed');
   const draftPath=op.path.replace(/\/(reply|forward)$/u,op.action==='reply'?'/createReply':'/createForward');
   const sameRecipients=(a,b)=>Array.isArray(a)&&a.length===b.length&&a.map(x=>x?.emailAddress?.address?.toLowerCase()).sort().join('\n')===b.map(x=>x.toLowerCase()).sort().join('\n');
   async function step(url,token,body,expected){
    await beforeWrite();if(signal?.aborted)throw Error('mail_action_outcome_unknown');
    let r;try{r=await fetcher(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Accept:'application/json',Prefer:'IdType="ImmutableId"'},...(body===undefined?{}:{body:JSON.stringify(body)}),credentials:'omit',cache:'no-store',redirect:'error',signal})}catch{throw Error('mail_action_outcome_unknown')}
    if(r.status!==expected)throw Error('mail_action_outcome_unknown');
    return r;
   }
   const draft=await step(draftPath,draftGrant.accessToken,op.body,201);
   let data;try{data=await draft.json()}catch{throw Error('mail_action_outcome_unknown')}
   const targets=op.action==='reply'?input.expectedReplyTo:input.to;
   if(!validGraphMessageId(data?.id)||data.isDraft!==true||!sameRecipients(data.toRecipients,targets)||!Array.isArray(data.ccRecipients)||data.ccRecipients.length||!Array.isArray(data.bccRecipients)||data.bccRecipients.length)throw Error('mail_action_outcome_unknown');
   const url='https://graph.microsoft.com/v1.0/me/messages/'+encodeURIComponent(data.id);
   for(const file of op.relatedFiles){
    if(draftGrant.expiresAt<=now()+30000)throw Error('mail_action_outcome_unknown');
    const r=await step(url+'/attachments',draftGrant.accessToken,file,201);
    let attached;try{attached=await r.json()}catch{throw Error('mail_action_outcome_unknown')}
    if(!attached?.id||attached['@odata.type']!=='#microsoft.graph.fileAttachment')throw Error('mail_action_outcome_unknown');
   }
   if(grant.expiresAt<=now()+30000)throw Error('mail_action_outcome_unknown');
   const sent=await step(url+'/send',grant.accessToken,undefined,202);
   try{await sent.body?.cancel()}catch{}
   return {action:op.action,accepted:true};
  }
  await beforeWrite();if(signal?.aborted)throw Error('request_aborted');
  let response;
  try{response=await fetcher(op.path,{method:op.method,headers:{Authorization:'Bearer '+grant.accessToken,'Content-Type':'application/json',Accept:'application/json',Prefer:'IdType="ImmutableId"'},body:JSON.stringify(op.body),credentials:'omit',cache:'no-store',redirect:'error',signal})}
  catch{throw Error('mail_action_outcome_unknown')}
  // No retries: a send might already have been accepted by Graph.
  if(response.status===401)throw Error('reauthentication_required');
  if(response.status===403)throw Error('provider_permission_denied');
  if(response.status===429)throw Error('provider_rate_limited');
  if(response.status!==op.expected){if(response.status>=500)throw Error('mail_action_outcome_unknown');throw Error('mail_action_rejected')}
  try{await response.body?.cancel()}catch{}
  return {action:op.action,accepted:true};
 };
}
