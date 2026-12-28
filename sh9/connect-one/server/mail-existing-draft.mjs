// Conservative existing-draft editor. Complex/HTML/attached drafts stay untouched.
// Gmail replaces the message inside the same immutable draft ID. Graph patches
// only editable fields. Refresh the provider version before each operation.
import {createHash} from 'node:crypto';
import {validDraftId,buildMailDraft} from './mail-draft-write.mjs';
import {readGmailIdentity,GMAIL_MODIFY_SCOPE} from './gmail-write.mjs';
import {readMailIdentity} from './mail-identity.mjs';
import {recipientAddress} from '../recipient-intelligence.mjs';
import {accountKey} from '../account-model.mjs';
const G='https://gmail.googleapis.com/gmail/v1/users/me/drafts',M='https://graph.microsoft.com/v1.0/me/messages';
const fail=()=>{throw Error('mail_draft_not_editable')};
const safe=(v,max)=>typeof v==='string'&&v.length<=max&&!v.includes('\0');
const revision=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
function recipients(a){
 if(!Array.isArray(a)||a.length>50)fail();
 const rows=a.map(x=>recipientAddress(x));if(rows.some(x=>!x))fail();return rows;
}
function header(headers,name){
 const h=headers.filter(x=>typeof x?.name==='string'&&x.name.toLowerCase()===name);
 if(h.length>1)fail();const s=h[0]?.value??'';
 if(!safe(s,16384)||/[\x00-\x1f\x7f]/.test(s))fail();return s;
}
function decodeSubject(s){
 if(!s.includes('=?'))return s;
 const words=s.trim().split(/\s+/);
 if(!words.every(x=>/^=\?UTF-8\?B\?[A-Za-z0-9+/]+={0,2}\?=$/i.test(x)))fail();
 return words.map(x=>Buffer.from(x.slice(10,-2),'base64').toString('utf8')).join('');
}
export function projectEditableDraft(provider,v,sender){
 if(provider==='gmail'){
  const m=v?.message,p=m?.payload;
  if(!validDraftId(v?.id)||!validDraftId(m?.id)||!m.labelIds?.includes('DRAFT')||p?.mimeType!=='text/plain'||p.parts?.length||p.body?.attachmentId||!Array.isArray(p.headers)||!safe(p.body?.data??'',100000))fail();
  // Do not replace rich, related, or otherwise nontrivial messages.
  if(['in-reply-to','references','reply-to','content-disposition'].some(k=>header(p.headers,k)))fail();
  const from=header(p.headers,'from');
  if(from&&recipientAddress(from)?.toLowerCase()!==sender.toLowerCase())fail();
  const list=k=>recipients(header(p.headers,k).split(',').map(s=>s.trim()).filter(Boolean));
  const body=Buffer.from(p.body?.data??'','base64url').toString('utf8'),subject=decodeSubject(header(p.headers,'subject'));
  if(!safe(body,16000)||!safe(subject,998))fail();
  return {draftId:v.id,revision:revision(m.id),to:list('to'),cc:list('cc'),bcc:list('bcc'),subject,body};
 }
 if(!validDraftId(v?.id)||v.isDraft!==true||v.hasAttachments!==false||!safe(v.changeKey,512)||!v.changeKey||v.body?.contentType?.toLowerCase()!=='text'||!safe(v.body.content,16000)||!safe(v.subject??'',998))fail();
 if(v.from?.emailAddress?.address&&v.from.emailAddress.address.toLowerCase()!==sender.toLowerCase())fail();
 if(v.replyTo?.length||v.internetMessageHeaders?.some(h=>['in-reply-to','references','reply-to'].includes(h.name?.toLowerCase())))fail();
 const list=k=>recipients(v[k]?.map(x=>x.emailAddress?.address));
 return {draftId:v.id,revision:revision(v.changeKey),to:list('toRecipients'),cc:list('ccRecipients'),bcc:list('bccRecipients'),subject:v.subject??'',body:v.body.content};
}
export function validateDraftAction(x){
 if(!x||!['draft-read','draft-update','draft-send'].includes(x.action))throw Error('invalid_mail_action');
 const allowed=x.action==='draft-read'?['action','expectedSender','messageId']:x.action==='draft-update'?['action','expectedSender','draftId','expectedRevision','confirmed','to','cc','bcc','subject','body']:['action','expectedSender','draftId','expectedRevision','confirmed'];
 if(Object.keys(x).some(k=>!allowed.includes(k))||!recipientAddress(x.expectedSender)||!validDraftId(x.action==='draft-read'?x.messageId:x.draftId)||x.action!=='draft-read'&&(x.confirmed!==true||!/^[a-f0-9]{64}$/.test(x.expectedRevision??'')))throw Error('invalid_mail_action');
 return x;
}
export function createExistingDraftWriter({account,authorize,enabled=false,fetcher=globalThis.fetch,now=Date.now,beforeWrite=async()=>{}}){
 const key=accountKey(account.profile,account.provider,account.id),google=account.provider==='gmail';
 if(key!==account.key||typeof authorize!=='function')throw Error('invalid_mail_writer');
 return async(input,{signal}={})=>{
  if(!enabled)throw Error('mail_write_disabled');
  const x=validateDraftAction(input),scope=google?GMAIL_MODIFY_SCOPE:'mail.readwrite';
  const grant=await authorize({requiredScope:scope});
  if(grant?.accountKey!==key||!grant.scopes?.includes(scope)||typeof grant.accessToken!=='string'||!grant.accessToken||/[\r\n]/.test(grant.accessToken)||!Number.isFinite(grant.expiresAt)||grant.expiresAt<=now()+30000)throw Error('mail_write_consent_required');
  const sender=await (google?readGmailIdentity:readMailIdentity)({grant,fetcher,signal});
  if(sender.toLowerCase()!==x.expectedSender.toLowerCase())throw Error('mail_sender_changed');
  async function get(url){
   if(signal?.aborted)throw Error('request_aborted');
   let r;try{r=await fetcher(url,{method:'GET',headers:{Authorization:'Bearer '+grant.accessToken,Accept:'application/json',...(!google?{Prefer:'IdType="ImmutableId"'}:{})},credentials:'omit',cache:'no-store',redirect:'error',signal})}catch{throw Error('mail_draft_not_editable')}
   if(!r.ok)throw Error(r.status===404?'mail_draft_changed':r.status===403?'provider_permission_denied':'mail_draft_not_editable');
   try{return await r.json()}catch{fail()}
  }
  let id=x.draftId;
  if(x.action==='draft-read'){
   if(google){
    // Gmail's message ID is not the immutable draft ID. Resolve exact match;
    // bounded pagination, never follow a provider-supplied URL.
    let token=null;
    for(let i=0;i<5;i++){
     const u=new URL(G);u.searchParams.set('maxResults','100');if(token)u.searchParams.set('pageToken',token);
     const v=await get(u.href),rows=Array.isArray(v.drafts)?v.drafts:[];
     const found=rows.find(d=>d.message?.id===x.messageId);
     if(found&&validDraftId(found.id)){id=found.id;break}
     token=typeof v.nextPageToken==='string'&&v.nextPageToken.length<=1024?v.nextPageToken:null;if(!token)break;
    }
    if(!id)fail();
   }else id=x.messageId;
  }
  const url=(google?G:M)+'/'+encodeURIComponent(id);
  const readUrl=google?url+'?format=full':url+'?$select=id,isDraft,changeKey,hasAttachments,body,subject,toRecipients,ccRecipients,bccRecipients,from,replyTo,internetMessageHeaders';
  const raw=await get(readUrl),current=projectEditableDraft(account.provider,raw,sender);
  if(current.draftId!==id)fail();
  if(x.action==='draft-read')return {action:x.action,accepted:true,draft:current};
  if(current.revision!==x.expectedRevision)throw Error('mail_draft_changed');
  let method,path,body,expected,token=grant.accessToken;
  if(x.action==='draft-update'){
   const fields={action:'draft-create',confirmed:true,expectedSender:sender,to:x.to,cc:x.cc,bcc:x.bcc,subject:x.subject,body:x.body,attachments:[]};
   const op=buildMailDraft(account.provider,fields);
   method=google?'PUT':'PATCH';path=url;body=op.body;expected=200;
   if(!google)delete body.attachments;
  }else{
   if(!current.to.length||!current.body.trim())throw Error('invalid_mail_action');
   if(!google){
    const sendGrant=await authorize({requiredScope:'mail.send'});
    if(sendGrant?.accountKey!==key||!sendGrant.scopes?.includes('mail.send')||typeof sendGrant.accessToken!=='string'||!sendGrant.accessToken||/[\r\n]/.test(sendGrant.accessToken)||sendGrant.expiresAt<=now()+30000)throw Error('mail_write_consent_required');
    token=sendGrant.accessToken;
   }
   method='POST';path=google?G+'/send':url+'/send';body=google?{id}:undefined;expected=google?200:202;
  }
  await beforeWrite();if(signal?.aborted)throw Error('request_aborted');
  let r;try{r=await fetcher(path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Accept:'application/json',...(!google?{Prefer:'IdType="ImmutableId"',...(typeof raw['@odata.etag']==='string'?{'If-Match':raw['@odata.etag']}:{})}: {})},...(body===undefined?{}:{body:JSON.stringify(body)}),credentials:'omit',cache:'no-store',redirect:'error',signal})}catch{throw Error('mail_draft_outcome_unknown')}
  if([404,409,412].includes(r.status))throw Error('mail_draft_changed');
  if(r.status!==expected)throw Error(r.status>=500||r.ok?'mail_draft_outcome_unknown':r.status===403?'provider_permission_denied':'mail_action_rejected');
  if(x.action==='draft-update'){
   let v;try{v=await r.json()}catch{throw Error('mail_draft_outcome_unknown')}
   if(v?.id!==id||(google?!validDraftId(v.message?.id):v.isDraft!==true))throw Error('mail_draft_outcome_unknown');
  }else if(google){let v;try{v=await r.json()}catch{throw Error('mail_draft_outcome_unknown')}if(!validDraftId(v?.id)||!v.labelIds?.includes('SENT'))throw Error('mail_draft_outcome_unknown')}
  return {action:x.action,accepted:true,draftId:id};
 };
}
