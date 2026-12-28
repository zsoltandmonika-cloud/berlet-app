// Explicit create-only provider draft. No send, no client-supplied raw MIME.
// Existing drafts are not overwritten or deleted by this operation.
import {buildMailAction} from './mail-write.mjs';
import {buildGmailSend,encodeGmailMime,readGmailIdentity,GMAIL_MODIFY_SCOPE} from './gmail-write.mjs';
import {readMailIdentity} from './mail-identity.mjs';
import {accountKey} from '../account-model.mjs';
export const validDraftId=v=>typeof v==='string'&&/^[A-Za-z0-9_+=-]{1,512}$/.test(v);
export function buildMailDraft(provider,input){
 if(!['gmail','outlook','m365'].includes(provider)||input?.action!=='draft-create')throw Error('invalid_mail_action');
 const message={...input,action:'send'};
 const options={fullCompose:true,draft:true};
 if(provider==='gmail'){
  buildGmailSend(message,options);
  return {path:'https://gmail.googleapis.com/gmail/v1/users/me/drafts',scope:GMAIL_MODIFY_SCOPE,body:{message:{raw:encodeGmailMime(message,options)}},status:200};
 }
 const op=buildMailAction(message,options);
 return {path:'https://graph.microsoft.com/v1.0/me/messages',scope:'mail.readwrite',body:op.body.message,status:201};
}
export function createMailDraftWriter({account,authorize,enabled=false,fetcher=globalThis.fetch,now=Date.now,beforeWrite=async()=>{}}){
 const key=accountKey(account.profile,account.provider,account.id);
 if(key!==account.key||typeof authorize!=='function')throw Error('invalid_mail_writer');
 return async(input,{signal}={})=>{
  if(!enabled)throw Error('mail_write_disabled');
  const op=buildMailDraft(account.provider,input);
  if(signal?.aborted)throw Error('request_aborted');
  const grant=await authorize({requiredScope:op.scope});
  if(grant?.accountKey!==key||!grant.scopes?.includes(op.scope)||typeof grant.accessToken!=='string'||!grant.accessToken||/[\r\n]/.test(grant.accessToken)||!Number.isFinite(grant.expiresAt)||grant.expiresAt<=now()+30000)throw Error('mail_write_consent_required');
  const google=account.provider==='gmail';
  const sender=await (google?readGmailIdentity:readMailIdentity)({grant,fetcher,signal});
  if(sender.toLowerCase()!==input.expectedSender.toLowerCase())throw Error('mail_sender_changed');
  await beforeWrite();if(signal?.aborted)throw Error('request_aborted');
  let r;try{r=await fetcher(op.path,{method:'POST',headers:{Authorization:'Bearer '+grant.accessToken,'Content-Type':'application/json',Accept:'application/json',...(!google?{Prefer:'IdType="ImmutableId"'}:{})},body:JSON.stringify(op.body),credentials:'omit',cache:'no-store',redirect:'error',signal})}catch{throw Error('mail_draft_outcome_unknown')}
  if(r.status===401)throw Error('reauthentication_required');
  if(r.status===403)throw Error('provider_permission_denied');
  if(r.status===429)throw Error('provider_rate_limited');
  if(r.status!==op.status){if(r.status>=500||r.ok)throw Error('mail_draft_outcome_unknown');throw Error('mail_action_rejected')}
  let v;try{v=await r.json()}catch{throw Error('mail_draft_outcome_unknown')}
  if(!validDraftId(v?.id)||(google?(!validDraftId(v?.message?.id)||!Array.isArray(v.message.labelIds)||!v.message.labelIds.includes('DRAFT')):v?.isDraft!==true))throw Error('mail_draft_outcome_unknown');
  return {action:'draft-create',accepted:true,draftId:v.id};
 };
}
