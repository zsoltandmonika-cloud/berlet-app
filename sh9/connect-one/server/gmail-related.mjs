import {validateOutboundFiles,mimeOutboundFile} from './mail-outbound-files.mjs';
// Gmail reply/forward pilot: original message and targets are retrieved server-side.
import {validGmailMessageId} from '../gmail-detail.mjs';
import {randomBytes} from 'node:crypto';
const ROOT='https://gmail.googleapis.com/gmail/v1/users/me/messages/';
const address=v=>typeof v==='string'&&v.length<=254&&/^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/.test(v);
const MAX_ORIGINAL=5*1024*1024;
const msgId=v=>typeof v==='string'&&v.length<=512&&/^<[!-~]+@[!-~]+>$/.test(v)&&!/[<>]/.test(v.slice(1,-1));
function fail(){throw Error('mail_reply_target_unavailable')}
function header(headers,name,required=false){
 const rows=headers.filter(h=>typeof h?.name==='string'&&h.name.toLowerCase()===name);
 if(rows.length>1||required&&rows.length!==1)fail();
 const v=rows[0]?.value;
 if(v===undefined)return '';
 if(typeof v!=='string'||/[\x00-\x1f\x7f]/.test(v)||v.length>16384)fail();
 return v.trim();
}
function singleMailbox(v){
 if(address(v))return v;
 // Conservative single-mailbox parser: quoted display name or simple phrase.
 // Reject groups, comments, multiple addresses and ambiguous syntax.
 const m=/^(?:"(?:[^"\\]|\\[ -~])*"|[^<>,;:@"()]*?)\s*<([^<>]+)>$/.exec(v);
 if(!m||!address(m[1]))fail();
 return m[1];
}
export function projectGmailSource(raw,id,{reply=true}={}){
 if(!validGmailMessageId(id)||raw?.id!==id||!validGmailMessageId(raw.threadId)||!Array.isArray(raw.labelIds)||raw.labelIds.includes('DRAFT')||!Array.isArray(raw.payload?.headers))fail();
 const h=raw.payload.headers;
 const subject=header(h,'subject');
 if(subject.length>998)fail();
 if(!reply)return {subject};
 const to=singleMailbox(header(h,'reply-to')||header(h,'from',true));
 const parent=header(h,'message-id',true),refs=header(h,'references');
 if(!msgId(parent))fail();
 const chain=refs?refs.split(/\s+/):[];
 if(chain.some(x=>!msgId(x)))fail();
 const references=[...chain.filter(x=>x!==parent).slice(-20),parent];
 return {targets:[to],threadId:raw.threadId,subject,parent,references};
}
async function get({grant,fetcher,signal,messageId},suffix,max){
 if(!validGmailMessageId(messageId))throw Error('invalid_mail_action');
 if(signal?.aborted)throw Error('request_aborted');
 let r;try{r=await fetcher(ROOT+messageId+suffix,{method:'GET',headers:{Authorization:'Bearer '+grant.accessToken,Accept:'application/json'},cache:'no-store',credentials:'omit',redirect:'error',signal})}catch{fail()}
 if(r.status===401)throw Error('reauthentication_required');
 if(r.status===403)throw Error('provider_permission_denied');
 if(r.status===429)throw Error('provider_rate_limited');
 if(!r.ok)fail();
 const reader=r.body?.getReader();if(!reader)fail();
 const chunks=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>max){await reader.cancel();throw Error('message_too_large')}chunks.push(Buffer.from(value))}}finally{reader.releaseLock()}
 try{return JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{fail()}
}
export async function readGmailSource(args,{reply=true}={}){
 const raw=await get(args,'?format=metadata&metadataHeaders=From&metadataHeaders=Reply-To&metadataHeaders=Subject&metadataHeaders=Message-ID&metadataHeaders=References',65536);
 return projectGmailSource(raw,args.messageId,{reply});
}
export async function readGmailOriginal(args){
 const v=await get(args,'?format=raw',Math.ceil(MAX_ORIGINAL/3)*4+65536);
 if(v?.id!==args.messageId||!Array.isArray(v.labelIds)||v.labelIds.includes('DRAFT')||typeof v.raw!=='string'||!/^[A-Za-z0-9_-]+={0,2}$/.test(v.raw))fail();
 const raw=Buffer.from(v.raw,'base64url');
 if(raw.length>MAX_ORIGINAL)throw Error('message_too_large');
 if(!raw.length||raw.toString('base64url')!==v.raw.replace(/=+$/,''))fail();
 return raw;
}
export function buildGmailRelated(input,{fullCompose=false}={}){
 if(!['reply','forward'].includes(input?.action))throw Error('mail_write_disabled');
 if(input.confirmed!==true)throw Error('mail_action_confirmation_required');
 const reply=input.action==='reply', allowed=['action','confirmed','expectedSender','messageId','body',reply?'expectedReplyTo':'to',...(fullCompose?['attachments']:[])];
 if(Object.keys(input).some(k=>!allowed.includes(k))||!validGmailMessageId(input.messageId)||!address(input.expectedSender)||typeof input.body!=='string'||input.body.length>16000||input.body.includes('\0')||reply&&!input.body.trim())throw Error('invalid_mail_action');
 const to=reply?input.expectedReplyTo:input.to;
 if(!Array.isArray(to)||!to.length||to.length>(reply?1:50)||!to.every(address))throw Error('invalid_mail_recipient');
 return {action:input.action,sender:input.expectedSender,to,body:input.body,messageId:input.messageId,...(fullCompose?{attachments:validateOutboundFiles(input.attachments??[])}:{})};
}
function subjectHeader(s){
 if(/^[\x20-\x7e]*$/.test(s))return s;
 const words=[];let chunk='';
 for(const char of s){if(Buffer.byteLength(chunk+char)>42){words.push(chunk);chunk=''}chunk+=char}
 if(chunk)words.push(chunk);
 return words.map(v=>'=?UTF-8?B?'+Buffer.from(v).toString('base64')+'?=').join('\r\n ');
}
const b64=v=>Buffer.from(v).toString('base64').match(/.{1,76}/g)?.join('\r\n')??'';
const plain=v=>b64(v.replace(/\r\n|\r|\n/g,'\r\n'));
const textHeaders=['Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64'];
export function encodeGmailRelated(op,source,original){
 const reply=op.action==='reply';
 const subject=reply?source.subject:/^fwd:/i.test(source.subject)?source.subject:'Fwd: '+source.subject;
 const head=['From: '+op.sender,'To: '+op.to.join(',\r\n '),'Subject: '+subjectHeader(subject),'MIME-Version: 1.0'];
 let wire;
 if(reply){
  head.push('In-Reply-To: '+source.parent,'References: '+source.references.join('\r\n '));
  if(op.attachments?.length){
   const boundary='sho-'+randomBytes(18).toString('hex');
   head.push('Content-Type: multipart/mixed; boundary="'+boundary+'"');
   wire=[...head,'','--'+boundary,...textHeaders,'',plain(op.body),...op.attachments.flatMap(f=>['--'+boundary,mimeOutboundFile(f)]),'--'+boundary+'--',''].join('\r\n');
  }else wire=[...head,...textHeaders].join('\r\n')+'\r\n\r\n'+plain(op.body)+'\r\n';
 }else{
  if(!Buffer.isBuffer(original)||original.length>MAX_ORIGINAL||!original.length)throw Error('invalid_mail_action');
  const boundary='sho-'+randomBytes(18).toString('hex');
  head.push('Content-Type: multipart/mixed; boundary="'+boundary+'"');
  // A lossless .eml attachment retains original HTML, MIME parts and attachments.
  wire=[...head,'','--'+boundary,...textHeaders,'',plain(op.body),'--'+boundary,'Content-Type: application/octet-stream; name="forwarded-message.eml"','Content-Disposition: attachment; filename="forwarded-message.eml"','Content-Transfer-Encoding: base64','',b64(original),...(op.attachments??[]).flatMap(f=>['--'+boundary,mimeOutboundFile(f)]),'--'+boundary+'--',''].join('\r\n');
 }
 return {raw:Buffer.from(wire,'utf8').toString('base64url'),...(reply?{threadId:source.threadId}:{})};
}
