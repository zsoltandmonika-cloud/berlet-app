import {randomBytes} from 'node:crypto';
import {validateOutboundFiles,mimeOutboundFile} from './mail-outbound-files.mjs';
// Gmail send/reply/forward pilot. No arbitrary client-supplied raw MIME.
import {buildGmailRelated,readGmailSource,readGmailOriginal,encodeGmailRelated} from './gmail-related.mjs';
import {accountKey} from '../account-model.mjs';
import {validGmailMessageId} from '../gmail-detail.mjs';
import {buildMailAction} from './mail-write.mjs';
export const GMAIL_SEND_SCOPE='https://www.googleapis.com/auth/gmail.send';
export const GMAIL_MODIFY_SCOPE='https://www.googleapis.com/auth/gmail.modify';
const ROOT='https://gmail.googleapis.com/gmail/v1/users/me';
const address=v=>typeof v==='string'&&v.length<=254&&/^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/.test(v);
async function boundedJson(r,max=65536){
 const reader=r.body?.getReader();if(!reader)throw Error('invalid_gmail_response');
 let total=0;const chunks=[];try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>max){await reader.cancel();throw Error('invalid_gmail_response')}chunks.push(Buffer.from(value))}}finally{reader.releaseLock()}
 return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
export async function readGmailIdentity({grant,fetcher,signal}){
 if(signal?.aborted)throw Error('request_aborted');
 let r;try{r=await fetcher(ROOT+'/profile',{method:'GET',headers:{Authorization:'Bearer '+grant.accessToken,Accept:'application/json'},cache:'no-store',credentials:'omit',redirect:'error',signal})}catch{throw Error('mail_identity_unavailable')}
 if(r.status===401)throw Error('reauthentication_required');
 if(r.status===403)throw Error('provider_permission_denied');
 if(!r.ok)throw Error('mail_identity_unavailable');
 let v;try{v=await boundedJson(r)}catch{throw Error('mail_identity_unavailable')}
 if(!address(v?.emailAddress))throw Error('mail_identity_unavailable');
 return v.emailAddress;
}
export function buildGmailSend(input,{fullCompose=false,draft=false}={}){
 if(input?.action!=='send')throw Error('mail_write_disabled');
 const op=buildMailAction(input,{fullCompose,draft}),m=op.body.message;
 const to=m.toRecipients.map(x=>x.emailAddress.address),cc=m.ccRecipients.map(x=>x.emailAddress.address);
 const bcc=(m.bccRecipients??[]).map(x=>x.emailAddress.address);
 if(![input.expectedSender,...to,...cc,...bcc].every(address)||/[\r\n]/.test(m.subject))throw Error('invalid_mail_action');
 return {action:'send',sender:input.expectedSender,to,cc,subject:m.subject,body:m.body.content,...(fullCompose?{bcc,attachments:validateOutboundFiles(input.attachments??[])}:{})};
}
export function buildGmailMarkRead(input){
 if(input?.action!=='mark-read'||Object.keys(input).some(k=>!['action','confirmed','expectedSender','messageId','isRead'].includes(k))||!validGmailMessageId(input.messageId)||typeof input.isRead!=='boolean'||!address(input.expectedSender))throw Error('invalid_mail_action');
 if(input.confirmed!==true)throw Error('mail_action_confirmation_required');
 return {action:'mark-read',sender:input.expectedSender,messageId:input.messageId,isRead:input.isRead};
}
export function buildGmailDelete(input){
 if(input?.action!=='delete'||Object.keys(input).some(k=>!['action','confirmed','expectedSender','messageId'].includes(k))||!validGmailMessageId(input.messageId)||!address(input.expectedSender))throw Error('invalid_mail_action');
 if(input.confirmed!==true)throw Error('mail_action_confirmation_required');
 return {action:'delete',sender:input.expectedSender,messageId:input.messageId};
}
function encodedSubject(s){
 // RFC 2047 words, never split a UTF-8 code point; fold on word boundary.
 const words=[];let chunk='';
 for(const char of s){if(Buffer.byteLength(chunk+char)>42){words.push(chunk);chunk=''}chunk+=char}
 if(chunk)words.push(chunk);
 return words.map(v=>'=?UTF-8?B?'+Buffer.from(v).toString('base64')+'?=').join('\r\n ');
}
export function encodeGmailMime(input,{fullCompose=false,draft=false}={}){
 const m=buildGmailSend(input,{fullCompose,draft});
 const header=['From: '+m.sender,...(m.to.length?['To: '+m.to.join(',\r\n ')]:[]),...(m.cc.length?['Cc: '+m.cc.join(',\r\n ')]:[]),...(m.bcc?.length?['Bcc: '+m.bcc.join(',\r\n ')]:[]),'Subject: '+encodedSubject(m.subject),'MIME-Version: 1.0'];
 const textHeaders=['Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64'];
 const body=Buffer.from(m.body.replace(/\r\n|\r|\n/g,'\r\n'),'utf8').toString('base64').match(/.{1,76}/g)?.join('\r\n')??'';
 if(m.attachments?.length){
  const boundary='sho-'+randomBytes(18).toString('hex');
  const wire=[...header,'Content-Type: multipart/mixed; boundary="'+boundary+'"','','--'+boundary,...textHeaders,'',body,...m.attachments.flatMap(f=>['--'+boundary,mimeOutboundFile(f)]),'--'+boundary+'--',''].join('\r\n');
  return Buffer.from(wire,'utf8').toString('base64url');
 }
 return Buffer.from([...header,...textHeaders].join('\r\n')+'\r\n\r\n'+body+'\r\n','utf8').toString('base64url');
}
export function createGmailWriter({account,authorize,enabled=false,markReadEnabled=false,deleteEnabled=false,fetcher=globalThis.fetch,now=Date.now,beforeWrite=async()=>{},fullCompose=false}){
 const key=accountKey(account.profile,account.provider,account.id);
 if(key!==account.key||account.provider!=='gmail'||typeof authorize!=='function')throw Error('invalid_mail_writer');
 return async(input,{signal}={})=>{
  const mark=input?.action==='mark-read',deleting=input?.action==='delete';
  if(deleting?deleteEnabled!==true:enabled!==true)throw Error('mail_write_disabled');
  if(mark&&markReadEnabled!==true)throw Error('mail_write_disabled');
  const op=mark?buildGmailMarkRead(input):deleting?buildGmailDelete(input):input?.action==='send'?buildGmailSend(input,{fullCompose}):buildGmailRelated(input,{fullCompose}),scope=mark||deleting?GMAIL_MODIFY_SCOPE:GMAIL_SEND_SCOPE;
  if(signal?.aborted)throw Error('request_aborted');
  const grant=await authorize({requiredScope:scope});
  if(grant?.accountKey!==key||typeof grant.accessToken!=='string'||!grant.accessToken||/[\r\n]/.test(grant.accessToken)||!Number.isFinite(grant.expiresAt)||grant.expiresAt<=now()+30000)throw Error('reauthentication_required');
  if(!grant.scopes?.includes(scope))throw Error('mail_write_consent_required');
  const actual=await readGmailIdentity({grant,fetcher,signal});
  if(actual.toLowerCase()!==op.sender.toLowerCase())throw Error('mail_sender_changed');
  let payload;
  if(mark)payload=op.isRead?{removeLabelIds:['UNREAD']}:{addLabelIds:['UNREAD']};
  else if(deleting)payload=undefined;
  else if(op.action==='send')payload={raw:encodeGmailMime(input,{fullCompose})};
  else {
   const args={grant,fetcher,signal,messageId:op.messageId};
   const source=await readGmailSource(args,{reply:op.action==='reply'});
   if(op.action==='reply'&&source.targets[0].toLowerCase()!==op.to[0].toLowerCase())throw Error('mail_reply_target_changed');
   payload=encodeGmailRelated(op,source,op.action==='forward'?await readGmailOriginal(args):undefined);
  }
  await beforeWrite();if(signal?.aborted)throw Error('request_aborted');
  const path=mark?'/messages/'+op.messageId+'/modify':deleting?'/messages/'+op.messageId+'/trash':'/messages/send';
  const options={method:'POST',headers:{Authorization:'Bearer '+grant.accessToken,'Content-Type':'application/json',Accept:'application/json'},...(payload===undefined?{}:{body:JSON.stringify(payload)}),credentials:'omit',cache:'no-store',redirect:'error',signal};
  let r;try{r=await fetcher(ROOT+path,options)}catch{throw Error('mail_action_outcome_unknown')}
  if(r.status===401)throw Error('reauthentication_required');
  if(r.status===403)throw Error('provider_permission_denied');
  if(r.status===429)throw Error('provider_rate_limited');
  if(!r.ok){if(r.status>=500)throw Error('mail_action_outcome_unknown');throw Error('mail_action_rejected')}
  let data;try{data=await boundedJson(r,262144)}catch{throw Error('mail_action_outcome_unknown')}
  if(!validGmailMessageId(data?.id)||mark&&(data.id!==op.messageId||!Array.isArray(data.labelIds)||data.labelIds.includes('UNREAD')===op.isRead)||deleting&&(data.id!==op.messageId||!Array.isArray(data.labelIds)||!data.labelIds.includes('TRASH')))throw Error('mail_action_outcome_unknown');
  return {action:op.action,accepted:true};
 };
}
